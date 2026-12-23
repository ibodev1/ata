import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Git testlerinin tamamı bu bayrağa göre `test.skipIf` ile korunur; CI'da
 *  Git her zaman bulunmalıdır — bkz. `git mevcut olmalı` testi. */
export const gitMevcut = Bun.which("git") !== null;

export function git(args: readonly string[], cwd: string): string {
  const sonuç = Bun.spawnSync(["git", ...args], { cwd });
  if (sonuç.exitCode !== 0)
    throw new Error(`git ${args.join(" ")} başarısız (${cwd}): ${sonuç.stderr.toString()}`);
  return sonuç.stdout.toString();
}

export async function geçiciDizin(önek = "ata-git-test-"): Promise<string> {
  return await mkdtemp(join(tmpdir(), önek));
}

export async function depoOluştur(yol: string, dal = "main"): Promise<void> {
  await mkdir(yol, { recursive: true });
  git(["init", "--quiet", `--initial-branch=${dal}`], yol);
  git(["config", "user.email", "ata-test@example.com"], yol);
  git(["config", "user.name", "Ata Test"], yol);
}

export async function commitEkle(
  yol: string,
  dosyaAdı: string,
  içerik: string,
  mesaj: string,
): Promise<string> {
  await writeFile(join(yol, dosyaAdı), içerik);
  git(["add", "--", dosyaAdı], yol);
  git(["commit", "--quiet", "-m", mesaj], yol);
  return git(["rev-parse", "HEAD"], yol).trim();
}
