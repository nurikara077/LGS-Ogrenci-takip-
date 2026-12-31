# 180 · Günlük görevler ve çalışma kayıtları

30 Aralık 2026 · Yerel doğrulama

Öğretmen → Öğrencilerim → Öğrenci detayı → Günlük görevler ve çalışma kayıtları

Haftalık özet varsayılan görünüm olarak kalır. Günlük sekme İstanbul tarihine göre bugünü açar. Tarih alanı, önceki gün, bugün ve sonraki gün seçenekleriyle gün değiştirilebilir.

## Gösterilen bilgiler

- Görevlerde ders, kaynak, başlık, durum, veriliş ve teslim tarihleri, varsa kontrol günü, günlük sayfa dağılımı ve toplam hedefler gösterilir. Haftalık planla ortak sayfalama ve dağılım kuralları uygulanır. Durum görevin güncel durumudur.
- Çalışmalarda kayıt tarihi, ders, kaynak, görev başlığı, soru, dakika ve varsa sayfa aralığı bulunur. Boş süre ile 0 dk ayrılır. Bir görevle ilişkili birden fazla kayıt ayrı satırlarda kalır. Serbest çalışmalar başlığa veya derse bakılarak bir göreve bağlanmaz.
- Tarih değiştiğinde eski sonuçlar kaldırılır. Boş gün ve erişim hatası farklı mesajlarla bildirilir. Görev ve çalışma sorguları bağımsızdır. Yenile düğmesiyle tekrar denenebilir.
- Sekme salt okunurdur. Özel notlar döndürülmez. Onay ve düzenleme işlemleri mevcut akışlarında kalır.

## Yetki ve sınırlar

Yeni teacher-school-day-study işlemi öğretmen ve kurumu oturumdan alır. Kademe, öğrenci ve tarih doğrulanır. [SQL değişikliği](../supabase/migrations/20261230140000_teacher_day_study.sql) mevcut rapor yetkisini ve görev görünürlüğünü kullanır. Günlük ilk 300 çalışma gösterilir. Daha fazla kayıt varsa sınır belirtilir.

## Doğrulama

18 dosyada 151 hedefli test ve yerel derleme geçti. Günlük plan için HomeworkRow tipi belirtildikten sonra tip kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 piksel genişliklerde tarih geçişi, hatalı öğrenci yanıtı, tekrar deneme, boş gün ve yatay taşma kontrolleri geçti. Tüm proje testleri çalıştırılmadı.

Geçici PGlite ortamında örnek yetki işlevleri ve sentetik kayıtlar kullanıldı. İki bağlı çalışma, bir serbest çalışma, eksik ve sıfır süre, boş gün, yanlış öğrenci, silinmiş kayıt, görünmeyen görev, tarih sınırı ve doğrudan çağrı yetkisi kontrol edildi.

SQL hedef veritabanına uygulanmadı. Yeni işlev olmadan günlük çalışmalar yüklenemez. Canlı erişim, veri değişikliği ve yayın yapılmadı. Sıradaki 181. görev çoklu öğretmen senaryosunda ders ve branş dağılımını doğrulamaktır.
