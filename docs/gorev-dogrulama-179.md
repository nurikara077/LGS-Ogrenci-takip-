# 179 · Görev tamamlama ve öğretmen doğrulaması

30 Aralık 2026 · Yerel doğrulama

Öğretmen panelinde Öğrencilerim → Öğrenci detayı ekranına iki kart eklendi. Mevcut haftalık rapor isteği kullanılır. Kapsam, öğretmenin görme yetkisine sahip olduğu ve okul takvimine göre pazartesiden bugüne planlanan görevlerdir.

| Kart | Sayım | Sentetik örnek |
| --- | --- | --- |
| Görev tamamlama | Onaylı ve onay bekleyen teslimler / tüm görevler | 5 / 7 |
| Öğretmen doğrulaması | Onaylananlar / tamamlananlar | 2 / 5 |

Beş teslimden üçü öğretmen onayı bekliyor. Diğer iki görevden biri reddedilmiş, biri henüz teslim edilmemiş. İki kart aynı teslimleri farklı paydalarla gösterir.

## Durum kuralları

- VERIFIED kayıtları onaylı sayılır. REJECTED kayıtları tamamlandı işareti taşısa bile onay bekleyenlere eklenmez.
- Kalan görevlerde tamamlanma işareti veya COMPLETED ve LATE_COMPLETED durumlarından biri varsa görev onay bekler. Diğer açık görevler teslim edilmemiş sayılır.
- Kategoriler çakışmaz. Toplamı uyuşmayan, negatif, kesirli veya dönem dışındaki sayımlar kabul edilmez.
- Teslim yoksa doğrulama çubuğu, görev yoksa her iki çubuk da gizlenir. Eski raporda dağılım yoksa bilgi alınamadığı belirtilir.

## Kontroller

18 dosyada 149 hedefli test, yerel derleme ve tip kontrolü geçti. Tarayıcıda 390 piksel genişlikte karma ve tümü onay bekleyen teslimler, 1440 pikselde boş hafta denendi. Tüm proje testleri çalıştırılmadı.

Geçici PGlite veritabanında sentetik kapsam işlevleri ve örnek kayıtlarla yeni rapor sorgusu çalıştırıldı. Başka öğrenci, önceki hafta ve gelecek gün kayıtları dışarıda kaldı. Günlük rapora ve toplu öğrenci raporuna kişisel sayım eklenmedi. Önceki süre ve ret kontrolleri geçti.

[SQL değişikliği](../supabase/migrations/20261230130000_teacher_completion_counts.sql) 178. görevdeki süre alanlarını ve mevcut rapor toplamlarını korur. Hedef veritabanına uygulanmadı. Canlı erişim ve yayın yapılmadı.

Sıradaki 180. görev günlük görevler ve çalışma kayıtları sekmesidir.
