import { lstat, mkdir, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { projeAdıHatası } from "./manifest-ayrıştırıcı.ts";
import { manifestYazısınıÜret } from "./manifest-yazıcı.ts";
import { MANİFEST_DOSYA_ADI, projeKöküÇöz } from "./kök.ts";
import type { ProjeHatası } from "./kök.ts";
import { manifestiAyrıştır } from "./manifest-ayrıştırıcı.ts";
import { projeKaynağınıOku } from "./kaynak.ts";

const KAYNAK_DİZİNİ_ADI = "kaynak";
const ANA_DOSYA_ADI = "ana.ata";
const ANA_DOSYA_İÇERİĞİ = '"Merhaba, Ata!" yazdır\n';
const GITIGNORE_KURALI = ".ata/";
const EN_FAZLA_AD_UZUNLUĞU = 128;

export interface ProjeBaşlatmaSonucu {
  readonly kök: string;
  readonly ad: string;
  /** Kök dizine göre, '/' ayırıcılı, gösterim amaçlı. */
  readonly kaynakDiziniGösterimi: string;
  readonly girişYoluGösterimi: string;
}

export type ProjeBaşlatmaDönüşü =
  | { readonly başarı: true; readonly sonuç: ProjeBaşlatmaSonucu }
  | { readonly başarı: false; readonly hata: ProjeHatası };

function hata(kod: ProjeHatası["kod"], mesaj: string): ProjeBaşlatmaDönüşü {
  return { başarı: false, hata: { kod, mesaj } };
}

function enoentMi(h: unknown): boolean {
  // ENOTDIR da "yok" sayılır: `kaynak` bir DOSYA ise, `kaynak/ana.ata`'yı lstat
  // etmek Linux'ta ENOENT değil ENOTDIR fırlatır (Windows'ta ise genelde ENOENT
  // gelir). Her iki durumda da gerçek sorun ayrı bir kontrolle (`kaynak`'ın
  // kendisi) zaten ATA7010 olarak yakalanıyor; burada amaç yalnızca bu yan
  // etkiyi beklenmeyen bir ATA7011'e düşürmemek.
  if (!(h instanceof Error) || !("code" in h)) return false;
  return h.code === "ENOENT" || h.code === "ENOTDIR";
}

/**
 * Bir dizin adından geçerli bir proje adı türetir. Manifest modelinin KENDİ
 * `ad` doğrulama kuralını (`projeAdıHatası`) aynen kullanır — proje adı bir Ata
 * tanımlayıcısı olmak zorunda değildir; boşluk, tire, alt çizgi ve Türkçe
 * karakterler serbesttir (bkz. `projeAdıHatası`: yalnız boş/kontrol
 * karakteri/baştan-sondan boşluk/128 kod noktası sınırı reddedilir).
 *
 * NFC normalize edilmiş, baştan/sondan kırpılmış dizin adı bu kuralı zaten
 * geçiyorsa AYNEN kullanılır (küçük harfe çevirme veya slug üretme YAPILMAZ —
 * bunlar yalnızca doğrudan geçmeyen, gerçek bir dosya sisteminde neredeyse hiç
 * oluşmayan uç durumlar için bir kurtarma denemesidir).
 */
export function dizinAdındanProjeAdıTüret(
  dizinAdı: string,
): { readonly ad: string } | { readonly hata: string } {
  const normalize = dizinAdı.normalize("NFC").trim();
  if (normalize.length === 0)
    return { hata: "Dizin adından proje adı türetilemedi: dizin adı (kırpıldıktan sonra) boş." };
  const doğrudanHata = projeAdıHatası(normalize);
  if (!doğrudanHata) return { ad: normalize };
  // Kurtarma: kontrol karakterlerini at, küçük harfe çevir, 128 kod noktasına kırp.
  const kodNoktaları = [
    ...normalize
      .replace(/\p{Cc}/gu, "")
      .toLocaleLowerCase("tr")
      .trim(),
  ];
  const yedek = kodNoktaları.slice(0, EN_FAZLA_AD_UZUNLUĞU).join("");
  const yedekHata = yedek.length === 0 ? "ad boş kaldı" : projeAdıHatası(yedek);
  if (!yedekHata) return { ad: yedek };
  return {
    hata: `Dizin adından geçerli bir proje adı türetilemedi (${doğrudanHata}). Dizini geçerli bir adla yeniden adlandırın.`,
  };
}

async function hedefGüvenliMi(
  yol: string,
  tür: "dosya" | "dizin" | "yok-veya-dosya",
): Promise<{ var: boolean; güvenli: boolean }> {
  const bilgi = await lstat(yol).catch((h: unknown) => {
    if (enoentMi(h)) return undefined;
    throw h;
  });
  if (!bilgi) return { var: false, güvenli: true };
  if (bilgi.isSymbolicLink()) return { var: true, güvenli: false };
  if (tür === "dosya" && !bilgi.isFile()) return { var: true, güvenli: false };
  if (tür === "dizin" && !bilgi.isDirectory()) return { var: true, güvenli: false };
  return { var: true, güvenli: true };
}

interface GitignorePlanı {
  readonly öncekiİçerik: string | null;
  readonly yeniİçerik: string | null; // null: değişiklik gerekmiyor
}

async function gitignorePlanlaAl(yol: string): Promise<GitignorePlanı | ProjeHatası> {
  const bilgi = await lstat(yol).catch((h: unknown) => {
    if (enoentMi(h)) return undefined;
    throw h;
  });
  if (bilgi === undefined) return { öncekiİçerik: null, yeniİçerik: `${GITIGNORE_KURALI}\n` };
  if (!bilgi.isFile() || bilgi.isSymbolicLink())
    return {
      kod: "ATA7010",
      mesaj: `'.gitignore' normal bir dosya olmalı (sembolik bağlantı değil): '${yol}'.`,
    };
  const öncekiİçerik = await Bun.file(yol).text();
  const satırSonu = öncekiİçerik.includes("\r\n") ? "\r\n" : "\n";
  const satırlar = öncekiİçerik.split(/\r\n|\n/);
  if (satırlar.some((satır) => satır.trim() === GITIGNORE_KURALI))
    return { öncekiİçerik, yeniİçerik: null };
  const sonunaNewlineGerekir = öncekiİçerik.length > 0 && !/\r\n$|\n$/.test(öncekiİçerik);
  const ek = `${sonunaNewlineGerekir ? satırSonu : ""}${GITIGNORE_KURALI}${satırSonu}`;
  return { öncekiİçerik, yeniİçerik: öncekiİçerik + ek };
}

function projeHatasıMı(değer: unknown): değer is ProjeHatası {
  return typeof değer === "object" && değer !== null && "kod" in değer && "mesaj" in değer;
}

/**
 * `ata başlat`: mevcut çalışma dizininde yeni bir Ata projesi oluşturur.
 * Yalnızca `çalışmaDizini`nin KENDİSİNE yazar; path argümanı/üst dizin arama
 * yoktur. Git/bağımlılık ile ilgili hiçbir şey yapmaz (bkz. A33/A34).
 *
 * Güvenlik: `ata.proje` ve `kaynak/ana.ata` yalnızca HİÇ YOKSA (`wx`, atomik
 * exclusive-create) yazılır; var olan kullanıcı dosyaları asla ezilmez. Kısmi
 * bir işlem sonrasında yalnızca BU işlemin oluşturduğu dosya/dizinler geri
 * alınır; `.gitignore` geri alımı, dosyanın hâlâ bu işlemin yazdığı içerikte
 * olduğunu doğrulayarak yapılır.
 */
export async function projeyiBaşlat(
  çalışmaDizini: string = process.cwd(),
): Promise<ProjeBaşlatmaDönüşü> {
  const kökSonucu = await projeKöküÇöz(çalışmaDizini);
  if (kökSonucu.tür === "geçersiz") return { başarı: false, hata: kökSonucu.hata };
  if (kökSonucu.tür === "bulundu")
    return hata(
      "ATA7010",
      `Bu dizinde zaten bir Ata projesi var: '${kökSonucu.manifestYolu}'. Yeni bir proje için boş bir dizin kullanın.`,
    );
  const kök = kökSonucu.kök;

  const adSonucu = dizinAdındanProjeAdıTüret(basename(kök));
  if ("hata" in adSonucu) return hata("ATA7003", adSonucu.hata);
  const ad = adSonucu.ad;

  const manifestYolu = resolve(kök, MANİFEST_DOSYA_ADI);
  const kaynakYolu = resolve(kök, KAYNAK_DİZİNİ_ADI);
  const anaDosyaYolu = resolve(kaynakYolu, ANA_DOSYA_ADI);
  const gitignoreYolu = resolve(kök, ".gitignore");

  try {
    const [manifestDurumu, kaynakDurumu, anaDosyaDurumu] = await Promise.all([
      hedefGüvenliMi(manifestYolu, "yok-veya-dosya"),
      hedefGüvenliMi(kaynakYolu, "dizin"),
      hedefGüvenliMi(anaDosyaYolu, "yok-veya-dosya"),
    ]);
    if (manifestDurumu.var) return hata("ATA7010", `Hedef zaten mevcut: '${manifestYolu}'.`);
    if (kaynakDurumu.var && !kaynakDurumu.güvenli)
      return hata(
        "ATA7010",
        `'${KAYNAK_DİZİNİ_ADI}' gerçek bir dizin olmalı (sembolik bağlantı/junction veya dosya olamaz): '${kaynakYolu}'.`,
      );
    if (anaDosyaDurumu.var) return hata("ATA7010", `Hedef zaten mevcut: '${anaDosyaYolu}'.`);

    const gitignorePlanı = await gitignorePlanlaAl(gitignoreYolu);
    if (projeHatasıMı(gitignorePlanı)) return { başarı: false, hata: gitignorePlanı };

    const manifestMetni = manifestYazısınıÜret({
      ad,
      sürüm: "0.1.0",
      kaynak: KAYNAK_DİZİNİ_ADI,
      giriş: ANA_DOSYA_ADI,
    });

    const geriAlAdımları: Array<() => Promise<void>> = [];
    try {
      if (!kaynakDurumu.var) {
        await mkdir(kaynakYolu);
        geriAlAdımları.push(async () => {
          await rm(kaynakYolu, { recursive: false }).catch(() => {});
        });
      }
      await writeFile(manifestYolu, manifestMetni, { encoding: "utf8", flag: "wx" });
      geriAlAdımları.push(async () => {
        await rm(manifestYolu, { force: true });
      });
      await writeFile(anaDosyaYolu, ANA_DOSYA_İÇERİĞİ, { encoding: "utf8", flag: "wx" });
      geriAlAdımları.push(async () => {
        await rm(anaDosyaYolu, { force: true });
      });

      // Başarıyı doğrula: yazılan manifest mevcut parser'dan geçiyor mu?
      const doğrulamaKaynağı = await projeKaynağınıOku(manifestYolu);
      const doğrulamaSonucu = manifestiAyrıştır(doğrulamaKaynağı);
      if (!doğrulamaSonucu.belge)
        throw new Error(
          `Oluşturulan manifest kendi ayrıştırıcısından geçemedi: ${doğrulamaSonucu.tanılar[0]?.mesaj ?? "bilinmeyen hata"}`,
        );

      if (gitignorePlanı.yeniİçerik !== null) {
        await writeFile(gitignoreYolu, gitignorePlanı.yeniİçerik, { encoding: "utf8" });
        geriAlAdımları.push(async () => {
          const şimdiki = await Bun.file(gitignoreYolu)
            .text()
            .catch(() => null);
          if (şimdiki !== gitignorePlanı.yeniİçerik) {
            throw new Error(
              `'.gitignore' geri alınamadı: dosya bu işlemden sonra başka bir yerden değiştirilmiş: '${gitignoreYolu}'.`,
            );
          }
          if (gitignorePlanı.öncekiİçerik === null) await rm(gitignoreYolu, { force: true });
          else await writeFile(gitignoreYolu, gitignorePlanı.öncekiİçerik, { encoding: "utf8" });
        });
      }

      return {
        başarı: true,
        sonuç: {
          kök,
          ad,
          kaynakDiziniGösterimi: `${KAYNAK_DİZİNİ_ADI}/`,
          girişYoluGösterimi: `${KAYNAK_DİZİNİ_ADI}/${ANA_DOSYA_ADI}`,
        },
      };
    } catch (oluşturmaHatası) {
      const geriAlSorunları: string[] = [];
      for (const adım of geriAlAdımları.reverse()) {
        try {
          await adım();
        } catch (geriAlHatası) {
          geriAlSorunları.push(
            geriAlHatası instanceof Error ? geriAlHatası.message : String(geriAlHatası),
          );
        }
      }
      const temelMesaj =
        oluşturmaHatası instanceof Error ? oluşturmaHatası.message : String(oluşturmaHatası);
      if (geriAlSorunları.length > 0) {
        return hata(
          "ATA7011",
          `Proje oluşturulamadı ve geri alma tamamlanamadı: ${temelMesaj}. Geri alma sorunları: ${geriAlSorunları.join("; ")}`,
        );
      }
      return hata("ATA7011", `Proje oluşturulamadı: ${temelMesaj}`);
    }
  } catch (dışHata) {
    return hata(
      "ATA7011",
      `Proje oluşturulurken beklenmeyen bir dosya sistemi hatası oluştu: ${dışHata instanceof Error ? dışHata.message : String(dışHata)}`,
    );
  }
}
