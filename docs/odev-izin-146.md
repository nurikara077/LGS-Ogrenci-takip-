# 146 · Ödev oluşturma yetkisi · 28 Aralık 2026

**Yalıtılmış kabul geçti.** [Önceki provadaki](izin-provasi-146.md) 42501 hatası, öğretmenin test ödevi oluşturması ve öğrencinin teslimi için bellek içinde giderildi. Uygulama, uzak veritabanları, yedek ve standart kurtarma aracı değişmedi.

## Değişikliğin sınırı

[Prova modülü](../database/release/check-146.mjs) yalnız bellek PGlite bağlantısı, isolated_bootstrap oturumu ve süper kullanıcı olmayan postgres rolüyle çalışır. Kendisi bağlantı açmaz. [28 Aralık paketinden](yedek-146.md) geri yüklenen ve önceki provadaki rol uyarlaması tamamlanan kopyada, açık işlem yokken check146(db, false) çağrılır. Dört geçişten sonra check146(db, true), geri dönüşte tekrar check146(db, false) kullanılır. Yerel yedek açma ve rol hazırlığı modüle dahil değildir.

Her çalışmada önce aynı 42501 hatası aranır. teacher_assignment_create ve student_portal_write işlevleri postgres kimliğiyle çalışır. Bu rol genel assessment_rpc yordamını çalıştıramaz. Her iki çağrı ayrı, sabit işlemli özel işlevlere yönlendirildi. İşlem adı dışarıdan alınmaz. Yalnız test_homework_create ve test_homework_submit kullanılır. İşlev sahibi mevcut lgs_education_runtime rolüdür. Arama yolu pg_catalog ve pg_temp ile sınırlıdır.

- postgres genel RPC çağrısında reddedildi. İki yardımcıya sahip dışında yalnız postgres için çalıştırma izni verildi. anon, authenticated ve service_role doğrudan çağrıları reddedildi.
- Mevcut işlevlerin sahipleri ve izinleri değişmedi. Sadece iki gövde değişti. Onay ve yönetim çağrıları kapsam dışı ve henüz doğrulanmadı.
- Prova kendi işleminde daima ROLLBACK kullanır. Yardımcılar ve geçici gövde değişiklikleri geri alınır. Son işlev kümesi, izinler ve tanımlar girişle karşılaştırılır. Bu bir dağıtım geçişi değildir.

## Sonuçlar

[Seçim testi](../tests/sql/teacher-school-access/assignment-selection.sql) silme aşamasından önce sonlandırıldı. İki kademede de service_role üzerinden seçili öğrenciye sayfa ve test ödevi oluşturuldu. Tekrarlanan istek aynı sonucu döndürdü. Tek test kaydının kademesi ve öğrencisi doğrulandı. Eksik seçim ve sınıf dışı öğrenci reddedildi. Bunlar geçiş öncesinde, dört geçiş sonrasında ve son geri dönüşte geçti. Geçiş sonrasında iki kademeli [kaynak ve öğrenci teslim testi](../tests/sql/teacher-school-access/resource-scope.sql) bütünüyle geçti. SQL senaryoları sentetiktir. Tarayıcı ve uzak ortam kullanılmadı.

Haftalık sayfalar, sınav analizi, kesinti denemeleri, iki geri dönüş ve yeniden uygulama geçti. Her prova sonunda 51 tablonun 5.677 kaydı ve 2.780 etkin izin kontrolü eşleşti. 202 başlangıç işlevine dönüldü. PDF ve üç şifreli dosyanın bütünlüğü korundu. LIMITED sonucu geçmiş aktarım kaynaklarının eksikliğini gösteriyor.

146 açık. Sırada aynı genel yordamı kullanan öğretmen onay ve yönetim yollarının yalıtılmış incelemesi var. 115, 10 belirsiz aktarım, yeni paket ve anahtarın ayrı harici teyidi, yayın sorumluları ve onay bekleniyor. 147 başlatılmadı.
