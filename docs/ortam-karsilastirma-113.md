# 113 · Ortam karşılaştırması · 26 Aralık 2026

**Kısmen tamamlandı.** Bu belge kaydedilmeden önce GitHub dal uçları ile sabit Vercel adreslerinin dağıtım, alan adı ve Git bağlantılarını karşılaştırdık. İki proje de nurikara077/LGS-Ogrenci-takip- deposuna bağlı.

| Hedef | Dal ve sürüm | Vercel dağıtımı | Durum |
| --- | --- | --- | --- |
| [Test](https://lgs-ogrenci-takip-staging.vercel.app) | staging · [a73c8ba](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/a73c8ba12f3ec68e172ca6e2956cf4076110a6a4) | dpl_9v6WRbmy4t2xYdAEArviEMTCh6tJ · Preview | READY · adres ve tam Git kimliği eşleşti |
| [Canlı](https://lgs-ogrenci-takip.vercel.app) | main · [e2d01d1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e2d01d166c59bc3440e764c541ddf38d30b49631) | dpl_EyXexKHUERr24GfWnvw5Nqis5Dok · Production | READY · adres ve tam Git kimliği eşleşti |

## Dal ve adres farkları

- Yalnız main geçmişinde dört birleştirme (#104–107), yalnız staging geçmişinde yedi belge kaydı var. Uçlar arasında doğrudan dosya karşılaştırmasında yalnız 10 Markdown dosyası farklı. Kodda veya geçiş dosyalarında aktarılmamış değişiklik görülmedi.
- Canlı projenin yayın dalı main. Test projesinin Production dalı hâlâ security/staging-supabase-failclosed-20261108 (f3b3357). Sabit test adresi doğrudan staging dalına bağlı. Eski dalı kaldırmadan veya varsayılan hedefi değiştirmeden önce bu bağı kontrol et. Adreslerde sürüm sapması yok.
- Dağıtım üstverisi incelendi. Panel kabulü ve çalışma zamanı ayarlarının eşitliği sınanmadı.

## Supabase

İki dalda [geçiş klasörünün](../supabase/migrations) Git ağaç kimliği 8956dd929fb3bfa4b9a53442b74e829124c33ac4. 30 SQL dosyasının adı ve içeriği aynı. Her iki projede de CLI ile salt okunur geçiş geçmişi sorgusu HTTP 403 aldı. Uygulanan sürümler, uzak ortama özgü geçişler ve fiilî şema farkları bilinmiyor. Hiçbir SQL uygulanmadı veya kayıt değiştirilmedi.

Yetkili oturumla iki hedefte yalnız sürüm ve adları oku. Birbirleriyle ve dosyalarla iki yönde karşılaştır. Farklı adlarla kaydedilen işlemleri ilgili şema nesneleriyle doğrula. [Önceki kanıtlar](../DATABASE_CHANGES.md) ve [109 kabulü](odev-kapsami-109.md) için özellikle şu dosyaları izle. Geçmişte sürüm bulunmaması tek başına yeniden uygulama gerekçesi değildir.

- [20261225093000_selected_topic_recipients.sql](../supabase/migrations/20261225093000_selected_topic_recipients.sql)
- [20261225110000_legacy_topic_exact_pages.sql](../supabase/migrations/20261225110000_legacy_topic_exact_pages.sql)
- [20261225123000_legacy_group_removal.sql](../supabase/migrations/20261225123000_legacy_group_removal.sql)
- [20261225160000_partial_class_homework_delete.sql](../supabase/migrations/20261225160000_partial_class_homework_delete.sql)
