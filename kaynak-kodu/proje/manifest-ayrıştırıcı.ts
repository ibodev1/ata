import type { Kaynak } from "../kaynak/kaynak.ts";
import type { Tanı } from "../tanılama/tanı.ts";
import { ayrılmışSözcükler } from "../sözcük/tokenlar.ts";
import { projeSözcüklereAyır } from "./sözcük.ts";
import type { ProjeTokeni } from "./sözcük.ts";
import { semVerAyrıştır } from "./sürüm.ts";
import type { SemVerSürümü } from "./sürüm.ts";
import { girişYoluHatası, kaynakYoluHatası } from "./yol.ts";
import type { Bağımlılık, BağımlılıkSeçicisi, ProjeBelgesi } from "./manifest-model.ts";

// `ata.proje` ayrıştırıcısı: mevcut Ata Dil Chevrotain ayrıştırıcısından
// tamamen bağımsızdır (bkz. ./sözcük.ts). Statik, tek geçişli bir el yazımı
// ayrıştırıcıdır; satır sonu alan ayıracıdır, ';'/',' kullanılmaz.

export interface ManifestAyrıştırmaSonucu {
  readonly belge: ProjeBelgesi | null;
  readonly tanılar: readonly Tanı[];
}

const AYRILMIŞ_SÖZCÜK_KÜMESİ = new Set<string>(ayrılmışSözcükler);
const SEÇİCİ_ANAHTARLARI = new Set(["etiket", "dal", "commit"]);
const EN_FAZLA_AD_UZUNLUĞU = 128;

export function manifestiAyrıştır(kaynak: Kaynak): ManifestAyrıştırmaSonucu {
  const sözcük = projeSözcüklereAyır(kaynak);
  const tanılar: Tanı[] = [...sözcük.tanılar];
  const tokenlar = sözcük.tokenlar;
  let i = 0;

  function bak(): ProjeTokeni {
    return tokenlar[i]!;
  }
  function tanıEkle(kod: `ATA${number}`, mesaj: string, token: ProjeTokeni): void {
    tanılar.push({ kod, seviye: "hata", yol: kaynak.yol, mesaj, aralık: token.aralık });
  }
  function boşSatırlarıAtla(): void {
    while (bak().tür === "satır_sonu") i++;
  }
  function satıraVeyaBlokSonunaKadarAtla(): void {
    while (bak().tür !== "satır_sonu" && bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu")
      i++;
  }
  // Üst seviyede (hiçbir bloğun içinde değilken) kurtarma: başıboş bir '}' burada
  // anlamlı bir blok sonu değildir, sadece atlanması gereken bir tokendır.
  function satırSonunaKadarAtla(): void {
    while (bak().tür !== "satır_sonu" && bak().tür !== "dosya_sonu") i++;
  }
  // Bir ifadeden sonra satır sonu, '}' veya dosya sonu bekler; aksi halde tek
  // bir tanı ekleyip aynı satırın/bloğun sonuna kadar kurtarır.
  function ifadeSonunuDoğrula(kod: `ATA${number}`): void {
    const token = bak();
    if (token.tür === "satır_sonu" || token.tür === "sağ_süslü" || token.tür === "dosya_sonu")
      return;
    tanıEkle(kod, "Bu satırda beklenmeyen ek içerik var.", token);
    satıraVeyaBlokSonunaKadarAtla();
  }
  // Bir "yazı" değeri okur; token yanlış türdeyse tek bir tanı ekler ve
  // imleci olduğu yerde bırakır (çağıran satıraVeyaBlokSonunaKadarAtla ile
  // kurtarır) — bu sayede aynı hatalı token için iki kez tanı üretilmez.
  function metinAlanınıOku(kod: `ATA${number}`): { değer: string; token: ProjeTokeni } | null {
    const değerToken = bak();
    if (değerToken.tür !== "yazı") {
      tanıEkle(kod, 'Metin değeri ("...") bekleniyor.', değerToken);
      return null;
    }
    i++;
    return { değer: değerToken.değer ?? "", token: değerToken };
  }

  boşSatırlarıAtla();
  const biçimSözcüğü = bak();
  if (biçimSözcüğü.tür !== "sözcük" || biçimSözcüğü.metin !== "biçim") {
    tanıEkle("ATA7002", "Manifestin ilk anlamlı satırı 'biçim 1' olmalıdır.", biçimSözcüğü);
    return { belge: null, tanılar };
  }
  i++;
  const biçimDeğeri = bak();
  if (biçimDeğeri.tür !== "sayı") {
    tanıEkle(
      "ATA7002",
      "'biçim' alanı bir tam sayı değer almalıdır (örn. 'biçim 1').",
      biçimDeğeri,
    );
    return { belge: null, tanılar };
  }
  i++;
  if (biçimDeğeri.metin !== "1") {
    tanıEkle(
      "ATA7002",
      `Desteklenmeyen biçim sürümü: ${biçimDeğeri.metin}. Yalnızca 'biçim 1' desteklenir.`,
      biçimDeğeri,
    );
    return { belge: null, tanılar };
  }
  ifadeSonunuDoğrula("ATA7002");

  let ad: string | null = null;
  let adBelirtildi = false;
  let sürümHam: string | null = null;
  let sürümTokenİşareti: ProjeTokeni | null = null;
  let kaynakYolu: string | null = null;
  let kaynakBelirtildi = false;
  let girişYolu: string | null = null;
  let girişBelirtildi = false;
  const bağımlılıklar: Bağımlılık[] = [];
  const görülenAliaslar = new Set<string>();

  function bağımlılıkBloğunuAyrıştır(): void {
    const aliasToken = bak();
    if (aliasToken.tür !== "sözcük") {
      tanıEkle("ATA7004", "Bağımlılık adı (takma ad) bekleniyor.", aliasToken);
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    if (AYRILMIŞ_SÖZCÜK_KÜMESİ.has(aliasToken.metin)) {
      tanıEkle(
        "ATA7003",
        `'${aliasToken.metin}' Ata Dil'in ayrılmış bir sözcüğüdür; bağımlılık adı olarak kullanılamaz.`,
        aliasToken,
      );
    } else if (görülenAliaslar.has(aliasToken.metin)) {
      tanıEkle("ATA7003", `Yinelenen bağımlılık adı: '${aliasToken.metin}'.`, aliasToken);
    } else {
      görülenAliaslar.add(aliasToken.metin);
    }
    boşSatırlarıAtla();
    if (bak().tür !== "sol_süslü") {
      tanıEkle("ATA7004", "'{' bekleniyor.", bak());
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    let git: string | null = null;
    let seçiciTür: BağımlılıkSeçicisi["tür"] | null = null;
    let seçiciDeğer: string | null = null;
    boşSatırlarıAtla();
    while (bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu") {
      const alanSözcüğü = bak();
      if (alanSözcüğü.tür !== "sözcük") {
        tanıEkle("ATA7004", "Beklenmeyen içerik; bir alan adı bekleniyor.", alanSözcüğü);
        satıraVeyaBlokSonunaKadarAtla();
        boşSatırlarıAtla();
        continue;
      }
      i++;
      const okunan = metinAlanınıOku("ATA7004");
      if (!okunan) {
        satıraVeyaBlokSonunaKadarAtla();
        boşSatırlarıAtla();
        continue;
      }
      if (alanSözcüğü.metin === "git") {
        if (git !== null) tanıEkle("ATA7004", "Yinelenen 'git' alanı.", alanSözcüğü);
        else if (okunan.değer.length === 0)
          tanıEkle("ATA7004", "'git' adresi boş olamaz.", okunan.token);
        else git = okunan.değer;
      } else if (SEÇİCİ_ANAHTARLARI.has(alanSözcüğü.metin)) {
        if (seçiciTür !== null) {
          tanıEkle(
            "ATA7004",
            "Bir bağımlılıkta yalnızca bir seçici (etiket/dal/commit) belirtilebilir.",
            alanSözcüğü,
          );
        } else if (okunan.değer.length === 0) {
          tanıEkle("ATA7004", `'${alanSözcüğü.metin}' değeri boş olamaz.`, okunan.token);
        } else {
          seçiciTür = alanSözcüğü.metin as BağımlılıkSeçicisi["tür"];
          seçiciDeğer = okunan.değer;
        }
      } else {
        tanıEkle(
          "ATA7004",
          `Bağımlılık içinde bilinmeyen alan: '${alanSözcüğü.metin}'.`,
          alanSözcüğü,
        );
      }
      ifadeSonunuDoğrula("ATA7004");
      boşSatırlarıAtla();
    }
    if (bak().tür === "dosya_sonu") {
      tanıEkle("ATA7004", "Kapanmamış bağımlılık bloğu; '}' bekleniyor.", aliasToken);
    } else {
      i++; // '}'
      ifadeSonunuDoğrula("ATA7002");
    }
    if (git === null) tanıEkle("ATA7004", "Bağımlılık için 'git' alanı zorunludur.", aliasToken);
    if (seçiciTür === null)
      tanıEkle(
        "ATA7004",
        "Bağımlılık için tam olarak bir seçici (etiket/dal/commit) zorunludur.",
        aliasToken,
      );
    if (git !== null && seçiciTür !== null) {
      bağımlılıklar.push({
        takmaAd: aliasToken.metin.normalize("NFC"),
        git,
        seçici: { tür: seçiciTür, değer: seçiciDeğer! } as BağımlılıkSeçicisi,
      });
    }
  }

  while (bak().tür !== "dosya_sonu") {
    boşSatırlarıAtla();
    if (bak().tür === "dosya_sonu") break;
    const alanToken = bak();
    if (alanToken.tür !== "sözcük") {
      tanıEkle("ATA7002", "Beklenmeyen içerik; bir alan adı bekleniyor.", alanToken);
      satırSonunaKadarAtla();
      continue;
    }
    i++;
    switch (alanToken.metin) {
      case "ad": {
        const okunan = metinAlanınıOku("ATA7002");
        if (!okunan) {
          satırSonunaKadarAtla();
          break;
        }
        if (adBelirtildi) tanıEkle("ATA7002", "Yinelenen 'ad' alanı.", alanToken);
        else {
          adBelirtildi = true;
          const hata = projeAdıHatası(okunan.değer);
          if (hata) tanıEkle("ATA7003", hata, okunan.token);
          else ad = okunan.değer.normalize("NFC");
        }
        ifadeSonunuDoğrula("ATA7002");
        break;
      }
      case "sürüm": {
        const okunan = metinAlanınıOku("ATA7002");
        if (!okunan) {
          satırSonunaKadarAtla();
          break;
        }
        if (sürümHam !== null) tanıEkle("ATA7002", "Yinelenen 'sürüm' alanı.", alanToken);
        else {
          sürümHam = okunan.değer;
          sürümTokenİşareti = okunan.token;
        }
        ifadeSonunuDoğrula("ATA7002");
        break;
      }
      case "kaynak": {
        const okunan = metinAlanınıOku("ATA7002");
        if (!okunan) {
          satırSonunaKadarAtla();
          break;
        }
        if (kaynakBelirtildi) tanıEkle("ATA7002", "Yinelenen 'kaynak' alanı.", alanToken);
        else {
          kaynakBelirtildi = true;
          const hata = kaynakYoluHatası(okunan.değer);
          if (hata) tanıEkle("ATA7006", hata, okunan.token);
          else kaynakYolu = okunan.değer;
        }
        ifadeSonunuDoğrula("ATA7002");
        break;
      }
      case "giriş": {
        const okunan = metinAlanınıOku("ATA7002");
        if (!okunan) {
          satırSonunaKadarAtla();
          break;
        }
        if (girişBelirtildi) tanıEkle("ATA7002", "Yinelenen 'giriş' alanı.", alanToken);
        else {
          girişBelirtildi = true;
          const hata = girişYoluHatası(okunan.değer);
          if (hata) tanıEkle("ATA7006", hata, okunan.token);
          else girişYolu = okunan.değer;
        }
        ifadeSonunuDoğrula("ATA7002");
        break;
      }
      case "bağımlılık":
        bağımlılıkBloğunuAyrıştır();
        break;
      default:
        tanıEkle("ATA7002", `Bilinmeyen alan: '${alanToken.metin}'.`, alanToken);
        satırSonunaKadarAtla();
    }
  }

  const dosyaSonuTokeni = tokenlar[tokenlar.length - 1]!;
  if (!adBelirtildi) tanıEkle("ATA7002", "Zorunlu alan eksik: 'ad'.", dosyaSonuTokeni);
  if (sürümHam === null) tanıEkle("ATA7002", "Zorunlu alan eksik: 'sürüm'.", dosyaSonuTokeni);
  if (!kaynakBelirtildi) tanıEkle("ATA7002", "Zorunlu alan eksik: 'kaynak'.", dosyaSonuTokeni);

  let sürüm: SemVerSürümü | null = null;
  if (sürümHam !== null) {
    sürüm = semVerAyrıştır(sürümHam);
    if (!sürüm)
      tanıEkle("ATA7005", `Geçersiz SemVer 2.0.0 sürümü: '${sürümHam}'.`, sürümTokenİşareti!);
  }

  tanılar.sort((a, b) => a.aralık.başlangıç.ofset - b.aralık.başlangıç.ofset);

  if (tanılar.length > 0 || ad === null || sürüm === null || kaynakYolu === null)
    return { belge: null, tanılar };
  return {
    belge: Object.freeze({
      biçim: 1,
      ad,
      sürüm,
      kaynak: kaynakYolu,
      giriş: girişYolu,
      bağımlılıklar: Object.freeze(bağımlılıklar),
    }),
    tanılar,
  };
}

// `ad` alanı CLI tarafında da (ör. `ata başlat`ın dizin adından türettiği proje
// adını aynı kurala göre doğrulamak için) kullanıldığından dışa aktarılır.
export function projeAdıHatası(ad: string): string | null {
  if (ad.length === 0) return "Proje adı boş olamaz.";
  if (ad !== ad.trim()) return "Proje adı başında veya sonunda boşluk içeremez.";
  if (/\p{Cc}/u.test(ad)) return "Proje adında kontrol karakteri kullanılamaz.";
  if ([...ad].length > EN_FAZLA_AD_UZUNLUĞU)
    return `Proje adı en fazla ${EN_FAZLA_AD_UZUNLUĞU} Unicode kod noktası olabilir.`;
  return null;
}
