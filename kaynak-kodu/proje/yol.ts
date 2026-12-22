// `kaynak` ve `giriş` manifest alanları için göreli, '/'' tabanlı path
// doğrulaması. Modül import yollarından (bkz. ../modüller/yol.ts) kasıtlı
// olarak ayrı tutulur: kurallar ve mesajlar manifest alanlarına özgüdür ve
// `giriş` ayrıca açık '.ata' uzantısı zorunlu kılar. Değer burada hiçbir
// şekilde normalize edilmez; yalnız sözdizimi/kapsam doğrulanır.
function göreliProjeYoluHatası(yol: string, alan: "kaynak" | "giriş"): string | null {
  if (yol.length === 0) return `'${alan}' yolu boş olamaz.`;
  if (yol.startsWith("/")) return `'${alan}' yolu mutlak olamaz; göreli bir yol belirtin.`;
  if (/^[A-Za-z]:/.test(yol)) return `'${alan}' yolunda sürücü harfi kullanılamaz.`;
  if (yol.includes("\\")) return `'${alan}' yolunda yalnız '/' ayırıcı kullanılabilir.`;
  if (yol.includes(":")) return `'${alan}' yolu bir URL/scheme içeremez.`;
  if (/\p{Cc}/u.test(yol)) return `'${alan}' yolunda kontrol karakteri kullanılamaz.`;
  const parçalar = yol.split("/");
  if (parçalar.some((parça) => parça.length === 0))
    return `'${alan}' yolunda boş segment kullanılamaz.`;
  if (parçalar.some((parça) => parça === "." || parça === ".."))
    return `'${alan}' yolu proje kökü dışına çıkamaz.`;
  return null;
}

export function kaynakYoluHatası(yol: string): string | null {
  return göreliProjeYoluHatası(yol, "kaynak");
}

export function girişYoluHatası(yol: string): string | null {
  const temel = göreliProjeYoluHatası(yol, "giriş");
  if (temel) return temel;
  if (!yol.endsWith(".ata")) return "'giriş' yolu '.ata' uzantılı bir dosya belirtmelidir.";
  return null;
}
