import { expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { manifestiAyrıştır } from "../kaynak-kodu/proje/manifest-ayrıştırıcı.ts";
import { projeKaynağıOluştur } from "../kaynak-kodu/proje/kaynak.ts";
import { manifestYazısınıÜret } from "../kaynak-kodu/proje/manifest-yazıcı.ts";
import { dizinAdındanProjeAdıTüret, projeyiBaşlat } from "../kaynak-kodu/proje/başlat.ts";

const windows = process.platform === "win32";

async function geçiciDizin(ad = "ata-başlat-"): Promise<string> {
  return await mkdtemp(join(tmpdir(), ad));
}

function manifestiAyrıştırDan(metin: string) {
  return manifestiAyrıştır(projeKaynağıOluştur("ata.proje", metin));
}

// ---------------------------------------------------------------------------
// Proje adı türetme
// ---------------------------------------------------------------------------

test.each(["hesaplayici", "hesap-makinesi", "hesap makinesi", "ölçüm", "ölçüm_aracı"])(
  "geçerli dizin adı aynen proje adı olur: %s",
  (dizinAdı) => {
    const sonuç = dizinAdındanProjeAdıTüret(dizinAdı);
    expect(sonuç).toEqual({ ad: dizinAdı });
  },
);

test("dizin adı NFC'ye normalize edilir", () => {
  const nfd = "O\u0308l\u00e7u\u0308m"; // "Ölçüm" NFD
  const sonuç = dizinAdındanProjeAdıTüret(nfd);
  expect(sonuç).toEqual({ ad: "Ölçüm".normalize("NFC") });
});

test("baştan/sondan boşluklu dizin adı kırpılır", () => {
  expect(dizinAdındanProjeAdıTüret("  hesaplayici  ")).toEqual({ ad: "hesaplayici" });
});

test("salt boşluktan oluşan dizin adı için açıklayıcı hata döner", () => {
  const sonuç = dizinAdındanProjeAdıTüret("   ");
  expect("hata" in sonuç).toBe(true);
});

test("128 kod noktasını aşan dizin adı kırpılarak kurtarılır", () => {
  const uzun = "a".repeat(140);
  const sonuç = dizinAdındanProjeAdıTüret(uzun);
  expect("ad" in sonuç).toBe(true);
  if ("ad" in sonuç) expect([...sonuç.ad].length).toBeLessThanOrEqual(128);
});

// ---------------------------------------------------------------------------
// Başarılı oluşturma
// ---------------------------------------------------------------------------

test("boş dizinde proje başarıyla oluşturulur; alanlar doğrudur", async () => {
  const dizin = await geçiciDizin();
  try {
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(true);
    if (!sonuç.başarı) return;
    expect(sonuç.sonuç.ad.length).toBeGreaterThan(0);
    expect(sonuç.sonuç.kaynakDiziniGösterimi).toBe("kaynak/");
    expect(sonuç.sonuç.girişYoluGösterimi).toBe("kaynak/ana.ata");

    const manifestMetni = await Bun.file(join(dizin, "ata.proje")).text();
    expect(manifestMetni).not.toInclude("\r");
    const ayrıştırma = manifestiAyrıştırDan(manifestMetni);
    expect(ayrıştırma.tanılar).toEqual([]);
    expect(ayrıştırma.belge).toMatchObject({
      biçim: 1,
      ad: sonuç.sonuç.ad,
      sürüm: { ham: "0.1.0" },
      kaynak: "kaynak",
      giriş: "ana.ata",
    });

    const anaİçerik = await Bun.file(join(dizin, "kaynak/ana.ata")).text();
    expect(anaİçerik).toBe('"Merhaba, Ata!" yazdır\n');
    expect(anaİçerik).not.toInclude("\r");

    const gitignore = await Bun.file(join(dizin, ".gitignore")).text();
    expect(gitignore).toBe(".ata/\n");

    const kaynakDosyaları = await Bun.file(join(dizin, "ata.proje")).arrayBuffer();
    expect(new Uint8Array(kaynakDosyaları).slice(0, 3)).not.toEqual(
      new Uint8Array([0xef, 0xbb, 0xbf]),
    );
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("proje adı dizinin NFC normalize edilmiş adından gelir (boşluk/Türkçe karakter)", async () => {
  const dizin = await mkdtemp(join(tmpdir(), "ata "));
  const altAd = "ölçüm aracı şğĞ";
  const alt = join(dizin, altAd);
  await mkdir(alt);
  try {
    const sonuç = await projeyiBaşlat(alt);
    expect(sonuç.başarı).toBe(true);
    if (sonuç.başarı) expect(sonuç.sonuç.ad).toBe(altAd.normalize("NFC"));
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("manifest yazıcısı proje adındaki tırnak ve ters eğik çizgiyi doğru kaçışlar", () => {
  const metin = manifestYazısınıÜret({
    ad: 'a "b" \\ c',
    sürüm: "0.1.0",
    kaynak: "kaynak",
    giriş: "ana.ata",
  });
  expect(metin).toContain('ad "a \\"b\\" \\\\ c"');
  const ayrıştırma = manifestiAyrıştırDan(metin);
  expect(ayrıştırma.tanılar).toEqual([]);
  expect(ayrıştırma.belge?.ad).toBe('a "b" \\ c');
});

// ---------------------------------------------------------------------------
// Mevcut içeriğin korunması
// ---------------------------------------------------------------------------

test("mevcut geçerli ata.proje üzerine yazılmaz (ATA7010)", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(
      join(dizin, "ata.proje"),
      'biçim 1\nad "kullanıcı projesi"\nsürüm "0.1.0"\nkaynak "kaynak"\n',
    );
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
    expect(await Bun.file(join(dizin, "ata.proje")).text()).toContain("kullanıcı projesi");
    expect(await Bun.file(join(dizin, "kaynak/ana.ata")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("mevcut ama bozuk ata.proje de üzerine yazılmaz; gerçek ayrıştırma tanısı iletilir", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, "ata.proje"), "kullanıcı içeriği\n");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7002");
    expect(await Bun.file(join(dizin, "ata.proje")).text()).toBe("kullanıcı içeriği\n");
    expect(await Bun.file(join(dizin, "kaynak/ana.ata")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("mevcut kaynak/ana.ata üzerine yazılmaz; kısmi dosya bırakılmaz", async () => {
  const dizin = await geçiciDizin();
  try {
    await mkdir(join(dizin, "kaynak"));
    await writeFile(join(dizin, "kaynak/ana.ata"), "kullanıcı programı");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
    expect(await Bun.file(join(dizin, "kaynak/ana.ata")).text()).toBe("kullanıcı programı");
    expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("mevcut normal kaynak/ dizini ve içindeki diğer dosyalar korunur", async () => {
  const dizin = await geçiciDizin();
  try {
    await mkdir(join(dizin, "kaynak"));
    await writeFile(join(dizin, "kaynak/yardımcı.ata"), "sabit x = 1");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(true);
    expect(await Bun.file(join(dizin, "kaynak/yardımcı.ata")).text()).toBe("sabit x = 1");
    expect(await Bun.file(join(dizin, "kaynak/ana.ata")).exists()).toBe(true);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("mevcut .gitignore içeriği korunur; '.ata/' kuralı yalnızca bir kez eklenir", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, ".gitignore"), "node_modules\ndist\n");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(true);
    expect(await Bun.file(join(dizin, ".gitignore")).text()).toBe("node_modules\ndist\n.ata/\n");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("'.ata/' kuralı zaten varsa tekrar eklenmez; içerik aynen korunur", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, ".gitignore"), "node_modules\n.ata/\ndist\n");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(true);
    expect(await Bun.file(join(dizin, ".gitignore")).text()).toBe("node_modules\n.ata/\ndist\n");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test(".gitignore yoksa oluşturulur; CRLF stiline uyum sağlanır", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, ".gitignore"), "node_modules\r\ndist\r\n");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(true);
    expect(await Bun.file(join(dizin, ".gitignore")).text()).toBe(
      "node_modules\r\ndist\r\n.ata/\r\n",
    );
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("ata.kilit üretilmez", async () => {
  const dizin = await geçiciDizin();
  try {
    await projeyiBaşlat(dizin);
    expect(await Bun.file(join(dizin, "ata.kilit")).exists()).toBe(false);
    expect(await Bun.file(join(dizin, ".ata.kilit")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("yalnızca beklenen dosya/dizinler oluşturulur", async () => {
  const dizin = await geçiciDizin();
  try {
    await projeyiBaşlat(dizin);
    expect((await readdir(dizin)).toSorted()).toEqual([".gitignore", "ata.proje", "kaynak"]);
    expect(await readdir(join(dizin, "kaynak"))).toEqual(["ana.ata"]);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Güvenlik ve hata durumları
// ---------------------------------------------------------------------------

test("kaynak yerine normal dosya varsa reddedilir; hiçbir şey yazılmaz", async () => {
  const dizin = await geçiciDizin();
  try {
    await writeFile(join(dizin, "kaynak"), "dosya");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
    expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("var olmayan çalışma dizini ATA7008 ile reddedilir", async () => {
  const dizin = await geçiciDizin();
  const yok = join(dizin, "yok");
  try {
    const sonuç = await projeyiBaşlat(yok);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7008");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test("üst dizinde manifest bulunmasına rağmen mevcut dizin kendi kökü olarak kabul edilir", async () => {
  const üst = await geçiciDizin();
  const alt = join(üst, "alt-proje");
  try {
    await writeFile(join(üst, "ata.proje"), 'biçim 1\nad "üst"\nsürüm "0.1.0"\nkaynak "kaynak"\n');
    await mkdir(alt);
    const sonuç = await projeyiBaşlat(alt);
    expect(sonuç.başarı).toBe(true);
    expect(await Bun.file(join(alt, "ata.proje")).exists()).toBe(true);
  } finally {
    await rm(üst, { recursive: true, force: true });
  }
});

test.skipIf(windows)(
  "kaynak sembolik bağlantıysa (gerçek dizine işaret etse bile) reddedilir",
  async () => {
    const dizin = await geçiciDizin();
    const gerçek = join(dizin, "gerçek-kaynak");
    try {
      await mkdir(gerçek);
      await symlink(gerçek, join(dizin, "kaynak"), "dir");
      const sonuç = await projeyiBaşlat(dizin);
      expect(sonuç.başarı).toBe(false);
      if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
      expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
    } finally {
      await rm(dizin, { recursive: true, force: true });
    }
  },
);

test.skipIf(windows)("proje dışına yönlendiren kaynak sembolik bağlantısı reddedilir", async () => {
  const dizin = await geçiciDizin();
  const dışarı = await geçiciDizin("ata-disari-");
  try {
    await symlink(dışarı, join(dizin, "kaynak"), "dir");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
  } finally {
    await rm(dizin, { recursive: true, force: true });
    await rm(dışarı, { recursive: true, force: true });
  }
});

test.skipIf(windows)(".gitignore sembolik bağlantıysa güvenli biçimde reddedilir", async () => {
  const dizin = await geçiciDizin();
  const hedef = join(dizin, "hedef.txt");
  try {
    await writeFile(hedef, "dışarıdaki");
    await symlink(hedef, join(dizin, ".gitignore"));
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
    expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
    expect(await Bun.file(hedef).text()).toBe("dışarıdaki");
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});

test.skipIf(windows)("yazma izni yoksa açıklayıcı hata döner; kısmi dosya bırakılmaz", async () => {
  const dizin = await geçiciDizin();
  try {
    await chmod(dizin, 0o500);
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7011");
  } finally {
    await chmod(dizin, 0o700);
    await rm(dizin, { recursive: true, force: true });
  }
});

test("kaynak dizini sonradan rakip bir işlemce dosyaya dönüştürülürse (ana.ata çakışması) geri alınır", async () => {
  // mkdir'den SONRA, ana.ata yazımından ÖNCE rakip bir işlem ana.ata'yı oluşturursa:
  // writeFile(..., {flag: "wx"}) EEXIST ile başarısız olmalı ve o ana kadar
  // oluşturulan her şey (kaynak/ dahil, biz oluşturduysak) geri alınmalıdır.
  const dizin = await geçiciDizin();
  try {
    await mkdir(join(dizin, "kaynak"));
    await writeFile(join(dizin, "kaynak/ana.ata"), "rakip işlem tarafından oluşturuldu");
    const sonuç = await projeyiBaşlat(dizin);
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7010");
    expect(await Bun.file(join(dizin, "kaynak/ana.ata")).text()).toBe(
      "rakip işlem tarafından oluşturuldu",
    );
    expect(await Bun.file(join(dizin, "ata.proje")).exists()).toBe(false);
    // Önceden var olan kaynak/ dizini (biz oluşturmadık) silinmemeli.
    expect(await readdir(join(dizin, "kaynak"))).toEqual(["ana.ata"]);
  } finally {
    await rm(dizin, { recursive: true, force: true });
  }
});
