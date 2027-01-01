# 210 · Öğretmen paneli yükleme kartları

1 Ocak 2027 · Başlangıç sürümü 6f82101. Öğretmen paneli sunucu yanıtını beklerken önceki doğrulama metninin yerini dört özet ve dört menü kartı aldı. Mobilde geri sayım alanı için de yer ayrıldı. Yükleme görünümü erişim kontrolünü hızlandırmaz veya atlamaz.

## Yetki ve erişilebilirlik

- Kartlar veri almayan bir bileşen. Boş şekillerde sayaç, öğrenci bilgisi, bağlantı veya düğme yok. Ekran okuyucuya yalnızca “Öğretmen paneli yükleniyor…” durumu iletiliyor. Ana alan beklerken aria-busy etkin. Hareketi azalt seçeneğinde animasyon kapalı.
- Kademe ve öğrenci doğrulaması, erişim reddi, eski verinin temizlenmesi ve sorgu iptali değişmedi. Hata durumunda kartlar kalkıyor, hata ve tekrar deneme gösteriliyor. [Önceki doğrulama açıklaması](tablet-mobil-210.md) artık yalnızca eski görünümü anlatıyor.

## Kontroller

Yerel Vite derlemesi, başlangıç dosyaları ve TypeScript kontrolü geçti. Büyük paket uyarısı sürüyor. Üç dosyada 17/17 test ve kademe, öğretmen ekranı, eski yetki ve öğrenci detayı için seçilen dört tarayıcı testi geçti. Tam paket çalıştırılmadı.

Bileşen testi stil dosyasını yüklemediğinden boş kartların varlığı, sayısı ve etkileşime kapalı olması DOM üzerinden denetlendi. Görünürlük ayrıca derlenmiş uygulamada Chromium 156 ile doğrulandı. Sentetik öğretmen yanıtı bekletildi, ardından serbest bırakıldı. 320, 390, 768, 1024 ve 1440 px genişliklerin tamamında sekiz kart göründü. Yatay taşma yoktu ve yanıt geldiğinde gerçek menü açıldı. 390 px hareket azaltma kontrolü geçti.

Ortaokul örneğinde ana kartın üst konumu 390, 768, 1024 ve 1440 px ölçümlerinde değişmedi. 320 px genişlikte 350,3 → 363,1 px kayma kaldı. Fiziksel cihaz ve gerçek hesap kontrolü yapılmadı. Sırada dar telefonlarda ve uzun okul adlarında başlık yüksekliğini kontrol etmek var.
