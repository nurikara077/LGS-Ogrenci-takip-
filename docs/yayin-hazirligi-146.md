# 146 · Yayın öncesi yedek ve geri dönüş kontrolü

## 28 Aralık 2026 · Güncel karar

**Yayın beklemede.** 115 tamamlandı. Kullanıcı, 114 ve 146 yedeklerinde kimlikleri eşleşen on eski sınav aktarımının kaynak belirsizliğini kabul etti. Yalnız bu belirsizlik yayın engeli olmaktan çıktı. Teknik sonuç LIMITED olarak korunur. 146 tamamlandı. Kullanıcı 22.59.17 TSİ yedeğinin ve ayrı kurtarma anahtarının harici kopyalarını doğruladığını bildirdi. Yerel dosya özetleri 4/4 eşleşti ve anahtarla bütünlük denetimi geçti. 147 planlandı, başlatılmadı. Yayın onayı verilmedi. Bakım aralığında yazmaları durdurup bekleyen işlemleri, hedefi, yürütücü yetkilerini, 074 korumasını ve kesim anı güncelliğini doğrula. Fark varsa yeni yedek ve prova olmadan ilerleme.

### [22.59.17 TSİ · Güncel yedek](son-yedek-146.md)

22.59.17 TSİ canlı yedeği salt okunur alındı. 51 tablo, 5.678 satır ve bir PDF doğrulandı. Altı geçiş ve beşinci düzeltmeyi koruyan geri dönüş yalıtılmış kopyada geçti. Tam geri dönüşte 42501 sürüyor. Harici kopyalar kullanıcı teyitli.

### [Önceki sürümün yalıtılmış API testi](onceki-surum-146.md)

e2d01d1 API koduyla iki kademede yeni şemada ve yalnız beşinci geçiş korununca 12/12 test ödevi işlemi geçti. Tam geri dönüşte 12/12 işlem 42501 ve API 403 verdi. Etkilenen yazmaları açma. [Kalıcı paket](geri-donus-paketi-146.md) yalıtılmış kopyada doğrulandı. Sırada kesim hazırlığı var. 147 bekliyor.

### [Sahiplik devri gerektirmeyen alternatif](devirsiz-gecis-146.md)

20261228223000 yalnız 146 bellek kopyasında sınandı. Yetki artırmadan altı ileri ve ters adım, iki kesinti ve iki kademede 8/8 senaryo geçti. 51 tablo, 5.677 satır, 2.780 etkin izin ve 11 sütun izni korundu. 20261228114602 yerine denendi. Uzak uygulama yok. Önceki uygulamanın API uyumu daha sonra doğrulandı. 147 bekliyor.

### 28 Aralık 22.20 TSİ sonrası [hedef kontrolü](hedef-kontrol-146.md)

Canlı salt okunur incelendi. 49/51 tablo aynı. Oturum ve bildirim farkları nedeniyle yeni kesim yedeği gerekli. PDF, 202 işlev ve 2.780 etkin izin eşleşti. Bellekte altı geçiş ve geri dönüş geçti. Beşinci adımın sahiplik devri mevcut normal rollerle yapılamıyor. Önceki dağıtım belirlendi. Bu ölçümden sonra 22.59.17 yedeği ve API uyumu doğrulandı.

### 4c03537 incelemesinde doğrulananlar

- GitHub staging ve [test adresi](https://lgs-ogrenci-takip-staging.vercel.app/) aynı [4c03537](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4c03537db02d9f1783f3ee22bb0339e043a97e9f) sürümünde, Vercel READY. 0c60971 ile fark altı Markdown dosyası. Birleşik prova kaydı 25a523f sonrasında belgeler dışında yalnız yerel SQL test hazırlığı değişti. Uygulama ve geçiş dosyaları aynı.
- Yerel Vitest sonuç dosyasında 1.943 başarılı, 0 başarısız, 0 bekleyen test var. [146 yedek raporundaki](yedek-146.md) SHA-256 değerleri ZIP, şifreli veri, envanter ve izin dosyaları için yeniden hesaplanan değerlerle eşleşti. Anahtar açılmadı. Ayrı harici kopyalar önceki kullanıcı teyidine dayanıyor.
- Bu turda testler, geri yükleme ve tarayıcı senaryoları tekrarlanmadı. Canlı, main ve uzak veritabanlarına erişilmedi. [113](ortam-karsilastirma-113.md) içindeki 26 Aralık e2d01d1 kaydı tarihsel, güncel geri dönüş hedefi doğrulanmadı.

### Geçerliliği korunan kanıtlar

- [Aday testleri](aday-testleri-146.md) kapsamında 24 farklı tarayıcı senaryosu, 46 kurtarma ve 31 portal SQL testi, tip kontrolü ve iki derleme geçti. [Üç gerçek rol](panel-oturumlari-146.md) iki kademede kontrol edildi. Yönetici kartındaki 8 toplam ve listedeki 7 aktif sınıf farkı pasif sınıfla açıklanıyor. Bu gösterim ve ExcelJS boyut uyarısı takip konusu.
- [28 Aralık 10.41.35 TSİ kopyası](yedek-146.md) için 51 tablo, 5.677 satır ve tek PDF (91.316 bayt) doğrulandı. [Altı geçiş](birlesik-gecis-146.md), ters sıra ve iki kesinti kontrolü geçti. 2.780 etkin izin ve 11 sütun izni eşleşti. Bu kanıt yalnız yedek anını kapsar.

### 147 · Yayından önce sırayla doğrulanacak koşullar

1. **147 · İstisnanın sınırını doğrula.** [115 kararı](sinirli-kurtarma-115.md) yalnız [eşleşen on aktarım](kimlik-146.md) için geçerlidir. Kesim provasındaki on aktarımı kurum, kademe ve aktarım kimliğiyle iki yönlü karşılaştır. Sayı tek başına yeterli olmaz. İlgili başlık, satır, sonuç ve ilişkileri doğrula. Mevcut dosyaların bütünlüğünü denetle. Kapsam değişirse, yeni belirsizlik, kanıtlanmış dosya eksikliği veya açıklanmamış veri farkı varsa dur ve yeniden değerlendir. Yeni kanıt çıkarsa incele. Tür tahmin etme.
2. **147 · Hedef ve geri dönüş.** Yalnız izinli incelemede kesin sürümü, gerçek şema ve geçiş geçmişini, [sahiplik devri gerektirmeyen beşinci adım](devirsiz-gecis-146.md) için yürütücü yetkilerini ve önceki dağıtımın uyumunu doğrula. [Prova sırasına](birlesik-gecis-146.md) staging alternatiflerini ekleme. Toplu otomatik geçiş çalıştırma. Tam geri dönüş eski 42501 hatasını da geri getiriyor. Önceki uygulamayı otomatik açma.
3. **147 · Kesim ve onay.** [Yayın prosedürüne](../DEPLOYMENT.md) göre sorumluları, bakım aralığını, yönetici ve destek erişimini belirle. İzinli kesimde yazmaların durduğunu ve bekleyen işlemlerin bittiğini doğrula. Güncel yedeği, Storage envanterini, harici kopyaları ve anahtarı kontrol et. Yalıtılmış geri yükleme, ileri ve geri prova, veri ve izin karşılaştırması ile 074 korumasını doğrula. Aday değişirse etkilenen kontrolleri yenile. Tüm koşullar ve sürüme özel açık onay olmadan yayın yapma.

## 28 Aralık 2026 · Harici kopya teyidi ve kaynak incelemesi

Staging fed2110 READY. Kullanıcı [28 Aralık paketinin](yedek-146.md) ve ayrı anahtarın iki harici ortamda doğrulandığını bildirdi. Saklama teyidi tamamlandı. Yedek 10.41.35 Türkiye saati anına ait. Bu turda gerçek paket açılmadı, uzak veritabanına ve canlıya erişilmedi.

Özgün makbuz listesinin varlığı bilinmiyor. Erişilebilir çalışma alanında ve kayıtlı dosya aramasında aynı veri anına ait bağımsız liste bulunamadı. [Önizleme tablosu](../supabase/migrations/202611220001_exam_result_manual_corrections.sql) işlem kimliği ve önizleme belirtecinin özetini tutuyor. Bu özet ham PDF özeti değildir. [Sunucu](../api/_lib/examResultsRepository.ts) ve [107](aktarim-turu-107.md) üzerinden yeni kaynak kaydının nasıl oluştuğu kontrol edildi. Eski kayıtlar için yeni tür kanıtı çıkmadı.

[123](aktarim-kaniti-123.md) ve son yedek raporundaki 14 aktarımın üçünde Excel düzeltme işareti, birinde PDF bağlantısı var. Diğer 10 aktarım belirsiz. Staging arşivindeki altı belirsiz kayıt ayrı bir gruptur.

**Sonraki kontrol** — Yetkili yalıtılmış ortamda özgün yükleme günlüğü veya makbuzlarını aktarım kimliğiyle eşleştir. Her başlığı tek kez kapsayan bağımsız listeyi [105](kurtarma-dogrulama-105.md) kurallarına göre doğrula. PDF için özgün yol, boyut ve ham dosya özeti gerekli. Eksik dosyayı Excel sayma. Liste bulunamazsa LIMITED sonucu korunur. Standart kurtarma, yayın anındaki güncellik ve aşağıdaki sorumluluk koşulları açık. 147 başlatılmadı.

## 28 Aralık 2026 · Yeni yedek

[İzin provası](izin-provasi-146.md) · 17 etkin izin farkı yalnız bellekte giderildi. 2.780 kontrol eşleşti. Dört geçiş ve iki geri dönüş 5.677 satırı korudu. [42501 düzeltmesi](odev-izin-146.md) iki kademede yalnız bellekte doğrulandı. [Onay ve yönetim](odev-yonetimi-146.md) için [sürümlü geçiş](odev-gecis-146.md) yalnız bellekte doğrulandı. [İlk dosya testte uyumsuz](test-uyumu-146.md). [Test düzenine özgü geçiş](test-gecis-146.md) sonrasında [staging uygulaması ve tarayıcı testleri](staging-odev-146.md) geçti. Canlı değerlendirilmedi. 146 açık, 147 beklemede.

[İlk yedek raporu](yedek-146.md) 10.41.35 Türkiye saati anını kapsar. 51 tablo, 5.677 satır ve mevcut tek PDF doğrulandı. İlk ölçümde 17 fark vardı. 10 aktarım belirsiz. Yeni ZIP ve anahtarın ayrı harici kopyaları kullanıcı tarafından teyit edildi. 146 açık. 147 başlatılmadı.

## 28 Aralık 2026 · 114 kopyasında geçiş ve geri dönüş geçti

**146 açık.** [Staging e99de60](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e99de605ebfc37ca85f78a8c96297a47aca71350) test adresinde READY. [114](yedek-114.md) arşivinin 26 Aralık 2026 21.08.41 Türkiye saati anına ait geri yüklenmiş kopyasıyla [145](gecis-145.md) kapsamı doğrulandı. Canlıya, main dalına ve uzak veritabanlarına erişilmedi.

### Prova ve karşılaştırma

İki bağımsız bellek oturumunda aynı sonuç alındı. Her oturumda [sınırlı kurtarma](../database/recovery/restore.cjs) tamamlandıktan sonra bağlantı kapatılmadan, aynı PGlite örneğinde [145 kontrolünün](../database/release/check-145.mjs) yerel uyarlaması çalıştı. Sentetik modelin başlangıç ALTER ve INSERT adımları kullanılmadı. İkinci turda her SQL dosyasından sonra ayrı kontrol yapıldı. Arşiv ve şifreli envanterin SHA-256 değerleri her turun öncesinde ve sonrasında 114 kaydıyla eşleşti.

Başlangıçta dört sürüm numarası kopyanın geçiş geçmişinde yoktu. Dört yeni haftalık işlev mevcut değildi. Değişmesi beklenen üç işlevin başlangıç tanımları aynı oturumdan alındı. Geçişler tek işlemde dosya sırasıyla uygulandı. 20261226224500 taslağı dışarıda bırakıldı. Geçiş geçmişine kayıt eklenmedi.

| Adım | İşlev farkı | Kayıtlar ve mevcut yetkiler |
| --- | --- | --- |
| 122 · 20261226193000 | İki public ve iki education_private haftalık okuma işlevi eklendi | Eşleşti |
| 125 · 20261227094000 | teacher_exam_preview ve student_portal_snapshot LGS puanı için değişti | Eşleşti |
| 126 · 20261227100500 | Aynı iki işlev YKS puanları için değişti | Eşleşti |
| 134-A · 20261227103317 | teacher_resource_preview değişti | Eşleşti |

- 48 uygulama tablosu ile Storage ve geçiş geçmişine ait üç tablonun her birinde satır sayısı ve tüm satırların sıralanmış JSONB içeriğinden alınan SHA-256 eşleşti. 51 tabloda 5.675 satır korundu. 230 aktarım satırı ve 230 öğrenci sonucu kapsamda.
- Geri yüklenen şemalarda sahiplik, tablo, görünüm, mevcut dizi ve sütun izinleri, satır güvenliği bayrakları ve politikalar karşılaştırıldı. İkinci turda rol nitelikleri, üyelikler ve varsayılan izinler de eşleşti. 202 mevcut işlevin sahibi, izinleri, güvenlik modu ve yapılandırması korundu. 206 işlevli durumda yalnızca beklenen üç eski tanım değişti. Dört yeni işlevde service_role çalıştırabiliyor. anon, authenticated ve lgs_education_runtime çalıştıramıyor. Genel sarmalayıcılar çağıranın, özel işlevler sahibinin yetkisiyle çalışıyor.
- İkinci geçişten sonra kasıtlı hata ve dört geçişten sonra işlem iptali başlangıcı korudu. Başarılı geçiş üzerinde week-pages, weekly-pages, exam-analytics ve resource-scope kontrolleri geçti. Test kayıtları geri alındı.
- Geri dönüşte yeni dört işlev dıştan içe kaldırılıp üç tanım başlangıçtan geri kondu. Kasıtlı hatayla kesilen dönüş 206 işlevli durumu korudu. Başarılı dönüşte 202 işlev ve izinler başlangıçla eşleşti. Yeniden uygulama ilk geçişle, son geri dönüş başlangıçla eşleşti. Oturumlar kapatıldı.

### Kabul sınırı

Karşılaştırma geri yüklenen kopyanın kendi başlangıç durumuna göredir. Güncel canlı şema, hizmet düzeyi yetkiler, eşzamanlı canlı trafik veya sonradan eklenen kayıtlar için sonuç çıkarılamaz. Tek PDF (91.316 bayt) doğrulandı. Kaynak türleri değişmedi. 10 aktarım belirsiz olduğu için kurtarma sonucu LIMITED (2) kaldı. [115](yedek-115.md) standart kurtarma, yedek güncelliği ve yayın sorumlularının teyidi açık. 147 başlatılmadı.

## 28 Aralık 2026 · Yalıtılmış geçmiş sınav kurtarması

**Alternatif mod doğrulandı. 146 açık, 147 bekliyor.** [61f7809](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/61f78097e0bcdc7e4e138a25b5219f075951d9ee) tabanındaki [kurtarma aracına](../database/recovery/restore.cjs) ayrı bir seçenek eklendi. Standart kontrol ve önceki paket içeriği korundu. Uygulama veya uzak SQL değişmedi.

### Kullanım ve sonuç

Yalnızca güvenilir yerel paket üzerinde, ağdan yalıtılmış ortamda güncel depo aracını kullan. Paket klasöründe backup.t360 ve inventory.t360 bulunmalı. Anahtar dosyası ayrı kalmalı. Node 20.11.0 ve @electric-sql/pglite 0.3.15 ile sınandı. Aşağıdaki iki yol yer tutucudur.

```text
node database/recovery/restore.cjs ANAHTAR_DOSYASI --legacy-isolated PAKET_KLASORU
```

- Bu seçenek yalnız bellek içi PGlite kullanır. Uzak hedef, şifresiz dışa aktarım ve ek seçenek kabul etmez. İşlem sonunda bellek veritabanı kapatılır. Kaynak türü yazılmaz veya değiştirilmez.
- Şifreli yan envanter ile paketteki liste eşleşmelidir. İki tarafta da açıkça null olan tür ve ham PDF özeti için dosya bağlantısı ve Excel düzeltme kanıtı ayrı sayılır. Alan eksikliği veya çelişki kabul edilmez. Kayıt ilişkileri, nesne yolları, beklenen PDF dosyaları, dosya boyutları ve özetleri, tablo içerikleri ile işlev gövdeleri denetlenir.
- Sınırlı sonuç **LIMITED ve çıkış kodu 2** verir. Bu, eksiksiz kaynak kanıtı veya yayın onayı sağlamaz. Hata kodu 1. Standart kurtarma otomasyonunda 2 başarılı sonuç olarak yorumlanmamalı.

### 114 paketiyle gözlem

[114](yedek-114.md) veri anı 26 Aralık 2026 21.08.41 Türkiye saati. Arşiv ve envanterin SHA-256 değerleri işlemden önce ve sonra 114 kaydıyla aynı. Gerçek pakette sonuç LIMITED. 51 tabloda 5.675 satırın içerik ve özet karşılaştırması geçti. 202 işlev gövdesi kontrol edildi ve 48 politika kuruldu. Bu sayım tüm yetkilerin davranış testi değildir. 230 aktarım satırı ve 230 sınav sonucu korundu. Tek PDF (91.316 bayt) bellek içinde doğrulandı. Storage’a yükleme veya kalıcı geri dönüş yapılmadı.

14 boş tür içinde bir PDF bağlantısı, üç dosyasız Excel düzeltme işareti ve 10 belirsiz aktarım var. Hiçbirine tür atanmadı. Standart checkFiles özgün envanterle yeniden UNKNOWN_KIND verdi. [115](yedek-115.md) kapanmadı. Kaynak envanteri, güncellik, hedef kopyada dönüş ve sorumlu teyitleri bekleniyor. 145 ertelendi. Canlıya erişilmedi.

### Testler

[Biçim](../database/recovery/check-format.cjs) ve [146](../database/recovery/check-146.cjs) testleri ayrı geçici çalışma dizininde 39/39 geçti. Atlanan yok. Sıkı ve sınırlı yol, yanlış envanter, beklenen PDF eksikliği, bilinmeyen geçersiz tür, kimlik ve kaynak uyuşmazlığı, bozuk dosya, eksik sonuç ve dışa aktarım engeli sınandı. Tüm uygulama testleri ve panel kabulü tekrarlanmadı. Geri dönüş için yeni seçeneği kullanmayı bırakmak yeterli. SQL geri dönüşü gerekmiyor.

## 28 Aralık 2026 · UNKNOWN_KIND çözüm yolu

[facc662](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/facc6628cdb32e1e01fde644ebb006c9929ff5e8) · Sıkı denetim türü ayrı envanterden okuyor. Gerçek kayıtları, özgün şifreli dosyaları ve kurtarma aracını değiştirmeden şu yol izlenebilir.

1. Aynı veri anındaki 14 aktarım kimliğini bağımsız yükleme makbuzu veya özgün sunucu günlüğüyle eşleştir. Üç Excel düzeltme işareti ve bir PDF bağlantısını da karşılaştır. Dosya yokluğundan Excel sonucu çıkarma.
2. [105 biçiminde](kurtarma-dogrulama-105.md) ayrı ve erişimi kısıtlı bir doğrulama listesi oluştur. Her kimlik tam bir kez bulunmalı. Kanıtlı PDF için özgün dosya, tam nesne yolu, boyut ve ham SHA-256 gerekli. Kimlikleri ve kişisel verileri Git’e kaydetme.
3. Eksik kanıt kalmazsa yalıtılmış ortamda standart kurtarmayı bu listeyle çalıştır. Sonucu [115](yedek-115.md) kapsamıyla karşılaştır. Kanıt bulunamazsa eski aktarımlar belirsiz kalır. Veritabanı kurtarma kanıtı ile dosya tamlığını ayrı raporla. 115 ve 146 açık kalır.

Bellekte [sentetik örnekle](../database/recovery/synthetic-fixture.cjs) 14 aktarımın 10 türü yalnız envanter kopyasından çıkarıldı. Eksik sayısı 10’dan 1’e inen her durumda checkFiles UNKNOWN_KIND verdi. Bilinen türlerin tamamı geri konunca ön kontrol geçti. Dosyasız bir örneği PDF bekleyen liste MISSING_PDF ile reddedildi. Özgün deneme girdileri değişmedi. Örnek dağılımı gerçek kaynaklar için kanıt değildir. Gerçek paket geri yüklenmedi. Canlıya ve uzak veritabanlarına erişilmedi.

## 28 Aralık 2026 · Yerel 114 paketi bulundu

[Staging ead67e3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/ead67e3459e74a8671d2bb8ce2e9f9da24e9b994) · **146 açık.** Kullanıcı yalnız yerel kanıtlarla ilerlenmesini istedi. 114 yedeği ve anahtarı için ayrı harici ortamlarda doğrulama yapıldığını teyit etti. Harici kopyalar bu oturumda doğrudan okunmadı. Önceki oturumun erişim sınırı bu bilgisayarda geçerli değil.

- [114](yedek-114.md) arşivi ve şifreli envanteri için iki SHA-256 değeri eşleşti. Anahtar her iki dosyayı bellekte açtı. Envanter içerikleri ve manifest zamanı uyumlu. 51 tablo, 5.675 satır, 14 aktarım, 230 aktarım satırı ve 230 sonuç sayıldı. Tek PDF’nin yolu, 91.316 bayt boyutu, SHA-256 ve ETag değerleri doğrulandı. Açık veri diske yazılmadı.
- 14 başlığın kaynak türü boş. Üç ayrı aktarımda Excel düzeltme etiketi, birinde arşivdeki PDF ile yol eşleşmesi var. [123](aktarim-kaniti-123.md) ile uyumlu. Kalan 10 kimliğe ait 167 aktarım satırı ve 167 sonuç ile bu kimlikleri içeren iki denetim kaydında açık Excel, XLSX veya PDF işareti bulunmadı. Dokuz yönetim yazma makbuzunda eşleşen kimlik yok. YKS makbuz tablosu boş. Bu bulgular eksik dosya veya Excel türü varsayımını desteklemek için yeterli değil.
- [Kurtarma aracının](../database/recovery/restore.cjs) checkFiles ön kontrolü özgün envanterle UNKNOWN_KIND sonucunu verdi. Türler değiştirilmedi. Veritabanı geri yüklemesi başlatılmadı. [115](yedek-115.md) için önceki ayrı prova kanıtı geçerli. Standart kurtarmanın tamamlanması için aynı veri anına ait, aktarım kimlikleriyle eşleştirilebilen bağımsız yükleme kayıtları gerekiyor.
- Paket 26 Aralık 2026 saat 21.08.41 Türkiye saati anına ait. O andan sonraki değişiklikler doğrulanmadı. 145 ertelenmiş durumda. Hedef kopyada dönüş, sorumlu teyidi ve yayın öncesi güncellik açık. 147 başlatılmadı. Canlıya, main dalına ve uzak veritabanlarına erişilmedi.

## 27 Aralık 2026 · Üçüncü kontrol

**146 açık, yayın kararı verilmedi.** [488e06f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/488e06f147905db7ac354c0ae4ce4af213db34e1) tabanında standart kurtarma komutu sentetik bir şifreli paketle sınandı. Son belgelenen gerçek yedek [114](yedek-114.md), 26 Aralık 2026 saat 21.08.41 Türkiye saati. Arşiv ve bağımsız envanter erişilebilir çalışma alanında veya kayıtlı dosyalarda bulunmadı. Yeni bir yedeğin varlığı, önceki paketin güncelliği ve uzak dosyaların eksiksizliği bu turda doğrulanamadı. Canlı sisteme bağlanılmadı.

### Gerçek kayıtların kanıt durumu

[115](yedek-115.md) kapsamında gerçek yedeğin 51 tablo ve 5.675 satırı için ayrı veritabanı geri yükleme kanıtı var. 105 doğrulaması bilinmeyen kaynak türünde durduğu için standart yolun gerçek paketle kabulü açık. 115 tabanından bu incelemenin başlangıcına kadar kurtarma dizininin Git ağacı aynıydı. Bu turda yalnız testler ve belgeler değişti.

[123 incelemesi](aktarim-kaniti-123.md) ile [107 kaynak kuralları](aktarim-turu-107.md) karşılaştırıldı. Erişilebilen dosyalarda, ilgili yazışmalarda ve staging geçmişinde işlem kimliğine bağlı yeni bir kaynak envanteri ya da yükleme makbuzu bulunamadı. Gerçek aktarım satırları bu turda tek tek açılamadı.

- 14 etiketsiz başlıktan üçünde Excel düzeltme işareti, birinde tam yol ve baytları eşleşen PDF kanıtı var. Bunlar dört ayrı aktarım için destekleyici kanıt.
- **10/10 belirsiz kaldı.** Önizleme kullanımı her iki akışta da mümkün. Ad ve tarih değişikliği dosya türünü göstermiyor. PDF yolunun bulunması yükleme kanıtı, dosyanın bulunmaması Excel kanıtı sayılmadı. Sonuç özeti ham PDF özeti olarak kullanılmadı.
- Kapanış için aynı veri anındaki her aktarım kimliğini özgün yükleme kaydıyla eşleştir. PDF ise nesne yolunu, boyutunu ve ham dosya özetini de doğrula. Tür tahmini yapma. Anahtar, arşiv ve kişisel verileri depoya koyma.

### Yalıtılmış deneyler

1. Node 24 ve PGlite 0.6.4 ile `node --test database/recovery/check-format.cjs database/recovery/check-146.cjs` çalıştı. **27 geçti, 0 başarısız, 0 atlandı.** [İki yeni test](../database/recovery/check-146.cjs) mevcut [sentetik örneği](../database/recovery/synthetic-fixture.cjs) kullanıyor.
2. Sentetik 14 aktarımlık listede son 10 konumun her birinin türü sırayla çıkarıldı. Hepsi UNKNOWN_KIND ile reddedildi. Ayrı bir pakette standart [restore.cjs](../database/recovery/restore.cjs) komutu eksik envanterle tabloları yüklemeden durdu. Tam test envanteriyle yeni bellek veritabanında altı tablo, 15 satır, iki PDF işaretli deneme dosyası ve bir Excel kaydı doğrulandı. Geçici dosyalar temizlendi. Gerçek PDF açma veya Storage geri yüklemesi yapılmadı.
3. Ayrı bir sentetik şemada `node check-143.mjs --check-145` ile dört geçiş, yarıda kesilen işlemler, geri dönüş, kayıt ve izin eşitliği ve yeniden uygulama geçti. `node check-100.mjs` PostgreSQL 17.12 üzerinde bekleyen yazma ve çift onay korumalarını tekrar doğruladı. İki komut database/release dizininde çalıştı. Bu şema, kurtarma komutunun altı tabloluk örneğinden ayrıdır.

Gerçek yedekle devam için yetkili yalıtılmış ortamda güncel arşiv, ayrı anahtar erişimi ve kaynağı doğrulanmış envanter birlikte hazır olmalı. O pakette standart geri yükleme ve geri yüklenen aynı kopyada ileri ve geri geçiş karşılaştırması geçmeden 147 başlatılmamalı. Aşağıdaki durdurma koşulları korunuyor.

## 27 Aralık 2026 · İkinci kontrol

**Karar — 146 açık. 147 başlatılmadı.** [7711294](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/77112941232ab16568819f2a12dcd8eed83b0502) için staging proje kimliği, dal ve sabit [test adresi](https://lgs-ogrenci-takip-staging.vercel.app) eşleşti. Vercel dağıtımı dpl_EN7BCknxWYcqpDoak8SNuCxB1cjn READY. Bu kimlik yalnız test ortamına ait.

| Kontrol | Doğrulanan kanıt | Açık kalan |
| --- | --- | --- |
| Yedek | [114](yedek-114.md) 26 Aralık 2026 saat 21.08.41 Türkiye saati. Önceki 146 kontrolünde iki dosyanın özetleri eşleşti. | Bu oturumda arşiv ve envanter çalışma alanında veya kayıtlı dosyalarda bulunamadı. Özetler tekrar hesaplanmadı. Sonraki yazmalar, Storage değişiklikleri ve daha yeni yedek doğrulanmadı. |
| Geri yükleme | [115](yedek-115.md) iki yalıtılmış oturumda 51 tablo, 5.675 satır, 202 işlev ve bir PDF doğruladı. 5792e65 ile 7711294 arasında database/recovery dizininin Git ağacı aynı. | Gerçek paket yeniden açılmadı. 115 ayrı veritabanı yordamını kullandı. [123](aktarim-kaniti-123.md) sonrasında 10 aktarımın türü belirsiz. Standart 105 kontrolü açık. |
| Geri dönüş | [145 ek kanıtı](gecis-145.md) bu sürümde tekrarlandı. Geçiş, yarıda kesme, geri dönüş, tekrar uygulama ve izin karşılaştırması geçti. | Model 50 tablo, 13 sentetik satır ve 159 işlev içeriyor. 114 kopyasının yerini tutmuyor. 145 ertelenmiş durumda. |
| Yayın yönetimi | [094](yonetici-erisim-094.md) ve [yayın prosedürü](../DEPLOYMENT.md) görevleri tanımlıyor. | Sürüme özel sorumlular, bakım zamanı, yönetici ve destek erişimi, kesin aday ve önceki uyumlu dağıtım teyit edilmedi. |

### Tekrarlanan kontroller

Aynı Git arşivinde, yalnız sentetik kayıtlarla dört komut sıfır çıkış kodu verdi. Uzak SQL, Storage veya canlı erişimi yapılmadı.

- Depo kökünde `node --test database/recovery/check-format.cjs` ile 25/25 geçti. Atlanan yok. Bilinmeyen kaynak türünün reddi de sınandı.
- database/release içinde `node portal-check.mjs --check-098` ile korumalı öğretmen kararlarına rağmen toplu dönüşün reddi ve korunan karar yokken güvenli dönüş doğrulandı.
- `node check-100.mjs` yerel PostgreSQL 17.12 üzerinde [101 korumasını](bekleyen-islemler-101.md) doğruladı. Yinelenen onay reddedildi. Dönüş iptalinde bekleyen yazmalar sürdü. Tamamlanan dönüşte iki yazma da reddedildi ve ilerleme korundu.
- `node check-143.mjs --check-145` ile dört geçiş, haftalık plan, sınav ve kaynak senaryoları geçti. Kesilen ileri ve geri işlemler öncesindeki durum korundu.

### 146’yı kapatmak için

1. Yedek sorumlusu yayın kesim anını kapsayan arşiv, bağımsız envanter, ayrı anahtar erişimi ve harici kopyayı doğrulasın. Kanıt olarak tarih, sürüm, özet eşleşmesi ve toplamları kaydet. Anahtarı veya kullanıcı kayıtlarını rapora koyma.
2. Kurum sorumlusu 10 belirsiz aktarımın bağımsız kaynak kanıtını sağlasın. Kurtarma sorumlusu standart denetimi ve geri yüklemeyi yalıtılmış ortamda tamamlasın. Tür tahmin etme.
3. Teknik sorumlu gerçek hedefin geri yüklenmiş kopyasında ileri ve geri işlemleri, kayıt ve izin karşılaştırmasını doğrulasın. Önceki dağıtım şemayla uyumlu değilse veya yazmalar durdurulamıyorsa geri dönüşü başlatma.
4. Yayın sorumlusu bakım zamanı, destek ve yönetici erişimi ile sürüme özel onayı kaydetsin. Aşağıdaki durdurma koşulları geçerlidir.

## İlk kontrolün tarihsel kaydı

27 Aralık 2026 · [Staging 1f35143](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1f35143dee548eb5210f7e5aa4c6528a92231802) sabit test adresinde READY. **146 açık. 147 başlatılmadı.** Kullanıcı 145’i atladı, hedef şemada ileri ve geri prova yapılmadı. Bu karar yayın izni vermiyor.

## Kanıtlar

- [114](yedek-114.md) veri anı 26 Aralık 2026 18.08.41 UTC. Yerel şifreli arşiv 5.756.589 bayt, envanter 7.951 bayt. İki SHA-256 da 114’teki değerlerle eşleşti. Manifest ve doğrulama aracı mevcut. Anahtar açılmadı. Ayrı harici kopyalar teyit edilmedi.
- [115](yedek-115.md) raporunda 51 tablo ve 5.675 satırın, 202 işlevin ve bir PDF’nin (91.316 bayt) yalıtılmış doğrulaması var. Bu adımda geri yükleme tekrarlanmadı. [123](aktarim-kaniti-123.md) sonrasında 14 aktarımdan 10’u hâlâ belirsiz. Tür tahmin etme. Bağımsız kaynak listesiyle [105](kurtarma-dogrulama-105.md) ve standart kurtarma kabulü gerekli.
- Canlıya erişilmedi. Yedekten sonraki yazmalar, güncel Storage envanteri ve canlı dağıtım doğrulanmadı. [113](ortam-karsilastirma-113.md) 26 Aralık’ta e2d01d1 ve dpl_EyXexKHUERr24GfWnvw5Nqis5Dok kaydetti. Bu tarihsel referans güncel geri dönüş hedefi olarak onaylanmadı.
- [143-A](sql-143-a.md) ve [144](paneller-144.md) yalıtılmış kanıtları hedef şemada geri dönüşü kapsamıyor. 111 geçmiş farkı nedeniyle geçişi otomatik tekrarlama.

## Sorumluluk ve durdurma koşulları

Yayın kararı ve bakım aralığı, teknik geçiş ve geri dönüş, yedek ve anahtar erişimi, kullanıcı desteği için bu sürüme özel sorumlu teyidi bulunamadı. Kişi ataması yapılmadı.

1. [Yayın prosedürü](../DEPLOYMENT.md) uyarınca bakım aralığını, kesin adayı, önceki çalışan dağıtımı ve uyumlu SQL kapsamını teyit et. İzinli kapsamda yayın anına uygun yedek ve geri yükleme kanıtı sağla. [094](yonetici-erisim-094.md) yönetici erişimi ve özel destek kanalını teyit et.
2. Yeni yazmaları durdur ve kilit bekleyenler dahil başlamış işlemlerin bittiğini doğrula. [100](kilit-provasi-100.md) uyarınca tek başına tablo kilidi yeterli değil. Kayıt, ilişki, yetki veya işlev farkında dur.
3. [099](geri-donus-korumasi-099.md) kapsamında toplu geri dönüşte güncel 074 denetimini aynı işlemde önce çalıştır. Eksik görünürlük, kilit hatası, P7101 veya P7099 halinde işlemi geri al, işaretleri koru ve eski yazma yolunu açma. Bağlantı kesilirse geçmişi kontrol et. Tamamlanmış şemada uygulama uyumluluğu kanıtlanmadan sürümü geri alma. Yeni kayıtları eski yedekle ezme.
4. Eksikler kapanmadan ve sürüme özel açık onay alınmadan main, SQL veya canlı yayın işlemi başlatma.
