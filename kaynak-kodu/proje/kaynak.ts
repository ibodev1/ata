import type { Kaynak } from "../kaynak/kaynak.ts";

// Proje dosyası (ata.proje) ve kilit dosyası (ata.kilit) kaynağı .ata kaynak
// normalizasyonuna (NFC) körü körüne bağlanmaz: git adresleri ve path değerleri
// aynen korunmalıdır. Yalnızca UTF-8 çözümü yapılır; seçici alanlar (ör. proje
// adı, bağımlılık takma adı) ayrıştırıcı tarafından tek tek NFC'ye çevrilir.
export function projeKaynağıOluştur(yol: string, içerik: string): Kaynak {
  return Object.freeze({ yol, içerik });
}

export async function projeKaynağınıOku(yol: string): Promise<Kaynak> {
  const baytlar = await Bun.file(yol).arrayBuffer();
  const içerik = new TextDecoder("utf-8", { fatal: true }).decode(baytlar);
  return projeKaynağıOluştur(yol, içerik);
}
