# 210 ve 211 · 1 Ocak 2027 devir kaydı

> [210 · Tablet ve öğrenci açılışı](tablet-mobil-210.md) · 1 Ocak 2027 · 768 px öğretmen kayması 0,1079 → 0,0011. Öğrenci haftalık içeriği daha erken hazır, genel kare süresi açık. 95/95 hedefli test geçti. Sırada cihazda çizim ve gecikme kontrolü var.

> [210 · Mobil ve tablet açılışı](acilis-210.md) · 1 Ocak 2027 · Statik dosya başına 80 ms gecikmeli yerel testte dört panelin hazır olma süresi %12–32 kısaldı. İlk içerik 8–20 ms gecikti. 26/26 test geçti. Sırada fiziksel cihazda ve staging dağıtımında tekrar ölçüm var.

## Bu oturumda doğrulananlar

- Başlangıçta main ve staging aynı 4f50508 sürümündeydi. Vite derlemesi geçti. 500 kB üzeri paket uyarısı sürüyor.
- Chromium 156, yerel derleme, sentetik API ve hesaplar. Önce farklı bir yerel sayfa, ardından portal açıldı. Öğrenci Ödevler ve öğretmen Öğrencilerim ekranlarında Geri ana menüyü aynı adreste açtı. İleri sonrası menü kapandı ve görünür sayfa metni ilk alt ekranla birebir eşleşti. Her rol için 320, 360, 390, 430, 768, 1024, 1366, 1440 ve 1920 px. Geri 18/18, İleri 18/18. [207](gorsel-gezinme-207.md) bulgusu bu kapsamda kapandı. Fiziksel telefon ve gerçek hesap bu turda sınanmadı.
- Staging geçmişinde 110 kaydın içinde 20261230094500–20261231140000 arasındaki 19 depo sürümünün 19'u bulundu. Yalnız sürüm numaraları sorgulandı. Önceki 0/19 değerlendirmesi güncel değil. SQL tekrar çalıştırılmadı.
- C, D ve E aynı fiziksel diskte (Disk 0). [151](harici-151.md) açık. Harici paket ile ayrı anahtarın bağımsız ortamlarda doğrulanması gerekiyor.

## Öğretmen mobil ekranı

Sentetik ilk açılışta kullanıcı girişinden bağımsız yerleşim kayması puanları 320 px için 0,917, 360 için 0,899, 390 için 0,807, 430 için 0,647. Tek ölçüm, saha verisi değil. 390 × 844 tekrarında 377 ms civarında ana alan ve menü düğmeleri 23,59 px aşağı kaydı, altbilgi ekrandan çıktı. Yüklenirken öğrenci, yönetim ve öğretmen başlıkları art arda görüldü. Sonraki adım rol belirlenene kadar sabit başlık ve içerik alanı ayırmayı deneyip aynı boyutlarda yeniden ölçmek. [209](yalitilmis-kontrol-209.md) hazır olma süreleri ayrıca ölçülmeli.

## Önceki oturumdan aktarılan kanıtlar

Aşağıdaki bilgiler 1 Ocak tarihli yerel raporlardan aktarıldı. Bu oturumda canlı sistem sorgulanmadı ve yayın yapılmadı.

- mobil-duzeltme-210.md ve tarayici-geri-210.md — 28 mobil görünümde taşma yok, 448 ölçümde 44 px altında hedef kalmadı. Yönetici Öğrenciler ekranında Geri ve İleri 9/9. Fiziksel dokunma ve seçim menüleri açık.
- gecis-gecmisi-210.md ve eski-gecisler-210.md — 26 işlev, iki tablo ve tetikleyici kontrolünden sonra staging geçmişi 85 → 104 → 110 oldu. Eski SQL yeniden yürütülmedi.
- yayin-211.md — 11.29.31 TSİ, onaylı yayın tamamlandı. Main 4b7f2bc → 4f50508. Canlıda tek seçici geçiş 20270101112100, geçmiş 25 → 26. 19 dosyayı canlıda yeniden yürütmeyin veya tek tek kaydetmeyin. Yedek 51 tablo, 6.392 satır. On eski aktarımın kaynak belirsizliği nedeniyle kurtarma LIMITED. TypeScript geçti. Tam testte 2063/2064, zaman aşımına uğrayan Excel dosyasının tek işçili tekrarında 58/58 geçti.
- canli-kabul-211.md — K1 ortaokul öğrencisi teknik kontrolü geçti. K2 için o tarihte etkin lise öğrenci hesabı yoktu. K3–K6 öğretmen ve yönetici oturumları bekliyor. Resmî kabul kararı belgelenmedi. Önceki yayın izni yeni yayın yetkisi vermez.

## 210 · Mobil yerleşim düzeltmesi ve tekrar testi

Yukarıdaki ilk ölçümden sonra 639 px ve altında öğretmen panelinin okul başlığına en az 64 px, veri bekleyen ana alana bir küçük ekran yüksekliği ayrıldı. Rol metinleri ve yetkilendirme akışı değiştirilmedi.

| Genişlik | İlk kayma puanı | Düzeltme sonrası |
| --- | ---: | ---: |
| 320 | 0,917 | 0,073 |
| 360 | 0,899 | 0,004 |
| 390 | 0,807 | 0,004 |
| 430 | 0,647 | 0,003 |

Aynı yerel Chromium koşullarında tek açılış ölçümleri. Vite derlemesi, teacher-dashboard-viewport ve teacher-school-portal-preview testleri (16/16) geçti. Dokuz genişlikte iki rolün ana ekranında yatay sayfa taşması, öğretmende marka ve işlem düğmeleri arasında çakışma görülmedi. Geri ve İleri tekrar 18/18. Tam test paketi, fiziksel cihaz, gerçek hesap ve dağıtılmış sürüm bu turda sınanmadı. Düzeltme yalnız staging için. Sırada cihazda kontrol ve tekrarlı hazır olma süresi ölçümü var.
