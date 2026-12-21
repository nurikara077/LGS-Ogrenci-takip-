# 047 · Yayın öncesi inceleme

22 Aralık 2026 · **Yayın beklemeli.** 043'ün ortak sınavlarda çalışması için gereken koşullar hedef şemada henüz doğrulanmadı. İnceleme GitHub, mevcut test kanıtları ve sentetik yerel verilerle sınırlı. Canlı siteye, Vercel projesine, veritabanına veya yedek dosyalarına erişilmedi.

## İncelenen sürüm

[GitHub karşılaştırması](https://github.com/nurikara077/LGS-Ogrenci-takip-/compare/8fc74e75008da7be8095a4439e07c0c09032baf5...4290606ec2f271cac6176c34a07bcd88d07b01a5) · main 8fc74e7, staging 4290606. İnceleme anında staging 70 commit ileride. Yalnız main üzerinde kalan commit yok. 83 dosyanın 32'si uygulama veya görsel, 23'ü test, 21'i belge ve 7'si geçiş veya geri dönüş SQL'i. Git farkı biçim denetimi geçti. API dizininde yalnızca test değişmiş. Paketler, kilit dosyası, CI ve Vercel yapılandırma dosyaları aynı.

[032 doğrulamasından](../CHANGELOG.md) sonra yalnızca belgeler değişti. Bu nedenle 57 test, TypeScript, derleme ve test sitesindeki üç sağlık kontrolü tekrar edilmedi. [CI](../.github/workflows/ci.yml) PR açıldığında çalışır. Beş açık PR arasında staging → main yayın isteği yok. Birleştirilmiş sürüm için CI sonucu henüz yok.

## 043 · Tekrar yükleme koruması

[043](../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql) ortak sınavda özet sütunu boşken dolduğunda devreye giriyor. Özetin üretimini kendisi kurmuyor. [Staging geçmişinde](../database/staging-applied/20261219200510_staging_fingerprint_future_exam_imports_only.sql) bu işi işlem sonuna ertelenmiş common_exam_seal üstleniyor. Başka bir şema aynı işi farklı bir yordamla yapabilir.

PGlite 0.6.3 ve pgcrypto ile bellekte [portal prova şeması](../database/release/portal-check.mjs) kullanıldı. 028 ve 034–036 eklendi. Sentetik tabloların türleri, anahtarları, varsayılanları ve test izinleri yerel olarak tamamlandı. 007 bu deneyin kapsamında değildi.

| Deney | Gözlem |
| --- | --- |
| Özet işlevi ve sütunu mevcut, otomatik özetleme ve benzersiz indeks yok | 043 kurulabildi. [Testin](../tests/sql/staging-duplicate-exam-batches.sql) ortak sınav eklemeleri tek işlemde yapıldı. İlk iki sonuç aynıydı. Üç kayıt da işlem içinde özetsiz kaldı. İşlem geri alındı. |
| Staging özetleme tetikleyicisi ve benzersiz indeks mevcut | 043 sonrasında tam SQL senaryosu geçti. Eski özetsiz ortak sınav tekrarları ve yeniden adlandırılan TYT, AYT, YDT grupları reddedildi. Aynı istek kimliğiyle tekrar ve farklı tarihte kayıt geçti. |
| [043 geri dönüşü](../database/reconcile/rollback-043-duplicate-exam-batches.sql) | Her iki kopyada yeni iki tetikleyici kaldırıldı. İkinci kopyada önceki common_exam_seal korundu. Deneme kayıtları önceden geri alındığı için gerçek yeni makbuzların kurtarılması sınanmadı. |

**Ayrı işlemlerle kontrol** · İki kopyada da farklı dosya adları ve aynı öğrenci sonuçlarıyla iki ayrı işlem, ardından farklı sonuçla üçüncü işlem denendi. İlk kopya üç kaydı da kabul etti. İkinci kopya tekrar eden kaydı common_exam_content indeksinde 23505 ile reddetti. Farklı sonuç kaydedildi ve toplam iki kayıt kaldı.

**Kabul ölçütü** · Ayrı izinle hedef şemanın güncel tanımlarında özet sütununu, hesaplama işlevini, özetin doğru anda üretilmesini, benzersiz indeks kapsamını ve YKS makbuz yapısını karşılaştır. Hedefle aynı yapıda yalıtılmış kopyada iki ayrı işlemle aynı içeriği yükle. İlk işlem tamamlanmalı, ikincisi reddedilmeli. Farklı sonuçlar kabul edilmeli. Yalnız tetikleyicinin adına bakmak yeterli olmaz. Eksikse uyumlu geçiş ve geri dönüş hazırlanmalı. Teste özel eski paketi doğrudan uygulama.

## Yayın öncesi kalan işler

1. **Geçiş sırası ve geri dönüş.** [041](../DATABASE_CHANGES.md) yerel provasında 028, 007, 034, 035, 036 vardı. 043 sonradan eklendi. Beş migration dosyası ile ayrı yerdeki teste özel 007 kaydını ayır. 007'deki dört işlevi hedefe göre değerlendir. 034 ve 035 aynı yordamı sırayla değiştiriyor. 036 iki yordamın sürümünü denetliyor. Dosya ve uygulanan sürüm numaraları 028, 034–036 için farklı. Geçmişi ad ve içerikle eşleştir. 028 kendi işlemini kapatır. Altı dosyayı tek işlem varsayımıyla birleştirme. Uygulama ve SQL için işlem onayı sonrasındaki geri dönüşü birlikte prova et.
2. **Yedek ve yetkiler.** 041'de şifreli veri ve PDF yerelde kontrol edildi. Yedek Windows profiline bağlı. Yayın anındaki güncelliği, erişilebilirliği ve kurtarma imkânı teyit edilmeli. [Önceki izin bulgularının](../KNOWN_ISSUES.md) güncel durumu bilinmiyor. Özellikle 19 tablo, üç işlevin arama yolu ve rls_auto_enable kaydı ayrı inceleme gerektiriyor.
3. **Son kullanıcı kontrolü.** Testte gerçek hesapla üç panelin güncel sürümünü, sınıfa konu ödevini, haftalık planı ve oturumlu Excel akışını doğrulamak önerilir. Sentetik sonuçlar mevcut. Fiziksel telefon ve Safari denenmedi. Gerçek hesapla kayıt gerekiyorsa yalnız onaylı test verisi kullan.
4. **Yayın kararı.** [Yayın prosedürüne](../DEPLOYMENT.md) göre kapsamı, tam commit'i, hedef projeyi, bağımsız portal ayarlarını ve geri dönüş sürümünü doğrula. Güncel açık yayın onayı yok. Bu inceleme yayın yetkisi vermez.

## Diğer dallar

[023 envanterinde](teknik-inceleme-023.md) öncelikli altı dalın uçları değişmedi. Oturum iptali ve staging yapılandırma koruması güncel kaynaklarda mevcut. PR96 fiziksel Excel dosyası [mevcut testte](../e2e/admin-exam-results-import.pw.ts) kullanılıyor. Diğer uçlarda eski öğrenci tasarımı, önizleme varlıkları ve kitap toplamlarıyla ilgili değişiklikler var. Tüm işlevlerin birebir eşdeğerliği doğrulanmadı.

Açık #73, #88, #90 ve #91 main'i hedefliyor. #103 ayrı bir geliştirme dalını hedefliyor. #73 ve #103 taslak. Bu PR'lar topluca yayın kapsamına eklenmedi. Özellikle ilk giriş ve parola sıfırlama konulu #73 ayrı değerlendirilmeli. Dal temizliği bu sürümün ön koşulu değil.
