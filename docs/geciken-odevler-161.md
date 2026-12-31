# 161 · Geciken ödevler

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Kapsam

StudentSchoolPortal.tsx içinde Geciken ödevler kartı ve Gecikenleri göster uyarısı Ödevler → Geciken filtresini açar. Kart sıfırda da kullanılabilir. Gecikme yoksa uyarı gizlenir. Liste en eski teslim tarihinden başlar. Paket parçaları ayrı gösterilir.

Okulun son gönderdiği tarihe kadar atanmış ve teslim günü geçmiş açık görevler sayılır. Teslim günü bugün olanlar dahil değildir. Tamamlanma işareti bulunan, COMPLETED veya LATE_COMPLETED durumundaki ya da VERIFIED onayı almış görevler dışarıda kalır. Yeniden açık hale gelen reddedilmiş görevlerde teslim tarihi dikkate alınır. Tarihi güncellemek için Yenile kullanılabilir.

Tam ayrıntı varsa sayaç ve liste aynı satırlardan üretilir. 500 ödev aşılırsa genel toplam mevcut progress.overall.overdue alanından alınır. Görülebilen satır sayısı farklıysa ayrıca belirtilir. Genel özet yoksa toplam yerine çizgi gösterilir.

## Yerel doğrulama

- scope-transitions-133.browser.test.ts içinde karttan ve uyarıdan aynı iki açık göreve erişildi. Sıralama doğrulandı. Teslim edilmiş, geç tamamlanmış, onaylı, bugün teslim edilecek ve ileri tarihli görevler sayılmadı. Sıfır durumunda uyarı gizlendi. 501 kayıtta toplam 2 ve görünen 1 satır doğrulandı.
- 9 dosyada ilgili 62 test, Vite ön yüz derlemesi ve TypeScript kontrolü geçti. Tam regresyon paketi çalıştırılmadı.
- Yerel Chromium 156 üzerinde ortaokul ve lise için 320, 390, 768 ve 1440 px denendi. Sekiz görünümde sayaç 1 ve liste 1 satırdı. Kart, uyarı ve Tümünü gör bağlantıları çalıştı. Ana sayfada yatay taşma, konsol veya sayfa hatası görülmedi.
- Sentetik veriler kullanıldı. Canlı sistem ve kalıcı veritabanına bağlanılmadı. Sırada 162 var.
