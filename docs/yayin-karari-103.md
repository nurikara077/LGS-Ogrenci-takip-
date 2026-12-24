# 103 · Canlıya geçiş değerlendirmesi

24 Aralık 2026 · **Yayını beklet.** 103 plan güncellemesi tamamlandı. 058 yayın kabulü açık. İncelenen [staging 16a10dd](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/16a10dde17113a81c07110de07a0effd6e4f575f). [095](yayin-karari-095.md) sonrasındaki kararlar için bu belge ve [093 işlem planı](sql-gecis-plani-093.md) geçerlidir.

## Hangi riskler giderildi?

| Kanıt | Yayın planına etkisi |
| --- | --- |
| [097](cift-sema-097.md) | İki kapsam yardımcısı birlikte kalabilir. Çağrının kullandığı şemayı koru. İzinleri eşitleme. |
| [098](birlikte-gecis-098.md) ve [099](geri-donus-korumasi-099.md) | Dört geçişin ortak provası eski onay iptalinin önceki durumu kaybettirebildiğini gösterdi. Korunan karar varsa geri dönüş artık duruyor. Bu, her durumda eski sürüme dönülebileceği anlamına gelmez. |
| [100](kilit-provasi-100.md) ve [101](bekleyen-islemler-101.md) | Kilit bekleyen eski çağrı yazabiliyordu. Korumalı sürümde dönüş tamamlanırsa iki istek de reddedildi, iptal edilirse devam etti. Yeniden gönderilen geçmiş çalışma normal ödev olarak kaydedilmedi. Yalıtılmış PostgreSQL provası geçti. |
| [102](staging-koruma-102.md) | Staging’de iki yazıcı korumalı. Altı tablo içeriği ve dört işlevin yetkileri korundu. İki yetkisiz istek reddedildi. Trafik ayrıca kapatılmadı ve gerçek geri dönüş yapılmadı. Canlı bakım aralığı henüz doğrulanmadı. |

## Aday SQL ve yayın sırası

[096 gözlemi](cift-sema-097.md) tarihsel. Canlıya yeniden erişilmedi. O düzen korunmuşsa dört aday var. **101 korumalı 074 → 080 → 081 → 082.** 089 eşdeğer RLS sürdükçe atlanır. Staging’e özel 102 bağımsız bir canlı geçişi değildir. Tüm dizini topluca uygulama.

1. Ayrı izinle hedefi, önceki çalışan dağıtımı ve gerçek tanımları [093](sql-gecis-plani-093.md) ölçütleriyle uzlaştır. 096’da çağrı education_private kullanıyordu. Staging’deki public seçimini kopyalama. Şema, geçmiş veya izin uyuşmazlığında dur.
2. Güncel geri yüklenmiş kopyada yalnızca gereken farkı prova et. 074 öncesiyse güncel üreticide up, doğrulanmış korumasız 074 ise protect, zaten korumalı ve eşdeğerse atla. 080–082 için de yalnız eksikleri seç. Ham 074 veya önceden üretilmiş SQL kullanma.
3. Aşağıdaki koşullar kapanıp açık yayın onayı alındıktan sonra yeni yazmaları durdur. Uygulama kuyruğu ile veritabanında başlamış ve kilit bekleyen isteklerin bittiğini doğrula. Bu doğrulanamazsa başlama. Geçiş boyunca engeli koru. Eski uygulamayla uyum yoksa ilgili trafiği de kapat.
4. Seçili SQL ve izinleri uygulama dağıtımından önce doğrula. Beklenmeyen veri veya yetki farkında dur. Ancak ardından otomatik yayın tetikleyebilen main adımına geç. [Yayın prosedürüne](../DEPLOYMENT.md) göre sürüm, üç rol, iki kademe, oturum yenileme, onay, arama, ilerleme ve dosya bağlantılarını doğrula. Yazmaları kontrollü aç ve sonuçları ayrı raporla.

## Geri dönüş kararı

Öncelik uyumlu işlevleri ve yeni kayıtları korumak. Eski ortak parola veya eski onay yolunu açma. Sadece protect uygulanmışsa 074 down kullanma. 074 bu yayında kurulduysa ve kaldırma gerekliyse yeni READ COMMITTED işleminde aynı şemayla güncel down denetimi önce gelir. Toplu dönüşte tek işlem sınırında 074 → 082 → 081 → 080 sırasını kullan. Yalnız eklenen ve bağımlılığı kalmayan nesneleri kaldır. 089 korumasını sürdür.

Kilit alınamazsa, görünürlük yetersizse, koruma eksikse (P7101) veya DIRECT_074 kararı varsa (P7099) tüm ters işlemi geri al. İşaret silme. Yazmaları kapalı tut ve ileri düzeltme planla. PT409 alan isteği otomatik tekrarlama. Dönüşte geçmiş çalışmayı reddeden güvenlik farkını koru. Diğer tanımlar, izinler, kayıtlar ve haftalık/genel ilerleme beklenen sonuçlarla eşleşmeli.

## Açık yayın koşulları

| Konu | Gereken kanıt |
| --- | --- |
| Güncel kurtarma | [091](kurtarma-hazirligi-091.md) uyarınca güncel veritabanı ve Storage için bağımsız kopya, ayrı erişilebilir anahtar, yalıtılmış geri yükleme ve kaynakla eşleşen kayıtlar, işlevler, izinler, dosya içerikleri ve bağlantıları. Yeni yedek alınmadı. |
| Hedef ve prova | Güncel hedef tanımları, ileri ve geri prova, korumalı ret ve güvenli dönüş sonuçları, yazma engeli ve kuyruk kontrolü. Sentetik 098–101 sonuçları güncel hedef kopyasını kapsamıyor. |
| Erişim ve destek | [094](yonetici-erisim-094.md) kapsamında kişisel parolayla yeni yönetici oturumu, iki kademe ve hesap yönetimi erişimi, özel teslim kanalı ve destek sorumlusu. Gerçek giriş doğrulanmadı. Toplu sıfırlama yapma. |
| Yayın onayı | Kesin aday ve test dağıtımı, önceki çalışan sürüm, seçilmiş SQL, bakım aralığı, geri dönüş sorumlusu ve bu kapsama özel kullanıcı onayı. 096 izni tekrar kullanılamaz. |

**[092](cevrimdisi-kontrol-092.md) ertelenmiş durumda.** 066–067 öncesi ZIP, ayrı anahtar, güvenilir SHA-256 kaydı ve yönergenin varlığı kullanıcı beyanına dayanıyor. Bütünlük ve anahtarla temel paket artı şifreli farkın geri yüklenmesi doğrulanmadı. Yalnız temel paketin başarısı yeterli olmaz. Eski paket geçse bile sonraki yazmaları kapsamaz. Güncel kurtarma kanıtı ayrıca gerekir.

## 103 doğrulaması

095’te incelenen 2a817ec ile 16a10dd arasındaki 26 dosyalık fark belgeler, geçiş araçları, denetimler ve SQL ile sınırlı. Uygulama ve paket farkı yok. 095 dağıtım kaydı tarihsel. Bu görevde yalnız belge, bağlantı ve Git kontrolleri yapıldı. Uzak veritabanı, canlı, gerçek hesap, yedek ve dağıtım işlemi yapılmadı.

**104 önerisi** · Yeni yedek almadan ve canlıya erişmeden, güncel kurtarma için mevcut doğrulayıcının tüm Storage dosyalarını ve ilişkilerini denetleyebilme kapsamını çevrimdışı incele. Bu inceleme gerçek geri yükleme kanıtı sağlamaz.
