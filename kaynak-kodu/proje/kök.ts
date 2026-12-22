import { realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { projeKaynağınıOku } from "./kaynak.ts";
import { manifestiAyrıştır } from "./manifest-ayrıştırıcı.ts";
import type { ProjeBelgesi } from "./manifest-model.ts";

export const MANİFEST_DOSYA_ADI = "ata.proje";

/**
 * Proje kökü/manifest düzeyinde, kaynak-konumu olmayan hatalar. `../tanılama/tanı.ts`
 * içindeki `Tanı`'dan kasıtlı olarak ayrıdır: bu hatalar bir `.proje`/`.ata` metni
 * içindeki bir konumu değil, bir dosya sistemi yolunu işaret eder.
 */
export interface ProjeHatası {
  readonly kod: `ATA${number}`;
  readonly mesaj: string;
}

export type ProjeKöküSonucu =
  | {
      readonly tür: "bulundu";
      readonly kök: string;
      readonly manifestYolu: string;
      readonly belge: ProjeBelgesi;
    }
  | { readonly tür: "yok"; readonly kök: string }
  | { readonly tür: "geçersiz"; readonly hata: ProjeHatası };

function enoentMi(hata: unknown): boolean {
  return hata instanceof Error && "code" in hata && hata.code === "ENOENT";
}

function geçersiz(kod: ProjeHatası["kod"], mesaj: string): ProjeKöküSonucu {
  return { tür: "geçersiz", hata: { kod, mesaj } };
}

/**
 * Proje kökünü çözer. 0.3 davranışı KESİNDİR: yalnızca `çalışmaDizini`nin
 * KENDİSİ kök olarak kabul edilir. Üst dizinlere doğru otomatik `ata.proje`
 * araması YAPILMAZ — `projeler/uygulama/` içindeyken üstte `projeler/ata.proje`
 * bulunsa bile `uygulama/` kendi (henüz manifestsiz) kökü olarak değerlendirilir.
 *
 * Üç ayrı sonuç döner: "bulundu" (geçerli manifest), "yok" (manifest hiç yok —
 * bu bir HATA DEĞİLDİR, çağıran karar verir) ve "geçersiz" (kök dizinin kendisi
 * geçersiz, veya manifest var ama okunamıyor/ayrıştırılamıyor).
 */
export async function projeKöküÇöz(
  çalışmaDizini: string = process.cwd(),
): Promise<ProjeKöküSonucu> {
  let kök: string;
  try {
    kök = await realpath(resolve(çalışmaDizini));
    if (!(await stat(kök)).isDirectory())
      return geçersiz("ATA7008", `Proje kökü gerçek bir dizin olmalı: '${kök}'.`);
  } catch {
    return geçersiz(
      "ATA7008",
      `Proje kökü bulunamadı veya erişilemiyor: '${resolve(çalışmaDizini)}'.`,
    );
  }

  const manifestYolu = resolve(kök, MANİFEST_DOSYA_ADI);
  let manifestBilgisi;
  try {
    // `stat` (lstat değil) kasıtlı: bir manifest sembolik bağlantı üzerinden de
    // OKUNABİLİR (yalnızca `ata başlat`ın YAZMA hedefleri sembolik bağlantıyı
    // reddeder; bkz. ./başlat.ts).
    manifestBilgisi = await stat(manifestYolu);
  } catch (hata) {
    if (enoentMi(hata)) return { tür: "yok", kök };
    return geçersiz(
      "ATA7009",
      `'${MANİFEST_DOSYA_ADI}' okunamadı: '${manifestYolu}'. Dosya izinlerini kontrol edin.`,
    );
  }
  if (!manifestBilgisi.isFile())
    return geçersiz(
      "ATA7009",
      `'${MANİFEST_DOSYA_ADI}' normal bir dosya olmalı: '${manifestYolu}'.`,
    );

  let kaynak;
  try {
    kaynak = await projeKaynağınıOku(manifestYolu);
  } catch {
    return geçersiz(
      "ATA7009",
      `'${MANİFEST_DOSYA_ADI}' UTF-8 olarak okunamadı: '${manifestYolu}'. Dosyanın okuma iznini ve UTF-8 kodlamasını kontrol edin.`,
    );
  }
  const sonuç = manifestiAyrıştır(kaynak);
  if (!sonuç.belge) {
    const ilkTanı = sonuç.tanılar[0];
    return geçersiz(
      (ilkTanı?.kod as ProjeHatası["kod"] | undefined) ?? "ATA7009",
      ilkTanı?.mesaj ?? `'${MANİFEST_DOSYA_ADI}' ayrıştırılamadı: '${manifestYolu}'.`,
    );
  }
  return { tür: "bulundu", kök, manifestYolu, belge: sonuç.belge };
}
