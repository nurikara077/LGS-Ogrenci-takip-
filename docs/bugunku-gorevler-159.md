# 159 · Bugünkü görevler

29 Aralık 2026 · Yerel staging · StudentSchoolPortal.tsx

## Davranış

Öğrenci ana sayfasındaki sayaç Ödevler → Bugün filtresini açar. Tümünü gör önceki tüm ödevler görünümüne gider. Bekleyen ve Tamamlanan filtreleri korunur.

Sayaç ve liste aynı haftalık planın panelden gelen today tarihine ait satırlarını kullanır. Öğrencinin cihaz saatine bakılmaz. Yeni okul tarihi Yenile ile alınır. Sayfalı görevler günlük hedefleri olan günlerde, diğer görevler atama gününde görünür. Tamamlananlar dahildir. Yalnız kontrol hatırlatmaları hariçtir. Paket parçaları ayrı gösterilir. Haftalık planda başka bir hafta seçilmiş olsa bile sayaç okulun güncel haftasını kullanır.

500 kaydı aşan geçmişte mevcut haftalık sayfalama kullanılır. Yükleme sırasında üç nokta, hata halinde çizgi gösterilir. Filtrede yeniden deneme vardır. Başarıyla yüklenen boş gün 0 gösterir.

## Tarayıcıda tarih sınırları

src/tests/scope-transitions-133.browser.test.ts içinde sentetik okul tarihi değiştirilip panel yenilendi. Sayaç düğmesinin erişilebilir adı, liste başlığı ve görev kimliklerine karşılık gelen satır başlıkları denetlendi.

| Okul tarihi | Sayaç | Liste | Kontrol |
|---|---:|---:|---|
| 31 Aralık 2026 | 2 | 2 | İlk sayfa hedefleri |
| 1 Ocak 2027 | 3 | 3 | Yıl geçişi, tamamlanan görev ve sonraki gün kontrolü olan çalışma |
| 2 Ocak | 1 | 1 | İki kontrol hatırlatması dışarıda |
| 3 Ocak | 0 | 0 | Pazar ve boş liste |
| 4 Ocak | 1 | 1 | Yeni hafta, yalnız 501. kayıt bugüne ait |

## Yerel doğrulama

- Vitest ile 9 dosyada 60 ilgili test geçti. TypeScript ve Vite ön yüz derlemesi geçti. Mevcut ExcelJS boyut uyarısı sürüyor.
- Chromium 156 üzerinde sentetik ortaokul ve lise profilleri 320, 390, 768 ve 1440 px genişliklerinde sınandı. Sekiz denemede 3 görev ve 3 satır görüldü. Tümünü gör ayrıca doğrulandı. Ana sayfada yatay taşma, konsol veya sayfa hatası görülmedi.
- Tam regresyon paketi bu turda çalıştırılmadı. Canlı sistem, kalıcı veritabanı ve gerçek oturum kullanılmadı. Sırada 160 var.
