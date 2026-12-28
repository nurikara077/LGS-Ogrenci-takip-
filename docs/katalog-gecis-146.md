# 146 · Yalıtılmış katalog geçişi

28 Aralık 2026 · Başlangıç staging 5644be1 · [146 arşivinde](yedek-146.md) iki tur geçti. Bu çalışma yayın izni vermez.

## Sürüm seçimi

- Arşivde resource_tests.start_page ve end_page mevcut. education_private.teacher_assignment_options eski test yanıtına bu alanları koymuyor. Test ortamının önceki gövdesinden tam olarak bu iki alanın çıkarılması arşiv gövdesini verdi.
- [İleri](../database/reconcile/20261228163900_snapshot_assignment_catalog.sql) ve [geri](../database/reconcile/rollback-20261228163900_snapshot_assignment_catalog.sql) dosyalar otomatik geçiş dizininin dışında. Yalnız doğrulanmış arşiv başlangıcı için 20261228163900 kullan. [Staging geçişi](../supabase/migrations/20261228153300_teacher_assignment_catalog.sql) ile ardışık uygulama.
- İleri yönde etkin bireysel atama filtresi, yayınevi, alıcı bazlı ödev geçmişi ve test sayfaları staging ile aynı. Gövdedeki ayırt edici yorum yanlış geri dönüşün kabul edilmesini engelliyor. Geri dönüşte arşivdeki özgün SQL bire bir geri gelir.
- Her yön mevcut ve hedef gövdenin SHA-256 değerlerini, sahipliği, güvenlik kipini, dili, kararlılığı ve boş arama yolunu denetler. Bilinmeyen sürümde durur. Hedef zaten uygulanmışsa tekrar çalıştırma değişiklik yapmaz. Son denetim başarısızsa aynı SQL ifadesi geri alınır.

## Prova ve sonuç

1. Yerel şifreli paket ve envanter [kapsam aracıyla](../database/recovery/scope-146.cjs) doğrulandı. Node 20.11.0 ve PGlite 0.3.15 kullanıldı. Kurtarıcının geçici araç kopyası yalnız bellekteki veritabanını hazırladı. Kaynak yedek ve kalıcı kurtarıcı değiştirilmedi.
2. Ayrı isolated_bootstrap yöneticisi ve süper kullanıcı olmayan postgres modeli kullanıldı. İlk modelde görünüm sahibi farklı kaldığı için 42501 alındı. Geçiş öncesi yalnız bellekte education_private şeması, uygulama tabloları ve görünümlerinin sahipliği postgres rolüne uyarlandı. public şema kullanımı modelde sağlandı. SQL çiftinde rol ve izin değişikliği yok.
3. Geri yüklenen modelde işlem dışında [checkCatalog146(db)](../database/release/check-146-catalog.mjs) çalıştırıldı. İlk tur LF, ikinci tur CRLF. Geçişler postgres rolüyle çalıştı. Ortaokul ve lisede sentetik sınıf, etkin ve pasif özel öğrenci, atanmış kitap, yayınevi, silinmiş ödevin dışlanması ve service_role üzerinden 4–6 test sayfaları doğrulandı. Sentetik kayıtlar geri alındı.
4. Her turda ileri ve geri yönde 51 tablonun satır sayıları ve sıralı içerik özetleri başlangıçla eşleşti. 5.677 satır korundu. 202 işlevden yalnız hedef değişti. İşlev sahipleri, izinleri, güvenlik ayarları, tablo ve görünüm izinleri ile 48 politika aynı kaldı. Geri dönüşte tüm işlev tanımları eşleşti. Son kontrolü kasıtlı bozulan geçiş ve yanlış staging dosyaları reddedildi.
5. Ayrı boş staging şema modelinde eski ve güncel gövdelere yeni çiftin uygulanması dört denemede de reddedildi. Orijinal staging çifti ileri ve geri geçti.

## Sınır

İzin karşılaştırması yalıtılmış modelin başlangıcına göredir. Uzak hedef ve yürütücü hesap bu turda incelenmedi. [Birleşik geçiş sırası](birlesik-gecis-146.md) aynı arşivde sonradan doğrulandı. 115 için bağımsız kaynak kanıtı ve [yayın koşulları](yayin-hazirligi-146.md) açık. LIMITED sonucu değişmedi. Canlıya ve uzak test veritabanına erişilmedi.
