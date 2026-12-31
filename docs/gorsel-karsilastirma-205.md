# 205 · Panel tasarımı ve referans farkları

31 Aralık 2026 · [155 ekranları](ekranlar-155.md) · [158 öğrenci tasarımı](ogrenci-kartlari-158.md)

## Kapsam ve yöntem

155 arşivindeki 720 PNG üzerinde boyut ve renk dağılımı tarandı. Yerel 204 derlemesinde O01, T01 ve Y01 ana panelleri 29 Aralık 2026 sabit tarihiyle sentetik oturumlarda yeniden çekildi. Diğer alt ekranlar yeniden çekilmedi. 27 yeni görüntü hem LGS d69f0cf hem Tarhan360 4b7f2bc ile karşılaştırıldı. Fiziksel cihaz kullanılmadı.

Tabloda her hücre güncel ekranın **LGS / Tarhan360** referansına göre değişen piksel yüzdesidir. Aynı koordinatta herhangi bir RGB kanalında 16 birimden büyük fark sayıldı. Yazı içeriği, sayaçlar, kaydırma çubuğu ve yerleşim de sonucu etkiler. Oran hata veya başarı puanı değildir.

| Boyut | Öğrenci | Öğretmen | Yönetici |
|---|---:|---:|---:|
|1440×900|42,23 / 64,78|1,70 / 0,06|1,01 / 0,05|
|1366×768|36,48 / 64,81|1,91 / 0,07|0,09 / 0,06|
|1920×1080|30,16 / 43,38|1,30 / 0,04|0,44 / 0,03|
|768×1024|54,16 / 68,09|20,01 / 0,10|0,98 / 0,09|
|1024×768|39,15 / 68,88|1,77 / 0,09|0,13 / 0,08|
|390×844|35,84 / 62,82|30,64 / 0,11|0,27 / 0,12|
|320×568|47,62 / 38,10|21,67 / 0,19|0,48 / 0,21|
|360×800|46,75 / 54,69|31,43 / 0,13|0,31 / 0,14|
|430×932|42,61 / 65,83|31,76 / 0,11|0,22 / 0,10|

## Görsel kararlar

Aşağıdaki piksel değerleri güncel tarayıcı stillerinden ölçüldü. Eski ekranlarda karşılaştırma görseldir. İkili ölçüler sırasıyla 390 ve 1440 px genişlik içindir.

| Öğe | Öğrenci O01 | Öğretmen T01 | Yönetici Y01 |
|---|---|---|---|
|Renk|155 Tarhan360 beyaz ilerleme kutularından LGS lacivert geçişli ödev yüzeyine dönüş|Lacivert kart, turuncu eylemler korundu|Beyaz kart, açık mavi ikon zemini korundu|
|Yazı|Selamlama 26 / 34 px, 700, #0A2140|Selamlama 26 / 34 px, 720, #152F4D|Marka 21 / 64 px, 700, #102A43|
|Kart|Ödev bölümü 351 / 1200 px, köşe 20 px|Ödev bölümü 351 / 1180 px, köşe 18 px|Sınıflar 170 / 443 px, köşe 18 / 20 px|
|İkon|Sayaçta 16 px, geri sayımda 21 px|Eylemde 21 px, öğrenci satırında 22 px|Sınıflar simgesi 21 px, mobilde 42 px kutu|
|Gölge|0 12px 30px, %16 lacivert|0 10px 24px, %13 lacivert|0 2px 8px, %3 lacivert|
|Kenarlık|1 px #0A2440|1 px #254560|1 px #DCE4ED|
|Boşluk|Sayaç arası 12 px, içerik iki yanda 20 / 31 px|İç boşluk 20×18 px, geniş ekranda üst 24, yan 26, alt 22 px|İç boşluk 14 / 20 px, içerik arası 14 px|

### Bilinçli farklar ve izleme

- **Öğrenci** · LGS mobilde üç sayacı yan yana gösteriyordu. StudentSchoolPortal içindeki md:grid-cols-3 ile 768 px altında her filtre kendi satırında. Uzun etiketler ve ayrı dokunma hedefleri için alan sağlıyor. 390 px ekranın altında haftalık ilerlemenin yalnız başlangıcı görünüyor. Genel ilerleme ve menü için kaydırmak gerekiyor. [206 mobil kontrolünde](mobil-kontrol-206.md) uzun adlarla sınandı.
- **Öğrenci üst alanı** · LGS beyaz başlığının yerine okul kimliğini, kademeyi, yenilemeyi ve gezinmeyi koruyan Tarhan360 üst alanı kullanılıyor. Geri sayım ve onaya bağlı ilerleme birlikte korunuyor. 390 px referanslarında koyu mavi alan LGS’de %46,55, 155 Tarhan360’ta %27,62.
- **Öğretmen** · LGS’ye göre ek okul seçici mobil içeriği aşağı itiyor. Kademe geçişi ve ayrı ödev işlemleri için mevcut düzen korunuyor. 390 px turuncu alan LGS’de %10,05, 155 Tarhan360’ta %10,02. Sayaç içerikleri farklı.
- **Yönetici** · İki sütunlu mobil kısayollar, açık kenarlıklar ve hafif gölgeler korunuyor. 204 sonrası sayaçlar yetkili dizine bağlı. Sentetik ekranın sayıları gerçek kurum toplamlarını temsil etmiyor.
- **Kontrol sınırı** · 27 çekimde belge genişliği görüntü alanını aşmadı. İç bileşen kırpılması, açılır katmanlar ve dokunma hedefleri bu sonuçla doğrulanmış sayılmaz. Yüksek piksel farkı tek başına tasarım kararı olarak sınıflandırılmadı.

Renk taramasında koyu mavi için B > R + 25, B > G ve B < 145, turuncu için R > 180, 90 < G < 190 ve B < 75 kullanıldı. Bu eşikler yaklaşık alan dağılımı verir. Uygulama kodu, CSS, 155 PNG’leri ve canlı sistem değiştirilmedi.

[207 · Dokuz boyutta görsel karşılaştırma ve gezinme](gorsel-gezinme-207.md)
