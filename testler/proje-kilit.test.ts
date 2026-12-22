import { expect, test } from "bun:test";
import { kilitiAyrıştır } from "../kaynak-kodu/proje/kilit-ayrıştırıcı.ts";
import { projeKaynağıOluştur } from "../kaynak-kodu/proje/kaynak.ts";

function ayrıştır(içerik: string) {
  return kilitiAyrıştır(projeKaynağıOluştur("ata.kilit", içerik));
}
function kodlar(içerik: string): string[] {
  return ayrıştır(içerik).tanılar.map((t) => t.kod);
}

const COMMIT_P1 = "1111111111111111111111111111111111111111";
const COMMIT_P2 = "2222222222222222222222222222222222222222";

// ---------------------------------------------------------------------------
// Lock parser: geçerli biçimler
// ---------------------------------------------------------------------------

test("yalnız 'biçim 1' olan boş kilit dosyası geçerlidir", () => {
  const sonuç = ayrıştır("biçim 1\n");
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge).toEqual({ biçim: 1, kökBağımlılıkları: [], paketler: [] });
});

test("geçerli kök ve tek paket ayrıştırılır", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık matematik {",
    "        paket p1",
    '        etiket "v1.2.0"',
    "    }",
    "}",
    "",
    "paket p1 {",
    '    git "https://git.ornek.invalid/ata/matematik.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge).toEqual({
    biçim: 1,
    kökBağımlılıkları: [
      { takmaAd: "matematik", paket: "p1", seçici: { tür: "etiket", değer: "v1.2.0" } },
    ],
    paketler: [
      {
        ad: "p1",
        git: "https://git.ornek.invalid/ata/matematik.git",
        nesne: "sha1",
        commit: COMMIT_P1,
        bağımlılıklar: [],
      },
    ],
  });
});

test("geçerli transitif paket (paket-yerel bağımlılık) ayrıştırılır", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık matematik {",
    "        paket p1",
    '        etiket "v1.2.0"',
    "    }",
    "}",
    "",
    "paket p1 {",
    '    git "https://git.ornek.invalid/ata/matematik.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "",
    "    bağımlılık temel {",
    "        paket p2",
    '        etiket "v0.4.0"',
    "    }",
    "}",
    "",
    "paket p2 {",
    '    git "https://git.ornek.invalid/ata/temel.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P2}"`,
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.paketler.map((p) => p.ad)).toEqual(["p1", "p2"]);
  expect(sonuç.belge?.paketler[0]?.bağımlılıklar).toEqual([
    { takmaAd: "temel", paket: "p2", seçici: { tür: "etiket", değer: "v0.4.0" } },
  ]);
});

test("birden fazla kök içi paket/çoklu paket düğümü desteklenir", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık a {",
    "        paket p1",
    '        etiket "v1"',
    "    }",
    "    bağımlılık b {",
    "        paket p2",
    '        dal "main"',
    "    }",
    "}",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
    "paket p2 {",
    '    git "https://ornek.invalid/b.git"',
    '    nesne "sha256"',
    '    commit "' + "3".repeat(64) + '"',
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.paketler.map((p) => p.ad)).toEqual(["p1", "p2"]);
});

test("sha256 nesne formatı ve 64 karakterli commit geçerlidir", () => {
  const commit64 = "a".repeat(64);
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha256"',
    `    commit "${commit64}"`,
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.paketler[0]?.nesne).toBe("sha256");
});

// ---------------------------------------------------------------------------
// Lock validation
// ---------------------------------------------------------------------------

test("yinelenen paket düğümü ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/b.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P2}"`,
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("yinelenen bağımlılık kenarı (aynı kapsamda aynı alias) ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık a {",
    "        paket p1",
    '        etiket "v1"',
    "    }",
    "    bağımlılık a {",
    "        paket p1",
    '        etiket "v2"',
    "    }",
    "}",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("eksik paket hedefi ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık a {",
    "        paket p9",
    '        etiket "v1"',
    "    }",
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.belge).toBeNull();
  expect(sonuç.tanılar.some((t) => t.kod === "ATA7007" && t.mesaj.includes("p9"))).toBe(true);
});

test("eksik commit ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("bilinmeyen nesne formatı ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha384"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("yanlış uzunlukta/karakterde commit kimliği ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    '    commit "kisa"',
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("bilinmeyen üst seviye alan ATA7007 verir", () => {
  expect(kodlar('biçim 1\nyanlış "x"\n')).toContain("ATA7007");
});

test("bozuk süslü parantez (kapanmamış paket bloğu) ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("bozuk bağımlılık bloğu (eksik seçici) ATA7007 verir", () => {
  const içerik = [
    "biçim 1",
    "",
    "kök {",
    "    bağımlılık a {",
    "        paket p1",
    "    }",
    "}",
    "",
    "paket p1 {",
    '    git "https://ornek.invalid/a.git"',
    '    nesne "sha1"',
    `    commit "${COMMIT_P1}"`,
    "}",
    "",
  ].join("\n");
  expect(kodlar(içerik)).toContain("ATA7007");
});

test("boş paket tanımı (git/nesne/commit hepsi eksik) birden çok ATA7007 verir", () => {
  const içerik = ["biçim 1", "", "paket p1 {", "}", ""].join("\n");
  const kodListesi = kodlar(içerik);
  expect(kodListesi.filter((k) => k === "ATA7007").length).toBe(3);
});

test("boş bağımlılık tanımı (paket/seçici eksik) iki ATA7007 verir", () => {
  const içerik = ["biçim 1", "", "kök {", "    bağımlılık a {", "    }", "}", ""].join("\n");
  const kodListesi = kodlar(içerik);
  expect(kodListesi.filter((k) => k === "ATA7007").length).toBe(2);
});

test("desteklenmeyen biçim sürümü ATA7007 verir", () => {
  expect(kodlar("biçim 2\n")).toEqual(["ATA7007"]);
});

test("ilk satırı 'biçim' olmayan kilit dosyası ATA7007 verir", () => {
  expect(kodlar("kök {}\n")).toEqual(["ATA7007"]);
});
