import type { Kaynak } from "../kaynak/kaynak.ts";
import { aralıkBul } from "../kaynak/konum.ts";
import type { KaynakAralığı } from "../kaynak/konum.ts";
import type { Tanı } from "../tanılama/tanı.ts";

// `ata.proje` ve `ata.kilit` ortak, küçük ve strict sözcük çözümleyicisi.
// Mevcut Ata Dil Chevrotain sözcük/ayrıştırıcısından tamamen bağımsızdır;
// manifest/lock anahtar sözcükleri (git, etiket, dal, commit, ad, sürüm, ...)
// Ata Dil'in kendi tanımlayıcı/ayrılmış sözcük alanına eklenmez.
export type ProjeTokenTürü =
  | "sözcük"
  | "yazı"
  | "sayı"
  | "sol_süslü"
  | "sağ_süslü"
  | "satır_sonu"
  | "dosya_sonu";

export interface ProjeTokeni {
  readonly tür: ProjeTokenTürü;
  /** Kaynaktaki ham metin (yazı için tırnaklar ve kaçışlarıyla birlikte). */
  readonly metin: string;
  /** Yalnız "yazı" token'ında: kaçışları çözülmüş, tırnaksız değer. */
  readonly değer?: string;
  readonly aralık: KaynakAralığı;
}

export interface ProjeSözcükSonucu {
  readonly tokenlar: readonly ProjeTokeni[];
  readonly tanılar: readonly Tanı[];
}

const TANIMLAYICI_DESENİ = /[\p{L}_][\p{L}\p{M}\p{Nd}_]*/uy;
const BOŞLUK_DESENİ = /[^\S\r\n]+/y;
const SATIR_SONU_DESENİ = /\r\n|\r|\n/y;
const SAYI_DESENİ = /[0-9]+/y;
const KAÇIŞLAR: Readonly<Record<string, string>> = {
  '"': '"',
  "\\": "\\",
  n: "\n",
  r: "\r",
  t: "\t",
};

/**
 * `ata.proje` / `ata.kilit` metnini token dizisine çevirir. Girdi, çağıran
 * tarafından ham (NFC normalize edilmemiş) okunmuş olmalıdır; span'ler bu ham
 * metin üzerinden hesaplanır.
 */
export function projeSözcüklereAyır(kaynak: Kaynak): ProjeSözcükSonucu {
  const { içerik, yol } = kaynak;
  const tokenlar: ProjeTokeni[] = [];
  const tanılar: Tanı[] = [];
  let ofset = 0;

  function tanıEkle(mesaj: string, başlangıç: number, bitiş: number): void {
    tanılar.push({
      kod: "ATA7001",
      seviye: "hata",
      yol,
      mesaj,
      aralık: aralıkBul(kaynak, başlangıç, bitiş),
    });
  }

  while (ofset < içerik.length) {
    SATIR_SONU_DESENİ.lastIndex = ofset;
    const satırSonu = SATIR_SONU_DESENİ.exec(içerik);
    if (satırSonu) {
      const başlangıç = ofset;
      ofset += satırSonu[0].length;
      tokenlar.push({
        tür: "satır_sonu",
        metin: satırSonu[0],
        aralık: aralıkBul(kaynak, başlangıç, ofset),
      });
      continue;
    }
    BOŞLUK_DESENİ.lastIndex = ofset;
    const boşluk = BOŞLUK_DESENİ.exec(içerik);
    if (boşluk) {
      ofset += boşluk[0].length;
      continue;
    }
    if (içerik.startsWith("//", ofset)) {
      let son = ofset + 2;
      while (son < içerik.length && içerik[son] !== "\r" && içerik[son] !== "\n") son++;
      ofset = son;
      continue;
    }
    const karakter = içerik[ofset]!;
    if (karakter === "{") {
      tokenlar.push({ tür: "sol_süslü", metin: "{", aralık: aralıkBul(kaynak, ofset, ofset + 1) });
      ofset += 1;
      continue;
    }
    if (karakter === "}") {
      tokenlar.push({ tür: "sağ_süslü", metin: "}", aralık: aralıkBul(kaynak, ofset, ofset + 1) });
      ofset += 1;
      continue;
    }
    if (karakter === '"') {
      const başlangıç = ofset;
      let son = ofset + 1;
      let değer = "";
      let sonlandırıldı = false;
      while (son < içerik.length) {
        const c = içerik[son]!;
        if (c === "\r" || c === "\n") break;
        if (c === '"') {
          son += 1;
          sonlandırıldı = true;
          break;
        }
        if (c === "\\") {
          const sıradaki = içerik[son + 1];
          if (sıradaki === undefined || sıradaki === "\r" || sıradaki === "\n") {
            son += 1;
            break;
          }
          const kaçış = KAÇIŞLAR[sıradaki];
          if (kaçış === undefined) {
            tanıEkle(
              `Geçersiz kaçış dizisi: \\${sıradaki}. Desteklenen kaçışlar: \\", \\\\, \\n, \\r, \\t.`,
              son,
              son + 2,
            );
            değer += sıradaki;
          } else {
            değer += kaçış;
          }
          son += 2;
          continue;
        }
        değer += c;
        son += 1;
      }
      if (!sonlandırıldı) {
        tanıEkle(
          "Yazı sonlandırılmadı; tek satırda kapanış çift tırnağı bekleniyor.",
          başlangıç,
          son,
        );
      }
      tokenlar.push({
        tür: "yazı",
        metin: içerik.slice(başlangıç, son),
        değer,
        aralık: aralıkBul(kaynak, başlangıç, son),
      });
      ofset = son;
      continue;
    }
    SAYI_DESENİ.lastIndex = ofset;
    const sayı = SAYI_DESENİ.exec(içerik);
    if (sayı) {
      tokenlar.push({
        tür: "sayı",
        metin: sayı[0],
        aralık: aralıkBul(kaynak, ofset, ofset + sayı[0].length),
      });
      ofset += sayı[0].length;
      continue;
    }
    TANIMLAYICI_DESENİ.lastIndex = ofset;
    const tanımlayıcı = TANIMLAYICI_DESENİ.exec(içerik);
    if (tanımlayıcı) {
      tokenlar.push({
        tür: "sözcük",
        metin: tanımlayıcı[0],
        aralık: aralıkBul(kaynak, ofset, ofset + tanımlayıcı[0].length),
      });
      ofset += tanımlayıcı[0].length;
      continue;
    }
    const kodNoktası = içerik.codePointAt(ofset)!;
    const uzunluk = kodNoktası > 0xffff ? 2 : 1;
    tanıEkle(
      `Geçersiz karakter: '${String.fromCodePoint(kodNoktası)}' burada kullanılamaz.`,
      ofset,
      ofset + uzunluk,
    );
    ofset += uzunluk;
  }
  tokenlar.push({
    tür: "dosya_sonu",
    metin: "",
    aralık: aralıkBul(kaynak, içerik.length, içerik.length),
  });
  tanılar.sort((a, b) => a.aralık.başlangıç.ofset - b.aralık.başlangıç.ofset);
  return { tokenlar, tanılar };
}
