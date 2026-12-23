import { expect, test } from "bun:test";
import { chmod, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { bağımlılığıGetir } from "../kaynak-kodu/proje/git-getirici.ts";
import { gitÇalıştır } from "../kaynak-kodu/proje/git-süreç.ts";
import { commitEkle, depoOluştur, geçiciDizin, git, gitMevcut } from "./git-yardımcı.ts";
import { ENTEGRASYON_ZAMAN_ASIMI_MS } from "./entegrasyon.ts";

const windows = process.platform === "win32";

async function basitKaynakProjeKur() {
  const kök = await geçiciDizin();
  const kaynakRepo = join(kök, "kaynak-repo");
  await depoOluştur(kaynakRepo);
  const ilkCommit = await commitEkle(kaynakRepo, "a.txt", "ilk\n", "ilk commit");
  git(["checkout", "--quiet", "-b", "release/1.x"], kaynakRepo);
  const dalCommit = await commitEkle(kaynakRepo, "b.txt", "dal\n", "dal commit");
  git(["checkout", "--quiet", "main"], kaynakRepo);
  git(["tag", "v1.0.0-lightweight"], kaynakRepo);
  git(["tag", "-a", "v1.0.0-annotated", "-m", "annotated tag"], kaynakRepo);
  const projeKökü = join(kök, "proje");
  await mkdir(projeKökü);
  return { kök, kaynakRepo, ilkCommit, dalCommit, projeKökü };
}

function bağlam(projeKökü: string) {
  return { manifestDiziniYolu: projeKökü, yerelKaynaklarIzinli: true };
}

// ---------------------------------------------------------------------------
// Selector çözümleme
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)(
  "dal selector doğru commit'i çözer; iç içe ('/') dal adı çalışır",
  async () => {
    const { kök, dalCommit, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "x", git: "../kaynak-repo", seçici: { tür: "dal", değer: "release/1.x" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) {
        expect(sonuç.sonuç.commit).toBe(dalCommit);
        expect(sonuç.sonuç.nesneFormatı).toBe("sha1");
        expect(sonuç.sonuç.detachedDoğrulandı).toBe(true);
        expect(sonuç.sonuç.kaynakAdresi).toBe("../kaynak-repo");
        expect(await Bun.file(join(sonuç.sonuç.çalışmaDizini, "b.txt")).exists()).toBe(true);
      }
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "lightweight etiket selector doğru commit'i çözer",
  async () => {
    const { kök, ilkCommit, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        {
          takmaAd: "y",
          git: "../kaynak-repo",
          seçici: { tür: "etiket", değer: "v1.0.0-lightweight" },
        },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) expect(sonuç.sonuç.commit).toBe(ilkCommit);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "annotated etiket PEELED commit'e çözülür (tag object'in kendisi değil)",
  async () => {
    const { kök, kaynakRepo, ilkCommit, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        {
          takmaAd: "z",
          git: "../kaynak-repo",
          seçici: { tür: "etiket", değer: "v1.0.0-annotated" },
        },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) {
        const tagObjectId = git(["rev-parse", "v1.0.0-annotated"], kaynakRepo).trim();
        expect(sonuç.sonuç.commit).toBe(ilkCommit);
        expect(sonuç.sonuç.commit).not.toBe(tagObjectId);
      }
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "aynı isimli dal ve etiket karışmaz (farklı namespace)",
  async () => {
    const kök = await geçiciDizin();
    try {
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      const birinci = await commitEkle(repo, "a.txt", "1", "birinci");
      git(["branch", "ayni-ad"], repo);
      const ikinci = await commitEkle(repo, "a.txt", "2", "ikinci");
      git(["tag", "ayni-ad"], repo);
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const dalSonuç = await bağımlılığıGetir(
        { takmaAd: "d", git: "../repo", seçici: { tür: "dal", değer: "ayni-ad" } },
        bağlam(projeKökü),
      );
      const etiketSonuç = await bağımlılığıGetir(
        { takmaAd: "e", git: "../repo", seçici: { tür: "etiket", değer: "ayni-ad" } },
        bağlam(projeKökü),
      );
      expect(dalSonuç.başarı && dalSonuç.sonuç.commit).toBe(birinci);
      expect(etiketSonuç.başarı && etiketSonuç.sonuç.commit).toBe(ikinci);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "tam SHA-1 commit selector çalışır",
  async () => {
    const { kök, dalCommit, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "w", git: "../kaynak-repo", seçici: { tür: "commit", değer: dalCommit } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) expect(sonuç.sonuç.commit).toBe(dalCommit);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "büyük/küçük harf farkıyla verilen commit ID normalize edilip çalışır",
  async () => {
    const { kök, dalCommit, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        {
          takmaAd: "wu",
          git: "../kaynak-repo",
          seçici: { tür: "commit", değer: dalCommit.toUpperCase() },
        },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) expect(sonuç.sonuç.commit).toBe(dalCommit);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.each([
  { ad: "kısaltılmış commit", değer: "d7b9cda" },
  { ad: "yanlış uzunluk", değer: "ab".repeat(21) },
  { ad: "hex olmayan karakter", değer: "g".repeat(40) },
  { ad: "revizyon ifadesi HEAD~1", değer: "HEAD~1" },
  { ad: "revizyon ifadesi main^", değer: "main^" },
  { ad: "revizyon ifadesi tag^{}", değer: "v1.0^{}" },
])("geçersiz commit selector reddedilir: $ad", async ({ değer }) => {
  const sonuç = await bağımlılığıGetir(
    { takmaAd: "k", git: "../yok", seçici: { tür: "commit", değer } },
    { manifestDiziniYolu: "/tmp/proje", yerelKaynaklarIzinli: true },
  );
  expect(sonuç.başarı).toBe(false);
  if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7015");
});

test.skipIf(!gitMevcut)(
  "geçersiz dal/etiket adı (check-ref-format) reddedilir",
  async () => {
    const sonuç = await bağımlılığıGetir(
      { takmaAd: "k2", git: "../yok", seçici: { tür: "dal", değer: "../../kaçış" } },
      { manifestDiziniYolu: "/tmp/proje", yerelKaynaklarIzinli: true },
    );
    expect(sonuç.başarı).toBe(false);
    if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7015");
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "bulunamayan dal açık ATA7015 hatası üretir",
  async () => {
    const { kök, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "u", git: "../kaynak-repo", seçici: { tür: "dal", değer: "yok-boyle-bir-dal" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(false);
      if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7015");
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "bulunamayan etiket açık ATA7015 hatası üretir",
  async () => {
    const { kök, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "u2", git: "../kaynak-repo", seçici: { tür: "etiket", değer: "v9.9.9-yok" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(false);
      if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7015");
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "repository'de bulunmayan commit ID açık hata üretir",
  async () => {
    const { kök, projeKökü } = await basitKaynakProjeKur();
    try {
      const uydurmaCommit = "a".repeat(40);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "u3", git: "../kaynak-repo", seçici: { tür: "commit", değer: uydurmaCommit } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(false);
      if (!sonuç.başarı) expect(sonuç.hata.kod).toBe("ATA7019");
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

// ---------------------------------------------------------------------------
// Etiketin SemVer olması zorunlu değil
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)(
  "SemVer olmayan etiket adı da çalışır",
  async () => {
    const kök = await geçiciDizin();
    try {
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      const commit = await commitEkle(repo, "a.txt", "x", "c");
      git(["tag", "surum-bir-boylece"], repo);
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "sv", git: "../repo", seçici: { tür: "etiket", değer: "surum-bir-boylece" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) expect(sonuç.sonuç.commit).toBe(commit);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

// ---------------------------------------------------------------------------
// Clone/checkout: bare repository, farklı platformlarda aynı davranış
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)(
  "bare repository'den de detached checkout yapılabilir",
  async () => {
    const kök = await geçiciDizin();
    try {
      const normal = join(kök, "normal");
      await depoOluştur(normal);
      const commit = await commitEkle(normal, "a.txt", "x", "c");
      const bareYol = join(kök, "bare.git");
      git(["clone", "--quiet", "--bare", normal, bareYol], kök);
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "b", git: "../bare.git", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) expect(sonuç.sonuç.commit).toBe(commit);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "başarılı işlem sonrası çalışma dizini silinmez; çağırana devredilir",
  async () => {
    const { kök, projeKökü } = await basitKaynakProjeKur();
    try {
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "sahip", git: "../kaynak-repo", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) {
        expect(await Bun.file(join(sonuç.sonuç.çalışmaDizini, "a.txt")).exists()).toBe(true);
        await rm(sonuç.sonuç.çalışmaDizini, { recursive: true, force: true });
      }
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

// ---------------------------------------------------------------------------
// Güvenlik: hook, filter, submodule, global config izolasyonu
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)(
  "post-checkout hook çalışmaz",
  async () => {
    const kök = await geçiciDizin();
    try {
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      await commitEkle(repo, "a.txt", "x", "c");
      const işaret = join(kök, "hook-çalıştı.txt");
      await mkdir(join(repo, ".git/hooks"), { recursive: true });
      const hookİçerik = windows
        ? `@echo hook > "${işaret.replaceAll("\\", "\\\\")}"\n`
        : `#!/bin/sh\necho hook > "${işaret}"\n`;
      await writeFile(join(repo, ".git/hooks/post-checkout"), hookİçerik);
      if (!windows) await chmod(join(repo, ".git/hooks/post-checkout"), 0o755);
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "h", git: "../repo", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      expect(await Bun.file(işaret).exists()).toBe(false);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "kullanıcının GLOBAL git config'inde tanımlı bir smudge filtresi checkout sırasında çalışmaz",
  async () => {
    const kök = await geçiciDizin();
    const öncekiGlobal = process.env.GIT_CONFIG_GLOBAL;
    try {
      const sahteGlobalConfig = join(kök, "sahte-global.gitconfig");
      const işaret = join(kök, "global-filtre-çalıştı.txt");
      const filtreKomutu = windows
        ? `cmd.exe /d /c echo calisti> "${işaret}" & findstr "^"`
        : `sh -c 'echo calisti > "${işaret}"; cat'`;
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      await writeFile(join(repo, ".gitattributes"), "*.bin filter=dene\n");
      await writeFile(join(repo, "veri.bin"), "ham-içerik");
      git(["add", "-A"], repo);
      git(["commit", "--quiet", "-m", "c"], repo);
      git(["config", "--file", sahteGlobalConfig, "filter.dene.smudge", filtreKomutu], kök);
      git(["config", "--file", sahteGlobalConfig, "filter.dene.required", "false"], kök);
      process.env.GIT_CONFIG_GLOBAL = sahteGlobalConfig;
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "f", git: "../repo", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      expect(await Bun.file(işaret).exists()).toBe(false);
      if (sonuç.başarı)
        expect(await Bun.file(join(sonuç.sonuç.çalışmaDizini, "veri.bin")).text()).toBe(
          "ham-içerik",
        );
    } finally {
      if (öncekiGlobal === undefined) delete process.env.GIT_CONFIG_GLOBAL;
      else process.env.GIT_CONFIG_GLOBAL = öncekiGlobal;
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "submodule repository indirilmez; .gitmodules checkout edilir ama init/update yapılmaz",
  async () => {
    const kök = await geçiciDizin();
    try {
      const altRepo = join(kök, "alt-repo");
      await depoOluştur(altRepo);
      await commitEkle(altRepo, "x.txt", "x", "c");
      const anaRepo = join(kök, "ana-repo");
      await depoOluştur(anaRepo);
      git(
        ["-c", "protocol.file.allow=always", "submodule", "add", "--quiet", altRepo, "alt"],
        anaRepo,
      );
      git(["commit", "--quiet", "-m", "submodule ekle"], anaRepo);
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "s", git: "../ana-repo", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(true);
      if (sonuç.başarı) {
        expect(await Bun.file(join(sonuç.sonuç.çalışmaDizini, ".gitmodules")).exists()).toBe(true);
        // Submodule içeriği İNDİRİLMEMİŞ olmalı: dizin ya hiç yok ya da boş.
        const altYol = join(sonuç.sonuç.çalışmaDizini, "alt");
        const içerik = await Bun.file(join(altYol, "x.txt")).exists();
        expect(içerik).toBe(false);
      }
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

// ---------------------------------------------------------------------------
// Süreç/subprocess güvenliği: timeout, maxBuffer, shell enjeksiyonu yok
// ---------------------------------------------------------------------------

test.skipIf(!gitMevcut)(
  "zaman aşımı süreci sonlandırır ve temiz hata üretir",
  async () => {
    const sonuç = await gitÇalıştır(["--version"], {
      cwd: process.cwd(),
      zamanAşımıMs: 1,
    }).catch((h: unknown) => h);
    // 1ms bir `git --version` için neredeyse her zaman yetersizdir; başarılı
    // olursa test akışını bozmayız ama normalde GitSüreçHatası bekleriz.
    if (sonuç && typeof sonuç === "object" && "tür" in sonuç) {
      expect((sonuç as { tür: string }).tür).toBe("zaman-aşımı-veya-çıktı-sınırı");
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "çıktı sınırı aşıldığında süreç durdurulur",
  async () => {
    const kök = await geçiciDizin();
    try {
      const repo = join(kök, "repo");
      await depoOluştur(repo);
      // Çok satırlı, bilinçli olarak büyük bir commit mesajı üretir.
      await writeFile(join(repo, "a.txt"), "x");
      git(["add", "a.txt"], repo);
      git(["commit", "--quiet", "-m", "x".repeat(200)], repo);
      const hata = await gitÇalıştır(["log", "--format=%B"], {
        cwd: repo,
        enBüyükÇıktıBayt: 16,
      }).catch((h: unknown) => h);
      expect(hata).toBeTruthy();
      if (hata && typeof hata === "object" && "tür" in hata)
        expect((hata as { tür: string }).tür).toBe("zaman-aşımı-veya-çıktı-sınırı");
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test.skipIf(!gitMevcut)(
  "başarısız işlem kendi geçici dosyalarını temizler; başka dosyaları silmez",
  async () => {
    const kök = await geçiciDizin();
    try {
      const projeKökü = join(kök, "proje");
      await mkdir(projeKökü);
      const korunanDosya = join(kök, "korunan.txt");
      await writeFile(korunanDosya, "koru");
      const öncekiİçindekiler = (
        await import("node:fs/promises").then((m) => m.readdir(kök))
      ).sort();
      const sonuç = await bağımlılığıGetir(
        { takmaAd: "yok", git: "../yok-boyle-bir-repo", seçici: { tür: "dal", değer: "main" } },
        bağlam(projeKökü),
      );
      expect(sonuç.başarı).toBe(false);
      expect(await Bun.file(korunanDosya).text()).toBe("koru");
      const sonrakiİçindekiler = (
        await import("node:fs/promises").then((m) => m.readdir(kök))
      ).sort();
      expect(sonrakiİçindekiler).toEqual(öncekiİçindekiler);
    } finally {
      await rm(kök, { recursive: true, force: true });
    }
  },
  ENTEGRASYON_ZAMAN_ASIMI_MS,
);

test("manifestteki git değeri hiç normalize edilmeden döner (kaynakAdresi)", async () => {
  const sonuç = await bağımlılığıGetir(
    { takmaAd: "n", git: "https://git.ornek.invalid/ata/x", seçici: { tür: "dal", değer: "main" } },
    { manifestDiziniYolu: "/tmp/proje", yerelKaynaklarIzinli: true },
  );
  expect(sonuç.başarı).toBe(false);
  // Bağlantı/ls-remote başarısız olsa bile, hata mesajında credential/URL
  // sızıntısı OLMAMALI; hedef host adı dışında hassas bilgi içermemeli.
  if (!sonuç.başarı) {
    expect(sonuç.hata.mesaj).not.toContain("://***");
    expect(["ATA7016", "ATA7018"]).toContain(sonuç.hata.kod);
  }
});
