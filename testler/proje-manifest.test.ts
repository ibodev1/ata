import { expect, test } from "bun:test";
import { manifestiAyrıştır } from "../kaynak-kodu/proje/manifest-ayrıştırıcı.ts";
import { projeKaynağıOluştur } from "../kaynak-kodu/proje/kaynak.ts";

function ayrıştır(içerik: string) {
  return manifestiAyrıştır(projeKaynağıOluştur("ata.proje", içerik));
}
function kodlar(içerik: string): string[] {
  return ayrıştır(içerik).tanılar.map((t) => t.kod);
}

// ---------------------------------------------------------------------------
// Manifest parse: geçerli biçimler
// ---------------------------------------------------------------------------

test("minimal manifest (ad/sürüm/kaynak) ayrıştırılır", () => {
  const sonuç = ayrıştır('biçim 1\nad "hesaplayici"\nsürüm "0.3.0"\nkaynak "kaynak"\n');
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge).toEqual({
    biçim: 1,
    ad: "hesaplayici",
    sürüm: { major: 0, minor: 3, patch: 0, önSürüm: [], yapı: [], ham: "0.3.0" },
    kaynak: "kaynak",
    giriş: null,
    bağımlılıklar: [],
  });
});

test("tüm alanlar ve bir bağımlılıkla tam manifest ayrıştırılır", () => {
  const içerik = [
    "biçim 1",
    'ad "hesaplayici"',
    'sürüm "0.3.0"',
    'kaynak "kaynak"',
    'giriş "ana.ata"',
    "",
    "bağımlılık matematik {",
    '    git "https://git.ornek.invalid/ata/matematik.git"',
    '    etiket "v1.2.0"',
    "}",
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge).toEqual({
    biçim: 1,
    ad: "hesaplayici",
    sürüm: { major: 0, minor: 3, patch: 0, önSürüm: [], yapı: [], ham: "0.3.0" },
    kaynak: "kaynak",
    giriş: "ana.ata",
    bağımlılıklar: [
      {
        takmaAd: "matematik",
        git: "https://git.ornek.invalid/ata/matematik.git",
        seçici: { tür: "etiket", değer: "v1.2.0" },
      },
    ],
  });
});

test("alanların sırası biçim dışında serbesttir", () => {
  const sonuç = ayrıştır(
    'biçim 1\nkaynak "kaynak"\nad "hesaplayici"\ngiriş "ana.ata"\nsürüm "0.3.0"\n',
  );
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.ad).toBe("hesaplayici");
});

test("boş satırlar ve yorumlar serbesttir", () => {
  const içerik = [
    "// Bu proje hesaplama yapar.",
    "biçim 1",
    "",
    "",
    'ad "hesaplayici"',
    "// Proje sürümü.",
    'sürüm "0.3.0"',
    "",
    'kaynak "kaynak"',
    "",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
});

test("CRLF satır sonları desteklenir", () => {
  const içerik = 'biçim 1\r\nad "hesaplayici"\r\nsürüm "0.3.0"\r\nkaynak "kaynak"\r\n';
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
});

test("son satırda newline olmaması geçerlidir", () => {
  const sonuç = ayrıştır('biçim 1\nad "hesaplayici"\nsürüm "0.3.0"\nkaynak "kaynak"');
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.kaynak).toBe("kaynak");
});

test("yazı içinde kaçan tırnak çözülür (proje adı)", () => {
  const sonuç = ayrıştır('biçim 1\nad "sat\\"ir"\nsürüm "0.3.0"\nkaynak "kaynak"\n');
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.ad).toBe('sat"ir');
});

test("tüm desteklenen kaçış dizileri çözülür (git adresi)", () => {
  const içerik = [
    "biçim 1",
    'ad "p"',
    'sürüm "0.3.0"',
    'kaynak "kaynak"',
    "",
    "bağımlılık x {",
    '    git "sat\\\\ir\\n\\t\\"test\\""',
    '    etiket "v1"',
    "}",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.bağımlılıklar[0]?.git).toBe('sat\\ir\n\t"test"');
});

test("Unicode proje adı NFC'ye normalize edilir", () => {
  // "Ölçüm" NFD biçiminde (O + combining diaeresis) yazılır, NFC'ye çevrilmelidir.
  const nfd = "O\u0308l\u00e7u\u0308m";
  const sonuç = ayrıştır(`biçim 1\nad "${nfd}"\nsürüm "0.3.0"\nkaynak "kaynak"\n`);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.ad).toBe("Ölçüm".normalize("NFC"));
  expect(sonuç.belge?.ad.length).toBe(5);
});

test("Unicode bağımlılık takma adı NFC'ye normalize edilir", () => {
  const nfd = "mu\u0308hendis"; // "mühendis" NFD
  const içerik = [
    "biçim 1",
    'ad "p"',
    'sürüm "0.3.0"',
    'kaynak "kaynak"',
    "",
    `bağımlılık ${nfd} {`,
    '    git "https://git.ornek.invalid/ata/x.git"',
    '    etiket "v1"',
    "}",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.bağımlılıklar[0]?.takmaAd).toBe("mühendis".normalize("NFC"));
});

test("birden fazla bağımlılık sırayla korunur", () => {
  const içerik = [
    "biçim 1",
    'ad "p"',
    'sürüm "0.3.0"',
    'kaynak "kaynak"',
    "",
    "bağımlılık temel {",
    '    git "ssh://git@ornek.invalid/ata/temel.git"',
    '    dal "gelistirme"',
    "}",
    "",
    "bağımlılık matematik {",
    '    git "https://git.ornek.invalid/ata/matematik.git"',
    '    commit "0123456789abcdef0123456789abcdef01234567"',
    "}",
  ].join("\n");
  const sonuç = ayrıştır(içerik);
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.bağımlılıklar.map((b) => b.takmaAd)).toEqual(["temel", "matematik"]);
  expect(sonuç.belge?.bağımlılıklar[0]?.seçici).toEqual({ tür: "dal", değer: "gelistirme" });
  expect(sonuç.belge?.bağımlılıklar[1]?.seçici).toEqual({
    tür: "commit",
    değer: "0123456789abcdef0123456789abcdef01234567",
  });
});

function tekBağımlılık(seçiciSatırı: string): string {
  return [
    "biçim 1",
    'ad "p"',
    'sürüm "0.3.0"',
    'kaynak "kaynak"',
    "",
    "bağımlılık x {",
    '    git "https://git.ornek.invalid/ata/x.git"',
    `    ${seçiciSatırı}`,
    "}",
  ].join("\n");
}

test.each([
  { satır: 'etiket "v1.2.0"', tür: "etiket" },
  { satır: 'dal "gelistirme"', tür: "dal" },
  { satır: 'commit "0123456789abcdef0123456789abcdef01234567"', tür: "commit" },
])("seçici türü desteklenir: %j", ({ satır, tür }) => {
  const sonuç = ayrıştır(tekBağımlılık(satır));
  expect(sonuç.tanılar).toEqual([]);
  expect(sonuç.belge?.bağımlılıklar[0]?.seçici.tür).toBe(tür);
});

// ---------------------------------------------------------------------------
// Manifest validation
// ---------------------------------------------------------------------------

const TEMEL = 'biçim 1\nad "p"\nsürüm "0.3.0"\nkaynak "kaynak"\n';

test("eksik 'ad' ATA7002 verir", () => {
  expect(kodlar('biçim 1\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7002"]);
});
test("eksik 'sürüm' ATA7002 verir", () => {
  expect(kodlar('biçim 1\nad "p"\nkaynak "kaynak"\n')).toEqual(["ATA7002"]);
});
test("eksik 'kaynak' ATA7002 verir", () => {
  expect(kodlar('biçim 1\nad "p"\nsürüm "0.3.0"\n')).toEqual(["ATA7002"]);
});
test("yinelenen 'ad' ATA7002 verir", () => {
  expect(kodlar(`${TEMEL}ad "ikinci"\n`)).toEqual(["ATA7002"]);
});
test("yinelenen 'sürüm' ATA7002 verir", () => {
  expect(kodlar(`${TEMEL}sürüm "0.4.0"\n`)).toEqual(["ATA7002"]);
});
test("yinelenen 'kaynak' ATA7002 verir", () => {
  expect(kodlar(`${TEMEL}kaynak "başka"\n`)).toEqual(["ATA7002"]);
});
test("yinelenen 'giriş' ATA7002 verir", () => {
  expect(kodlar(`${TEMEL}giriş "a.ata"\ngiriş "b.ata"\n`)).toEqual(["ATA7002"]);
});
test("yinelenen bağımlılık adı ATA7003 verir", () => {
  const içerik = `${TEMEL}\nbağımlılık x {\n    git "https://ornek.invalid/x.git"\n    etiket "v1"\n}\nbağımlılık x {\n    git "https://ornek.invalid/y.git"\n    dal "ana"\n}\n`;
  expect(kodlar(içerik)).toEqual(["ATA7003"]);
});
test("bilinmeyen üst seviye alan ATA7002 verir", () => {
  expect(kodlar(`${TEMEL}yanlış "x"\n`)).toEqual(["ATA7002"]);
});
test("desteklenmeyen biçim numarası ATA7002 verir", () => {
  expect(kodlar('biçim 2\nad "p"\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7002"]);
});
test("biçim metin değeri (sayı olmayan) ATA7002 verir", () => {
  expect(kodlar('biçim "1"\nad "p"\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7002"]);
});
test("ilk satırı 'biçim' olmayan manifest ATA7002 verir", () => {
  expect(kodlar('format 1\nad "p"\n')).toEqual(["ATA7002"]);
});
test("boş bağımlılık bloğu hem git hem seçici eksikliği ile ATA7004 verir", () => {
  const sonuç = kodlar(`${TEMEL}\nbağımlılık x {\n}\n`);
  expect(sonuç).toEqual(["ATA7004", "ATA7004"]);
});
test("eksik 'git' ATA7004 verir", () => {
  expect(kodlar(`${TEMEL}\nbağımlılık x {\n    etiket "v1"\n}\n`)).toEqual(["ATA7004"]);
});
test("eksik seçici ATA7004 verir", () => {
  expect(kodlar(`${TEMEL}\nbağımlılık x {\n    git "https://ornek.invalid/x.git"\n}\n`)).toEqual([
    "ATA7004",
  ]);
});
test("birden fazla seçici ATA7004 verir", () => {
  const içerik = `${TEMEL}\nbağımlılık x {\n    git "https://ornek.invalid/x.git"\n    etiket "v1"\n    dal "main"\n}\n`;
  expect(kodlar(içerik)).toEqual(["ATA7004"]);
});
test("geçersiz karakterli (invalid) takma ad sözcük hatası (ATA7001) üretir", () => {
  const içerik = `${TEMEL}\nbağımlılık foo-bar {\n    git "https://ornek.invalid/x.git"\n    etiket "v1"\n}\n`;
  expect(kodlar(içerik)).toContain("ATA7001");
});
test("ayrılmış sözcük takma ad olarak kullanılamaz (ATA7003)", () => {
  const içerik = `${TEMEL}\nbağımlılık işlev {\n    git "https://ornek.invalid/x.git"\n    etiket "v1"\n}\n`;
  expect(kodlar(içerik)).toEqual(["ATA7003"]);
});
test("boş proje adı ATA7003 verir", () => {
  expect(kodlar('biçim 1\nad ""\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7003"]);
});
test("baştan/sondan boşluklu proje adı ATA7003 verir", () => {
  expect(kodlar('biçim 1\nad " p "\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7003"]);
});
test("kontrol karakterli proje adı ATA7003 verir", () => {
  expect(kodlar('biçim 1\nad "a\u0001b"\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toEqual(["ATA7003"]);
});
test("128 kod noktasını aşan proje adı ATA7003 verir", () => {
  const uzunAd = "a".repeat(129);
  expect(kodlar(`biçim 1\nad "${uzunAd}"\nsürüm "0.3.0"\nkaynak "kaynak"\n`)).toEqual(["ATA7003"]);
});
test("geçersiz SemVer ATA7005 verir", () => {
  expect(kodlar('biçim 1\nad "p"\nsürüm "0.3"\nkaynak "kaynak"\n')).toEqual(["ATA7005"]);
});
test("geçersiz 'kaynak' yolu ATA7006 verir", () => {
  expect(kodlar('biçim 1\nad "p"\nsürüm "0.3.0"\nkaynak "/kaynak"\n')).toEqual(["ATA7006"]);
});
test("geçersiz 'giriş' yolu ATA7006 verir", () => {
  expect(kodlar(`${TEMEL}giriş "../ana.ata"\n`)).toEqual(["ATA7006"]);
});
test("aynı satırda beklenmeyen ek içerik ATA7002 verir", () => {
  expect(kodlar(`biçim 1\nad "p" fazladan\nsürüm "0.3.0"\nkaynak "kaynak"\n`)).toEqual(["ATA7002"]);
});
test("sonlandırılmamış yazı ATA7001 verir", () => {
  expect(kodlar('biçim 1\nad "p\nsürüm "0.3.0"\nkaynak "kaynak"\n')).toContain("ATA7001");
});
test("geçersiz karakter ATA7001 verir", () => {
  expect(kodlar('biçim 1\nad "p"\nsürüm "0.3.0"\nkaynak "kaynak"\n@\n')).toContain("ATA7001");
});

// ---------------------------------------------------------------------------
// Tanı span / konum
// ---------------------------------------------------------------------------

test("yinelenen 'ad' tanısı ikinci bildirimi işaretler", () => {
  const sonuç = ayrıştır('biçim 1\nad "ilk"\nad "ikinci"\nsürüm "0.3.0"\nkaynak "kaynak"\n');
  const tanı = sonuç.tanılar[0]!;
  expect(tanı.aralık.başlangıç.satır).toBe(3);
});

test("bilinmeyen alan tanısı alanın tokenını işaretler", () => {
  const sonuç = ayrıştır('biçim 1\nisim "hesap"\nad "p"\nsürüm "0.3.0"\nkaynak "kaynak"\n');
  const tanı = sonuç.tanılar.find((t) => t.kod === "ATA7002")!;
  expect(tanı.aralık.başlangıç.satır).toBe(2);
  expect(tanı.aralık.başlangıç.sütun).toBe(1);
});
