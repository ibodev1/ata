# Tanı kodları

Tanılar kaynak yolu, konum, kod ve Türkçe açıklama taşır. `ATA1xxx` sözcük çözümleme, `ATA2xxx` ayrıştırma, `ATA3xxx` isim/tip adı çözümleme, `ATA4xxx` tip/anlamsal denetim, `ATA5xxx` çalışma zamanı ailesidir. `ATA6xxx` modül kullanımı ailesidir; bildirim konumu, yerel yollar, yükleme, döngüler, dışarı açık adlara erişim ve kullanım bağlamaları doğrulanır. `ATA7xxx` `ata.proje` (proje dosyası), `ata.kilit` (kilit dosyası), proje kökü çözümlemesi, `ata başlat` ve Git bağımlılık getirme altyapısı ailesidir. `ata.proje`/`ata.kilit` mevcut `.ata` sözcük/ayrıştırıcısından tamamen bağımsız, küçük ve strict ayrı bir DSL ile ayrıştırılır; bu ikisi henüz CLI/modül/çalışma zamanına bağlanmaz. Proje kökü çözümlemesi (`ATA7008`/`ATA7009`), `ata başlat` (`ATA7003`/`ATA7010`/`ATA7011`) ve Git fetcher (`ATA7012`–`ATA7022`) ise bir kaynak konumu DEĞİL bir dosya sistemi yolu/Git işlemi taşır; bu üçü `${kod} (hata): ${mesaj}` biçiminde, konum bloğu olmadan basılır. Git fetcher henüz hiçbir CLI komutuna (`ata getir` dahil) veya lockfile/resolver'a bağlı değildir; yalnızca iç bir API'dir. `denetle` erişilen modülleri bağımlılıklar önce olacak şekilde analiz eder; ad alanı/seçici değer ve tip bağlamalarında nominal kimliği korur. `çalıştır` bütün bağımlılıklar statik olarak başarılıysa modülleri bağımlılıklar önce olacak şekilde bir kez yürütür. CLI kullanım, dosya uzantısı ve giriş dosyasının/UTF-8'in okuma hataları da kod taşımayan Türkçe mesajlardır. Başarı çıkışı 0, Ata/CLI hatası 1'dir.

Tablo kaynakta kullanılan bütün kodları kapsar. Bir kod aynı denetim kuralının farklı bağlamlarında kullanılabilir. Çalışma zamanı ortam/durum tanıları savunma denetimlerini de kapsar; normal statik denetimden geçmiş kaynakta her birinin oluşması beklenmez.

| Kod     | Kısa anlam                                                    | Aşama      |
| ------- | ------------------------------------------------------------- | ---------- |
| ATA1001 | Geçersiz karakter                                             | Sözcük     |
| ATA1002 | Kapanmamış yazı / yerleştirme                                 | Sözcük     |
| ATA1003 | Geçersiz kaçış                                                | Sözcük     |
| ATA1004 | Kapanmamış blok yorumu                                        | Sözcük     |
| ATA2001 | Geçersiz sözdizimi                                            | Ayrıştırma |
| ATA2002 | Güvenli olmayan tam sayı / sonlu olmayan sayı literali        | Ayrıştırma |
| ATA3001 | Tanımsız değer adı                                            | İsim       |
| ATA3002 | Aynı kapsamda yinelenen değer/işlev adı                       | İsim       |
| ATA3003 | Yinelenen parametre                                           | İsim       |
| ATA3004 | Tanımsız tip adı                                              | İsim       |
| ATA3005 | Yinelenen yapı/seçenek tip adı                                | İsim       |
| ATA4001 | Bildirim, atama, liste veya alan tip uyuşmazlığı              | Tip        |
| ATA4002 | Mantık olmayan koşul                                          | Tip        |
| ATA4003 | Değişmez bağa atama                                           | Tip        |
| ATA4004 | Yanlış argüman sayısı                                         | Tip        |
| ATA4005 | Yanlış argüman tipi                                           | Tip        |
| ATA4006 | Dönüş değeri/tipi uyuşmazlığı                                 | Tip        |
| ATA4007 | Bütün yollarda dönüş sağlanmıyor                              | Tip        |
| ATA4008 | Başlangıç değerinden tip çıkarılamıyor                        | Tip        |
| ATA4009 | İşlev olmayan değeri çağırma                                  | Tip        |
| ATA4010 | İşlevi değer olarak kullanma                                  | Tip        |
| ATA4011 | İşleç operand tipi uyuşmazlığı                                | Tip        |
| ATA4012 | Liste olmayan döngü hedefi                                    | Tip        |
| ATA4013 | İşlev dışında dönüş                                           | Tip        |
| ATA4014 | İç içe isteğe bağlı tip                                       | Tip        |
| ATA4015 | Hiç sonucunu yazdırma                                         | Tip        |
| ATA4016 | Hiç sonucunu yazıya yerleştirme                               | Tip        |
| ATA4017 | Eksik yapı alanı                                              | Tip        |
| ATA4018 | Yinelenen yapı alanı                                          | Tip        |
| ATA4019 | Bilinmeyen yapı alanı                                         | Tip        |
| ATA4020 | Yapı gerektiren erişim/oluşturma                              | Tip        |
| ATA4021 | Liste olmayan indeksleme hedefi                               | Tip        |
| ATA4022 | Sayı olmayan indeks                                           | Tip        |
| ATA4023 | Boş seçenek bildirimi                                         | Tip        |
| ATA4024 | Yinelenen seçenek üyesi                                       | Tip        |
| ATA4025 | Seçenek olmayan tipte üye erişimi                             | Tip        |
| ATA4026 | Bilinmeyen seçenek üyesi                                      | Tip        |
| ATA4027 | Seçenek olmayan eşleştirme hedefi                             | Tip        |
| ATA4028 | Farklı seçenek tipinden desen                                 | Tip        |
| ATA4029 | Yinelenen eşleştirme deseni                                   | Tip        |
| ATA4030 | Eksik eşleştirme kolları                                      | Tip        |
| ATA4031 | Birden fazla diğer kolu                                       | Tip        |
| ATA4032 | Son sırada olmayan diğer kolu                                 | Tip        |
| ATA4033 | Ulaşılamaz diğer kolu                                         | Tip        |
| ATA4034 | Değer tipi/konumunda geçersiz hiç kullanımı                   | Tip        |
| ATA4035 | Modül ad alanının normal değer olarak kullanılması            | Tip        |
| ATA5001 | Sıfıra bölme                                                  | Çalışma    |
| ATA5002 | Sıfıra göre kalan                                             | Çalışma    |
| ATA5003 | Sonlu olmayan aritmetik sonuç                                 | Çalışma    |
| ATA5004 | Ortam bağlama/arama/atama sorunu                              | Çalışma    |
| ATA5005 | Beklenmeyen değer veya yürütme durumu                         | Çalışma    |
| ATA5006 | Çağrı derinliği sınırı                                        | Çalışma    |
| ATA5007 | Girdi okunamadı                                               | Çalışma    |
| ATA5008 | Güvenli tam sayı olmayan doğrudan indeks                      | Çalışma    |
| ATA5009 | Sınır dışı doğrudan indeks                                    | Çalışma    |
| ATA6001 | Modül dosyası bulunamadı                                      | Modül      |
| ATA6002 | Geçersiz modül yolu / normal dosya olmayan hedef              | Modül      |
| ATA6003 | Döngüsel modül bağımlılığı (kendini kullanma dahil)           | Modül      |
| ATA6004 | Modülde erişilebilir export adı bulunamadı                    | Modül      |
| ATA6005 | Geçersiz varsayılan modül ad alanı                            | Modül      |
| ATA6006 | Geçersiz konumda kullan bildirimi                             | Ön yüz     |
| ATA6007 | Aynı canonical modül/export için yinelenen bağlama            | Modül      |
| ATA6008 | Modül okuma / UTF-8 / kanonikleştirme hatası                  | Modül      |
| ATA7001 | Proje/kilit dosyası sözcük hatası                             | Proje      |
| ATA7002 | Proje dosyası biçim/alan hatası                               | Proje      |
| ATA7003 | Proje adı veya bağımlılık adı (takma ad) hatası               | Proje      |
| ATA7004 | Bağımlılık bildirimi / seçici hatası                          | Proje      |
| ATA7005 | Geçersiz SemVer 2.0.0 sürümü                                  | Proje      |
| ATA7006 | Geçersiz `kaynak`/`giriş` yolu                                | Proje      |
| ATA7007 | Kilit dosyası yapı hatası                                     | Kilit      |
| ATA7008 | Geçersiz proje kökü                                           | Proje kökü |
| ATA7009 | Proje manifesti okunamadı (dosya sistemi)                     | Proje kökü |
| ATA7010 | `ata başlat` hedefi kullanılamaz (çakışma/sembolik bağlantı)  | Başlatma   |
| ATA7011 | Proje oluşturma veya geri alma sırasında dosya sistemi hatası | Başlatma   |
| ATA7012 | Git executable bulunamadı veya sürümü sorgulanamadı           | Git        |
| ATA7013 | Git sürümü veya gerekli bir Git yeteneği desteklenmiyor       | Git        |
| ATA7014 | Desteklenmeyen Git kaynak adresi/protokolü                    | Git        |
| ATA7015 | Geçersiz veya bulunamayan etiket/dal/commit selector          | Git        |
| ATA7016 | Kaynak repository bulunamadı veya erişilemiyor                | Git        |
| ATA7017 | Git clone/fetch işlemi başarısız                              | Git        |
| ATA7018 | Zaman aşımı veya çıktı boyutu sınırı aşıldı                   | Git        |
| ATA7019 | İstenen commit repository'de bulunamadı veya commit değil     | Git        |
| ATA7020 | Checkout başarısız veya HEAD doğrulaması tutmadı              | Git        |
| ATA7021 | Git object formatı desteklenmiyor/tanınmıyor                  | Git        |
| ATA7022 | Güvenli staging hazırlığı veya temizleme başarısız            | Git        |

`denetle` yorumlayıcıyı çalıştırmaz. Örneğin `1 / 0 yazdır` denetimden geçer; `çalıştır` ATA5001 üretir. Çalışma zamanı hatası öncesindeki program çıktıları korunur.

## Modül tanılarını giderme

- `ATA6001`: Kullanan dosyanın gerçek dizinine göre hedef `.ata` dosyasının varlığını kontrol edin. Bozuk bağlantı da bu tanıyı üretebilir.
- `ATA6002`: Uzantısız göreli yol ve `/` ayırıcı kullanın; hedef normal dosya olmalıdır. Mutlak yol, URL/scheme, backslash, boş segment ve açık uzantı geçersizdir.
- `ATA6003`: Döngüyü kapatan kullanımı kaldırın. Mesajdaki zincir kendini kullanmayı da gösterir.
- `ATA6004`: Adın hedef dosyanın kendi dışarı açık bildirimi olduğunu ve değer/tip bağlamına uygun kullanıldığını kontrol edin. `değişken`, yerleşikler ve yeniden dışa aktarılmayan içe alınmış adlar dışarı açık değildir.
- `ATA6005`: Varsayılan ad geçersizse açık takma ad veya seçici kullanım kullanın; örneğin `"foo-bar" fb olarak kullan`.
- `ATA6006`: Kullanım bildirimlerini yalnızca dosyanın başındaki üst seviye kullanım bölümüne taşıyın; yorum ve boş satırlar bu bölümü sonlandırmaz.
- `ATA6007`: Aynı modül için ikinci ad alanını veya aynı modülün aynı dışarı açık adının ikinci seçici kullanımını kaldırın. Ad alanı + seçici kullanım geçerlidir. Farklı bağların normal isim çakışmaları `ATA3002`/`ATA3005` ile tanılanır.
- `ATA6008`: Dosya okuma izinlerini ve UTF-8 kodlamasını kontrol edin; dosya yolunun kanonikleştirilmesi sırasında oluşan erişim/I/O hataları da bu koddadır.
- `ATA4035`: Ad alanını normal değer gibi kullanmayın; `matematik yazdır` yerine dışarı açık bir üyeye `matematik::üye` biçiminde erişin.

Modülün ayrıştırma, isim/tip ve çalışma zamanı tanıları kendi kaynak dosyasında gösterilir. Eksik, okunamayan veya geçersiz hedef ise kullanan dosyanın yol literalinde tanılanır. `ATA6004` istenen ad/son segmenti, `ATA6005` varsayılan adın üretildiği yol literalini, `ATA6007` ikinci bağlamayı işaretler. İçe alınan işlev gövdesindeki hata işlevin dosyasında, argüman değerlendirme hatası çağıran dosyada kalır.

## Proje ve kilit dosyası tanılarını giderme

`ata.proje` ve `ata.kilit`, `.ata` kaynak dosyalarından ayrı bir sözcük/ayrıştırıcıyla okunur; span'ler ham (NFC normalize edilmemiş) dosya metni üzerinden hesaplanır. Bu aşamada bu tanılar yalnızca ayrıştırma/model doğrulamasıdır; CLI, modül yükleyici veya çalışma zamanıyla bağlantılı değildir.

- `ATA7001`: Geçersiz karakter, sonlandırılmamış yazı veya desteklenmeyen kaçış dizisi. Desteklenen kaçışlar yalnız `\"`, `\\`, `\n`, `\r`, `\t`'dir; yerleştirme (`{...}`) ve çok satırlı yazı desteklenmez.
- `ATA7002`: Manifestin ilk anlamlı satırı `biçim 1` değil, bir alan bilinmiyor/eksik/yinelenmiş veya satırda beklenmeyen ek içerik var. Alanlar ayrı satırda olmalı; `;`/`,` kullanılmaz.
- `ATA7003`: Proje adı (`ad`) kuralları (boş/kontrol karakteri/baştan-sondan boşluk/128 kod noktası sınırı) veya bağımlılık takma adı kuralları (ayrılmış sözcük, yinelenen takma ad) ihlal edilmiş.
- `ATA7004`: Bir `bağımlılık` bloğunda `git` veya tam olarak bir seçici (`etiket`/`dal`/`commit`) eksik, yinelenmiş, birden fazla seçici var ya da blok kapatılmamış/bilinmeyen alan içeriyor.
- `ATA7005`: `sürüm` değeri SemVer 2.0.0 ile uyuşmuyor (ör. başta sıfırlı sayı, eksik bileşen, boş ön sürüm/yapı tanımlayıcısı).
- `ATA7006`: `kaynak` veya `giriş` değeri mutlak, sürücü/UNC/URL biçiminde, `\` ayırıcılı, kontrol karakterli veya proje kökü dışına çıkıyor (`..`); `giriş` ayrıca `.ata` uzantısı zorunlu kılar.
- `ATA7007`: Kilit dosyasında `biçim 1` eksik/geçersiz, bilinmeyen alan, yinelenen paket düğümü/bağımlılık kenarı, eksik paket hedefi, bilinmeyen `nesne` formatı veya formatına uymayan `commit` kimliği.

## Proje kökü ve `ata başlat` tanılarını giderme

`ata`'nın proje komutları (`ata başlat`, ileride `ata getir`, proje modunda `ata çalıştır`/`denetle`) çalışma dizininin KENDİSİNİ proje kökü sayar; üst dizinlere doğru otomatik `ata.proje` araması yapılmaz. Bu ailenin tanıları bir dosya içindeki satır/sütunu değil bir dosya sistemi yolunu işaret eder ve konum bloğu olmadan `${kod} (hata): ${mesaj}` biçiminde basılır.

- `ATA7008`: Verilen çalışma dizini yok, gerçek bir dizin değil veya erişilemiyor. Yolu ve izinleri kontrol edin.
- `ATA7009`: Kökte bir `ata.proje` var ama okunamıyor (normal dosya değil, izin reddi veya UTF-8 hatası); manifestin İÇERİĞİ bozuksa bunun yerine `ATA7001`/`ATA7002` ailesi üretilir.
- `ATA7003` (`ata başlat` bağlamında): Dizin adından geçerli bir proje adı türetilemedi (örn. kırpıldıktan ve küçük harf/128 kod noktası kurtarması denendikten sonra ad hâlâ boş). Dizini geçerli bir adla yeniden adlandırın.
- `ATA7010`: `ata başlat` hedefi kullanılamaz: `ata.proje` zaten var, `kaynak` normal bir dizin değil (dosya/sembolik bağlantı/junction), `kaynak/ana.ata` zaten var veya `.gitignore` normal bir dosya değil (sembolik bağlantı). Mesaj hangi hedefin sorunlu olduğunu adıyla belirtir; yeni bir proje için boş bir dizin kullanın veya çakışan dosyayı/bağlantıyı kaldırın.
- `ATA7011`: Proje oluşturma sırasında beklenmeyen bir dosya sistemi hatası oluştu (izin reddi, disk hatası, eşzamanlı bir işlemin hedefi değiştirmesi) veya bu hatadan sonraki geri alma tamamlanamadı (ör. `.gitignore` geri alınırken dosyanın başka bir işlemce değiştirildiği görüldü). Bu işlemin oluşturduğu dosyalar mümkün olduğunca geri alınır; mesaj geri alınamayan kısmı adıyla belirtir.

## Git bağımlılık getirme tanılarını giderme

Git fetcher, `ata.proje`'deki bir `bağımlılık` bloğunu (`git` adresi + tam olarak bir `etiket`/`dal`/`commit` selector'ı) seçilen tam commit'e, izole bir geçici dizine detached checkout ile getirir. Yalnızca sistem Git'ini (`Bun.spawn`, argv ile, shell YOK) kullanır; henüz hiçbir CLI komutuna veya lockfile/resolver'a bağlı değildir. Bu aile `ATA7008`/`ATA7010`/`ATA7011` gibi konum bloğu olmadan `${kod} (hata): ${mesaj}` biçiminde basılır; mesajlar credential/token içermez.

- `ATA7012`: Sistem `git` executable'ı PATH üzerinde bulunamadı veya `git --version` çalıştırılamadı/beklenmeyen çıktı verdi. Git'i kurun ve PATH'e ekleyin. Git bağımlılığı KULLANMAYAN programlar bu kontrolden hiç geçmez.
- `ATA7013`: Kurulu Git sürümü çok eski (bu altyapı `GIT_CONFIG_GLOBAL`/`GIT_CONFIG_SYSTEM` ortam değişkenlerini — checkout sırasında kullanıcının global/system filtre ayarlarını güvenle devre dışı bırakmak için — kullanır; bunlar Git 2.32.0'da eklendi) veya sürüm metni ayrıştırılamadı. Git'i güncelleyin.
- `ATA7014`: `git` adresi `https://`/`ssh://`/`kullanıcı@host:yol` değil (ör. `http://`, `git://`, `file://`, `ext::` veya bilinmeyen bir remote helper), adres credential/token/parola içeriyor, kontrol karakteri/NUL içeriyor, `-` ile başlıyor (seçenek enjeksiyonu riski) veya bu bağlamda izinli olmayan/mutlak/backslash'lı bir yerel yol. Yalnızca manifestin bulunduğu dizine göreli, `/` ayırıcılı bir yerel yol ya da `https://`/`ssh://`/scp-benzeri bir uzak adres kullanın.
- `ATA7015`: Selector biçimi geçersiz (commit için tam olmayan uzunluk/hex-olmayan karakter/revizyon ifadesi gibi `HEAD~1`, `main^`; dal/etiket için geçersiz `check-ref-format`) veya verilen dal/etiket kaynak repository'de bulunamadı. Tam SHA-1 (40) veya SHA-256 (64) hex commit ID'si ya da var olan bir dal/etiket adı kullanın; kısaltma/ifade kabul edilmez.
- `ATA7016`: Kaynak repository'ye ulaşılamadı (ağ/auth hatası, yanlış adres) veya belirtilen yerel yol gerçek bir Git repository'sinin KÖKÜ değil (yok, sembolik bağlantı, repository içindeki bir alt dizin ya da bare/normal ayrımına uymuyor). Adresi/izinleri ve yerel yolun gerçekten repository kökü olduğunu doğrulayın.
- `ATA7017`: Git clone işlemi sıfırdan farklı çıkış kodu ile başarısız oldu (yukarıdakilerin dışında bir Git hatası). Git'in güvenli (credential/ANSI/kontrol karakteri temizlenmiş) stderr özetine bakın.
- `ATA7018`: Bir Git işlemi (ls-remote/clone/fetch) yapılandırılan zaman aşımını aştı veya çıktı boyutu sınırını geçti; süreç güvenle sonlandırıldı. Ağ/host erişilebilirliğini kontrol edin.
- `ATA7019`: Çözülen tam commit, clone sonrası yerelde yoktu ve exact object ID ile açık fetch de başarısız oldu (sunucu keyfi SHA fetch'ine izin vermiyor olabilir) YA DA object bulundu ama tipi `commit` değil (ör. peel edilmemiş bir tag object'e doğrudan işaret ediliyor). Asla başka bir commit'e düşülmez.
- `ATA7020`: Detached checkout sıfırdan farklı çıkış kodu ile başarısız oldu veya checkout sonrası `HEAD` beklenen commit ile eşleşmedi.
- `ATA7021`: Repository'nin `extensions.objectFormat` değeri `sha1`/`sha256` dışında bilinmeyen bir değer; bilinmeyen format asla sessizce `sha1` sayılmaz.
- `ATA7022`: Güvenli geçici staging dizini (template/hooks/repo) oluşturulamadı veya `wx` ile boş config dosyası yazılamadı (disk/izin hatası). Yalnızca bu işlemin kendi oluşturduğu yollar temizlenir; başka bir işlemin dosyaları asla silinmez.
