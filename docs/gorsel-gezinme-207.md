# 207 · Görsel karşılaştırma, yüklenme ve gezinme

> [1 Ocak 2027 · 210 ve 211 güncellemesi](devir-211.md) · 4f50508 yayımlandı. Geri ve İleri ayrı ayrı 18/18 geçti. Staging SQL geçmişi 19/19. Sırada mobil yerleşim kayması, harici yedek ve kalan kabul kontrolleri var. Önceki yayın bekleme notları tarihseldir.

> [K3 tekrar testi](k3-staging-210.md) · 502fdf9 staging · Teknik kontrol 6/6, kullanıcı onayı 0/6. Öğretmen ana panelinden açılış sorunu giderildi. Aşağıdaki bulgular önceki ölçüme aittir.

31 Aralık 2026 · [155 referansları](ekranlar-155.md) · [205 tasarım notları](gorsel-karsilastirma-205.md) · [206 mobil bulguları](mobil-kontrol-206.md)

## Kapsam

Yerel 204 derlemesinde Chromium 156, 1× görünüm, sabit 29 Aralık tarihi ve sentetik ortaokul verileri kullanıldı. Her boyut yeni sayfada açıldı. 25 görünüm × 9 boyut = 225 çekim. Her çekim iki referansla karşılaştırıldı. 155’teki 42 Tarhan360 görünümünün tamamı tekrarlanmadı. Lise, ek durumlar ve öğrenci detayları bu ölçümün dışında. Canlı sisteme, uygulamaya ve CSS’e müdahale edilmedi.

- Öğrenci O01, O03, O06, O07, O08, G11
- Öğretmen T01–T09
- Yönetici Y01–Y10

İlk denemede geçiş sırasında alınan kareler elendi. Öğretmen kaynakları için örnek yanıta beklenen studentId null eklendi. Son turda yazı tipleri hazır olduktan sonra 700 ms beklendi. Her pikselde en az bir RGB kanalında 16 birimi aşan fark sayıldı. G11 için LGS O08, T09 için LGS D04 kullanıldı. Bunlar farklı yerleşimlerde aynı işlevi içeriyor.

## Açılış kaymaları

PerformanceObserver ile girdi sonrası işaretlenen kaymalar ayrıldı. Aşağıda ilk açılışın gözlem penceresindeki en yüksek oturum puanı var. Oturumlar 1 saniyelik boşluk veya 5 saniyelik süreyle ayrıldı. Tüm sayfa ömrünü kapsayan saha ölçümü değildir.

| Boyut | Öğrenci | Öğretmen | Yönetici |
|---|---:|---:|---:|
|320×568|0,0231|0,9169|0,0525|
|360×800|0,0136|0,0006|0,0403|
|390×844|0,0007|0,8337|0,0387|
|430×932|0,0006|0,6709|0,0357|
|768×1024|0|0,1079|0,0163|
|1024×768|0|0,0515|0,0014|
|1366×768|0|0,0291|0,0011|
|1440×900|0|0,0130|0,0050|
|1920×1080|0|0,0013|0,0005|

**Öncelikli bulgu** · Öğretmen mobil açılışında ana içerik, alt bölüm ve görsel birlikte yer değiştiriyor. 320 px ilk turda yaklaşık 600 ms’de 0,9169 kayma ölçüldü. İkinci turda 320, 390 ve 430 px bulguları tekrarlandı. 360 px ikinci turdaki iki olayın toplamı 0,9267. Zamanlamaya duyarlı. Kesin neden saptanmadı. Son karenin benzerliği yüklenme kararlılığını göstermiyor.

## Gezinme

- 198 uygulama içi geçiş ve dönüşte ana panel yeniden açıldı. 81 yönetici dönüşünde odak ilgili kısayola geldi. Sekiz dönüşte sayfa üstten 1–365 px aşağıdaydı. Odak korunurken görülen bu durum tek başına hata sayılmadı.
- 320 px öğretmen panelinde dört hedef üstten başlamadı. Öğrencilerim 225 px, Kaynaklarım 126 px, Haftalık Plan 226 px ve Raporlar 298 px aşağıda açıldı. Bu karelerdeki görsel farkın bir kısmı kaydırma konumundan geliyor.
- Ayrı turda önce yerel bir önceki sayfa açıldı. Öğrenci Ödevler ve öğretmen Öğrencilerim ekranlarında tarayıcının Geri komutu her rolde 9/9 kez portal dışındaki önceki sayfaya döndü. Yönetici Öğrenciler ekranında 9/9 kez ana panele dönüldü. Tarayıcı geçmişi ile panel içi dönüş aynı davranmıyor.
- 225 karede belge düzeyinde yatay taşma veya yakalanan sayfa hatası yok. Bu sonuç 206’daki bileşen içi çakışmaları kapatmıyor. 133 alt ekran geçişinde son kullanıcı girdisine yakın kayma görüldü. Bunlar açılış puanına eklenmedi.

## Görsel farklar

155 Tarhan360 ile değişen piksel payı O01’de %38,10–68,88, T01’de %0,04–0,19 ve Y01’de %0,03–0,21. Öğrenci kartları 205 bulgularıyla uyumlu. Y10 veri yönetiminde %1,19–11,85 değişim var. 204’te eski işlem formunun yerini kademe kısayolları aldı. Veri, metin ve kaydırma farkları dahil olduğundan yüzdeler hata oranı değildir.

Çıktılar arasında gorsel-207.zip içindeki index.html, olcum-207.csv, olcum-207.json ve geri-207.json bulunuyor. Arşivi çıkardıktan sonra index.html ile ekran ve genişlik seçilebilir.

[208 · Regresyon sonuçları](regresyon-208.md) · [Kontrol kanıtları](kanit-208.md)

[210 · Staging kabul durumu ve açık riskler](staging-kabul-210.md)
