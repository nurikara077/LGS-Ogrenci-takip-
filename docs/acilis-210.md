# 210 · Mobil ve tablet açılışı

> [210 · Dosya yükleme ölçümleri](dosya-yukleme-210.md) · 1 Ocak 2027 · Başlangıç JS ve CSS toplamı gzip ile 245,81 → 215,84 kB. Sabit gecikmede genel ortanca 566 → 559 ms, 320 px ekran 12,5 ms daha geç hazır oldu. 124 hedefli test geçti. Fiziksel cihaz doğrulaması açık.

> [210 · Öğrenci mobil açılışı](ogrenci-mobil-acilis-210.md) · 1 Ocak 2027 · Oturum ve dosya gecikmeli testlerde 35,5–41 ms iyileşme. 100/100 hedefli test geçti. Yalnız dosya gecikmesinde kazanç doğrulanmadı. Fiziksel telefon ölçümü açık.

> [210 · Tablet ve öğrenci açılışı](tablet-mobil-210.md) · 1 Ocak 2027 · 768 px öğretmen kayması 0,1079 → 0,0011. Öğrenci haftalık içeriği daha erken hazır, genel kare süresi açık. 95/95 hedefli test geçti. Sırada cihazda çizim ve gecikme kontrolü var.

1 Ocak 2027 · Karşılaştırma sürümü 1f62595. Yerel Vite üretim derlemeleri, sentetik API yanıtları. Canlı sistem ve veritabanı değişmedi.

## Değişiklik

Giriş betiği çalışınca her zaman istenen App modülü ve stili artık HTML okunurken indirilmeye başlıyor. [Vite ayarı](../vite.config.ts) derleme sırasında üretilen dosya adlarını kullanıyor. Uygulamayı başlatma, oturum kontrolü ve hata durumunda yeniden deneme sırası korunuyor. Diğer ekranların paketleri önceden yüklenmiyor. Değişiklik tüm ekran boyutlarında geçerli.

## Ölçüm

[209 yöntemindeki](yalitilmis-kontrol-209.md) hedef metnin görüldüğü kareyi izleyen ilk kare esas alındı. Öğrencide “Haftalık ilerleme”, öğretmende “Öğrencilerim” arandı. Chromium 156, 390 × 844 ve 768 × 1024, her sürüm ve koşul için beş yeni tarayıcı bağlamı, dönüşümlü sürüm sırası. Hazır olduktan sonra 850 ms daha izlendi. Süreler milisaniye, ortanca değerler. Bu turdaki iki derleme birbiriyle karşılaştırıldı. Eski 209 süreleri farklı sistem yükü nedeniyle başlangıç değeri olarak kullanılmadı.

### Her statik yanıta 80 ms bekleme eklendiğinde

| Rol ve genişlik | Hazır önce → sonra | Kazanç | İlk içerik (FCP) | En büyük içerik (LCP) |
| --- | ---: | ---: | ---: | ---: |
| Öğretmen 390 | 529 → 443 | %16 | 236 → 256 | 236 → 256 |
| Öğrenci 768 | 684 → 462 | %32 | 248 → 260 | 252 → 260 |
| Öğrenci 390 | 562 → 495 | %12 | 240 → 252 | 572 → 504 |
| Öğretmen 768 | 599 → 431 | %28 | 252 → 260 | 264 → 260 |

App betiği için istek başlangıcı 247–284 ms aralığından 100–105 ms aralığına indi. Panel daha erken hazır olsa da ilk görünür içerik 8–20 ms gecikti. Bu koşul ağ gecikmesini yaklaşık olarak temsil eder. Bant genişliği ve işlemci sınırlanmadı.

### Ek gecikme olmadan

| Rol ve genişlik | Hazır önce → sonra | İlk içerik (FCP) | En büyük içerik (LCP) |
| --- | ---: | ---: | ---: |
| Öğretmen 390 | 345 → 251 | 112 → 84 | 116 → 112 |
| Öğrenci 768 | 306 → 294 | 88 → 96 | 100 → 100 |
| Öğrenci 390 | 290 → 300 | 72 → 96 | 300 → 308 |
| Öğretmen 768 | 265 → 254 | 80 → 96 | 80 → 96 |

Gecikmesiz öğrenci mobilinde 10 ms artış görüldü. Beş örnekle küçük farkların kalıcı olduğu söylenemez. Her iki koşulda öğretmen tabletinde ortanca kayma puanı 0,1079 olarak kaldı. Düşük bant genişliğinde ilk çizim, 390 px öğrenci açılışı ve tablet kayması fiziksel cihazlarda yeniden ölçülmeli.

## Doğrulama

- 80 açılışta sayfa veya konsol hatası, başarısız istek, HTTP 4xx/5xx, dış istek ve yatay taşma yok. Her açılışta dört JS/CSS kaynağı gözlendi. Uygulama dosyaları ikinci kez indirilmedi.
- Vite derlemesi ve TypeScript kontrolü geçti. Büyük paket uyarısı sürüyor. preauth-quick-menu, student-school-portal ve teacher-school-portal-preview toplam 26/26 geçti. Tam test paketi çalıştırılmadı.
- Derlemeden sonra `node scripts/check-startup-assets.mjs` çalıştırın. Kontrol yeni derlemede geçti ve eski derlemede eksik bağlantıyı yakaladı. App JS ve CSS ayrı ayrı engellendiğinde Yeniden dene göründü ve engel kaldırılınca öğrenci paneline dönüldü.
- Gerçek hesap, fiziksel telefon ve tablet ölçümü yapılmadı. Yerel sonuçlar dağıtım performansını garanti etmez.
