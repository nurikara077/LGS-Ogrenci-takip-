# 210 · Öğretmen paneli yükleme kartları

1 Ocak 2027 · Başlangıç sürümü 6f82101. Öğretmen paneli sunucu yanıtını beklerken önceki doğrulama metninin yerini dört özet ve dört menü kartı aldı. Mobilde geri sayım alanı için de yer ayrıldı. Yükleme görünümü erişim kontrolünü hızlandırmaz veya atlamaz.

## Yetki ve erişilebilirlik

- Kartlar veri almayan bir bileşen. Boş şekillerde sayaç, öğrenci bilgisi, bağlantı veya düğme yok. Ekran okuyucuya yalnızca “Öğretmen paneli yükleniyor…” durumu iletiliyor. Ana alan beklerken aria-busy etkin. Hareketi azalt seçeneğinde animasyon kapalı.
- Kademe ve öğrenci doğrulaması, erişim reddi, eski verinin temizlenmesi ve sorgu iptali değişmedi. Hata durumunda kartlar kalkıyor, hata ve tekrar deneme gösteriliyor. [Önceki doğrulama açıklaması](tablet-mobil-210.md) artık yalnızca eski görünümü anlatıyor.

## Kontroller

Yerel Vite derlemesi, başlangıç dosyaları ve TypeScript kontrolü geçti. Büyük paket uyarısı sürüyor. Üç dosyada 17/17 test ve kademe, öğretmen ekranı, eski yetki ve öğrenci detayı için seçilen dört tarayıcı testi geçti. Tam paket çalıştırılmadı.

Bileşen testi stil dosyasını yüklemediğinden boş kartların varlığı, sayısı ve etkileşime kapalı olması DOM üzerinden denetlendi. Görünürlük ayrıca derlenmiş uygulamada Chromium 156 ile doğrulandı. Sentetik öğretmen yanıtı bekletildi, ardından serbest bırakıldı. 320, 390, 768, 1024 ve 1440 px genişliklerin tamamında sekiz kart göründü. Yatay taşma yoktu ve yanıt geldiğinde gerçek menü açıldı. 390 px hareket azaltma kontrolü geçti.

İlk sürümde ortaokul örneği 320 px genişlikte 350,3 → 363,1 px kaydı. Aşağıdaki tekrar testi bu bulguyu kapattı.

## 210 · Dar ekran doğrulaması

1 Ocak 2027 · Önceki sürüm 1d04c60. 320 px genişlikte okul adı iki satıra geçince marka alanı 64 px yerine 76,78 px oldu. Ayrıca lise sınav tarihleri ortaokul geri sayımından daha fazla yer istiyordu. [Stil dosyasında](../src/index.css) 374 px ve altındaki öğretmen başlığı için en az 5 rem, geri sayım ve yükleme alanı için 100 px ayrıldı. Geri sayım alanı 375–639 px arasında en az 84 px. Tabletlerde 640–1023 px arasında karşılama satırı en az 84 px. Metin kesilmeden alan büyüyebilir. Yetki ve veri akışı değişmedi.

Yerel Vite üretim derlemesi, Chromium 156, sentetik çift kademeli öğretmen. İlk yanıt bekletilerek yükleme kartının üst kenarı ölçüldü. Yanıt geldikten sonra ortaokul, lise ve tekrar ortaokul ekranındaki ana kartın üst kenarı aynı başlangıçla karşılaştırıldı.

- 320 px genişlikte üç durumda da kartın konumu 396,30 px, değişim **0 px**. Üst çubuk 158 px, okul seçimi 57 px. Daha uzun lise metni için ek alan ayrıldığından başlangıç konumu önceki sürüme göre aşağıdadır.
- 320, 330, 340, 359, 360, 374, 375, 390, 430, 639, 640, 768, 1024 ve 1440 px genişliklerde 42/42 konum farkı sıfır. Yatay sayfa taşması ve okul etiketinde dikey kırpılma görülmedi. Bu ölçüm kart konumunu doğrular, tüm sayfanın CLS değerini ölçmez.
- Vite derlemesi, başlangıç dosyası kontrolü ve panel-feedback, teacher-dashboard-viewport, teacher-school-portal-preview dosyalarında 17/17 test geçti. Büyük paket uyarısı sürüyor. Tam paket, fiziksel cihaz ve gerçek hesap denenmedi. Sırada fiziksel telefonda büyük yazı boyutuyla kontrol var.
