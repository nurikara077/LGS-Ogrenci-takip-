# 093 · Beş SQL geçişi için çevrimdışı yayın planı

24 Aralık 2026 · [Staging 4cc2ca5](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4cc2ca50b2ca5d8f1adbae2ad5013f41e9ef4158) · **Plan hazır. Uygulama izni yok.**

[066–067 yayın kaydındaki](yayin-066-067.md) b2dd083 ile inceleme sürümü arasındaki yerel geçiş dizini farkı beş dosya. Beşi de [staging geçmişinde](../DATABASE_CHANGES.md) kayıtlı. Test ortamında tekrar çalıştırma. Hedefin bugünkü durumu sorgulanmadı. [092](cevrimdisi-kontrol-092.md) ertelendi. Yeni yedek alınmadı.

## [103](yayin-karari-103.md) güncellemesi

096 gözlemi sürerse education_private çağrısını ve iki yardımcının ayrı izinlerini koru. 074 öncesinde güncel up ile 101 dahildir. Korumasız 074 için doğrulanmış protect kullan. Korumalı eşdeğeri atla. Staging’e özgü 102 dosyasını ve ham 074 dosyasını çalıştırma. 080–082 yalnız eksikse adaydır. 089 eşdeğerse atla. Yeni yazmaları durdurup uygulama kuyruğu ve kilit bekleyenler dahil açık istekleri bitirmeden başlama.

## Hedefe erişim onayından sonra karar

1. Hedef proje, önceki çalışan dağıtım, aday sürüm ve geçiş geçmişini kaydet. [057](yayin-057.md) ve 066–067 birleşik kayıtlardır. Ayrı dosya numarasının eksikliği işlem gerekçesi değildir. Toplu geçiş çalıştırma.
2. Her aday için geçmişi ve gerçek tanımı karşılaştır. İşlev imzasını, parametre adlarını, gövdeyi, sahibini, güvenlik modunu, arama yolunu, şema ve çalıştırma izinlerini incele. **Eşdeğerse atla.** Kayıt eksik ama sonuç mevcutsa eşdeğerliği belgele. **Eksik ve önkoşulları uygunsa provaya al.** Kısmi kurulum, beklenmeyen tanım veya kayıtlı olup eksik nesne varsa dur. Özellikle 080–082 CREATE FUNCTION kullanır.
3. [090](yayin-kabul-090.md) kapsamındaki güncel kurtarma koşullarını doğrula. Hedefe eşdeğer yalıtılmış kopyada yalnız seçilen adımların ileri ve ters provasını yap. Başlangıçta tablo içerik özetlerini, dosya bağlantılarını, işlevleri, sahipleri, izinleri ve RLS durumunu kaydet. Veriyi ve gizli değerleri depoya koyma.
4. Prova ve ayrı yayın onayı olmadan canlı işlem yapma. main güncellemesi otomatik yayın başlatabilir. Trafik ve yazma durdurma aralığını, eski uygulamanın uyumluluğunu ve önceki dağıtıma dönüşü önceden belirle.

## İleri sıra

**074 → 080 → 081 → 082 → gerekiyorsa 089 → uygulama.** Bu sıra değişiklik geçmişini izler. 074, 080, 081 ve 082 birbirinin yeni işlevlerini doğrudan çağırmaz. 081, 089 kapsamındaki catalogue_attempts tablosunu okur. 089 en sonda bu yeni okuyucunun sahipliğini de denetleyebilir. RLS zaten açıksa 081 için kapatma.

| Adım ve kaynak | Bağımlılık ve karar | Prova kabulü |
| --- | --- | --- |
| [074](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql) · Öğretmen | [101 korumalı üretici](bekleyen-islemler-101.md) ve [097 şema denetimi](cift-sema-097.md) ile mevcut onay işlevinin kullandığı test_homework_teacher_scope şemasını seç. İki imza varsa çift şema denetimi geçmeli. Hiçbiri yoksa dur. Özel şemada portal_homework_can_approve, teacher_homework_approval ve teacher_homework_create ile görünürlük, atama ve hedef yardımcıları mevcut olmalı. | [Öğretmen çağrıları](../api/_lib/teacherHomeworkPreview.ts) için normal teslim, doğrudan onay, geri alma, geçmiş çalışma, yinelenen istek ve öğrenci reddi. Üç işlevin sahibi ve izinleri korunmalı. |
| [080](../supabase/migrations/20261224071514_portal_rotate_password.sql) · Oturum | [Sunucu](../api/_lib/portalSession.ts) education_portal_session_rotate_password çağırır. SECURITY INVOKER nedeniyle service_role için auth_sessions okumasını ve education_portal_session_change_password, revoke ve issue yardımcılarının çağrılabildiğini doğrula. | [Parola testi](../tests/sql/teacher-school-access/password-rotation.sql) ile eski oturum reddi, yeni oturum, süre tercihi ve hata halinde atomik geri dönüş. |
| [081](../supabase/migrations/20261224073221_student_book_search.sql) · Kitap arama | student_portal_identity ve student_portal_books ile öğrenci, kaynak, konu, çalışma, test, ilerleme ve catalogue_attempts erişimi gerekir. Özel student_book_search sahibinin RLS altında okuma yetkisini kontrol et. | [Arama](../tests/sql/teacher-school-access/student-book-search.sql) için iki kademe, kapsam dışı kitap reddi, filtre, sayfalama ve tamamlanmış test görünümü. |
| [082](../supabase/migrations/20261224074143_student_progress_snapshot.sql) · İlerleme | public.education_student_portal_snapshot ve education_private.student_portal_tasks gerekir. Öğrenci kimliği, kademe, tarih ve görev alanlarını doğrula. Mevcut özeti koru. | [İlerleme](../tests/sql/teacher-school-access/student-progress.sql) için haftalık ve genel sayılar, yalnız onaylı işler ve 500 satır sınırı. |
| [089](../supabase/migrations/20261224182526_enable_private_portal_rls.sql) · Koşullu RLS | 057’de [064](izin-provasi-064.md) uygulandığı için önce catalogue_attempts, reported_exam_points ve resource_editions durumuna bak. Üçü de uygunsa atla. Sahiplik, doğrudan istemci erişimi, politika, FORCE veya işlev modu beklenenden farklıysa dur. | Gerekirse üç tabloyu tek işlemde kilitler. Kilit bekleme sınırı 3 saniye. Zaman aşımında dur. [089](rls-089.md) kapsamındaki istemci reddi ve yetkili okuma/yazma yolları korunmalı. |

[Öğrenci API’si](../api/_lib/studentSchoolPreview.ts) 081 ve 082 için public çağrı noktalarını kullanır. İkisinde de dış işlev SECURITY INVOKER, iç işlev SECURITY DEFINER. service_role için gerekli şema kullanımı ve iki katmanın EXECUTE izinlerini doğrula. 080–082 yeni işlevlerini PUBLIC, anon, authenticated veya lgs_education_runtime rollerine açma.

## İşlem sınırları ve durdurma

- Her seçilen geçişi ayrı atomik adım olarak planla. 074 üreticisi kendi işlemini yönetir. Varsayılan çıktı ROLLBACK ile biter. Kalıcı çıktı ayrı onay gerektirir. 080–082 için oluşturma, REVOKE ve GRANT aynı işlemde kalmalı. 089 tek DO bloğudur. İşlem yöneten araçlarda iç içe işlem başlatma.
- Her adımda sadece beklenen nesne ve yetki farkını kabul et. Uygulama kayıtlarında değişiklik beklenmez. Geçiş kaydını ayrı değerlendir. Hata halinde açık işlemi geri al, önceden bitmiş adımları listele ve ilerlemeyi durdur. Bağlantı kesilirse geçmiş ve gerçek tanımlar uzlaştırılmadan tekrar deneme.
- API’nin yeni imzaları gördüğünü, [izin denetimini](../database/reconcile/permissions-050.sql) ve yalnız etkilenen akışları doğrula. Hedef provasında sentetik yazmaları yalıt. Uygulama geçişinden sonra sürümü, sağlığı, oturumları, üç rolü, iki kademeyi ve kayıt bütünlüğünü kontrol et.

## Kalıcı işlem sonrası geri dönüş

Önce etkilenen yazmaları durdur ve devam eden istekleri bitir. [099 koruması](geri-donus-korumasi-099.md) ile toplu geri dönüşte güncel 074 down bloğunu diğer kaldırmalardan önce aynı işlem içinde çalıştır. Yeni READ COMMITTED işleminde kilit alınamazsa, tüm kararlar görülemezse, P7101 veya P7099 halinde işlemin tamamını geri al. Yazmaları kapalı tut. Yalnız protect uygulanmışsa 074 down kullanma. [098 bulgusu](birlikte-gecis-098.md) nedeniyle DIRECT_074 kararları korunana kadar 074 geri dönüşünü beklet. Eski onay iptali önceki durum bilgisini silebilir. Yeni kayıtları koru. Uyumlu ve onaylı önceki uygulamaya dön veya bağlantılı çağrıları durdur. Eski uygulama ortak parola ya da eski oturum davranışını yeniden açacaksa o sürüme otomatik dönme. **Yalnız bu yayında değişen nesneleri** ele al. İşlev geri kaldırma gerekmiyorsa uyumlu eklemeleri koru. Geçiş geçmişini silme.

| Ters inceleme sırası | Güvenli işlem |
| --- | --- |
| 089 | RLS’yi koru. Önceden açık tablolara dokunma. Sorunda önce okuyucunun sahibini ve yetkilerini incele. Koruma azaltmak ayrı karar ve onay gerektirir. |
| 074 | DIRECT_074 işareti varsa dur. [Ters kaynağı](staging-migrations/rollback-074.sql) hedefin önceki üç tanımıyla karşılaştır. Geçmiş çalışmayı reddeden 101 farkı beklenir. Başka fark yoksa güncel üreticinin down yönünü ileri geçişteki aynı şemayla kullan. Kayıt silme. |
| 082 | Çağıran kalmadığı doğrulanır ve kaldırma onaylanırsa önce public.education_student_progress_snapshot, sonra education_private.student_progress_snapshot. İmza (text,text,public.education_level). |
| 081 | Aynı koşullarla önce public.education_student_book_search, sonra education_private.student_book_search. İmza (text,text,public.education_level,text,text,integer). |
| 080 | Aynı koşullarla yalnız public.education_portal_session_rotate_password(text,uuid,text,text,uuid). Değişen parolaları geri yazma, iptal edilmiş oturumları canlandırma. |

Kaldırma öncesi veritabanı bağımlılıklarını ve uygulama çağrılarını birlikte denetle. CASCADE kullanma. Son durumda başlangıç tanım ve izinleri, korunan yeni kayıtlar ve hizmet erişimini karşılaştır. Tam yedeğe dönerek aradaki yazmaları ezme.

## 093 sonucu

Yerel dosya farkı, imzalar, uygulama çağrıları, ileri ve ters kaynaklar çapraz kontrol edildi. Önceki SQL ve tarayıcı testleri tekrarlanmadı. Hedef sorgusu, SQL yürütme, geri yükleme ve dağıtım yapılmadı. [058](oturum-devri-058.md) açık. 094 önerisi, eski ortak paroladan etkilenen kullanıcılar için yönetici erişimi ve güvenli parola teslim planını çevrimdışı hazırlamak.
