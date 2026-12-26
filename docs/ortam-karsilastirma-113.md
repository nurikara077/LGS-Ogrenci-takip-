# 113 · Ortam karşılaştırması · 26 Aralık 2026

**Karşılaştırma tamamlandı. Şemalar farklı.** Kapanış öncesinde sabit test adresi 1e4e631 (dpl_6JTZu9gF9hPZuBDjCkJqNVwgUjwj), canlı e2d01d1 sürümünde READY. Aşağıdaki tablo ilk ölçümü gösterir.

İlk ölçümde GitHub dal uçları ile sabit Vercel adreslerinin dağıtım, alan adı ve Git bağlantılarını karşılaştırdık. İki proje de nurikara077/LGS-Ogrenci-takip- deposuna bağlı.

| Hedef | Dal ve sürüm | Vercel dağıtımı | Durum |
| --- | --- | --- | --- |
| [Test](https://lgs-ogrenci-takip-staging.vercel.app) | staging · [a73c8ba](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/a73c8ba12f3ec68e172ca6e2956cf4076110a6a4) | dpl_9v6WRbmy4t2xYdAEArviEMTCh6tJ · Preview | READY · adres ve tam Git kimliği eşleşti |
| [Canlı](https://lgs-ogrenci-takip.vercel.app) | main · [e2d01d1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e2d01d166c59bc3440e764c541ddf38d30b49631) | dpl_EyXexKHUERr24GfWnvw5Nqis5Dok · Production | READY · adres ve tam Git kimliği eşleşti |

## Dal ve adres farkları

- Yalnız main geçmişinde dört birleştirme (#104–107), yalnız staging geçmişinde yedi belge kaydı var. Uçlar arasında doğrudan dosya karşılaştırmasında yalnız 10 Markdown dosyası farklı. Kodda veya geçiş dosyalarında aktarılmamış değişiklik görülmedi.
- Canlı projenin yayın dalı main. Test projesinin Production dalı hâlâ security/staging-supabase-failclosed-20261108 (f3b3357). Sabit test adresi doğrudan staging dalına bağlı. Eski dalı kaldırmadan veya varsayılan hedefi değiştirmeden önce bu bağı kontrol et. Adreslerde sürüm sapması yok.
- Dağıtım üstverisi incelendi. Panel kabulü ve çalışma zamanı ayarlarının eşitliği sınanmadı.

## Supabase

İki dalda [geçiş klasörünün](../supabase/migrations) Git ağaç kimliği 8956dd929fb3bfa4b9a53442b74e829124c33ac4. 30 SQL dosyasının adı ve içeriği aynı. İlk HTTP 403 engeli yeni oturumla kalktı. CLI üzerinden iki projede yalnız okuma işlemiyle geçiş adlarını, sürümleri ve sistem kataloglarını karşılaştırdık. Uygulama kayıtları okunmadı. SQL geçişi uygulanmadı.

| Karşılaştırma | Test | Canlı | Yalnız test | Yalnız canlı | Ortak anahtarda farklı tanım |
| --- | ---: | ---: | ---: | ---: | ---: |
| Geçiş sürümü | 80 | 19 | 75 | 14 | 0 |
| Tablo ve görünüm türü ile RLS bayrakları | 52 | 50 | 2 | 0 | 0 |
| Sütun | 529 | 516 | 13 | 0 | 44 |
| İşlev | 212 | 202 | 24 | 14 | 33 |
| İndeks | 150 | 135 | 53 | 38 | 1 |
| Kısıt | 332 | 267 | 142 | 77 | 19 |
| İç sistem dışındaki tetikleyici | 34 | 25 | 24 | 15 | 1 |
| RLS politikası | 73 | 48 | 73 | 48 | 0 |

Geçmişte 5 sürüm ve ad ortak. Depodaki 30 dosyadan sürüm ve ad birlikte testte 12, canlıda 4 kayıtla eşleşti. Testte son kayıt 20261224193317 record_exam_upload_source, canlıda 20261224211500 tarhan360_104_074_080_081_082_107_b6b56fb. Canlıda 057 ve 066–067 gibi toplu sürümler var. Eşleşmeyen kayıt sayısı eksik özellik sayısını göstermez.

Katalog kapsamı public ve education_private. Nesneler ad ve üst nesne, işlevler şema, ad ve giriş türleriyle eşleştirildi. Tanımların özetleri karşılaştırıldı. Farklı adlar aynı davranışı sağlayabilir. Politikalarda aynı tablo ve adla eşleşen kayıt yok. Yetki eşdeğerliği ve uygulama davranışı bu yöntemle doğrulanamaz.

- Yalnız testte public.exam_results ve education_private.account_access_audit var. 13 ek sütunun tamamı bu iki nesnede.
- public.audit_logs.id testte text, canlıda uuid. 19 sütunda NULL kabulü farklı. Örneğin tasks.assigned_date ve exam_result_imports.content_fingerprint canlıda zorunlu. Diğer 24 fark varsayılan değer veya üretim tanımıyla ilgili.
- 188 ortak işlev imzasının 33 tanımı, bunların 24 gövdesi farklı. Sınav, öğrenci kaydı ve ödev akışlarını hedef şemada ayrıca dene. 114–115 yedek ve kurtarma provasında canlı envanterini esas al. 116 ile erişim davranışını, 145 ile geçiş uyumunu doğrula. Test şemasını doğrudan canlıya uygulama.

## 25 Aralık · 109–111

Dört sürüm numarası iki geçmişte de bulunmuyor. Son tanımı esas alarak satır sonlarını normalize ettik. portal_target_missing_tests, portal_target_catalog, portal_class_topic_assignment_create, teacher_homework_preview ve portal_homework_manage_group gövdeleri iki hedefte de depodaki son tanımla birebir eşleşti. teacher_homework_preview_before_109 iki tarafta da mevcut.

teacher_homework_management içinde grup büyüklüğü, teacher_homework_manage içinde kısmi silme ve güncellenen satır sayısı kontrolleri bulundu. test_homework_teacher_scope çağrısı testte public, canlıda education_private şemasında. Bu ad farkı giderilerek yapılan karşılaştırmada iki işlevin gövdeleri eşleşti. Veritabanında değişiklik yapılmadı. Bu kanıt dosyaların hangi sırada çalıştırıldığını göstermez. [109](odev-kapsami-109.md) davranış kabulü açık kalır. Yeniden SQL çalıştırma kararı alınmadı.

- [20261225093000_selected_topic_recipients.sql](../supabase/migrations/20261225093000_selected_topic_recipients.sql)
- [20261225110000_legacy_topic_exact_pages.sql](../supabase/migrations/20261225110000_legacy_topic_exact_pages.sql)
- [20261225123000_legacy_group_removal.sql](../supabase/migrations/20261225123000_legacy_group_removal.sql)
- [20261225160000_partial_class_homework_delete.sql](../supabase/migrations/20261225160000_partial_class_homework_delete.sql)
