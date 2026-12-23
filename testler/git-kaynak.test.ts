import { expect, test } from "bun:test";
import { mkdir, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { gitKaynağınıÇöz } from "../kaynak-kodu/proje/git-kaynak.ts";
import { depoOluştur, geçiciDizin, gitMevcut } from "./git-yardımcı.ts";

const windows = process.platform === "win32";

// ---------------------------------------------------------------------------
// Uzak adres doğrulama (ağ gerektirmez; yalnızca sözdizimi/adres doğrulaması)
// ---------------------------------------------------------------------------

test("HTTPS adresi aynen (normalize edilmeden) kabul edilir", async () => {
  const sonuç = await gitKaynağınıÇöz("https://git.ornek.invalid/ata/matematik.git", {
    manifestDiziniYolu: "/tmp",
    yerelKaynaklarIzinli: true,
  });
  expect(sonuç).toEqual({
    tür: "https",
    adres: "https://git.ornek.invalid/ata/matematik.git",
  });
});

test("'.git' son eki otomatik eklenmez veya silinmez; farklı yazımlar farklı kaynak kabul edilir", async () => {
  const a = await gitKaynağınıÇöz("https://git.ornek.invalid/ata/matematik", {
    manifestDiziniYolu: "/tmp",
    yerelKaynaklarIzinli: true,
  });
  const b = await gitKaynağınıÇöz("https://git.ornek.invalid/ata/matematik.git", {
    manifestDiziniYolu: "/tmp",
    yerelKaynaklarIzinli: true,
  });
  expect(a).not.toEqual(b);
  expect(a).toEqual({ tür: "https", adres: "https://git.ornek.invalid/ata/matematik" });
});

test("ssh:// adresi kabul edilir", async () => {
  const sonuç = await gitKaynağınıÇöz("ssh://git@git.ornek.invalid/ata/matematik.git", {
    manifestDiziniYolu: "/tmp",
    yerelKaynaklarIzinli: true,
  });
  expect(sonuç).toEqual({
    tür: "ssh",
    adres: "ssh://git@git.ornek.invalid/ata/matematik.git",
  });
});

test("git@host:path (scp benzeri) adresi kabul edilir", async () => {
  const sonuç = await gitKaynağınıÇöz("git@codeberg.org:ornek/yardimci.git", {
    manifestDiziniYolu: "/tmp",
    yerelKaynaklarIzinli: true,
  });
  expect(sonuç).toEqual({ tür: "ssh", adres: "git@codeberg.org:ornek/yardimci.git" });
});

test.each([
  { ad: "http (TLS'siz)", ham: "http://git.ornek.invalid/ata/x.git" },
  { ad: "git protokolü", ham: "git://git.ornek.invalid/ata/x.git" },
  { ad: "file://", ham: "file:///home/kullanici/repo" },
  { ad: "ext:: remote helper", ham: "ext::sh -c echo%20tehlikeli" },
  { ad: "bilinmeyen remote helper", ham: "bundle::/tmp/x.bundle" },
])("desteklenmeyen protokol reddedilir: $ad", async ({ ham }) => {
  await expect(
    gitKaynağınıÇöz(ham, { manifestDiziniYolu: "/tmp", yerelKaynaklarIzinli: true }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test("HTTPS URL credential (kullanıcı adı/parola) içeriyorsa reddedilir", async () => {
  await expect(
    gitKaynağınıÇöz("https://kullanici:parola@git.ornek.invalid/x.git", {
      manifestDiziniYolu: "/tmp",
      yerelKaynaklarIzinli: true,
    }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test("ssh:// URL credential içeriyorsa reddedilir", async () => {
  await expect(
    gitKaynağınıÇöz("ssh://kullanici:parola@git.ornek.invalid/x.git", {
      manifestDiziniYolu: "/tmp",
      yerelKaynaklarIzinli: true,
    }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test.each(["\u0000", "\u0001", "\u007f"])(
  "NUL/kontrol karakteri içeren adres reddedilir: %j",
  async (karakter) => {
    await expect(
      gitKaynağınıÇöz(`https://git.ornek.invalid/${karakter}/x.git`, {
        manifestDiziniYolu: "/tmp",
        yerelKaynaklarIzinli: true,
      }),
    ).rejects.toMatchObject({ kod: "ATA7014" });
  },
);

test("'-' ile başlayan adres (seçenek enjeksiyonu riski) reddedilir", async () => {
  await expect(
    gitKaynağınıÇöz("--upload-pack=touch /tmp/pwned", {
      manifestDiziniYolu: "/tmp",
      yerelKaynaklarIzinli: true,
    }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test("boş adres reddedilir", async () => {
  await expect(
    gitKaynağınıÇöz("", { manifestDiziniYolu: "/tmp", yerelKaynaklarIzinli: true }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

// ---------------------------------------------------------------------------
// Yerel adres doğrulama (gerçek geçici repository'ler ile; ağ yok)
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)("manifest dizinine göreli yerel repository kabul edilir", async () => {
  const kök = await geçiciDizin();
  try {
    await depoOluştur(join(kök, "matematik"));
    const projeDiziniYolu = join(kök, "proje");
    await mkdir(projeDiziniYolu);
    const sonuç = await gitKaynağınıÇöz("../matematik", {
      manifestDiziniYolu: projeDiziniYolu,
      yerelKaynaklarIzinli: true,
    });
    expect(sonuç.tür).toBe("yerel");
    if (sonuç.tür === "yerel") {
      expect(sonuç.ham).toBe("../matematik");
      expect(sonuç.bareMi).toBe(false);
    }
  } finally {
    await rm(kök, { recursive: true, force: true });
  }
});

test.skipIf(!gitMevcut)("yol process.cwd()'ye değil, manifest dizinine göre çözülür", async () => {
  const kök = await geçiciDizin();
  const önceki = process.cwd();
  try {
    await depoOluştur(join(kök, "matematik"));
    const projeDiziniYolu = join(kök, "proje");
    await mkdir(projeDiziniYolu);
    process.chdir(kök); // cwd kasıtlı olarak proje dizini DEĞİL.
    const sonuç = await gitKaynağınıÇöz("../matematik", {
      manifestDiziniYolu: projeDiziniYolu,
      yerelKaynaklarIzinli: true,
    });
    expect(sonuç.tür).toBe("yerel");
  } finally {
    process.chdir(önceki);
    await rm(kök, { recursive: true, force: true });
  }
});

test.skipIf(!gitMevcut)("Türkçe ve boşluk içeren yerel repository yolu çalışır", async () => {
  const kök = await geçiciDizin();
  try {
    const repoAdı = "ölçüm aracı şğĞ";
    await depoOluştur(join(kök, repoAdı));
    const projeDiziniYolu = join(kök, "proje");
    await mkdir(projeDiziniYolu);
    const sonuç = await gitKaynağınıÇöz(`../${repoAdı}`, {
      manifestDiziniYolu: projeDiziniYolu,
      yerelKaynaklarIzinli: true,
    });
    expect(sonuç.tür).toBe("yerel");
  } finally {
    await rm(kök, { recursive: true, force: true });
  }
});

test.skipIf(!gitMevcut)("bare repository doğru tanınır", async () => {
  const kök = await geçiciDizin();
  try {
    const normal = join(kök, "normal");
    await depoOluştur(normal);
    const { commitEkle } = await import("./git-yardımcı.ts");
    await commitEkle(normal, "a.txt", "x", "c");
    const bareYol = join(kök, "bare.git");
    const sonuçBare = Bun.spawnSync(["git", "clone", "--quiet", "--bare", normal, bareYol]);
    expect(sonuçBare.exitCode).toBe(0);
    const projeDiziniYolu = join(kök, "proje");
    await mkdir(projeDiziniYolu);
    const sonuç = await gitKaynağınıÇöz("../bare.git", {
      manifestDiziniYolu: projeDiziniYolu,
      yerelKaynaklarIzinli: true,
    });
    expect(sonuç.tür).toBe("yerel");
    if (sonuç.tür === "yerel") expect(sonuç.bareMi).toBe(true);
  } finally {
    await rm(kök, { recursive: true, force: true });
  }
});

test.skipIf(!gitMevcut)(
  "repository İÇİNDEKİ rastgele bir alt dizin repository kökü sayılmaz",
  async () => {
    const kök = await geçiciDizin();
    try {
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      const { commitEkle } = await import("./git-yardımcı.ts");
      await commitEkle(repo, "a.txt", "x", "c");
      await mkdir(join(repo, "alt-dizin"));
      await expect(
        gitKaynağınıÇöz("alt-dizin", { manifestDiziniYolu: repo, yerelKaynaklarIzinli: true }),
      ).rejects.toMatchObject({ kod: "ATA7016" });
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
);

test("mutlak makine yolu yerel kaynak olarak reddedilir", async () => {
  const mutlak = windows ? "C:\\proje\\matematik" : "/proje/matematik";
  await expect(
    gitKaynağınıÇöz(mutlak, { manifestDiziniYolu: "/tmp", yerelKaynaklarIzinli: true }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test("transitif (yerelKaynaklarIzinli=false) bağlamda yerel yol reddedilir", async () => {
  await expect(
    gitKaynağınıÇöz("../matematik", { manifestDiziniYolu: "/tmp", yerelKaynaklarIzinli: false }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test("yerel yolda backslash kullanılamaz", async () => {
  await expect(
    gitKaynağınıÇöz("..\\matematik", { manifestDiziniYolu: "/tmp", yerelKaynaklarIzinli: true }),
  ).rejects.toMatchObject({ kod: "ATA7014" });
});

test.skipIf(!gitMevcut)("var olmayan yerel repository yolu ATA7016 ile reddedilir", async () => {
  const kök = await geçiciDizin();
  try {
    await expect(
      gitKaynağınıÇöz("../yok-boyle-bir-repo", {
        manifestDiziniYolu: join(kök, "proje"),
        yerelKaynaklarIzinli: true,
      }),
    ).rejects.toMatchObject({ kod: "ATA7016" });
  } finally {
    await rm(kök, { recursive: true, force: true });
  }
});

test.skipIf(!gitMevcut || windows)(
  "yerel kaynak sembolik bağlantıysa (gerçek repo'ya işaret etse bile) reddedilir",
  async () => {
    const kök = await geçiciDizin();
    try {
      const gerçek = join(kök, "gerçek-repo");
      await depoOluştur(gerçek);
      await symlink(gerçek, join(kök, "bağlantı"), "dir");
      await mkdir(join(kök, "proje"));
      await expect(
        gitKaynağınıÇöz("../bağlantı", {
          manifestDiziniYolu: join(kök, "proje"),
          yerelKaynaklarIzinli: true,
        }),
      ).rejects.toMatchObject({ kod: "ATA7016" });
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
);
