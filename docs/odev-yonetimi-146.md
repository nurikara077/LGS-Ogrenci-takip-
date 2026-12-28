# 146 · Ödev onayı ve yönetimi · 28 Aralık 2026

**Mevcut yönetim işlevleri kısmen başarısız.** [Önceki prova](odev-izin-146.md) oluşturma ve teslim için iki sabit çağrı kullanıyordu. Bu iki çağrı sentetik ödevleri hazırlamak için korundu. Aşağıdaki ilk sonuç sütunu onay ve yönetim için yedekteki işlevleri, ikincisi aynı verilerle sınanan iki ek sabit çağrıyı gösterir. Ortaokul ve lisede sonuçlar aynı çıktı.

| İşlem | Özgün onay ve yönetim | Yalıtılmış karşılaştırma |
| --- | --- | --- |
| Sayfa aralığı düzenleme, sayfa onayı ve geri alma | Geçti | Geçti |
| Öğretmenin doğrudan test onayı ve geri alma | Geçti | Geçti |
| Öğrencinin teslim ettiği testi onaylama | 42501 | Geçti |
| Teslim edilmiş testin onayını geri alma | 42501 | Geçti |
| Sınıf test ödevini düzenleme | 42501 | Geçti |
| Seçili öğrenciye verilmiş planlı testi silme | 42501 | Geçti |
| Kısmi sınıf silme ve yeniden atama | Geçti | Geçti |

## Deneyin sınırları

[check-146.mjs](../database/release/check-146.mjs) yalnız PGlite bellek kopyasında çalışır. [28 Aralık paketinde](yedek-146.md) önce [rol uyarlaması](izin-provasi-146.md) gerekir. Uzak SQL, uygulama, gerçek öğrenci hesapları ve tarayıcı kullanılmadı. Test modülü başarısızlık beklenen yerlerde hata kodunu, assessment_rpc adını ve çağıran işlevi kontrol eder. Provanın geçmesi özgün hataların da yeniden üretildiğini gösterir.

- [Yönetim testi](../tests/sql/teacher-school-access/management-scope.sql) her kademede ayrı çalıştırıldı. Öğretmen onayı ve yönetim çağrıları service_role ile sınandı. Test düzenleme hatasının onay kontrolünü engellememesi için ayrı senaryoda yalnız o düzenleme atlandı. Teslim sonrası geri alma için geçerli onay dar çağrıyla oluşturuldu ve geri almadan hemen önce özgün onay gövdesi geri getirildi.
- [Seçili öğrenci testi](../tests/sql/teacher-school-access/assignment-selection.sql) tek testin silinmesini sınadı. [Kısmi silme](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) üç senaryoda yalnız başlamayan 3, 2 ve 3 ödevi kaldırdı. Yeniden atama ve mükerrer kayıt engeli geçti. Çalışma ve ilerleme kayıtları korundu.
- Geçici karşılaştırmada yalnız test_homework_approval ve test_homework_manage işlemleri için iki özel yardımcı eklendi. postgres genel assessment_rpc izni almadı. anon, authenticated ve service_role yardımcıları doğrudan çalıştıramadı. İşlem sonunda değişiklikler geri alındı.
- Geri alma sonrası teslim edilmiş test tamamlanmış ve onay bekler durumda kaldı. Çalışma ve ilerleme satırları korundu. Eski istek, yanlış kademe ve aktif çalışmayı silme denemeleri reddedildi.

Dört geçiş, kesinti kontrolleri, iki geri dönüş ve yeniden uygulama geçti. Geçişlerden sonra ve son geri dönüşte sonuçlar aynıydı. 51 tabloda 5.677 satırın içerik özeti ve 2.780 etkin izin eşleşti. Başlangıçtaki 202 işlev geri geldi. Üç şifreli dosyanın özetleri değişmedi. Kurtarma sonucu LIMITED olarak kaldı.

## Karar

146 açık, 147 beklemede. Kalıcı geçiş yok. Sonraki adım dört sabit çağrı için en dar izinleri ve geri dönüşü içeren sürümlü geçişi yalıtılmış ortamda değerlendirmek. 115, 10 belirsiz aktarım, yeni yedek ve anahtarın ayrı harici teyidi, sorumlular ve yayın onayı bekleniyor.
