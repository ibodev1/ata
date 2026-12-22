import { chmod, lstat, mkdir, readdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { version } from "../package.json";
import { hedefler, projeKökü } from "./derle.ts";
import {
  kurulumDosyaları,
  yayınDeposu,
  yayınDosyaları,
  sağlamaDoğrula,
  sağlamaÜret,
} from "./yayın.ts";

export const yayınDizini = resolve(projeKökü, "dağıtım/yayın");

export async function yayınDoğrula(beklenenler: readonly string[] = yayınDosyaları) {
  const beklenenSıralı = [...beklenenler].toSorted();
  const adlar = (await readdir(yayınDizini)).toSorted();
  if (JSON.stringify(adlar) !== JSON.stringify(beklenenSıralı))
    throw new Error("Release dosya listesi beklenen listeyle eşleşmiyor.");
  const sağlama = await Bun.file(resolve(yayınDizini, "SHA256SUMS.txt")).text();
  await Promise.all(
    beklenenSıralı.map(async (ad) => {
      const yol = resolve(yayınDizini, ad);
      const bilgi = await lstat(yol);
      if (!bilgi.isFile() || bilgi.isSymbolicLink() || bilgi.size === 0)
        throw new Error(`Geçersiz release dosyası: ${ad}`);
      if (ad !== "SHA256SUMS.txt")
        sağlamaDoğrula(sağlama, ad, new Uint8Array(await Bun.file(yol).arrayBuffer()));
    }),
  );
}

async function dizinGüvenliHazırla() {
  await Promise.all(
    [resolve(projeKökü, "dağıtım"), yayınDizini].map(async (dizin) => {
      // mkdir yalnızca bu kontrollü iki dizinde kullanılır; bağlantı ebeveyn reddedilir.
      const bilgi = await lstat(dizin).catch((hata: unknown) => {
        if (hata instanceof Error && "code" in hata && hata.code === "ENOENT") return undefined;
        throw hata;
      });
      if (bilgi && (!bilgi.isDirectory() || bilgi.isSymbolicLink()))
        throw new Error(`Çıktı dizini gerçek dizin olmalı: ${dizin}`);
    }),
  );
  await mkdir(yayınDizini, { recursive: true });
}

/**
 * dağıtım/yayın altındaki mevcut release binary'lerinden (AOT çapraz derleme yapılamadığından
 * bunlar bu komutla ÜRETİLMEZ; her platformda ayrı ayrı `bun run release:build` ile veya CI'da
 * farklı native runner'lardan artifact olarak buraya indirilmiş olmalıdır) installer dosyalarını
 * ve SHA256SUMS.txt'yi üretir, ardından bütünlüğü doğrular.
 *
 * `tam = false` (yerel geliştirme): yalnızca o anda klasörde bulunan asset'leri paketler ve
 * doğrular — tek platformluk kısmi bir paket üretmek geçerlidir.
 * `tam = true` (CI birleştirme işi, dört runner'ın artifact'leri indirildikten sonra): dört
 * binary'nin de eksiksiz bulunmasını zorunlu kılar.
 */
export async function paketle(tam: boolean) {
  await dizinGüvenliHazırla();
  const mevcut = await readdir(yayınDizini);
  await Promise.all(
    mevcut.map(async (ad) => {
      const yol = resolve(yayınDizini, ad);
      const bilgi = await lstat(yol);
      if (!yayınDosyaları.includes(ad) || !bilgi.isFile() || bilgi.isSymbolicLink())
        throw new Error(`Beklenmeyen release çıktısı: ${ad}`);
    }),
  );
  const varOlanAssetler = hedefler
    .map((hedef) => hedef.asset)
    .filter((asset) => mevcut.includes(asset));
  if (varOlanAssetler.length === 0)
    throw new Error(
      `${yayınDizini} içinde hiç release binary'si yok; önce 'bun run release:build' çalıştırın ` +
        "(veya CI'da platform artifact'lerini indirin).",
    );
  if (tam && varOlanAssetler.length !== hedefler.length) {
    const eksik = hedefler.map((h) => h.asset).filter((asset) => !varOlanAssetler.includes(asset));
    throw new Error(`Tam paketleme dört binary gerektirir; eksik: ${eksik.join(", ")}.`);
  }
  // Installer dosyaları ve checksum, güncel sürüm bilgisiyle her seferinde yeniden üretilir;
  // binary'lere (başka runner'lardan gelmiş olabilir) burada dokunulmaz.
  await Promise.all(
    [...kurulumDosyaları, "SHA256SUMS.txt"].map(async (ad) => {
      if (await Bun.file(resolve(yayınDizini, ad)).exists()) await unlink(resolve(yayınDizini, ad));
    }),
  );
  await Promise.all(
    kurulumDosyaları.map(async (ad) => {
      const kaynak = await Bun.file(resolve(projeKökü, "betikler", ad)).text();
      const metin = kaynak
        .replace(/^\uFEFF/, "")
        .replaceAll("\r\n", "\n")
        .replace(/(\$Surum = |surum=)'[^']*'/g, `$1'${version}'`)
        .replaceAll("ibodev1/ata", yayınDeposu);
      await Bun.write(resolve(yayınDizini, ad), ad.endsWith(".ps1") ? `\uFEFF${metin}` : metin);
      if (ad.endsWith(".sh")) await chmod(resolve(yayınDizini, ad), 0o755);
    }),
  );
  const veriler = await Promise.all(
    [...varOlanAssetler, ...kurulumDosyaları].map(
      async (ad) =>
        [ad, new Uint8Array(await Bun.file(resolve(yayınDizini, ad)).arrayBuffer())] as const,
    ),
  );
  await Bun.write(resolve(yayınDizini, "SHA256SUMS.txt"), sağlamaÜret(Object.fromEntries(veriler)));
  const beklenenler = tam
    ? yayınDosyaları
    : [...varOlanAssetler, ...kurulumDosyaları, "SHA256SUMS.txt"].toSorted();
  await yayınDoğrula(beklenenler);
  console.log(
    `Release paketleme başarılı: ${yayınDizini} (${beklenenler.length} dosya` +
      `${tam ? "" : `; yalnızca ${varOlanAssetler.join(", ")}`}; ağ/yayınlama yok).`,
  );
}

if (import.meta.main) {
  try {
    const arg = Bun.argv[2];
    if (arg === "--verify") await yayınDoğrula();
    else if (arg === "--tam") await paketle(true);
    else if (arg === undefined) await paketle(false);
    else throw new Error("Kullanım: yayın-hazırla.ts [--tam | --verify]");
  } catch (hata) {
    console.error(hata instanceof Error ? hata.message : "Release hazırlığı başarısız.");
    process.exitCode = 1;
  }
}
