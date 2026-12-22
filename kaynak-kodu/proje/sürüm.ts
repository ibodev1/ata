// SemVer 2.0.0 doğrulaması; üçüncü taraf paket eklenmeden küçük bir internal
// model/ayrıştırıcıdır. Build metadata precedence hesabına dahil edilmez; bu
// yüzden ayrı tutulur ve kendi başına karşılaştırmada kullanılmaz.
export interface SemVerSürümü {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly önSürüm: readonly string[];
  readonly yapı: readonly string[];
  readonly ham: string;
}

// semver.org'un resmi ABNF'sine karşılık gelen, elle yazılmış doğrulama deseni.
// Majör/minör/patch ve pre-release sayısal tanımlayıcılarda başta sıfır
// reddedilir ("0" hariç); pre-release/build tanımlayıcıları boş olamaz.
const SEMVER_DESENİ =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function semVerAyrıştır(ham: string): SemVerSürümü | null {
  const eşleşme = SEMVER_DESENİ.exec(ham);
  if (!eşleşme) return null;
  const [, majorMetni, minorMetni, patchMetni, önSürümMetni, yapıMetni] = eşleşme;
  return Object.freeze({
    major: Number(majorMetni),
    minor: Number(minorMetni),
    patch: Number(patchMetni),
    önSürüm: Object.freeze(önSürümMetni ? önSürümMetni.split(".") : []),
    yapı: Object.freeze(yapıMetni ? yapıMetni.split(".") : []),
    ham,
  });
}
