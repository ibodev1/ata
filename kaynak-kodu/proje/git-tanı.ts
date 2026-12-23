/**
 * Git altyapısının ATA7xxx ailesi: kaynak-konumu olmayan, bir dosya sistemi
 * yolunu/Git işlemini işaret eden hatalar (bkz. `../tanılama/tanı.ts`'teki
 * `Tanı` ile karşılaştırma: aynı neden `./kök.ts`'teki `ProjeHatası`).
 *
 * Kod tahsisi (A32'nin ATA7001–ATA7011'inden devam eder):
 * - ATA7012: Git executable bulunamadı.
 * - ATA7013: Git sürümü veya gerekli bir Git yeteneği desteklenmiyor.
 * - ATA7014: Desteklenmeyen Git kaynak adresi/protokolü.
 * - ATA7015: Geçersiz etiket/dal/commit selector.
 * - ATA7016: Kaynak repository bulunamadı veya erişilemiyor.
 * - ATA7017: Git clone/fetch işlemi başarısız.
 * - ATA7018: Zaman aşımı veya çıktı boyutu sınırı aşıldı.
 * - ATA7019: İstenen commit repository'de bulunamadı.
 * - ATA7020: Checkout başarısız veya HEAD doğrulaması tutmadı.
 * - ATA7021: Git object formatı desteklenmiyor/tanınmıyor.
 * - ATA7022: Güvenli staging hazırlığı veya temizleme başarısız.
 */
export interface GitHatası {
  readonly kod:
    | "ATA7012"
    | "ATA7013"
    | "ATA7014"
    | "ATA7015"
    | "ATA7016"
    | "ATA7017"
    | "ATA7018"
    | "ATA7019"
    | "ATA7020"
    | "ATA7021"
    | "ATA7022";
  readonly mesaj: string;
}

export class GitAltyapıHatası extends Error {
  readonly kod: GitHatası["kod"];
  constructor(kod: GitHatası["kod"], mesaj: string) {
    super(mesaj);
    this.kod = kod;
  }
  /** `GitHatası` arayüzüyle (ör. `gitHatasıMı`) uyumluluk için; `Error.message`'ın takma adı. */
  get mesaj(): string {
    return this.message;
  }
}

export function gitHatasıOluştur(kod: GitHatası["kod"], mesaj: string): GitAltyapıHatası {
  return new GitAltyapıHatası(kod, mesaj);
}

export function gitHatasıMı(değer: unknown): değer is GitHatası {
  return typeof değer === "object" && değer !== null && "kod" in değer && "mesaj" in değer;
}

const ANSI_KAÇIŞ_DESENİ =
  // eslint-disable-next-line no-control-regex -- ANSI/terminal kaçış dizilerinin kendisi kontrol karakteri içerir; temizlenen budur.
  /[\u001b\u009b][[\]()#;?]*(?:(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-PR-TZcf-ntqry=><~])/g;
const KONTROL_KARAKTER_DESENİ = /\p{Cc}/gu;
// `şema://kullanıcı[:parola]@host` biçimindeki URL userinfo'sunu maskeler
// (https, ssh, veya Git çıktısında görünebilecek başka bir şema için).
const URL_CREDENTIAL_DESENİ = /([A-Za-z][A-Za-z0-9+.-]*:\/\/)[^/\s@]+@/g;
const EN_FAZLA_TANI_UZUNLUĞU = 600;

/**
 * Git stderr/stdout içeriğini kullanıcıya göstermeden önce güvenli hâle
 * getirir: ANSI/terminal kaçış dizileri ve kontrol karakterleri silinir,
 * URL userinfo'sundaki olası credential/token maskelenir, uzunluk sınırlanır.
 * Git'in ham çıktısı asla olduğu gibi bir tanıya yapıştırılmamalı.
 */
export function gitÇıktısınıTemizle(ham: string): string {
  const temiz = ham
    .replace(ANSI_KAÇIŞ_DESENİ, "")
    .replace(KONTROL_KARAKTER_DESENİ, " ")
    .replace(URL_CREDENTIAL_DESENİ, "$1***@")
    .trim();
  const tekSatır = temiz.replace(/\s+/g, " ");
  return tekSatır.length > EN_FAZLA_TANI_UZUNLUĞU
    ? `${tekSatır.slice(0, EN_FAZLA_TANI_UZUNLUĞU)}…`
    : tekSatır;
}

/** Hata mesajına eklemeden önce bir Git adresindeki olası credential'ı maskeler. */
export function gitAdresiniMaskele(adres: string): string {
  return adres.replace(URL_CREDENTIAL_DESENİ, "$1***@");
}
