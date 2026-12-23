import { gitÇıktısınıTemizle } from "./git-tanı.ts";

/**
 * Git alt süreçlerine özgü, kaynak-konumu olmayan düşük seviyeli hata.
 * `./git-tanı.ts`'teki ATA7xxx koduna çevirme işi çağırana aittir (bu modül
 * Ata'nın tanı sistemine bağımlı değildir; yalnızca güvenli süreç yürütme).
 */
export class GitSüreçHatası extends Error {
  readonly tür: "zaman-aşımı-veya-çıktı-sınırı" | "süreç-başlatılamadı";
  constructor(tür: GitSüreçHatası["tür"], mesaj: string) {
    super(mesaj);
    this.tür = tür;
  }
}

export interface GitSüreçAyarları {
  readonly cwd: string;
  readonly zamanAşımıMs?: number;
  readonly enBüyükÇıktıBayt?: number;
  /** Yalnızca belirli, kontrollü ek değişkenler (ör. GIT_CONFIG_GLOBAL). */
  readonly ekOrtam?: Readonly<Record<string, string>>;
}

export interface GitSüreçSonucu {
  readonly kod: number;
  readonly stdout: string;
  readonly stderr: string;
}

// Clone/fetch ağ gecikmesine göre cömert, ama donan bir süreci sonsuza kadar
// beklemeyecek kadar sınırlı. Yerel repository işlemleri çok daha hızlı biter.
const VARSAYILAN_ZAMAN_AŞIMI_MS = 120_000;
// Normal Git ls-remote/clone/checkout çıktısı birkaç KB'tır; bu sınır makul
// bir repository için yeterli, ama bir sunucunun/hook'un sonsuz çıktı
// basmasına karşı süreci durdurur.
const VARSAYILAN_EN_BÜYÜK_ÇIKTI_BAYT = 16 * 1024 * 1024;

// Git alt sürecine giden ortamdan temizlenen, çağıranın (bizim) `cwd` ile
// kontrol ettiği repository bağlamını dışarıdan değiştirebilecek değişkenler.
// Bunlar olmadan Git işlemi her zaman açıkça verilen `cwd`'ye uygulanır.
const TEMİZLENECEK_DEĞİŞKENLER = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_CEILING_DIRECTORIES",
  "GIT_COMMON_DIR",
] as const;

/**
 * Git alt süreçleri için temel, güvenli ortam. `GIT_TERMINAL_PROMPT=0` ile
 * Git'in kendi (HTTPS credential) prompt'ları kapatılır. SSH tarafında ayrıca
 * bir şey yapılmaz: alt süreç `stdin: "ignore"` ile ve pty olmadan çalıştığı
 * için `ssh` bilinmeyen bir host key veya parola için prompt YAPAMAZ ve bu
 * durumda (doğru biçimde) başarısız olur — bilinmeyen host key örtük kabul
 * edilmez. Kullanıcının `SSH_AUTH_SOCK` (ssh-agent), `HOME`/`USERPROFILE`
 * (bilinen host kayıtları, SSH config, HTTPS credential helper zinciri) ve
 * diğer gerçek ortamı korunur; yalnızca dış Git repository bağlamı
 * değişkenleri temizlenir.
 */
export function güvenliGitOrtamı(
  ek: Readonly<Record<string, string>> = {},
): Record<string, string | undefined> {
  const ortam: Record<string, string | undefined> = { ...process.env };
  for (const değişken of TEMİZLENECEK_DEĞİŞKENLER) delete ortam[değişken];
  ortam.GIT_TERMINAL_PROMPT = "0";
  return { ...ortam, ...ek };
}

/**
 * `git <args>`'ı Bun 1.5 `Bun.spawn()` ile çalıştırır. Komut asla shell
 * üzerinden yürütülmez; her argüman ayrı bir argv öğesidir. `timeout` ve
 * `maxBuffer` Bun'ın yerleşik sınırlarıdır: aşılırsa süreç `SIGKILL` ile
 * sonlandırılır (durup bekleyen bir `ssh`/`git` süreci güvenle kesilsin diye
 * varsayılan `SIGTERM` yerine `SIGKILL` kullanılır).
 */
export async function gitÇalıştır(
  args: readonly string[],
  ayarlar: GitSüreçAyarları,
): Promise<GitSüreçSonucu> {
  const zamanAşımıMs = ayarlar.zamanAşımıMs ?? VARSAYILAN_ZAMAN_AŞIMI_MS;
  const enBüyükÇıktıBayt = ayarlar.enBüyükÇıktıBayt ?? VARSAYILAN_EN_BÜYÜK_ÇIKTI_BAYT;
  let süreç;
  try {
    süreç = Bun.spawn(["git", ...args], {
      cwd: ayarlar.cwd,
      env: güvenliGitOrtamı(ayarlar.ekOrtam),
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      timeout: zamanAşımıMs,
      maxBuffer: enBüyükÇıktıBayt,
      killSignal: "SIGKILL",
    });
  } catch (hata) {
    throw new GitSüreçHatası(
      "süreç-başlatılamadı",
      `Git çalıştırılamadı: ${hata instanceof Error ? gitÇıktısınıTemizle(hata.message) : String(hata)}`,
    );
  }
  const [stdout, stderr] = await Promise.all([
    new Response(süreç.stdout).text(),
    new Response(süreç.stderr).text(),
  ]);
  await süreç.exited;
  if (süreç.exitCode === null) {
    throw new GitSüreçHatası(
      "zaman-aşımı-veya-çıktı-sınırı",
      `Git işlemi zaman aşımı (${zamanAşımıMs}ms) veya çıktı sınırı (${enBüyükÇıktıBayt} bayt) nedeniyle durduruldu: git ${args[0] ?? ""}`,
    );
  }
  return { kod: süreç.exitCode, stdout, stderr };
}
