# 172 · Öğrenci ödev durumları

30 Aralık 2026 · Yerel doğrulama

Ödev kartları, liste ve haftalık plan aynı durum kuralını kullanır. Okul gününe göre son tarihi bugün olan açık ödev gecikmiş sayılmaz. Süresi geçmiş ve devam eden görev iki bilgiyi birlikte gösterir.

| Sentetik ödev | Beklenen anlam | Ana panelde açık görev |
| --- | --- | --- |
| Sayılar | Ret ve “Eksik sayfaları tamamla.” açıklaması | Evet |
| Paragraf | Gecikmiş | Evet |
| Problem çözümü | Devam ediyor | Evet |
| Çarpanlar | Teslim edilmiş, onay bekliyor | Hayır |
| Kesirler | Öğretmen onaylı | Hayır |
| Oran | Geç tamamlanmış, onay bekliyor | Hayır |
| Grafikler | Geç tamamlanmış ve onaylı | Hayır |

## Kontroller

- Ortaokul ve lise için 320, 390, 768 ve 1440 piksel genişlikte Chromium ile sekiz kontrol yapıldı. Yedi ödevin liste ve plan etiketleri aynıydı. Ana paneldeki üç açık ödev de listeyle eşleşti. Konsol hatası, sayfa hatası ve yatay taşma görülmedi.
- 16 dosyada 102 hedefli test, derleme ve tip kontrolü geçti. Tüm test paketi çalıştırılmadı.
- Bellekteki PGlite ortamında sentetik tablolarla öğrenci özeti ve haftalık sayfa sınandı. Başka öğrenciye ait kayıt, boş açıklama, sistem işareti ve ret dışındaki notlar gösterilmedi.

## Veritabanı ve yayın

[SQL değişikliği](../supabase/migrations/20261230094500_student_rejection_reason.sql) öğrenciye ait reddedilmiş ödevin verification_note alanını rejectionReason olarak iletir. Servis bu alanı göndermediğinde yalnızca durum görünür. Gerçek veritabanına uygulanmadı. Canlı sisteme erişilmedi, yayın yapılmadı.
