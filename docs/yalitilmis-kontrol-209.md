# 209 · Yetki, veri izolasyonu, kayıt ve kurtarma karşılaştırması

> [210 · Mobil ve tablet açılışı](acilis-210.md) · 1 Ocak 2027 · Statik dosya başına 80 ms gecikmeli yerel testte dört panelin hazır olma süresi %12–32 kısaldı. İlk içerik 8–20 ms gecikti. 26/26 test geçti. Sırada fiziksel cihazda ve staging dağıtımında tekrar ölçüm var.

31 Aralık 2026 · [157 başlangıç ölçümü](baslangic-157.md) · [156 kurtarma sınırı](kurtarma-156.md) · [208 regresyon](regresyon-208.md)

## Kapsam

157’de kullanılan 4b7f2bc Git nesnesi yerel arşivden ayrı dizine çıkarıldı. Güncel uygulama için 208 test düzeltmelerini içeren yalıtılmış kopya kullanıldı. Sunucu ve tarayıcı testlerinde gerçek oturum, canlı API, gerçek yedek anahtarı veya uzak veritabanı kullanılmadı. Ortam değişkenleri ayrıldı. Uygulama, CSS, SQL ve dağıtım ayarları değiştirilmedi.

## Eşleştirilmiş işlev testleri

|Grup|157 geçti/toplam|209 geçti/toplam|Ortak ad|Yalnız 157|Yalnız 209|
|---|---:|---:|---:|---:|---:|
|Hesap ve yetki|101/101|102/102|101|0|1|
|Veri izolasyonu|148/148|192/192|148|0|44|
|Kayıt bütünlüğü|68/68|80/80|68|0|12|
|Gezinme|3/3|3/3|3|0|0|
|Toplam|320/320|377/377|320|0|57|

Dosya ve tam test adı ile eşleştirme yapıldı. Her dosya ana konusuna göre bir grupta sayıldı. Boş CSV hücresi o sürümde eşleşen bir test bulunmadığını belirtir. Aynı ad altında değişen kontroller olabilir. Bu hedefli paket 157’nin 1.945 testlik tam koşusuyla toplam üzerinden kıyaslanmaz. İlk arşivde eksik olan tests/fixtures dizini aynı Git sürümünden eklendi. Eski sürümün sınav dosyası doğrulama grubunda 14/14 tekrar geçti.

- **Yetki** · Etkin hesap, oturum kimliği, öğretmen kademe erişimi ve yönetici hesap işlemleri sınandı. Tarayıcı oturumları ve sunucu yanıtları sentetiktir.
- **İzolasyon** · Ortaokul ve lise geçişleri, gecikmiş yanıtlar, oturum kapsamı, sınıf ilişkileri, branş ve role göre sınav görünürlüğü kontrol edildi. Gerçek veritabanı satır politikaları için bağımsız denetim yapılmadı.
- **Kayıt bütünlüğü** · Yinelenen sınıf ödevi istekleri, başlanmış kayıtların kilidi, işlem geçmişi, sınav aktarma doğrulaması ve öğretmen onayları kapsandı. Kimlik doğrulama, kayıt ve izolasyon testleri ayrı CSV’de tam adlarıyla yer alır.

## Açılış performansı

|Panel|px|FCP ms|LCP ms|Hazır ms|Fark ms|CLS|En yüksek CLS|Yanıt|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|Öğrenci|1440|152 → 136|152 → 456|496 → 402|-94|0 → 0|0 → 0|10 → 10|
|Öğretmen|1440|76 → 116|232 → 352|285 → 438|+153|0.013 → 0.013|0.013 → 0.013|10 → 10|
|Yönetici|1440|108 → 96|296 → 280|288 → 276|-12|0.0024 → 0.0033|0.0024 → 0.0033|11 → 15|
|Öğrenci|768|104 → 116|104 → 116|389 → 597|+208|0 → 0|0 → 0|10 → 10|
|Öğretmen|768|116 → 112|116 → 112|300 → 372|+72|0.1079 → 0.1079|0.1079 → 0.1079|10 → 10|
|Yönetici|768|88 → 116|252 → 312|253 → 312|+59|0 → 0.0163|0 → 0.0163|11 → 15|
|Öğrenci|390|76 → 96|324 → 408|316 → 398|+82|0.0007 → 0.0007|0.0007 → 0.0007|10 → 10|
|Öğretmen|390|104 → 112|104 → 112|266 → 494|+228|0.8337 → 0.8337|0.8337 → 0.8337|10 → 10|
|Yönetici|390|100 → 100|148 → 108|209 → 273|+64|0 → 0.0387|0 → 0.0387|11 → 15|

Okun solu 157 arşivindeki ikinci ölçüm, sağı 209 koşusudur. Her panel ve genişlik için üç ayrı Chromium 156.0.8078.4 bağlamı kullanıldı. Yerel SUPABASE arayüzü, sentetik yanıtlar ve gerçek tarayıcı saati kullanıldı. Yönetici yanıtları güncel kademe sözleşmesine uyarlandı. İlk içerik çizimi FCP, en büyük içerik çizimi LCP. Hazır süresi rolün hedef metni görüldükten sonraki ilk kareye kadar ölçüldü. Ardından 850 ms izlendi. En yüksek CLS dışında ortancalar gösterilir. CLS bu kısa aralıkta girdi dışı kaymaların toplamıdır.

- Dokuz hücrenin yedisinde hazır süresi arttı. En büyük artışlar 390 px öğretmende +228 ms ve 768 px öğrencide +208 ms. Öğrenci masaüstünde hazır süresi 94 ms kısaldığı halde LCP 152 ms’den 456 ms’ye çıktı.
- Öğretmen mobil CLS 0,8337 ve tablet CLS 0,1079 ile 157’deki düzeyde. Yönetici mobil CLS 0’dan 0,0387’ye, yanıt sayısı 11’den 15’e çıktı. Bu gözlem tek başına nedensellik kanıtı değildir.
- Güncel App JavaScript dosyası 568,87 kB, gzip 150,68 kB. 157 SUPABASE karşılığı 486,76 ve 127,92 kB idi. 27 güncel açılışta sayfa veya konsol hatası, uyarı, HTTP hatası, başarısız ya da harici istek ve belge taşması görülmedi.
- Tarihsel karşılaştırma farklı zamanlarda ve küçük örneklerle yapıldı. Süre farkları gerçek ağ, cihaz veya canlı performans ölçümü değildir.

## Kayıt kurtarma ve geri dönüş sınırı

157 ve 209’da aynı 46 test geçti. Kurtarma klasörlerindeki yedi dosyanın içeriği eşleşti. Geçici PGlite ile tam sentetik kanıt aynı kayıtları geri yükledi. Eksik kaynakla katı mod işlemi durdurdu. On çözümlenmemiş içe aktarma içeren örnekte 706 satır denetlendi ve yalnız LIMITED sonucu alındı. Kayıt sayısı değişmeden yapılan puan değişikliği ve bağımsız olarak belgelenmiş eksik PDF reddedildi.

Bu çalışma sentetik veri kurtarma provasıdır. 150 paketinin gerçek verileri tekrar yüklenmedi. 156’daki LIMITED sınırı ve 151 harici kopya kontrolü açık kalır. Canlı sürüme geri dönüş, gerçek kullanıcı kabulü ve yayın onayı verilmedi.

## Çıktılar

performans-209.csv iki dönemin toplam 54 ham açılışını, testler-209.csv eşleşen testleri ve kurtarma kontrollerini içerir. 210 kabul raporunda 206–207 bulguları ile bu sürelere ve kurtarma sınırına yer verilmeli.

[210 · Staging kabul durumu ve açık riskler](staging-kabul-210.md)
