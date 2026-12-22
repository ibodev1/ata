import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { version } from "../package.json";

const cli = fileURLToPath(new URL("../kaynak-kodu/cli/cli.ts", import.meta.url));

function çalıştır(cwd: string, ...argümanlar: string[]) {
  const sonuç = Bun.spawnSync([process.execPath, "run", cli, ...argümanlar], { cwd });
  return {
    kod: sonuç.exitCode,
    çıktı: sonuç.stdout.toString(),
    hata: sonuç.stderr.toString(),
  };
}

async function geçiciDizin(): Promise<string> {
  return await mkdtemp(join(tmpdir(), "ata-cli-başlat-"));
}

test("CLI 'başlat' komutunu doğru yönlendirir; proje gerçek parser/interpreter ile çalışır", async () => {
  const dizin = await geçiciDizin();
  try {
    const sonuç = çalıştır(dizin, "başlat");
    expect(sonuç.kod).toBe(0);
    expect(sonuç.hata).toBe("");
    expect(sonuç.çıktı).toContain("Ata projesi oluşturuldu.");
    expect(sonuç.çıktı).toContain("Kaynak: kaynak/");
    expect(sonuç.çıktı).toContain("Giriş: kaynak/ana.ata");
    expect(sonuç.çıktı).toContain("ata denetle kaynak/ana.ata");
    expect(sonuç.çıktı).toContain("ata çalıştır kaynak/ana.ata");

    const denetim = çalıştır(dizin, "denetle", "kaynak/ana.ata");
    expect(denetim).toEqual({ kod: 0, çıktı: "Denetim başarılı.\n", hata: "" });
    const çalıştırma = çalıştır(dizin, "çalıştır", "kaynak/ana.ata");
    expect(çalıştırma).toEqual({ kod: 0, çıktı: "Merhaba, Ata!\n", hata: "" });
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("CLI 'başlat' path argümanını reddeder", async () => {
  const dizin = await geçiciDizin();
  try {
    const sonuç = çalıştır(dizin, "başlat", "./hesaplayici");
    expect(sonuç.kod).toBe(1);
    expect(sonuç.çıktı).toBe("");
    expect(sonuç.hata).toContain("ek argüman kabul etmez");
    expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("CLI 'başlat' fazladan herhangi bir argümanı reddeder", async () => {
  const dizin = await geçiciDizin();
  try {
    const sonuç = çalıştır(dizin, "başlat", "fazladan");
    expect(sonuç.kod).toBe(1);
    expect(sonuç.hata).toContain("ek argüman kabul etmez");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("CLI 'başlat' zaten var olan projede açık ATA7010 tanısıyla durur; stack trace sızdırmaz", async () => {
  const dizin = await geçiciDizin();
  try {
    expect(çalıştır(dizin, "başlat").kod).toBe(0);
    const ikinci = çalıştır(dizin, "başlat");
    expect(ikinci.kod).toBe(1);
    expect(ikinci.çıktı).toBe("");
    expect(ikinci.hata).toContain("ATA7010 (hata):");
    expect(ikinci.hata).not.toMatch(/Error:|\bat .+\(.*:\d+:\d+\)/);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("CLI yardımı ve argümansız kullanım 'başlat' komutunu içerir", () => {
  const dizin = process.cwd();
  for (const argümanlar of [["yardım"], []]) {
    const sonuç = çalıştır(dizin, ...argümanlar);
    expect(sonuç.kod).toBe(0);
    expect(sonuç.çıktı).toContain("başlat");
    expect(sonuç.çıktı).toContain("çalıştır <dosya>");
    expect(sonuç.çıktı).toContain("denetle <dosya>");
  }
});

test("CLI sürümü hâlâ doğru gösterir (başlat eklenmesi mevcut davranışı bozmaz)", () => {
  const sonuç = çalıştır(process.cwd(), "sürüm");
  expect(sonuç).toEqual({ kod: 0, çıktı: `Ata Dil ${version}\n`, hata: "" });
});

test("mevcut 'çalıştır'/'denetle' komutlarının davranışı değişmez", () => {
  const örnek = fileURLToPath(new URL("../örnekler/merhaba.ata", import.meta.url));
  const sonuç = çalıştır(process.cwd(), "çalıştır", örnek);
  expect(sonuç.kod).toBe(0);
  expect(sonuç.çıktı).toBe("Merhaba İbrahim!\nAta Dil çalışıyor.\n");
});

test("Türkçe/boşluklu dizin adından proje adı doğru türetilir ve denetlenebilir", async () => {
  const kök = await geçiciDizin();
  const alt = join(kök, "ölçüm aracı Çç 🌍");
  try {
    await mkdir(alt);
    const sonuç = çalıştır(alt, "başlat");
    expect(sonuç.kod).toBe(0);
    expect(sonuç.çıktı).toContain(`Proje: ${"ölçüm aracı Çç 🌍".normalize("NFC")}`);
    expect(çalıştır(alt, "denetle", "kaynak/ana.ata").kod).toBe(0);
  } finally {
    await rm(kök, { recursive: true, force: true });
  }
});
