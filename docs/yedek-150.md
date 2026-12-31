# 150 · Canlı uygulama yedeği ve yalıtılmış doğrulama

**Tamamlandı · 29 Aralık 2026, 12.41.34 TSİ (09.41.34 UTC).** Başlangıç staging f99af06. Canlı hedef testten ayrıldı. Yalnız salt okunur SQL ve dosya indirme kullanıldı. Bakım, hesap değişikliği, canlıya yazma, main gönderimi veya şema geçişi yapılmadı.

## Kaynak ve paket

- 48 uygulama tablosu, Storage nesneleri ve depoları ile geçiş geçmişi tek PostgreSQL görünümünden okundu. 51 tablonun 6.390 satırı ikinci bağımsız okumada sayı ve sıralanmış JSONB SHA-256 özetleriyle eşleşti. Şema ve izinler tekrar okundu. auth.users boştu. Canlı yazmalar durdurulmadı.
- Tek PDF iki kez indirildi. 91.316 bayt, içerik özeti, Storage boyutu, ETag, PDF işaretleri ve sınav bağlantısı doğrulandı.
- Yeni rastgele anahtarla AES-256-GCM kullanıldı. ZIP kabuğu şifresiz, uygulama verileri, envanter ve izin kayıtları şifrelidir. ZIP 48.792.963 bayt. 347 dosyanın tamamı yeni klasöre açılıp kaynakla eşleşti. ZIP özeti ayrıca kaydedildi. Anahtar, paket ve gerçek kayıtlar Git dışında.
- Uygulama yedeği Supabase hizmetinin fiziksel imajı değildir. Hizmet sırlarını, dağıtım ayarlarını ve sonraki değişiklikleri kapsamaz.

## Geri yükleme

Yeni klasörde yalnız paket ve ayrı anahtar için okuma izniyle Node 22.22.0 ve PGlite 0.3.15 kullanıldı. Çalışma zamanı ve bağımlılıklar paket içindedir. Kurtarma bellekte gerçekleşti. Eski oturumlar hizmete açılmadı. Veri dışa aktarılmadı.

| Kontrol | Sonuç |
| --- | --- |
| Tablo ve satır | 51/51 içerik özeti, 6.390 satır |
| İlişkiler | 111 yabancı anahtarda eşleşmeyen kayıt yok |
| Şema | 526 sütun, 277 kısıt ve 66 bağımsız indeks envanteri geri yüklendi |
| İşlev ve görünüm | 217 işlevin gövdesi, sahibi ve açıklaması ile 24 görünümün tanımı, sahibi, seçenekleri ve varsayılanları eşleşti |
| Politikalar ve tetikleyiciler | 48 ve 25 adet |
| İzinler | Beş rol için 3.625/3.625 etkin denetim ve 11/11 sütun izni geçti |

Kaynakta 1.245 açık izin kaydı alındı. Yalıtılmış kopyada 16 işlev çalıştırma izni yalnız kaynakta etkin olduğu doğrulanan rollere eşlendi. Kalan ölçülen fark sıfır. Bütün platform rollerinin, açık izin gösterimlerinin ve üyeliklerinin birebir aynı olduğu iddia edilmez.

## Sınırlı kurtarma ve saklama

Paket doğrulayıcısı 0, bellek içi kurtarma 2 (LIMITED) döndürdü. [115 kabulü](sinirli-kurtarma-115.md) kapsamında [146 son arşiviyle](son-yedek-146.md) karşılaştırılan on belirsiz aktarımın kurum, kademe ve işlem kimliği kümesi aynı. 14 aktarım, 230 aktarım satırı, 230 öğrenci sonucu ve Storage nesne tablosu birebir eşleşti. Bir PDF bağlantısı ve üç Excel işareti mevcut. On aktarım için tür tahmini yapılmadı. Ek bir dosya bulunduğu veya kaybolduğu sonucu çıkarılamaz.

Paket yönergesindeki doğrulama komutları yalnız bu tarihsel kapsam için kullanılmalı. ZIP ve ayrı anahtar aynı bilgisayarda farklı erişim kısıtlı klasörlerde bulunuyor. Harici kopya ve ikinci fiziksel bilgisayar doğrulaması yapılmadı. Yeni arşiv ve anahtar ayrı güvenli ortamlarda saklanmalı. 150 yeni bir yayın onayı değildir.

## 29 Aralık 2026 · Sonraki kontrol

[156 · Kurtarma hazırlığı](kurtarma-156.md) · Yerel paket tekrar doğrulandı. Bellek içi prova beklenen LIMITED (2) ile aynı sonuçları verdi.
