# 178 · Hedef ve gerçekleşen çalışma süresi

30 Aralık 2026 · Yerel doğrulama

Öğretmenin Öğrencilerim → Öğrenci detayı ekranında haftalık çalışma süresi, öğrenci tarafında Performansım → Çalışma süresi bölümünün Bu hafta kartıyla karşılaştırıldı. Her ikisi de pazartesiden okulun bugünkü tarihine kadar planlanan pozitif süre hedeflerini ve aynı tarihlerdeki çalışmaları dakika olarak gösterir. Öğretmen yalnızca yetkili olduğu çalışmaları görebilir.

## Karşılaştırma

390 piksel genişlikte, 60 dk hedefle iki görünümde aynı sonuçlar alındı.

| Çalışma kayıtları | Gösterilen süre | Tamamlanma |
| --- | --- | --- |
| Süre alanı boş | Süre girilmedi | Gösterilmez |
| Açıkça 0 girilmiş | 0 dk | %0 |
| 30 dk ve bir boş kayıt | 30 dk · 1 kayıtta süre eksik | Gösterilmez |
| 30 dk | 30 dk | %50 |
| Kayıt yok | Çalışma kaydı yok | Gösterilmez |

Hedef belirlenmediğinde yüzde hesaplanmaz. Pozitif hedefi aşan çalışmalarda dakika toplamı korunur, tamamlanma %100 ile sınırlandırılır. Öğrencinin mevcut günlük ana panel özeti kayıt olmayan günlerde “0 çalışma · 0 dk” gösterimini korur.

## Veri kapsamı

[SQL değişikliği](../supabase/migrations/20261230124500_duration_presence.sql) mevcut sayısal dakika alanlarını korur. Öğrenci ve öğretmen kayıtlarına minutesMissing, rapor toplamlarına missingMinutes, tek öğrencinin haftalık raporuna durationToDate ekler. Öğretmen kartı için ayrı bir istek yapılmaz. Raporun tam dönem toplamları korunur.

Eski sorguların önceden sıfıra dönüştürdüğü boş süreleri istemci tek başına ayıramaz. Yeni özet gönderilmediğinde öğretmen detayında süre bilgisinin alınamadığı belirtilir. Kaynağa gerçekten sıfır yazılmışsa bu kayıt 0 dk olarak kalır.

## Kontroller

18 dosyada 147 hedefli test, yerel derleme ve TypeScript tip kontrolü geçti. Tüm proje testleri çalıştırılmadı.

Bellekte çalışan PGlite ortamında sentetik tablolar ve örnek yetki işlevleriyle iki SQL işlevi denendi. Boş, sıfır ve 30 dakikalık kayıtlar, eksik kayıt sayısının güncellenmesi ve ret açıklamasının korunması doğrulandı. Hedef veritabanına SQL uygulanmadı, gerçek öğrenci verileri kullanılmadı ve canlı sisteme erişilmedi.

Sıradaki 179. görev tamamlama ve öğretmen doğrulama kartlarında onaylı ve bekleyen sayıları ayırmaktır.
