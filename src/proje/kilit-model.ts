import type { BağımlılıkSeçicisi } from "./manifest-model.ts";

// `ata.kilit` için typed model. Seçici, manifest ile aynı discriminated
// union'ı paylaşır; `p1`/`p2` gibi paket adları gerçek dependency kimliği
// değil, yalnız bu belge içindeki düğüm referanslarıdır (bkz. Aşama 28 §23).
export type KilitNesneFormatı = "sha1" | "sha256";

export interface KilitBağımlılığı {
  readonly takmaAd: string;
  readonly paket: string;
  readonly seçici: BağımlılıkSeçicisi;
}

export interface KilitPaketi {
  readonly ad: string;
  readonly git: string;
  readonly nesne: KilitNesneFormatı;
  readonly commit: string;
  readonly bağımlılıklar: readonly KilitBağımlılığı[];
}

export interface KilitBelgesi {
  readonly biçim: 1;
  readonly kökBağımlılıkları: readonly KilitBağımlılığı[];
  readonly paketler: readonly KilitPaketi[];
}
