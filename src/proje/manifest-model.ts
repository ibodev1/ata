import type { SemVerSürümü } from "./sürüm.ts";

// `ata.proje` için typed model. Discriminated union seçici, ileride dependency
// resolution aşamasında stringleri her yere dağıtmadan kullanılabilsin diye
// tek bir yerde tanımlanır; hem manifest hem de kilit modeli bunu paylaşır.
export type BağımlılıkSeçicisi =
  | { readonly tür: "etiket"; readonly değer: string }
  | { readonly tür: "dal"; readonly değer: string }
  | { readonly tür: "commit"; readonly değer: string };

export interface Bağımlılık {
  readonly takmaAd: string;
  readonly git: string;
  readonly seçici: BağımlılıkSeçicisi;
}

export interface ProjeBelgesi {
  readonly biçim: 1;
  readonly ad: string;
  readonly sürüm: SemVerSürümü;
  readonly kaynak: string;
  readonly giriş: string | null;
  readonly bağımlılıklar: readonly Bağımlılık[];
}
