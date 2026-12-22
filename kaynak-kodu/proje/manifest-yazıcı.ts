/**
 * `ata.proje` metnini üretir (yazma yönü; ayrıştırma `./manifest-ayrıştırıcı.ts`
 * içindedir — bkz. oradaki ortak sözcük/tırnak kuralları, `./sözcük.ts`).
 *
 * Bu aşamada (`ata başlat`) yalnızca minimal alan kümesi (ad/sürüm/kaynak/giriş)
 * üretilir; bağımlılık blokları henüz yazılmaz (A33/A34 kapsamı).
 */
export interface ManifestYazmaAlanları {
  readonly ad: string;
  readonly sürüm: string;
  readonly kaynak: string;
  readonly giriş: string;
}

/**
 * `ad` içindeki `\` ve `"` karakterlerini manifest sözcük çözümleyicisinin
 * desteklediği kaçışlarla (`\\`, `\"`) kodlar. Proje adı manifest tarafında
 * zaten kontrol karakteri içeremediğinden (bkz. `projeAdıHatası`) `\n`/`\r`/`\t`
 * kaçışları burada hiç oluşmaz.
 */
function yazıLiteraliniKaçışla(değer: string): string {
  return değer.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

/** Çıktı her zaman LF satır sonu ve BOM'suz UTF-8'tir. */
export function manifestYazısınıÜret(alanlar: ManifestYazmaAlanları): string {
  const satırlar = [
    "biçim 1",
    `ad "${yazıLiteraliniKaçışla(alanlar.ad)}"`,
    `sürüm "${yazıLiteraliniKaçışla(alanlar.sürüm)}"`,
    `kaynak "${yazıLiteraliniKaçışla(alanlar.kaynak)}"`,
    `giriş "${yazıLiteraliniKaçışla(alanlar.giriş)}"`,
  ];
  return `${satırlar.join("\n")}\n`;
}
