import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MANİFEST_DOSYA_ADI, projeKöküÇöz } from "../kaynak-kodu/proje/kök.ts";

const windows = process.platform === "win32";

async function geçiciDizin(): Promise<string> {
  return await mkdtemp(join(tmpdir(), "ata-kök-"));
}

test("manifest yoksa 'yok' döner; hata değildir", async () => {
  const dizin = await geçiciDizin();
  try {
    const sonuç = await projeKöküÇöz(dizin);
    expect(sonuç.tür).toBe("yok");
    if (sonuç.tür === "yok") expect(sonuç.kök.length).toBeGreaterThan(0);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("geçerli manifest 'bulundu' ile ayrıştırılmış belgeyi döner", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(
      join(dizin, MANİFEST_DOSYA_ADI),
      'biçim 1\nad "p"\nsürüm "0.1.0"\nkaynak "kaynak"\ngiriş "ana.ata"\n',
    );
    const sonuç = await projeKöküÇöz(dizin);
    expect(sonuç.tür).toBe("bulundu");
    if (sonuç.tür === "bulundu") {
      expect(sonuç.belge.ad).toBe("p");
      expect(sonuç.belge.kaynak).toBe("kaynak");
      expect(sonuç.belge.giriş).toBe("ana.ata");
      expect(sonuç.manifestYolu.endsWith(MANİFEST_DOSYA_ADI)).toBe(true);
    }
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("bozuk manifest içeriği 'geçersiz' ile parser tanısını iletir", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, MANİFEST_DOSYA_ADI), 'biçim 1\nad "p"\n');
    const sonuç = await projeKöküÇöz(dizin);
    expect(sonuç.tür).toBe("geçersiz");
    if (sonuç.tür === "geçersiz") expect(sonuç.hata.kod).toBe("ATA7002");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("manifest normal dosya değilse (dizin) ATA7009 ile geçersiz döner", async () => {
  const dizin = await geçiciDizin();
  try {
    await mkdir(join(dizin, MANİFEST_DOSYA_ADI));
    const sonuç = await projeKöküÇöz(dizin);
    expect(sonuç.tür).toBe("geçersiz");
    if (sonuç.tür === "geçersiz") expect(sonuç.hata.kod).toBe("ATA7009");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("var olmayan kök dizini ATA7008 ile geçersiz döner", async () => {
  const dizin = await geçiciDizin();
  const yok = join(dizin, "yok-olan-alt-dizin");
  try {
    const sonuç = await projeKöküÇöz(yok);
    expect(sonuç.tür).toBe("geçersiz");
    if (sonuç.tür === "geçersiz") expect(sonuç.hata.kod).toBe("ATA7008");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("kök dizin yerine normal dosya verilirse ATA7008 ile geçersiz döner", async () => {
  const dizin = await geçiciDizin();
  const dosya = join(dizin, "dosya.txt");
  try {
    await writeFile(dosya, "x");
    const sonuç = await projeKöküÇöz(dosya);
    expect(sonuç.tür).toBe("geçersiz");
    if (sonuç.tür === "geçersiz") expect(sonuç.hata.kod).toBe("ATA7008");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("üst dizinde manifest olsa bile yalnızca verilen dizin kök sayılır (üst araması yoktur)", async () => {
  const üst = await geçiciDizin();
  const alt = join(üst, "uygulama");
  try {
    await mkdir(alt);
    await writeFile(
      join(üst, MANİFEST_DOSYA_ADI),
      'biçim 1\nad "üst"\nsürüm "0.1.0"\nkaynak "kaynak"\n',
    );
    const sonuç = await projeKöküÇöz(alt);
    expect(sonuç.tür).toBe("yok");
    if (sonuç.tür === "yok") expect(sonuç.kök).not.toBe(üst);
  } finally {
    await rm(üst, { recursive: true, force: true });
  }
});

test("manifest sembolik bağlantı üzerinden de okunabilir (yalnızca yazma hedefleri reddeder)", async () => {
  if (windows) return; // Windows'ta normal kullanıcı dosya symlink'i oluşturamayabilir.
  const dizin = await geçiciDizin();
  try {
    const gerçekYol = join(dizin, "gerçek.proje");
    await writeFile(gerçekYol, 'biçim 1\nad "p"\nsürüm "0.1.0"\nkaynak "kaynak"\n');
    await symlink(gerçekYol, join(dizin, MANİFEST_DOSYA_ADI));
    const sonuç = await projeKöküÇöz(dizin);
    expect(sonuç.tür).toBe("bulundu");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});
