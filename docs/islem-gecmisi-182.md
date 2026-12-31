# 182 · İşlem geçmişi ve denetim izleri

30 Aralık 2026 · Yerel doğrulama

Öğretmen → Öğrencilerim → Öğrenci detayı → İşlem geçmişi

## Erişim ve görünüm

- Oturumdaki öğretmenin, şu anda erişebildiği öğrenci görevlerinde kendi yaptığı son 100 işlem yeniden eskiye sıralanır. Daha fazla işlem varsa sınır belirtilir.
- İşlem türü ve Türkiye saati, ders, görevin güncel başlığı ve görev tarihi gösterilir. Görev tarihi ile onay saati ayrıdır. Geçmiş çalışma, doğrudan onay, teslim onayı, onayın geri alınması, ret, güncelleme, düzenleme ve kopyalama ayrıştırılır.
- Silinen veya artık erişilemeyen görevler, başka öğretmenlere ait işlemler, hesap günlükleri, özel notlar ve ham değişiklik verileri gösterilmez. Bu ekran tüm kurumun denetim dökümü değildir.
- Geçmiş çalışma ekle düğmesi mevcut ödev formunu yalnızca seçilen öğrencinin yetkili dersleriyle açar. Vazgeçildiğinde yazma yapılmaz. Başarılı yanıtta aynı öğrencinin geçmişi yenilenir. Ödevlerim ekranındaki mevcut giriş korunur.

## Kontroller

19 dosyada 172 hedefli test, derleme ve tip kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 piksel genişliklerde dört ek tarayıcı kontrolü geçti. Formdan vazgeçme, seçilen öğrenciyle tek kayıt isteği, geçmişe dönüş, yetki kaybı, boş sonuç ve kademe geçişi sınandı. Tüm proje testleri çalıştırılmadı.

Geçici PGlite ortamında örnek tablolar ve üç öğretmenle kurum, kademe, öğrenci, işlem sahibi, görev görünürlüğü, olay türü, özel alanların dışlanması, güncel 100 işlem, kısmi ve tam yetki iptali ve doğrudan rol erişimi sınandı. Gerçek görev ve öğrenci kapsamı işlevleri, örnek kademe izni ve onay yardımcıları kullanıldı. Tarayıcıdaki onaylı kaydetme işlemi sentetik API ile doğrulandı. Gerçek veritabanına yazma denenmedi.

## Uygulama ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230223000_teacher_task_history.sql) mevcut öğretmen öğrenme ve ödev işlevlerine bağlıdır. SQL kurulmadan geçmiş listesi yüklenemez. Mevcut geçmiş çalışma yazma işlemi değiştirilmedi. Geri dönüşte önce arayüz ve API girişini geri alın. Ardından bu değişikliğin public.education_teacher_task_history ve education_private.teacher_task_history işlevlerini bu sırayla kaldırın. Parametreler text, text, public.education_level, text. Günlük kayıtları değişmez.

Yerel staging çalışma ağacında hazırlandı. GitHub gönderimi, test veya canlı site yayını ve hedef veritabanı değişikliği yapılmadı. Sıradaki 183. görev eski kitap kartlarını kaynak ve ilerleme bilgileriyle birleştirmektir.
