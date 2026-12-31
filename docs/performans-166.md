# 166 · Öğrencinin Performansım ekranı

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerine çalışma ağacı

StudentSchoolPortal içindeki Performansım kartı StudentPerformancePanel ekranını açar. Bu ekran yalnızca oturumun seçili öğrenci ve kademe için doğrulanmış verisini alır. Öğrenci seçici veya ayrı bir veri isteği eklenmedi. Çalışmalarım ve Sınavlar bağlantıları korunur.

## Eski göstergelerin karşılıkları

| LGS göstergesi | Tarhan360 hesabı ve sınırı |
|---|---|
| Okul yılı soruları | 1 Eylül ile okulun bugünkü tarihi arasındaki çalışma kayıtlarının soru ve dakika toplamları. Test soruları ikinci kez eklenmez. |
| Bugünkü çalışmalar ve onaylar | 165 kartıyla aynı günlük kayıt, dakika, soru ve bugüne kadarki öğretmen onayı sayıları. |
| Test ödevleri | Test içeren ve bugüne kadar verilmiş görevlerde teslim edilen testler ve onaylı görevler. Ders satırları teslim edilen testlerdeki soru sayılarını gösterir. |
| Test başarısı | Doğru, yanlış ve boş sayıları birlikte girilen teslimlerde doğru sayısı / toplam soru. Sonucu eksik teslimler ayrı sayılır. Ölçüm yoksa yüzde gösterilmez. |
| Haftalık sayfalar | Seçili okul yılının Ekim ve Kasım aylarında eski monthWeeks sınırları uygulanır. Aynı ders, kaynak adı ve hafta içindeki ortak sayfalar bir kez sayılır. |
| Sınav sonuçları | Öğrencinin sonuç sayısı ve mevcut Sınavlar ekranına doğrudan bağlantı. |

Çalışma detayları son 300 kayıt, test ayrıntıları son 500 ödevle sınırlıdır. Kapsam daraldığında ekranda uyarı gösterilir. Çalışma kayıtları kaynak kimliğini ve test tekrarı bağlantısını taşımadığından aynı adlı kaynaklar birleşebilir ve tekrar sayısı hesaplanamaz. Okul yılı göstergesi kayıtlı soru toplamıdır. Tekil test sorusu ölçümü değildir.

## Yerel doğrulama

- 11 dosyada 73 ilgili test, TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- scope-transitions-133.browser.test.ts içinde 31 Ağustos kaydı dışarıda kaldı. Örnekte 22 soru, %70 başarı ve çakışan aralıklarda 7 sayfa doğrulandı. Boş lise profiline geçişte ortaokul sonuçları görünmedi.
- Chromium 156 üzerinde 320, 390, 768 ve 1440 px genişliklerde iki kademe ve dolu/boş verilerle 16 görünüm sınandı. Örnek okul yılı toplamı 141 soru, 7 çalışma ve 121 dakika oldu. Geçmiş ve sınav bağlantıları çalıştı. Yatay taşma, konsol veya sayfa hatası görülmedi.
- Sentetik veriler kullanıldı. Canlı sistem veya kalıcı veritabanına bağlanılmadı. Sırada 167 var.
