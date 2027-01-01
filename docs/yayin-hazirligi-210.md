# 210 · 211 öncesi staging hazırlık değerlendirmesi

> [1 Ocak 2027 · 210 ve 211 güncellemesi](devir-211.md) · 4f50508 yayımlandı. Geri ve İleri ayrı ayrı 18/18 geçti. Staging SQL geçmişi 19/19. 210 · Öğretmen mobil kayması staging için azaltıldı, 16/16 test geçti. Cihaz, süre, harici yedek ve kabul kontrolleri açık. Önceki yayın bekleme notları tarihseldir.

> [210 · Yönetici kademe geçişi](yonetici-kademe-210.md) · 3b336ea · Eski kademe istekleri giderildi. Staging kontrolü ve iki işçili tam test turu 2064/2064 geçti.

1 Ocak 2027 · **Yayını bekletin.** 211 başlatılmadı. Canlı ortama ve main dalına erişilmedi. Canlıdaki şema, veri ve sürüm uyumu hakkında çıkarım yapılmadı.

## 2acd861 sürümündeki önceki kontrol kanıtları

- [Staging](https://lgs-ogrenci-takip-staging.vercel.app) için 2acd861 dağıtımı READY. 202e603 ile arasındaki değişiklikler yalnız belgelere ait. Yerel Vite derlemesi başarılı. Staging giriş HTML’sindeki JS/CSS yolları ve 64 dosyanın içeriği derlemeyle eşleşti. 500 kB üzerindeki paket uyarısı sürüyor.
- Chrome giriş formu açıldı. Gözlenen konsol hatası 0. Bu turda hesapla giriş tekrarlanmadı. [Gerçek oturum kanıtında](gercek-oturum-210.md) K1–K6 teknik kontrolleri geçti. K3 kaydırma ve eksik TYT panel hataları kapandı.
- Staging veritabanında salt okunur işlemle üç rol × iki kademe × iki çağrı doğru kademeyi döndürdü. Öğrenci kimliği, kitaplar, öğretmen listesi izolasyonu, şube detayı ve sınav analizi iki kademede de geçti (10/10). Bu kontroller oturum açma akışını kapsamaz.
- Önceki beş geçici hesap için etkin kullanıcı, etkin öğrenci, öğretmen profili, parola, açık oturum, etkin yetki, sınav ve belge puanı sayıları sıfır. Pasif kayıtlar ve denetim geçmişi korunuyor.
- Yerel Vitest 5.0.3, 213 dosya, üç işçi. İlk tur 2059/2060 (345,65 sn), ikinci tur 2058/2060 (303,96 sn). İlk turda sınıfsız Excel satırı eşleştirme 5 sn sınırını aştı, aynı dosya tek başına 58/58 geçti. İkinci turda 196 sınav karşılaştırmasının 200 kayıt sınırı testi 5 sn sınırını aştı ve 201 yönetici gezinme testi başarısız oldu. Üç dosyanın tek işçili tekrarı 70/70 geçti. Süre sınırları değişmedi. Grafik başlıkları için React title uyarısı da görüldü.

## Yayın öncesi öncelikler

| Öncelik | Açık konu | Kapatma ölçütü |
|---|---|---|
| İzleme | 201 geçiş hatası giderildi. İlk iki tam turdaki zaman aşımları son turda görülmedi. | Üç işçili tam turda süre kararlılığını izleyin. |
| 1 | Staging’de daha önce elle uygulanan 19 SQL sürümünün 0/19’u Supabase geçiş geçmişinde kayıtlı. Bu sonuç şema nesnelerinin eksik olduğunu göstermez. | Dosyaları mevcut işlev, yetki ve şema tanımlarıyla tek tek karşılaştırın. Eşleşenlerle farklı olanları ayırın, geçiş planını yalıtılmış kopyada prova edin. Toplu tekrar uygulamayın. |
| 1 | [151](harici-151.md) harici yedek teyidi açık. [156](kurtarma-156.md) ve [209](yalitilmis-kontrol-209.md) kapsamında 10 eski aktarımın kaynak türü belirsiz. Kurtarma sonucu LIMITED. | Ayrı ortamlardaki kopya ve anahtarı doğrulayın. İzole geri yüklemede kayıt ve dosyaları karşılaştırın. Çözülemeyen kaynak sınırını açık karara bağlayın. |
| 1 | K1–K6 kullanıcı kararları 0/6. Yayın izni yok. | Senaryo bazında kullanıcı kararı ve varsa kabul edilen istisnaları kaydedin. 211 ancak canlı yasağı kaldırılıp ayrıca açık yayın onayı verilirse başlayabilir. |
| 2 | [206](mobil-kontrol-206.md) ölçümünde 320 px öğretmen kartı çakışması, uzun sınıf adlarında kırpılma ve 448 ölçümün 143’ünde 44 px altı dokunma alanı görüldü. | 320–430 px genişliklerde ve fiziksel cihazda etiketleri ve dokunmayı tekrar sınayın. |
| 2 | [207](gorsel-gezinme-207.md) testinde öğrenci ve öğretmende tarayıcı Geri komutu 18/18 kez portal dışına çıktı. | Tarayıcı Geri ve uygulama içi dönüşü ayrı sınayın. K3 düzeltmesi yalnız sayfa açılış konumunu kapsıyor. |
| 2 | [209](yalitilmis-kontrol-209.md) yerel ölçümünde öğretmen mobil hazır süresi 266 → 494 ms, düzen kayması (CLS) 0,8337. Öğrenci tablet süresi 389 → 597 ms. | Aynı cihaz koşullarında tekrar ölçün, yükleme sırasındaki kaymayı inceleyin ve kabul eşiklerini kaydedin. |

Mobil, gezinme ve performans değerleri önceki ölçümlerdir. Bu son kontrol sırasında uygulama kodu, veritabanı ve dağıtım ayarları değiştirilmedi.
