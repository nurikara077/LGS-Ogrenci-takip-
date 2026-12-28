# 146 · Bireysel atama ve kitap seçimi

28 Aralık 2026 · 20261228153300 yalnız lgs-takip-staging üzerinde uygulandı. İki kademede hedef, yayınevi ve ödev geçmişi eşleşti. Dokuz tablonun kayıt özetleri korundu.

- Özel öğrenci listesinde mevcut yetkili hedefler içinde aynı kurum, kademe, öğretmen ve öğrenci için etkin PRIVATE_TUTOR ilişkisi aranır. Sınıfın tümü ve seçili öğrenciler korunur. Değişiklik listeleme kapsamındadır. Ödev yazma yetkileri değişmedi.
- Kitaplar kimlikle ayrılır. Yayınevi yoksa “Yayınevi belirtilmemiş” gösterilir. Seçilen gruptan en az bir öğrencinin aynı ders ve kitapta silinmemiş ödevi varsa kitap soluk ve “Daha önce ödev verildi” etiketlidir. Bu işaret kitabı kilitlemez. Ödev, paket ve geçmiş çalışma ekranları aynı kitap alanını kullanır.
- [Geçiş](../supabase/migrations/20261228153300_teacher_assignment_catalog.sql) ve [geri dönüş](../database/reconcile/rollback-20261228153300_teacher_assignment_catalog.sql) beklenen işlev gövdesini doğrular. Geri dönüşte yalnız bu dosyayı aynı test hedefinde uygulayıp eski gövdeyi doğrula. Tablo yazımı ve yeni izin yok.
- Yalıtılmış modelde geçiş, geri dönüş ve tekrar geçiş başarılı. İki kademede assignment-scope, advanced-homework, assignment-selection, management-scope, partial-class-homework-delete ve resource-scope geçti. Sentetik veriler geri alındı.
- 15 dosyada 103 test geçti. Ağ erişimi engellenmiş yerel Chrome’da iki kademede aynı adla iki yayınevi, sınıftan bireysele geçiş, öğrenci seçimine göre renk ve soluk kitabı seçme geçti. TypeScript ve derleme başarılı. 500 kB paket uyarısı sürüyor.
## 28 Aralık · Onaylı test uygulaması

GitHub staging ve sabit test adresinde fe2b215 doğrulandı. Onaylanan tek SQL dosyası Supabase CLI db query ile uygulandı. Toplu geçiş çalıştırılmadı ve geçiş geçmişine ayrıca kayıt yazılmadı. İşlevin önceki ve yeni gövde özetleri beklenen sürümlerle eşleşti. Sahip ve izinler değişmedi.

| Kademe | Sınıf ve ders | Bireysel ve ders | Kitap seçeneği | Yayınevi dolu | Ödev geçmişi var | Fark |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ortaokul | 3 | 1 | 6 | 6 | 3 | 0 |
| Lise | 2 | 0 | 2 | 2 | 1 | 0 |

Sayılar öğretmenler genelindeki seçeneklerdir. Lisede uygun bireysel atama yok. Salt okunur işlemde uygulama işlevi sonuçları yetkili öğrenci ve sınıflarla iki yönlü karşılaştırıldı. Her kitap için kaynak yayınevi ve öğrenci bazında silinmemiş ödevler kontrol edildi.

Önce ve sonra users, teachers, students, teacher_student_relations, resources, tasks, task_tests, study_records ve student_test_progress içerik özetleri aynı. Yeniden çalıştırılan 103 test ve iki kademede sentetik yerel Chrome kontrolü geçti.

- Uzak testte yalnız seçenek okuma işlevi güncellendi. Sonraki [branş kontrolünde](fen-brans-146.md) gerçek öğretmen oturumuyla iki kademede kitap ve konu seçimi görüldü. Bireysel liste bu turda sınanmadı. Canlıya erişilmedi. İki Test 1 korunuyor. [Fen branş kontrolü](fen-brans-146.md) doğrulandı. [Mevcut ödevlerin işlem provası](tarayici-durum-146.md) 6/6 geçti. 146 açık, 147 başlamadı.
