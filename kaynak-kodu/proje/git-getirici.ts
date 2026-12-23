import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Bağımlılık, BağımlılıkSeçicisi } from "./manifest-model.ts";
import { gitÇalıştır } from "./git-süreç.ts";
import { gitYetenekleriniDoğrula } from "./git-sürüm.ts";
import { gitKaynağınıÇöz } from "./git-kaynak.ts";
import type { GitKaynağı, GitKaynakBağlamı } from "./git-kaynak.ts";
import { gitHatasıOluştur, gitHatasıMı, gitÇıktısınıTemizle } from "./git-tanı.ts";
import type { GitHatası } from "./git-tanı.ts";

export type GitNesneFormatı = "sha1" | "sha256";

export interface GitGetirmeSonucu {
  /** Manifestteki `git` değeri, aynen (normalize edilmeden) korunur. */
  readonly kaynakAdresi: string;
  /** Çözülen tam commit object ID (annotated tag'ler peeled commit'e çözülür). */
  readonly commit: string;
  readonly nesneFormatı: GitNesneFormatı;
  /**
   * Detached checkout yapılmış, kanonik geçici çalışma dizini.
   *
   * SAHİPLİK: başarı durumunda bu dizinin yaşam döngüsü ÇAĞIRANA geçer —
   * `bağımlılığıGetir` kendisi silmez (A34'ün cache katmanı bunu kalıcı bir
   * konuma taşıyabilsin diye). Başarısızlıkta bu altyapı kendi oluşturduğu
   * HER ŞEYİ (bu dizin dahil) `finally`/catch içinde temizler; çağıran hiçbir
   * şey silmek zorunda kalmaz.
   */
  readonly çalışmaDizini: string;
  readonly detachedDoğrulandı: boolean;
}

export type GitGetirmeDönüşü =
  | { readonly başarı: true; readonly sonuç: GitGetirmeSonucu }
  | { readonly başarı: false; readonly hata: GitHatası };

export interface BağımlılıkGetirmeBağlamı {
  /** `ata.proje`'nin bulunduğu kanonik, mutlak dizin (yerel adresler buna göre çözülür). */
  readonly manifestDiziniYolu: string;
  /** Yalnızca kök projenin doğrudan bağımlılıkları için true (bkz. `./git-kaynak.ts`). */
  readonly yerelKaynaklarIzinli: boolean;
  /** Varsayılan: `node:os` `tmpdir()`. Çağıran, güvenli bir staging kökü sağlayabilir. */
  readonly stagingKökü?: string;
}

function seçenekEnjeksiyonuMu(parça: string): boolean {
  return parça.length === 0 || parça.startsWith("-");
}

function selectorRefBilgisi(seçici: Extract<BağımlılıkSeçicisi, { tür: "etiket" | "dal" }>): {
  ad: string;
  tamRef: string;
  namespace: "heads" | "tags";
} {
  const namespace = seçici.tür === "dal" ? "heads" : "tags";
  return { ad: seçici.değer, tamRef: `refs/${namespace}/${seçici.değer}`, namespace };
}

const SHA1_DESENİ = /^[0-9a-fA-F]{40}$/;
const SHA256_DESENİ = /^[0-9a-fA-F]{64}$/;

function commitIdGeçerliMi(id: string): boolean {
  return SHA1_DESENİ.test(id) || SHA256_DESENİ.test(id);
}

interface Staging {
  readonly confKökü: string;
  readonly boşHooksYolu: string;
  readonly boşGitConfigYolu: string;
  readonly repoYolu: string;
}

async function stagingHazırla(stagingKökü: string | undefined): Promise<Staging> {
  const taban = stagingKökü ?? tmpdir();
  let confKökü: string;
  let repoYolu: string;
  try {
    confKökü = await mkdtemp(join(taban, "ata-git-conf-"));
    repoYolu = await mkdtemp(join(taban, "ata-git-repo-"));
  } catch (hata) {
    throw gitHatasıOluştur(
      "ATA7022",
      `Güvenli geçici çalışma alanı hazırlanamadı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  const boşHooksYolu = resolve(confKökü, "hooks");
  const boşGitConfigYolu = resolve(confKökü, "boş.gitconfig");
  try {
    await mkdir(boşHooksYolu);
    await writeFile(boşGitConfigYolu, "", { encoding: "utf8", flag: "wx" });
  } catch (hata) {
    await rm(confKökü, { recursive: true, force: true }).catch(() => {});
    await rm(repoYolu, { recursive: true, force: true }).catch(() => {});
    throw gitHatasıOluştur(
      "ATA7022",
      `Güvenli geçici çalışma alanı hazırlanamadı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  return { confKökü, boşHooksYolu, boşGitConfigYolu, repoYolu };
}

function kaynakArgümanı(kaynak: GitKaynağı): string {
  return kaynak.tür === "yerel" ? kaynak.kanonikYol : kaynak.adres;
}

/**
 * `insteadOf` yönlendirmesiyle bile Git'in yalnızca beklenen protokolü
 * kullanmasını zorlar (bkz. Aşama 33 §5): `protocol.allow=never` her şeyi
 * kapatır, yalnızca gerçek kaynağın protokolü açıkça `always` yapılır. Yerel
 * kaynaklar için SSH/HTTPS tamamen kapalı kalır; uzak kaynaklar için `file`
 * ve bilinmeyen remote helper'lar (`ext::` dahil) kapalı kalır.
 */
function protokolSeçenekleri(kaynak: GitKaynağı): string[] {
  const izinliProtokol = kaynak.tür === "yerel" ? "file" : kaynak.tür;
  return ["-c", "protocol.allow=never", "-c", `protocol.${izinliProtokol}.allow=always`];
}

async function refFormatınıDoğrula(ad: string, namespace: "heads" | "tags"): Promise<void> {
  if (seçenekEnjeksiyonuMu(ad))
    throw gitHatasıOluştur(
      "ATA7015",
      `Geçersiz ${namespace === "heads" ? "dal" : "etiket"} adı: '${ad}'.`,
    );
  const tamRef = `refs/${namespace}/${ad}`;
  const sonuç = await gitÇalıştır(["check-ref-format", tamRef], {
    cwd: tmpdir(),
    zamanAşımıMs: 10_000,
  });
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur(
      "ATA7015",
      `Geçersiz ${namespace === "heads" ? "dal" : "etiket"} adı: '${ad}'.`,
    );
}

/**
 * `git ls-remote` ile bir dal/etiket'i tam commit object ID'sine çözer.
 * Annotated tag'lerde peeled (`^{}`) satırı varsa o kullanılır — kilitlenen
 * sonuç her zaman işaret edilen COMMIT'tir, tag object'in kendisi değil.
 */
async function refÇöz(
  kaynak: string,
  tamRef: string,
  seçenekler: readonly string[],
): Promise<string> {
  let sonuç;
  try {
    // Annotated tag'lerin peeled (`^{}`) satırı yalnızca o tam ad da bir
    // pattern olarak AYRICA verilirse döner; `ls-remote <repo> <tamRef>` tek
    // başına peeled satırı GETİRMEZ (gerçek Git davranışı, doğrulandı).
    sonuç = await gitÇalıştır(
      [...seçenekler, "ls-remote", "--exit-code", "--", kaynak, tamRef, `${tamRef}^{}`],
      { cwd: tmpdir(), zamanAşımıMs: 60_000 },
    );
  } catch (hata) {
    throw gitHatasıOluştur(
      "ATA7018",
      `Git kaynağı sorgulanırken zaman aşımı/çıktı sınırı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  if (sonuç.kod === 2) {
    throw gitHatasıOluştur(
      "ATA7015",
      `Belirtilen ref bulunamadı: '${tamRef}'. Dal/etiket adını ve repository'yi kontrol edin.`,
    );
  }
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur(
      "ATA7016",
      `Kaynak repository sorgulanamadı (erişilemiyor olabilir): ${gitÇıktısınıTemizle(sonuç.stderr)}`,
    );
  let doğrudan: string | null = null;
  let peeled: string | null = null;
  for (const satır of sonuç.stdout.split("\n")) {
    const [id, ref] = satır.split("\t");
    if (!id || !ref) continue;
    if (ref === tamRef) doğrudan = id;
    else if (ref === `${tamRef}^{}`) peeled = id;
  }
  const seçilen = peeled ?? doğrudan;
  if (!seçilen) throw gitHatasıOluştur("ATA7015", `Belirtilen ref bulunamadı: '${tamRef}'.`);
  return seçilen.toLowerCase();
}

async function klonla(
  kaynak: string,
  staging: Staging,
  seçenekler: readonly string[],
): Promise<void> {
  let sonuç;
  try {
    sonuç = await gitÇalıştır(
      [
        ...seçenekler,
        "clone",
        "--quiet",
        "--no-checkout",
        "--no-recurse-submodules",
        "--no-hardlinks",
        `--template=${staging.confKökü}`,
        "--",
        kaynak,
        staging.repoYolu,
      ],
      { cwd: tmpdir(), zamanAşımıMs: 180_000, enBüyükÇıktıBayt: 32 * 1024 * 1024 },
    );
  } catch (hata) {
    throw gitHatasıOluştur(
      "ATA7018",
      `Clone zaman aşımı/çıktı sınırı aşıldı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur("ATA7017", `Git clone başarısız: ${gitÇıktısınıTemizle(sonuç.stderr)}`);
}

async function nesneFormatınıTespitEt(repoYolu: string): Promise<GitNesneFormatı> {
  const sonuç = await gitÇalıştır(["config", "--local", "--get", "extensions.objectformat"], {
    cwd: repoYolu,
    zamanAşımıMs: 10_000,
  });
  // Anahtar tanımlı değilse `git config --get` sıfırdan farklı çıkış verir;
  // bu durum SHA-1'in varsayılan (ve bugün yaygın) format olduğu anlamına
  // gelir — bilinmeyen/beklenmeyen bir değeri SESSİZCE sha1 saymayız.
  if (sonuç.kod !== 0) return "sha1";
  const değer = sonuç.stdout.trim().toLowerCase();
  if (değer === "" || değer === "sha1") return "sha1";
  if (değer === "sha256") return "sha256";
  throw gitHatasıOluştur(
    "ATA7021",
    `Desteklenmeyen veya bilinmeyen Git object formatı: '${değer}'.`,
  );
}

async function commitVarlığınıSağla(
  repoYolu: string,
  commit: string,
  kaynak: string,
  seçenekler: readonly string[],
): Promise<void> {
  const varMı = await gitÇalıştır(["cat-file", "-e", commit], {
    cwd: repoYolu,
    zamanAşımıMs: 10_000,
  });
  if (varMı.kod === 0) return;
  // Clone sırasında reachable değildi (ör. dangling/raw commit selector);
  // tam object ID ile açıkça fetch dene. Sunucu izin vermiyorsa (bazı sunucular
  // keyfi SHA fetch'ine izin vermez) net bir hata ver — başka commit'e ASLA düşülmez.
  let sonuç;
  try {
    sonuç = await gitÇalıştır(
      [...seçenekler, "fetch", "--quiet", "--no-recurse-submodules", "--", kaynak, commit],
      { cwd: repoYolu, zamanAşımıMs: 120_000, enBüyükÇıktıBayt: 32 * 1024 * 1024 },
    );
  } catch (hata) {
    throw gitHatasıOluştur(
      "ATA7018",
      `Commit getirilirken zaman aşımı/çıktı sınırı aşıldı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur(
      "ATA7019",
      `İstenen commit repository'de bulunamadı: '${commit}'. ${gitÇıktısınıTemizle(sonuç.stderr)}`,
    );
  const tekrarVarMı = await gitÇalıştır(["cat-file", "-e", commit], {
    cwd: repoYolu,
    zamanAşımıMs: 10_000,
  });
  if (tekrarVarMı.kod !== 0)
    throw gitHatasıOluştur("ATA7019", `İstenen commit repository'de bulunamadı: '${commit}'.`);
}

async function commitTipiniDoğrula(repoYolu: string, commit: string): Promise<void> {
  const sonuç = await gitÇalıştır(["cat-file", "-t", commit], {
    cwd: repoYolu,
    zamanAşımıMs: 10_000,
  });
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur("ATA7019", `İstenen commit repository'de bulunamadı: '${commit}'.`);
  const tip = sonuç.stdout.trim();
  if (tip !== "commit")
    throw gitHatasıOluştur(
      "ATA7019",
      `Belirtilen object bir commit değil (tip: '${tip}'): '${commit}'.`,
    );
}

async function detachedCheckoutYap(
  repoYolu: string,
  commit: string,
  staging: Staging,
): Promise<void> {
  const sonuç = await gitÇalıştır(
    [
      "-c",
      `core.hooksPath=${staging.boşHooksYolu}`,
      "-c",
      "protocol.allow=never",
      "checkout",
      "--quiet",
      "--detach",
      commit,
    ],
    {
      cwd: repoYolu,
      zamanAşımıMs: 120_000,
      enBüyükÇıktıBayt: 64 * 1024 * 1024,
      // Checkout ağ erişimi GEREKTİRMEZ; global/system Git config'i (ör.
      // kullanıcıda kurulu Git LFS'in global smudge filtresi) tamamen
      // devre dışı bırakarak hiçbir smudge/clean/hook komutunun kullanıcının
      // genel ayarlarından sessizce devreye girmesini engelliyoruz. Yalnızca
      // bizim boş şablonumuzdan gelen bu reponun KENDİ `.git/config`'i (hiç
      // filtre tanımlamaz) ve yukarıdaki `-c` geçersiz kılmaları etkilidir.
      ekOrtam: {
        GIT_CONFIG_GLOBAL: staging.boşGitConfigYolu,
        GIT_CONFIG_SYSTEM: staging.boşGitConfigYolu,
      },
    },
  );
  if (sonuç.kod !== 0)
    throw gitHatasıOluştur(
      "ATA7020",
      `Detached checkout başarısız: ${gitÇıktısınıTemizle(sonuç.stderr)}`,
    );
}

async function headDoğrula(repoYolu: string, beklenenCommit: string): Promise<void> {
  const sonuç = await gitÇalıştır(["rev-parse", "--verify", "HEAD"], {
    cwd: repoYolu,
    zamanAşımıMs: 10_000,
  });
  if (sonuç.kod !== 0 || sonuç.stdout.trim().toLowerCase() !== beklenenCommit)
    throw gitHatasıOluştur(
      "ATA7020",
      "HEAD, çözülen commit ile eşleşmiyor; checkout doğrulanamadı.",
    );
}

/**
 * Bir manifest bağımlılığını, seçicinin (etiket/dal/commit) çözüldüğü tam
 * commit'e, izole bir geçici dizine detached checkout ile getirir.
 *
 * Bu fonksiyon yalnızca TEK bir Git kaynağını getirir; lockfile/dependency
 * graph/cache ile hiçbir ilgisi yoktur (bkz. Aşama 34).
 */
export async function bağımlılığıGetir(
  bağımlılık: Bağımlılık,
  bağlam: BağımlılıkGetirmeBağlamı,
): Promise<GitGetirmeDönüşü> {
  let staging: Staging | undefined;
  try {
    await gitYetenekleriniDoğrula();

    // Seçici biçimi (commit hex uzunluğu / check-ref-format), kaynağı hiç
    // ÇÖZMEDEN önce doğrulanır: bu saf bir biçim kontrolüdür ve network/fs
    // erişimi gerektiren kaynak çözümlemesinden daha ucuzdur — geçersiz bir
    // seçici, var olmayan/erişilemeyen bir kaynakla karıştırılmamalı.
    let seçiciAdBilgisi: { ad: string; tamRef: string; namespace: "heads" | "tags" } | null = null;
    if (bağımlılık.seçici.tür === "commit") {
      if (!commitIdGeçerliMi(bağımlılık.seçici.değer))
        throw gitHatasıOluştur(
          "ATA7015",
          `Geçersiz commit object ID: '${bağımlılık.seçici.değer}'. Tam SHA-1 (40) veya SHA-256 (64) hex karakter gerekir; kısaltma veya revizyon ifadesi (HEAD~1, main^ vb.) kabul edilmez.`,
        );
    } else {
      seçiciAdBilgisi = selectorRefBilgisi(bağımlılık.seçici);
      await refFormatınıDoğrula(seçiciAdBilgisi.ad, seçiciAdBilgisi.namespace);
    }

    const kaynakBağlamı: GitKaynakBağlamı = {
      manifestDiziniYolu: bağlam.manifestDiziniYolu,
      yerelKaynaklarIzinli: bağlam.yerelKaynaklarIzinli,
    };
    const kaynak = await gitKaynağınıÇöz(bağımlılık.git, kaynakBağlamı);
    const kaynakStr = kaynakArgümanı(kaynak);
    const seçenekler = protokolSeçenekleri(kaynak);

    const hedefCommit =
      bağımlılık.seçici.tür === "commit"
        ? bağımlılık.seçici.değer.toLowerCase()
        : await refÇöz(kaynakStr, seçiciAdBilgisi!.tamRef, seçenekler);

    staging = await stagingHazırla(bağlam.stagingKökü);
    await klonla(kaynakStr, staging, seçenekler);
    const nesneFormatı = await nesneFormatınıTespitEt(staging.repoYolu);
    await commitVarlığınıSağla(staging.repoYolu, hedefCommit, kaynakStr, seçenekler);
    await commitTipiniDoğrula(staging.repoYolu, hedefCommit);
    await detachedCheckoutYap(staging.repoYolu, hedefCommit, staging);
    await headDoğrula(staging.repoYolu, hedefCommit);

    return {
      başarı: true,
      sonuç: {
        kaynakAdresi: bağımlılık.git,
        commit: hedefCommit,
        nesneFormatı,
        çalışmaDizini: staging.repoYolu,
        detachedDoğrulandı: true,
      },
    };
  } catch (hata) {
    // Staging'in İÇİNDE kalan her şey (template/hooks `finally`'de, repo
    // burada) yalnızca BİZİM oluşturduğumuz yollardır; başka bir işlemin
    // dosyaları asla silinmez.
    if (staging) await rm(staging.repoYolu, { recursive: true, force: true }).catch(() => {});
    if (gitHatasıMı(hata)) return { başarı: false, hata };
    return {
      başarı: false,
      hata: gitHatasıOluştur(
        "ATA7017",
        `Git bağımlılığı getirilemedi: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
      ),
    };
  } finally {
    if (staging) await rm(staging.confKökü, { recursive: true, force: true }).catch(() => {});
  }
}
