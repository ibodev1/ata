import { gitÇalıştır } from "./git-süreç.ts";
import { gitHatasıOluştur, gitÇıktısınıTemizle } from "./git-tanı.ts";
import type { GitAltyapıHatası } from "./git-tanı.ts";

export interface GitYetenekleri {
  readonly çalıştırılabilirYol: string;
  /** Ham sürüm metni, ör. "2.56.1.windows.2" (platform eki dahil). */
  readonly ham: string;
  readonly majör: number;
  readonly minör: number;
  readonly yama: number;
}

// `GIT_CONFIG_GLOBAL`/`GIT_CONFIG_SYSTEM` ortam değişkenleri Git 2.32.0'da
// eklendi (2021); bunlar yalnızca detached checkout sırasında kullanıcının
// global/system Git ayarlarındaki (ör. Git LFS veya başka bir smudge/clean)
// filtre tanımlarını güvenle devre dışı bırakmak için gerekli — bkz.
// `./git-getirici.ts`. Daha yüksek bir minimum sürüm zorlamıyoruz: bu
// altyapının kullandığı diğer her şey (`ls-remote`, `rev-parse`,
// `check-ref-format`, `clone --no-checkout --template`, `config --local`)
// çok daha eski Git sürümlerinde de çalışır.
export const EN_DÜŞÜK_MAJÖR = 2;
export const EN_DÜŞÜK_MİNÖR = 32;

// "2.56.1", "2.56.1.windows.2", "2.39.3 (Apple Git-146)" gibi biçimleri kapsar.
const SÜRÜM_DESENİ = /(\d+)\.(\d+)(?:\.(\d+))?/;

export function gitSürümünüAyrıştır(
  ham: string,
): { majör: number; minör: number; yama: number } | null {
  const eşleşme = SÜRÜM_DESENİ.exec(ham);
  if (!eşleşme) return null;
  return {
    majör: Number(eşleşme[1]),
    minör: Number(eşleşme[2]),
    yama: eşleşme[3] === undefined ? 0 : Number(eşleşme[3]),
  };
}

function yeterliMi(s: { majör: number; minör: number }): boolean {
  if (s.majör !== EN_DÜŞÜK_MAJÖR) return s.majör > EN_DÜŞÜK_MAJÖR;
  return s.minör >= EN_DÜŞÜK_MİNÖR;
}

let önbellek: GitYetenekleri | GitAltyapıHatası | null = null;

/**
 * Sistem `git` executable'ının var olduğunu ve bu altyapının gerektirdiği
 * minimum sürümü karşıladığını doğrular. Sonuç süreç başına önbelleğe alınır
 * (aynı çalıştırmada tekrar tekrar `git --version` çağırmamak için).
 *
 * Git'in bulunmaması veya desteklenmemesi yalnızca Git bağımlılığı
 * KULLANILDIĞINDA bir hatadır — bu fonksiyon yalnızca `bağımlılığıGetir()`
 * tarafından çağrılır; Git bağımlılığı olmayan `.ata` programları/projeleri
 * hiçbir zaman buraya uğramaz.
 */
export async function gitYetenekleriniDoğrula(): Promise<GitYetenekleri> {
  if (önbellek) {
    if (önbellek instanceof Error) throw önbellek;
    return önbellek;
  }
  const yol = Bun.which("git");
  if (!yol) {
    const hata = gitHatasıOluştur(
      "ATA7012",
      "Sistem Git executable'ı bulunamadı. Git bağımlılıkları için Git'in kurulu ve PATH üzerinde olması gerekir.",
    );
    önbellek = hata;
    throw hata;
  }
  let sonuç;
  try {
    sonuç = await gitÇalıştır(["--version"], { cwd: process.cwd(), zamanAşımıMs: 10_000 });
  } catch (hata) {
    const h = gitHatasıOluştur(
      "ATA7012",
      `Git sürümü sorgulanamadı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
    önbellek = h;
    throw h;
  }
  if (sonuç.kod !== 0) {
    const h = gitHatasıOluştur(
      "ATA7012",
      `Git sürümü sorgulanamadı (çıkış ${sonuç.kod}): ${gitÇıktısınıTemizle(sonuç.stderr)}`,
    );
    önbellek = h;
    throw h;
  }
  const ham = sonuç.stdout.trim();
  const sürüm = gitSürümünüAyrıştır(ham);
  if (!sürüm) {
    const h = gitHatasıOluştur(
      "ATA7013",
      `Git sürümü ayrıştırılamadı: '${gitÇıktısınıTemizle(ham)}'.`,
    );
    önbellek = h;
    throw h;
  }
  if (!yeterliMi(sürüm)) {
    const h = gitHatasıOluştur(
      "ATA7013",
      `Git sürümü çok eski: '${ham}'. En düşük desteklenen sürüm ${EN_DÜŞÜK_MAJÖR}.${EN_DÜŞÜK_MİNÖR}.0.`,
    );
    önbellek = h;
    throw h;
  }
  const yetenekler: GitYetenekleri = {
    çalıştırılabilirYol: yol,
    ham,
    majör: sürüm.majör,
    minör: sürüm.minör,
    yama: sürüm.yama,
  };
  önbellek = yetenekler;
  return yetenekler;
}

/** Yalnızca testler için: `gitYetenekleriniDoğrula`'nın önbelleğini sıfırlar. */
export function _önbelleğiSıfırla(): void {
  önbellek = null;
}
