# 194 · Teslim ve kontrol günleri

31 Aralık 2026 · Yerel geliştirme

Öğretmenin haftalık planı ve günlük öğrenci detayı ile öğrencinin haftalık programı ortak günlük sayaç kullanır. Görev sayısı o gün çalışılacak ödevleri gösterir. Teslim ve kontrol sayıları ilgili tarihe düşen ödevleri gösterir. Bunlar ayrı tarihler için göstergelerdir, tamamlanan ödev sayısı değildir.

| Durum | Görünüm |
| --- | --- |
| Çalışma, teslim ve kontrol aynı gün | Tek görev kartı, 1 görev · 1 teslim · 1 kontrol |
| Çalışma yok, teslim ve kontrol aynı gün | Tek hatırlatma kartı, 0 görev · 1 teslim · 1 kontrol |
| Çalışma yok, yalnız teslim veya kontrol var | 0 görev ve ilgili tarih sayacı, Yalnızca hatırlatma etiketi |
| Günlük sayfa teslim gününe denk geliyor | Sayfa dağılımı korunur, ikinci teslim kartı açılmaz |

Görev hedefi başlangıç gününde kalır. Hatırlatma, haftanın benzersiz görev sayısını veya o günün çalışma hedefini artırmaz. Ayrı kontrol tarihi olmayan çok günlük sayfa ödevlerinde teslim gününün kontrol olarak kullanılması korunur.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261231102000_week_delivery_days.sql) öğretmen haftalık önizlemesi, öğretmen sayfalı sorgusu ve öğrenci sayfalı sorgusunda teslim tarihi haftaya giren ödevleri de getirir. Mevcut erişim, sıralama ve sayfalama koşulları korunur. SQL yalnızca beklenen tarih koşulunu bulursa tanımı değiştirir. Tablolar ve veri yazma işlemleri değişmedi. Önceki arayüz ve üç işlevin önceki tanımları birlikte geri yüklenebilir.

## Yerel doğrulama

- 3 Ocak 2027 Pazar günü üç görev ve bir teslim, 4 Ocak Pazartesi yalnız teslim, salı birleşik teslim ve kontrol, çarşamba yalnız kontrol görüldü. İki panelde önceki haftaya geri dönüldü. 30 soruluk hedef bir sonraki haftaya taşınmadı.
- Bellek içi PGlite üzerinde sentetik kullanıcı ve görevlerle üç sorgunun kapsamı sınandı. Öğrenci kimlik ve veri sağlayıcıları test için taklit edildi. İki sayfaya bölünmüş 503 kayıt iki panelde de kayıpsız ve tekrarsız okundu.
- Eski bir test, önceki haftalarda başlayan fakat teslimi seçili haftada olan kaydı reddediyordu. Bu kayıt artık teslim hatırlatmasıdır. Seçili haftadan önce ve sonra teslim edilen ilgisiz kayıtlar ayrı ayrı reddedildi.
- Son çalıştırmada 28 dosyada seçili 244 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde iki panelin hafta geçişleri ve günlük sayaçları doğrulandı. Son açıklama güncellemesinden sonra dört görünüm testi yeniden geçti. Canlı ortam kullanılmadı.
