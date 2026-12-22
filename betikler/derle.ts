import { chmod, lstat, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

export const projeKökü = resolve(import.meta.dir, "..");
export const girişNoktası = resolve(projeKökü, "kaynak-kodu/cli/cli.ts");

// Bun 1.5 AOT derlemesi yalnızca çalıştığı makinenin platformu için üretim yapabilir
// (çapraz derleme desteklenmez). Her hedef, yalnızca kendi native runner'ında derlenir.
export const hedefler = [
  {
    ad: "windows-x64",
    platform: "win32",
    mimari: "x64",
    hedef: "bun-windows-x64",
    dosya: "ata.exe",
    asset: "ata-windows-x64.exe",
  },
  {
    ad: "linux-x64",
    platform: "linux",
    mimari: "x64",
    hedef: "bun-linux-x64",
    dosya: "ata",
    asset: "ata-linux-x64",
  },
  {
    ad: "darwin-x64",
    platform: "darwin",
    mimari: "x64",
    hedef: "bun-darwin-x64",
    dosya: "ata",
    asset: "ata-darwin-x64",
  },
  {
    ad: "darwin-arm64",
    platform: "darwin",
    mimari: "arm64",
    hedef: "bun-darwin-arm64",
    dosya: "ata",
    asset: "ata-darwin-arm64",
  },
] as const;

/**
 * Bu çalıştırıcının yerel hedefini belirler. `--target <ad>` yalnızca bir doğrulamadır:
 * AOT çapraz derleme yapamadığından, verilen hedefin yerel platformla eşleştiğini teyit eder;
 * farklı bir platform için derleme BAŞLATMAZ.
 */
export function derlemeHedefi(
  args: readonly string[],
  platform: string = process.platform,
  mimari: string = process.arch,
) {
  const argümanlar = args[0] === "--" ? args.slice(1) : args;
  const açık = argümanlar.length !== 0;
  if (açık && (argümanlar.length !== 2 || argümanlar[0] !== "--target"))
    throw new Error("Kullanım: bun run build [-- --target hedef]");
  const yerel = hedefler.find((aday) => aday.platform === platform && aday.mimari === mimari);
  if (!yerel)
    throw new Error(
      `Desteklenmeyen yerel platform: ${platform}/${mimari}. Bun AOT çapraz derleme yapamaz; ` +
        "derleme yalnızca çalıştığı makinenin platformu için üretilebilir.",
    );
  if (açık && argümanlar[1] !== yerel.ad)
    throw new Error(
      `Beklenen hedef '${argümanlar[1]}' bu çalıştırıcının yerel platformuyla ('${yerel.ad}') ` +
        "eşleşmiyor; yanlış runner/hedef eşleşmesi.",
    );
  return yerel;
}

async function dizinHazırla(yol: string) {
  await mkdir(yol, { recursive: true });
  const bilgi = await lstat(yol);
  if (bilgi.isSymbolicLink() || !bilgi.isDirectory())
    throw new Error(`Çıktı dizini gerçek bir dizin olmalı: ${yol}`);
}

async function hedefDosyasınıDenetle(yol: string): Promise<void> {
  const bilgi = await lstat(yol).catch((hata: unknown) => {
    if (hata instanceof Error && "code" in hata && hata.code === "ENOENT") return undefined;
    throw hata;
  });
  if (bilgi && (!bilgi.isFile() || bilgi.isSymbolicLink()))
    throw new Error(`Çıktı normal dosya olmalı (sembolik bağlantı/özel dosya reddedilir): ${yol}`);
}

/**
 * CLI'yi Bun 1.5 `Bun.build()` AOT API'siyle derler. Derleme önce aynı dosya sisteminde bir
 * staging dizinine yazılır; yalnızca çıktı doğrulandıktan sonra atomik `rename` ile hedefe
 * taşınır. Böylece başarısız bir derleme önceki başarılı binary'yi asla bozmaz, ve `.map` ile
 * geçici dosyalar staging dizininin silinmesiyle her koşulda temizlenir.
 */
export async function derle(args: readonly string[], yayın = false): Promise<string> {
  const hedef = derlemeHedefi(args);
  const dağıtım = resolve(projeKökü, "dağıtım");
  const çıktı = resolve(dağıtım, yayın ? `yayın/${hedef.asset}` : hedef.dosya);
  await dizinHazırla(dağıtım);
  if (dirname(çıktı) !== dağıtım) await dizinHazırla(dirname(çıktı));
  await hedefDosyasınıDenetle(çıktı);
  const staging = await mkdtemp(resolve(dağıtım, ".derleme-"));
  try {
    const stagingÇıktı = join(staging, hedef.dosya);
    const sonuç = await Bun.build({
      entrypoints: [girişNoktası],
      env: "disable",
      development: false,
      check: true,
      throw: false,
      compile: {
        target: hedef.hedef,
        outfile: stagingÇıktı,
        aot: true,
        obfuscate: true,
        functionSource: false,
        trim: true,
        disallowCodeGenerationFromStrings: "strict",
        // Ata'nın runtime'ı hiçbir zaman çalıştırma makinesindeki .env/bunfig/tsconfig/
        // package.json dosyalarını okumamalı; aot:true zaten bunları varsayılan kapatır,
        // açıkça da belirtilir (gelecekteki varsayılan değişikliklerine karşı net kalsın).
        autoloadDotenv: false,
        autoloadBunfig: false,
        autoloadTsconfig: false,
        autoloadPackageJson: false,
      },
    });
    for (const log of sonuç.logs) console.error(String(log.message ?? log));
    if (!sonuç.success) throw new Error("AOT derlemesi başarısız; yukarıdaki loglara bakın.");
    const bilgi = await lstat(stagingÇıktı);
    if (!bilgi.isFile() || bilgi.isSymbolicLink() || bilgi.size === 0)
      throw new Error("Derleme çıktısı geçersiz (boş veya normal dosya değil).");
    if (process.platform !== "win32") await chmod(stagingÇıktı, 0o755);
    await rename(stagingÇıktı, çıktı);
  } finally {
    // Staging dizini, içindeki .map/geçici dosyalar dahil her koşulda (başarı/hata) silinir.
    await rm(staging, { recursive: true, force: true });
  }
  console.log(`Derlendi (AOT): ${çıktı}`);
  return çıktı;
}

if (import.meta.main) {
  try {
    const tümArgs = Bun.argv.slice(2);
    const yayın = tümArgs.includes("--release");
    await derle(
      tümArgs.filter((a) => a !== "--release"),
      yayın,
    );
  } catch (hata) {
    console.error(hata instanceof Error ? hata.message : "Derleme başarısız.");
    process.exitCode = 1;
  }
}
