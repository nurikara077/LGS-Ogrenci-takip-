# 146 · Bireysel atama ve kitap seçimi

28 Aralık 2026 · Yalıtılmış doğrulama geçti. Test veritabanına uygulama onay bekliyor.

- Özel öğrenci listesinde mevcut yetkili hedefler içinde aynı kurum, kademe, öğretmen ve öğrenci için etkin PRIVATE_TUTOR ilişkisi aranır. Sınıfın tümü ve seçili öğrenciler korunur. Değişiklik listeleme kapsamındadır. Ödev yazma yetkileri değişmedi.
- Kitaplar kimlikle ayrılır. Yayınevi yoksa “Yayınevi belirtilmemiş” gösterilir. Seçilen gruptan en az bir öğrencinin aynı ders ve kitapta silinmemiş ödevi varsa kitap soluk ve “Daha önce ödev verildi” etiketlidir. Bu işaret kitabı kilitlemez. Ödev, paket ve geçmiş çalışma ekranları aynı kitap alanını kullanır.
- [Geçiş](../supabase/migrations/20261228153300_teacher_assignment_catalog.sql) ve [geri dönüş](../database/reconcile/rollback-20261228153300_teacher_assignment_catalog.sql) beklenen işlev gövdesini doğrular. Geri dönüşte yalnız bu dosyayı aynı test hedefinde uygulayıp eski gövdeyi doğrula. Tablo yazımı ve yeni izin yok.
- Yalıtılmış modelde geçiş, geri dönüş ve tekrar geçiş başarılı. İki kademede assignment-scope, advanced-homework, assignment-selection, management-scope, partial-class-homework-delete ve resource-scope geçti. Sentetik veriler geri alındı.
- 15 dosyada 103 test geçti. Ağ erişimi engellenmiş yerel Chrome’da iki kademede aynı adla iki yayınevi, sınıftan bireysele geçiş, öğrenci seçimine göre renk ve soluk kitabı seçme geçti. TypeScript ve derleme başarılı. 500 kB paket uyarısı sürüyor.
- Uzak test veritabanı yalnız okundu. Gerçek hesapla yeni form kabulü yapılmadı. Canlıya erişilmedi. İki Test 1 korunuyor. Fen kayıt hatası, teslim ve onay takibi [ilk turda](tarayici-durum-146.md) açık. 146 açık, 147 başlamadı.
