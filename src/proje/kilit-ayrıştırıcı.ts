import type { Kaynak } from "../kaynak/kaynak.ts";
import type { Tanı } from "../tanılama/tanı.ts";
import { projeSözcüklereAyır } from "./sözcük.ts";
import type { ProjeTokeni } from "./sözcük.ts";
import type { BağımlılıkSeçicisi } from "./manifest-model.ts";
import type {
  KilitBağımlılığı,
  KilitBelgesi,
  KilitNesneFormatı,
  KilitPaketi,
} from "./kilit-model.ts";

// `ata.kilit` ayrıştırıcısı: manifest ile aynı küçük/strict DSL ailesini
// (bkz. ./sözcük.ts) kullanır ama kendi, ayrı yapısal modeline sahiptir.
// Manifest modeli kilit modeline zorla dönüştürülmez. Bu aşamada yalnız
// sözdizimi/yapısal doğrulama yapılır; lockfile üretimi, dependency çözme,
// Git/cache erişimi yoktur.

export interface KilitAyrıştırmaSonucu {
  readonly belge: KilitBelgesi | null;
  readonly tanılar: readonly Tanı[];
}

const SEÇİCİ_ANAHTARLARI = new Set(["etiket", "dal", "commit"]);
const NESNE_FORMATLARI = new Set<string>(["sha1", "sha256"]);
const NESNE_UZUNLUKLARI: Readonly<Record<string, number>> = { sha1: 40, sha256: 64 };

export function kilitiAyrıştır(kaynak: Kaynak): KilitAyrıştırmaSonucu {
  const sözcük = projeSözcüklereAyır(kaynak);
  const tanılar: Tanı[] = [...sözcük.tanılar];
  const tokenlar = sözcük.tokenlar;
  let i = 0;

  function bak(): ProjeTokeni {
    return tokenlar[i]!;
  }
  function tanıEkle(mesaj: string, token: ProjeTokeni): void {
    tanılar.push({ kod: "ATA7007", seviye: "hata", yol: kaynak.yol, mesaj, aralık: token.aralık });
  }
  function boşSatırlarıAtla(): void {
    while (bak().tür === "satır_sonu") i++;
  }
  function satıraVeyaBlokSonunaKadarAtla(): void {
    while (bak().tür !== "satır_sonu" && bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu")
      i++;
  }
  // Üst seviyede (hiçbir bloğun içinde değilken) kurtarma: başıboş bir '}' burada
  // anlamlı bir blok sonu değildir, sadece atlanması gereken bir tokendır. Üst
  // seviye döngü yalnız 'dosya_sonu'nda durduğundan, burada 'sağ_süslü'yü de
  // atlamak sonsuz döngüyü önler.
  function satırSonunaKadarAtla(): void {
    while (bak().tür !== "satır_sonu" && bak().tür !== "dosya_sonu") i++;
  }
  function ifadeSonunuDoğrula(): void {
    const token = bak();
    if (token.tür === "satır_sonu" || token.tür === "sağ_süslü" || token.tür === "dosya_sonu")
      return;
    tanıEkle("Bu satırda beklenmeyen ek içerik var.", token);
    satıraVeyaBlokSonunaKadarAtla();
  }
  function metinAlanınıOku(): { değer: string; token: ProjeTokeni } | null {
    const değerToken = bak();
    if (değerToken.tür !== "yazı") {
      tanıEkle('Metin değeri ("...") bekleniyor.', değerToken);
      return null;
    }
    i++;
    return { değer: değerToken.değer ?? "", token: değerToken };
  }

  boşSatırlarıAtla();
  const biçimSözcüğü = bak();
  if (biçimSözcüğü.tür !== "sözcük" || biçimSözcüğü.metin !== "biçim") {
    tanıEkle("Kilit dosyasının ilk anlamlı satırı 'biçim 1' olmalıdır.", biçimSözcüğü);
    return { belge: null, tanılar };
  }
  i++;
  const biçimDeğeri = bak();
  if (biçimDeğeri.tür !== "sayı") {
    tanıEkle("'biçim' alanı bir tam sayı değer almalıdır (örn. 'biçim 1').", biçimDeğeri);
    return { belge: null, tanılar };
  }
  i++;
  if (biçimDeğeri.metin !== "1") {
    tanıEkle(
      `Desteklenmeyen biçim sürümü: ${biçimDeğeri.metin}. Yalnızca 'biçim 1' desteklenir.`,
      biçimDeğeri,
    );
    return { belge: null, tanılar };
  }
  ifadeSonunuDoğrula();

  const kökBağımlılıkları: KilitBağımlılığı[] = [];
  const paketler: KilitPaketi[] = [];
  const paketAdları = new Set<string>();
  const paketReferansları: { id: string; token: ProjeTokeni }[] = [];
  let kökGörüldü = false;

  // "bağımlılık" anahtar sözcüğü çağıran tarafından zaten tüketilmiş olmalıdır
  // (kök bloğu ve paket bloğu arasında paylaşılır).
  function bağımlılığıAyrıştır(hedefListe: KilitBağımlılığı[], görülenAliaslar: Set<string>): void {
    const aliasToken = bak();
    if (aliasToken.tür !== "sözcük") {
      tanıEkle("Bağımlılık adı (takma ad) bekleniyor.", aliasToken);
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    if (görülenAliaslar.has(aliasToken.metin))
      tanıEkle(`Yinelenen bağımlılık kenarı: '${aliasToken.metin}'.`, aliasToken);
    else görülenAliaslar.add(aliasToken.metin);
    boşSatırlarıAtla();
    if (bak().tür !== "sol_süslü") {
      tanıEkle("'{' bekleniyor.", bak());
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    let paket: string | null = null;
    let seçiciTür: BağımlılıkSeçicisi["tür"] | null = null;
    let seçiciDeğer: string | null = null;
    boşSatırlarıAtla();
    while (bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu") {
      const alanSözcüğü = bak();
      if (alanSözcüğü.tür !== "sözcük") {
        tanıEkle("Beklenmeyen içerik; bir alan adı bekleniyor.", alanSözcüğü);
        satıraVeyaBlokSonunaKadarAtla();
        boşSatırlarıAtla();
        continue;
      }
      i++;
      if (alanSözcüğü.metin === "paket") {
        const hedefToken = bak();
        if (hedefToken.tür !== "sözcük") {
          tanıEkle("'paket' için bir paket adı bekleniyor.", hedefToken);
          satıraVeyaBlokSonunaKadarAtla();
          boşSatırlarıAtla();
          continue;
        }
        i++;
        if (paket !== null) tanıEkle("Yinelenen 'paket' alanı.", alanSözcüğü);
        else {
          paket = hedefToken.metin;
          paketReferansları.push({ id: hedefToken.metin, token: hedefToken });
        }
        ifadeSonunuDoğrula();
      } else if (SEÇİCİ_ANAHTARLARI.has(alanSözcüğü.metin)) {
        const okunan = metinAlanınıOku();
        if (!okunan) {
          satıraVeyaBlokSonunaKadarAtla();
          boşSatırlarıAtla();
          continue;
        }
        if (seçiciTür !== null) {
          tanıEkle(
            "Bir bağımlılıkta yalnızca bir seçici (etiket/dal/commit) belirtilebilir.",
            alanSözcüğü,
          );
        } else if (okunan.değer.length === 0) {
          tanıEkle(`'${alanSözcüğü.metin}' değeri boş olamaz.`, okunan.token);
        } else {
          seçiciTür = alanSözcüğü.metin as BağımlılıkSeçicisi["tür"];
          seçiciDeğer = okunan.değer;
        }
        ifadeSonunuDoğrula();
      } else {
        tanıEkle(`Bağımlılık içinde bilinmeyen alan: '${alanSözcüğü.metin}'.`, alanSözcüğü);
        satıraVeyaBlokSonunaKadarAtla();
      }
      boşSatırlarıAtla();
    }
    if (bak().tür === "dosya_sonu") {
      tanıEkle("Kapanmamış bağımlılık bloğu; '}' bekleniyor.", aliasToken);
    } else {
      i++; // '}'
      ifadeSonunuDoğrula();
    }
    if (paket === null) tanıEkle("Bağımlılık için 'paket' alanı zorunludur.", aliasToken);
    if (seçiciTür === null)
      tanıEkle("Bağımlılık için tam olarak bir seçici (etiket/dal/commit) zorunludur.", aliasToken);
    if (paket !== null && seçiciTür !== null) {
      hedefListe.push({
        takmaAd: aliasToken.metin,
        paket,
        seçici: { tür: seçiciTür, değer: seçiciDeğer! } as BağımlılıkSeçicisi,
      });
    }
  }

  function kökBloğunuAyrıştır(hedefListe: KilitBağımlılığı[]): void {
    boşSatırlarıAtla();
    if (bak().tür !== "sol_süslü") {
      tanıEkle("'{' bekleniyor.", bak());
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    const görülenAliaslar = new Set<string>();
    boşSatırlarıAtla();
    while (bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu") {
      const bağımlılıkSözcüğü = bak();
      if (bağımlılıkSözcüğü.tür === "sözcük" && bağımlılıkSözcüğü.metin === "bağımlılık") {
        i++;
        bağımlılığıAyrıştır(hedefListe, görülenAliaslar);
      } else {
        tanıEkle("'kök' içinde yalnız 'bağımlılık' blokları olabilir.", bağımlılıkSözcüğü);
        satıraVeyaBlokSonunaKadarAtla();
      }
      boşSatırlarıAtla();
    }
    if (bak().tür === "dosya_sonu")
      tanıEkle("Kapanmamış 'kök' bloğu; '}' bekleniyor.", biçimSözcüğü);
    else {
      i++;
      ifadeSonunuDoğrula();
    }
  }

  function paketBloğunuAyrıştır(): void {
    const idToken = bak();
    if (idToken.tür !== "sözcük") {
      tanıEkle("Paket adı bekleniyor.", idToken);
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    boşSatırlarıAtla();
    if (bak().tür !== "sol_süslü") {
      tanıEkle("'{' bekleniyor.", bak());
      satıraVeyaBlokSonunaKadarAtla();
      return;
    }
    i++;
    if (paketAdları.has(idToken.metin))
      tanıEkle(`Yinelenen paket düğümü: '${idToken.metin}'.`, idToken);
    else paketAdları.add(idToken.metin);

    let git: string | null = null;
    let nesneHam: string | null = null;
    let nesneToken: ProjeTokeni | null = null;
    let commitHam: string | null = null;
    const yerelBağımlılıklar: KilitBağımlılığı[] = [];
    const görülenAliaslar = new Set<string>();
    boşSatırlarıAtla();
    while (bak().tür !== "sağ_süslü" && bak().tür !== "dosya_sonu") {
      const alanSözcüğü = bak();
      if (alanSözcüğü.tür !== "sözcük") {
        tanıEkle("Beklenmeyen içerik; bir alan adı bekleniyor.", alanSözcüğü);
        satıraVeyaBlokSonunaKadarAtla();
        boşSatırlarıAtla();
        continue;
      }
      if (alanSözcüğü.metin === "bağımlılık") {
        i++;
        bağımlılığıAyrıştır(yerelBağımlılıklar, görülenAliaslar);
        boşSatırlarıAtla();
        continue;
      }
      i++;
      const okunan = metinAlanınıOku();
      if (!okunan) {
        satıraVeyaBlokSonunaKadarAtla();
        boşSatırlarıAtla();
        continue;
      }
      switch (alanSözcüğü.metin) {
        case "git":
          if (git !== null) tanıEkle("Yinelenen 'git' alanı.", alanSözcüğü);
          else if (okunan.değer.length === 0) tanıEkle("'git' adresi boş olamaz.", okunan.token);
          else git = okunan.değer;
          break;
        case "nesne":
          if (nesneHam !== null) tanıEkle("Yinelenen 'nesne' alanı.", alanSözcüğü);
          else {
            nesneHam = okunan.değer;
            nesneToken = okunan.token;
          }
          break;
        case "commit":
          if (commitHam !== null) tanıEkle("Yinelenen 'commit' alanı.", alanSözcüğü);
          else commitHam = okunan.değer;
          break;
        default:
          tanıEkle(`Paket içinde bilinmeyen alan: '${alanSözcüğü.metin}'.`, alanSözcüğü);
      }
      ifadeSonunuDoğrula();
      boşSatırlarıAtla();
    }
    if (bak().tür === "dosya_sonu") {
      tanıEkle("Kapanmamış paket bloğu; '}' bekleniyor.", idToken);
    } else {
      i++; // '}'
      ifadeSonunuDoğrula();
    }

    if (git === null) tanıEkle("Paket için 'git' alanı zorunludur.", idToken);
    let nesne: KilitNesneFormatı | null = null;
    if (nesneHam === null) tanıEkle("Paket için 'nesne' alanı zorunludur.", idToken);
    else if (!NESNE_FORMATLARI.has(nesneHam))
      tanıEkle(`Bilinmeyen nesne formatı: '${nesneHam}'.`, nesneToken!);
    else nesne = nesneHam as KilitNesneFormatı;
    if (commitHam === null) tanıEkle("Paket için 'commit' alanı zorunludur.", idToken);

    let commitGeçerli = false;
    if (commitHam !== null && nesne !== null) {
      const beklenenUzunluk = NESNE_UZUNLUKLARI[nesne]!;
      if (/^[0-9a-fA-F]+$/.test(commitHam) && commitHam.length === beklenenUzunluk)
        commitGeçerli = true;
      else
        tanıEkle(
          `Geçersiz commit kimliği: '${commitHam}' ('${nesne}' için ${beklenenUzunluk} onaltılık karakter bekleniyor).`,
          idToken,
        );
    }

    if (git !== null && nesne !== null && commitHam !== null && commitGeçerli) {
      paketler.push({
        ad: idToken.metin,
        git,
        nesne,
        commit: commitHam,
        bağımlılıklar: Object.freeze(yerelBağımlılıklar),
      });
    }
  }

  while (bak().tür !== "dosya_sonu") {
    boşSatırlarıAtla();
    if (bak().tür === "dosya_sonu") break;
    const alanToken = bak();
    if (alanToken.tür !== "sözcük") {
      tanıEkle("Beklenmeyen içerik; bir alan adı bekleniyor.", alanToken);
      satırSonunaKadarAtla();
      continue;
    }
    i++;
    if (alanToken.metin === "kök") {
      if (kökGörüldü) tanıEkle("Yinelenen 'kök' bloğu.", alanToken);
      kökGörüldü = true;
      kökBloğunuAyrıştır(kökBağımlılıkları);
    } else if (alanToken.metin === "paket") {
      paketBloğunuAyrıştır();
    } else {
      tanıEkle(`Bilinmeyen alan: '${alanToken.metin}'.`, alanToken);
      satırSonunaKadarAtla();
    }
  }

  for (const referans of paketReferansları) {
    if (!paketAdları.has(referans.id))
      tanıEkle(`Eksik paket hedefi: '${referans.id}' tanımlı değil.`, referans.token);
  }

  tanılar.sort((a, b) => a.aralık.başlangıç.ofset - b.aralık.başlangıç.ofset);
  if (tanılar.length > 0) return { belge: null, tanılar };
  return {
    belge: Object.freeze({
      biçim: 1,
      kökBağımlılıkları: Object.freeze(kökBağımlılıkları),
      paketler: Object.freeze(paketler),
    }),
    tanılar,
  };
}
