# 143-A · Yedi SQL testinin ve iki geçişin tekrarı

27 Aralık 2026 · [143 raporu](testler-143.md) · [Staging tabanı](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/41d18a9d05eca5fd92f2d120e6ca7fc1a7693de8)

**7/7 eski başarısız dosya ve 2/2 geçiş provası geçti.** Öğretmen ve kademe paketinin tamamında 31/31 geçti. Sınıf onarımı ayrıca iki kurulumda doğrulandı. Bu kapsamda başarısız veya atlanan test kalmadı.

## Staging kanıtı ve sınırlar

Staging kimliği doğrulandı. Supabase'de yalnız geçiş geçmişi ve ilgili işlev ve tetikleyici tanımları okundu. 102 kayıtlı. 111 için 20261225160000 geçiş satırı yok. [113](ortam-karsilastirma-113.md) ile tutarlı olarak, mevcut davranışı doğrulamak için şema karşılaştırıldı. İki geçişten sonraki altı yerel işlev gövdesi, satır sonları ve eşdeğer öğretmen kapsam yardımcısının şema adı normalleştirildiğinde staging ile eşleşti. Bu bulgu geçmişteki yürütme sırasını kanıtlamaz. 111'i tekrar çalıştırma veya geçmişe satır ekleme yapılmadı.

Yazmalı senaryolar yerel, geçici PGlite ve PostgreSQL üzerinde sentetik verilerle çalıştı. Uzak kullanıcı kayıtları okunmadı veya değiştirilmedi. Uzak yetki, işlev, uygulama ve canlı ortam değişmedi. Tam şema kopyası, uzak hesap testi ve tüm uygulama paketi tekrarlanmadı. 143 sonrasında eşzamanlı gelen 141 değişiklikleri yalnız belgeydi. Test edilen altı teknik dosya Git'e hazırlananlarla karşılaştırıldı.

## Düzeltmeler

| Önceki başarısızlık | Neden ve sonuç |
| --- | --- |
| admin-lifecycle ve admin-student-management | Deneme şemasında kademe bazında üyeliği açıp kapatan tetikleyici eksikti. [Yalıtılmış kurulum](../database/release/fixture-143.sql) ile nakil, kayıt ve üyelik beklentileri değiştirilmeden geçti. |
| automatic-access | Yerel portalda eksik iki hesap yetkisi işlevi arşivdeki tanımlardan kuruldu. Öğretmene elle erişim verme reddi dahil özgün test geçti. |
| exam-analytics | Yerel öğrenci sınav sonucunda otomatik UUID üretimi eksikti. Kimlik varsayılanı eklenince izin denetimleri korunarak özgün test geçti. |
| [management-scope](../tests/sql/teacher-school-access/management-scope.sql) | Doğrudan onay, eski durumla tekrarın reddi, geri alma, kademe ile öğrenci teslimi ve normal onay sınandı. İlerlemeli öğrencinin kapsam dışında kaldığı ve yalnız başlamayan diğer öğrenciye silme izni verildiği doğrulandı. |
| [partial-class-homework-delete](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) | Eski doğrudan çağrı yerine kademe taşıyan öğrenci portalı kullanıldı. 8 ve 10. sınıflarda üçer senaryo geçti. Önceki ilerleme ve çalışma kayıtları korundu. |
| [repair-integration](../tests/sql/class-task-repair/repair-integration.sql) | Kurulumdan önceki görüntüde kalan assigned_date yalnız hedefte sütun yoksa çıkarılıyor. Sekiz satırın kalan alanları tam eşleşti. Eski RPC varken ve yokken geçti. |

## Geçişler ve tekrar

- [102](../supabase/migrations/20261224191237_protect_pending_homework_writers.sql) için 143 provası korumayı zaten içeren üretilmiş 074 sürümünü kullanıyordu. Staging geçmişini sınamak için özgün 074 ve ardından 102 çalıştırıldı. Koruma denetimi değiştirilmedi.
- [111](../supabase/migrations/20261225160000_partial_class_homework_delete.sql) yalnız CRLF ile kurulmuş 110 gövdesini tanıyordu. Denetim artık aynı kaynak metninin LF biçimini de açıkça tanıyor. İki biçim geçti, üçüncü bir gövde reddedildi. Çalışan işlevlerin içeriği değiştirilmedi.
- Geçici Git kopyasında Node 24, Python 3 ve @electric-sql/pglite 0.6.4 ile database/release dizininden `node check-143.mjs` çalıştırıldı. [Denetim](../database/release/check-143.mjs) uzak bağlantı almaz. Geçiş veya işlev farkında durur. Her testten sonra geri alır. `node portal-check.mjs --check-074` ve `node portal-check.mjs --check-098` de geçti.
- [Sınıf onarımı yönergesi](../tests/sql/class-task-repair/README.md) PostgreSQL 17.12 üzerinde ayrı geçici veritabanlarında sırayla uygulandı. İlk paralel hazırlıkta ortak rol oluşturma çakıştı. Yeni veritabanlarında sıralı tekrar tamamlandı. Sunucu kapatıldı.
- Geri dönüş için yalnız bu görevin depo değişikliklerini geri al. Uzak SQL geri dönüşü gerekmiyor. 111 geçmiş farkını yeni kurulum planında ayrıca gözet. Sırada 144 var.
