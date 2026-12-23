import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { gitÇalıştır } from "./git-süreç.ts";
import { gitHatasıOluştur, gitAdresiniMaskele } from "./git-tanı.ts";

export type GitKaynağı =
  | { readonly tür: "https"; readonly adres: string }
  | { readonly tür: "ssh"; readonly adres: string }
  | {
      readonly tür: "yerel";
      readonly ham: string;
      readonly kanonikYol: string;
      readonly bareMi: boolean;
    };

export interface GitKaynakBağlamı {
  /** Manifestin bulunduğu (kaynak dizini DEĞİL, `ata.proje`'nin kendisinin
   *  bulunduğu) kanonik, mutlak dizin. Göreli yerel adresler buna göre çözülür. */
  readonly manifestDiziniYolu: string;
  /** Yalnızca kök projenin DOĞRUDAN bağımlılıkları için true olmalı; gelecekte
   *  transitif (bağımlılığın kendi) manifestlerinden host filesystem'e erişim
   *  verilmemeli (bkz. Aşama 33 §5). */
  readonly yerelKaynaklarIzinli: boolean;
}

// eslint-disable-next-line no-control-regex -- Kontrol karakteri/NUL reddi; aranan kendisi budur.
const KONTROL_KARAKTER_DESENİ = /[\u0000-\u001f\u007f]/;
// `kullanıcı@host:yol` (scp benzeri) sözdizimi: host bir '/' içermemeli (aksi
// hâlde `ssh://` ile karışır), yol `//` ile başlamamalı (o zaman `ssh://` biçimidir).
const SCP_BENZERİ_DESENİ = /^([A-Za-z0-9_][A-Za-z0-9_.-]*)@([A-Za-z0-9_.-]+):(?!\/\/)(.+)$/;

function seçenekEnjeksiyonuMu(parça: string): boolean {
  // Git'e argv ile geçse bile, '-' ile başlayan bir pozisyonel argüman Git
  // tarafından bir seçenek olarak yorumlanabilir (ör. "--upload-pack=...").
  return parça.length === 0 || parça.startsWith("-");
}

async function yerelRepositoryDoğrula(ham: string, aday: string): Promise<GitKaynağı> {
  let kanonikYol: string;
  try {
    kanonikYol = await realpath(aday);
  } catch {
    throw gitHatasıOluştur("ATA7016", `Yerel Git kaynağı bulunamadı: '${ham}' ('${aday}').`);
  }
  const bilgi = await lstat(kanonikYol).catch(() => null);
  if (!bilgi || !bilgi.isDirectory() || bilgi.isSymbolicLink())
    throw gitHatasıOluştur(
      "ATA7016",
      `Yerel Git kaynağı gerçek bir dizin olmalı (sembolik bağlantı/junction olamaz): '${ham}'.`,
    );
  // `git rev-parse` üst dizinlere doğru arama yapar (normal Git davranışı);
  // bunu kasıtlı olarak ENGELLEMEK için sonucu `aday`'ın kendisiyle
  // karşılaştırıyoruz — repository İÇİNDEKİ rastgele bir alt dizin, kendi
  // dışındaki bir .git'i bularak yanlışlıkla repository kökü sayılmamalı.
  const sonuç = await gitÇalıştır(["rev-parse", "--is-bare-repository", "--absolute-git-dir"], {
    cwd: kanonikYol,
    zamanAşımıMs: 15_000,
  }).catch(() => null);
  if (!sonuç || sonuç.kod !== 0)
    throw gitHatasıOluştur("ATA7016", `Yerel yol bir Git repository'si değil: '${ham}'.`);
  const [bareSatırı, gitDiziniSatırı] = sonuç.stdout.trim().split("\n");
  const bareMi = bareSatırı === "true";
  let beklenenGitDizini: string;
  try {
    beklenenGitDizini = bareMi ? kanonikYol : await realpath(resolve(kanonikYol, ".git"));
  } catch {
    // `kanonikYol/.git` yok: `kanonikYol` bir repository İÇİNDEKİ (ama
    // KÖKÜ OLMAYAN) bir alt dizin olduğunda tam olarak bu durum oluşur —
    // `rev-parse` üst dizindeki gerçek .git'i bulmuş olsa bile (confirmed:
    // `sonuç.kod === 0` yukarıda), bu KENDİ `.git/`'i olmayan bir alt dizin.
    throw gitHatasıOluştur(
      "ATA7016",
      `Verilen yol bir Git repository'sinin KÖKÜ değil (üst dizinde bulunan bir repository'ye ait olabilir): '${ham}'.`,
    );
  }
  const bulunanGitDizini = gitDiziniSatırı
    ? await realpath(gitDiziniSatırı).catch(() => null)
    : null;
  if (!bulunanGitDizini || bulunanGitDizini !== beklenenGitDizini)
    throw gitHatasıOluştur(
      "ATA7016",
      `Verilen yol bir Git repository'sinin KÖKÜ değil (üst dizinde bulunan bir repository'ye ait olabilir): '${ham}'.`,
    );
  return { tür: "yerel", ham, kanonikYol, bareMi };
}

/**
 * Manifestteki ham `git` adresini DEĞİŞTİRMEDEN doğrular. Yalnızca `https://`,
 * `ssh://` ve `kullanıcı@host:yol` (scp benzeri SSH) uzak adresleriyle —
 * bağlam izin veriyorsa — manifest dizinine göreli yerel repository yollarını
 * kabul eder. Hiçbir normalizasyon yapılmaz: `.git` sonu eklenmez/silinmez,
 * büyük/küçük harf değiştirilmez; döndürülen `adres`/`ham` manifestteki
 * metnin birebir aynısıdır (farklı yazımlar farklı kaynak kabul edilir).
 *
 * Yerel adaylar için gerçek dosya sistemi doğrulaması (repository kökü mü,
 * bare mi) gerektiğinden async'dir.
 */
export async function gitKaynağınıÇöz(ham: string, bağlam: GitKaynakBağlamı): Promise<GitKaynağı> {
  if (ham.length === 0) throw gitHatasıOluştur("ATA7014", "Git kaynak adresi boş olamaz.");
  if (KONTROL_KARAKTER_DESENİ.test(ham))
    throw gitHatasıOluştur(
      "ATA7014",
      "Git kaynak adresinde kontrol karakteri veya NUL kullanılamaz.",
    );

  const şemaEşleşmesi = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(ham);
  if (şemaEşleşmesi) {
    const şema = şemaEşleşmesi[1]!.toLowerCase();
    if (şema !== "https" && şema !== "ssh")
      throw gitHatasıOluştur(
        "ATA7014",
        `Desteklenmeyen Git protokolü: '${şema}://'. Yalnızca 'https://' ve 'ssh://' desteklenir.`,
      );
    let url: URL;
    try {
      url = new URL(ham);
    } catch {
      throw gitHatasıOluştur(
        "ATA7014",
        `Geçersiz '${şema}://' adresi: '${gitAdresiniMaskele(ham)}'.`,
      );
    }
    if (şema === "https" && (url.username || url.password))
      throw gitHatasıOluştur(
        "ATA7014",
        `Git kaynak adresi credential (kullanıcı adı/parola) içeremez: '${gitAdresiniMaskele(ham)}'.`,
      );
    if (şema === "ssh" && url.password)
      // `ssh://kullanıcı@host/...` biçiminde kullanıcı adı (ör. "git") SSH
      // protokolünün KENDİSİ için gereklidir (parola değil, kimlik doğrulama
      // anahtar/agent ile yapılır) — yalnızca bir PAROLA bileşeni reddedilir.
      throw gitHatasıOluştur(
        "ATA7014",
        `Git kaynak adresi credential (parola) içeremez: '${gitAdresiniMaskele(ham)}'.`,
      );
    if (!url.hostname)
      throw gitHatasıOluştur("ATA7014", `Geçersiz '${şema}://' adresi: host eksik.`);
    if (seçenekEnjeksiyonuMu(ham))
      throw gitHatasıOluştur("ATA7014", "Git kaynak adresi '-' ile başlayamaz.");
    return { tür: şema, adres: ham };
  }

  const scpEşleşmesi = SCP_BENZERİ_DESENİ.exec(ham);
  if (scpEşleşmesi) {
    if (seçenekEnjeksiyonuMu(ham))
      throw gitHatasıOluştur("ATA7014", "Git kaynak adresi '-' ile başlayamaz.");
    return { tür: "ssh", adres: ham };
  }

  // Ne https://, ne ssh://, ne de scp-benzeri: yalnızca kalan olasılık göreli
  // yerel bir yoldur. Desteklenmeyen diğer şemalar (git://, file://, ext::,
  // bilinmeyen remote helper'lar) buraya asla düşmemeli; açıkça reddedilir.
  if (/^[A-Za-z][A-Za-z0-9+.-]*::/.test(ham))
    throw gitHatasıOluştur(
      "ATA7014",
      `Desteklenmeyen Git remote helper adresi: '${gitAdresiniMaskele(ham)}'.`,
    );
  if (!bağlam.yerelKaynaklarIzinli)
    throw gitHatasıOluştur(
      "ATA7014",
      `Yerel dosya sistemi yolu bu bağlamda bir Git kaynağı olarak kullanılamaz: '${ham}'. Yalnızca kök projenin doğrudan bağımlılıkları yerel yol kullanabilir.`,
    );
  if (isAbsolute(ham) || /^[A-Za-z]:/.test(ham))
    throw gitHatasıOluştur(
      "ATA7014",
      `Yerel Git kaynağı mutlak makine yolu olamaz: '${ham}'. Manifest dizinine göreli bir yol kullanın.`,
    );
  if (ham.includes("\\"))
    throw gitHatasıOluştur(
      "ATA7014",
      `Yerel Git kaynağında yalnız '/' ayırıcı kullanılabilir: '${ham}'.`,
    );
  if (ham.includes(":"))
    throw gitHatasıOluştur("ATA7014", `Yerel Git kaynağı bir URL/scheme içeremez: '${ham}'.`);
  if (seçenekEnjeksiyonuMu(ham))
    throw gitHatasıOluştur("ATA7014", "Git kaynak adresi '-' ile başlayamaz.");
  const kanonikAday = resolve(bağlam.manifestDiziniYolu, ham);
  return yerelRepositoryDoğrula(ham, kanonikAday);
}
