# Ata Dil

<p align="center">
  <img src="görseller/ata-logo.svg" width="260" alt="Ata Dil - Foks Logosu" />
</p>
<p align="center"><i>Foks</i></p>

Ata Dil, Türkçe sözdizimine sahip statik tip denetimli küçük bir programlama dili ve yorumlayıcıdır. Proje hâlâ erken aşamadadır.

## Kurulum

### Windows

```powershell
irm https://github.com/ibodev1/ata/releases/latest/download/kur.ps1 | iex
ata sürüm
```

### Linux / macOS

```bash
curl -fsSL https://github.com/ibodev1/ata/releases/latest/download/kur.sh | sh
```

`~/.local/bin` PATH'inizde yoksa mevcut oturumda ekleyin; installer shell ayarlarını değiştirmez:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

Hızlı kurulum komutları GitHub Release üzerindeki installer scriptini doğrudan çalıştırır. İsterseniz scripti önce indirip inceleyerek çalıştırabilirsiniz. Installer binary'yi SHA-256 ile doğrular; checksum kod imzasının yerine geçmez.

### Kaldırma

Windows:

```powershell
irm https://github.com/ibodev1/ata/releases/latest/download/kaldir.ps1 | iex
```

Linux/macOS:

```bash
curl -fsSL https://github.com/ibodev1/ata/releases/latest/download/kaldir.sh | sh
```

## Hızlı başlangıç

Boş bir dizinde:

```bash
mkdir hesaplayici && cd hesaplayici
ata başlat
ata çalıştır kaynak/ana.ata
```

`ata başlat` mevcut çalışma dizininde doğrudan geliştirilmeye hazır bir proje oluşturur (path argümanı kabul etmez). Dizin adından proje adını türetir ve şu ağacı üretir:

```text
hesaplayici/
├── ata.proje
├── .gitignore
└── kaynak/
    └── ana.ata
```

Tek bir dosyayla denemek isterseniz proje dışında da çalışır — `merhaba.ata` dosyası oluşturun:

```ata
sabit ad = "Dünya"
"Merhaba {ad}!" yazdır
```

```bash
ata çalıştır merhaba.ata
```

## Modüller

Yerel modüller 0.2 serisinde kullanılabilir. Yukarıdaki `latest` kurulumları en son kararlı Ata Dil sürümünü indirir.

Aynı dizinde iki dosya oluşturun. `matematik.ata`:

```ata
işlev topla(a: sayı, b: sayı): sayı {
    a + b döndür
}
```

`ana.ata`:

```ata
"matematik" kullan

matematik::topla(10, 20) yazdır
```

`ata çalıştır ana.ata` çıktısı `30` olur. Depodan denemek için `bun run kaynak-kodu/cli/cli.ts çalıştır ana.ata` kullanabilirsiniz. Kullanım yoluna `.ata` eklenmez; yol, kullanan dosyaya göre çözülür.

Seçici kullanım `"matematik" içinden topla kullan`, takma ad ise `"matematik" mat olarak kullan` biçimindedir. Ayrıntılar [dil referansında](belgeler/dil-referansı.md#modüller); yapı tipi de kullanan çalıştırılabilir örnek [örnekler/modüller](örnekler/modüller/ana.ata) altında bulunur.

## Komutlar

```text
ata çalıştır <dosya>
ata denetle <dosya>
ata başlat
ata sürüm
ata yardım
```

`denetle`, giriş dosyasından erişilen bütün modülleri doğrular; kullanıcı kodunu çalıştırmaz. `çalıştır`, aynı doğrulamadan sonra bağımlılıkları ve giriş dosyasını çalıştırır. `başlat`, mevcut dizinde yeni bir proje oluşturur; var olan dosyaların üzerine yazmaz ve Git ile hiçbir şekilde etkileşmez (henüz `git init` çalıştırmaz, bağımlılık indirmez, `ata.kilit` üretmez — bkz. [proje dosyası referansı](belgeler/tanılar.md#proje-kökü-ve-ata-başlat-tanılarını-giderme)).

## Desteklenen platformlar

Windows x64, Linux x64, macOS Intel x64 ve macOS Apple Silicon arm64. Windows ARM64 ve Linux ARM64 henüz desteklenmiyor. Binary'ler henüz kod imzalı değildir; macOS notarization yoktur.

## Geliştirme

Bun **1.5.0** kullanılır. Ata Dil CLI'si artık tamamen Bun'ın AOT (ahead-of-time) derleme
API'siyle (`Bun.build()`, `compile.aot: true`) makine koduna derlenir; dağıtılan binary'ler
JIT içermez ve kullanıcı tarafında Bun kurulumu gerektirmez. `.ata` programları ise değişmeden
mevcut tree-walk yorumlayıcıyla çalışmaya devam eder — AOT yalnızca CLI/yorumlayıcı
uygulamasının kendisini derler.

```sh
bun ci
bun run check
bun run build
```

`check` tip, lint, biçim ve test kontrollerini çalıştırır. `build`, yerel platform için AOT
binary'sini `dağıtım/` altına üretir. `bun test --aot` test paketini derlenmiş (AOT) kod
üzerinden de çalıştırır; `check:release` bunu ek bir doğrulama adımı olarak içerir.

Bun 1.5'in AOT derlemesi yalnızca çalıştığı makinenin platformu için üretim yapabilir (çapraz
derleme desteklenmez); bu yüzden dört hedef platform (Windows x64, Linux x64, macOS Intel x64,
macOS Apple Silicon arm64) CI'da dört ayrı native runner'da ayrı ayrı derlenir ve bir
birleştirme işinde paketlenir — bkz. `.github/workflows/yayın.yml`. Yerelde `bun run
release:build` yalnızca o anki platformun release binary'sini `dağıtım/yayın/` altına üretir;
`bun run release:prepare` bunu derleyip installer dosyaları ve SHA-256 checksum'larıyla
(yalnızca o platform için) paketler. `check:release` bu zinciri, binary/yerel installer smoke
testleriyle birlikte çalıştırır. `dağıtım/` generated dosyalardır ve Git tarafından izlenmez.

## Dokümantasyon

- [Dil referansı](belgeler/dil-referansı.md)
- [Tanılar](belgeler/tanılar.md)
- [0.1.0 yayın notu](belgeler/sürümler/0.1.0.md)
- [0.2.0 yayın notu](belgeler/sürümler/0.2.0.md)

## Lisans

MIT — ayrıntılar için [LICENSE](LICENSE).
