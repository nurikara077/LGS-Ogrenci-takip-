# 145 · Hedef şema için geçiş ve geri dönüş provası

## 28 Aralık 2026 · 114 kopyası kabulü tamamlandı

[146 · 114 kopyasında geçiş ve geri dönüş](yayin-hazirligi-146.md) kapsamında ertelenen prova aynı bellek veritabanında gerçekleştirildi. 51 tablo, 5.675 satır ve izinler korundu. İki turda da son geri dönüş başlangıçla eşleşti. Bu kabul 114 veri anı ile sınırlı. 115 ve 146 açık.

## Önceki sentetik prova

27 Aralık 2026 · [Staging 1f35143](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1f35143dee548eb5210f7e5aa4c6528a92231802) · **Kısmi kabul**

Dört geçiş yalıtılmış sentetik kopyada geçti. [114 yedeği](yedek-114.md) ve bağımsız envanter bu ortamda bulunmadı. Gerçek hedefin geri yüklenmiş kopyası üzerinde doğrulama açık. Canlıya, uzak Supabase'e ve Vercel'e erişilmedi. Bu çalışma yayın izni vermez.

## Model ve kapsam

[113](ortam-karsilastirma-113.md) ve [143-A](sql-143-a.md) üzerinden 122 öncesi portal hazırlandı. Öğretmen kapsamı education_private altında. 074 korumalı sürümü kullanıldı. 102 iki kez çalıştırılmadı. audit_logs.id UUID, tasks.assigned_date ve exam_result_imports.content_fingerprint zorunlu. [122 kararına](haftalik-plan-122.md) göre 20261226224500 taslağı dışarıda bırakıldı.

| Sıra | Uygulanan dosya | Beklenen değişiklik |
| --- | --- | --- |
| 1 | [122](../supabase/migrations/20261226193000_weekly_task_pages.sql) | İki genel ve iki özel haftalık okuma işlevi |
| 2 | [125](../supabase/migrations/20261227094000_lgs_individual_points.sql) | Bireysel LGS puanı |
| 3 | [126](../supabase/migrations/20261227100500_yks_individual_points.sql) | Bireysel YKS puanları |
| 4 | [134-A](../supabase/migrations/20261227103317_teacher_catalogue_test_count.sql) | Öğretmen sayacında test tekilleştirme |

## Kayıtlar ve izinler

- PGlite 0.6.4, Node 24 ve Python 3 ile database/release dizininde `node check-143.mjs --check-145` çalıştırıldı. [Hazırlık](../database/release/check-143.mjs) ve [prova](../database/release/check-145.mjs) yalnız bellekte çalışır. Normal `node check-143.mjs` tekrarında 31/31 SQL dosyası geçti.
- Başlangıçta 50 tablo, 13 sentetik satır ve 159 işlev vardı. Tabloların sıralı JSONB içerikleri ve satır sayıları her aşamada eşleşti. Tablo, görünüm ve dizi sahipliği, izinleri, RLS ayarları ve politikaları değişmedi.
- 159 mevcut işlevin sahipliği, izinleri, güvenlik modu ve yapılandırması korundu. Yalnız üç beklenen tanım değişti. Dört yeni işlevde anon ve authenticated çalıştırma izni yok, service_role erişimi var. Genel işlevler çağıran, özel işlevler sahip yetkisiyle çalışıyor.
- İkinci geçişten sonra kasıtlı hata ve dört geçişten sonra işlem iptali başlangıç durumunu korudu. Kalıcı yerel uygulamadan sonra week-pages, weekly-pages, exam-analytics ve resource-scope geçti. Sınav örneğine zorunlu kaynak özeti ve iki bireysel görünümde AYT SAY puanı kontrolü eklendi.
- Geri dönüşte yalnız yeni haftalık işlevler dıştan içe kaldırıldı, üç işlevin başlangıç tanımı aynı oturumdan geri yüklendi. Geri dönüşün sonundaki kasıtlı hata güncellenmiş durumu korudu. Başarılı geri dönüş başlangıçla, yeniden uygulama ilk geçişle eşleşti.

## 27 Aralık’ta açık kalan kabul koşulu

[115](yedek-115.md) kapsamındaki gerçek yedekte 48 uygulama tablosu ve 202 işlev var. Sentetik prova tüm veri dağılımını, bağımlılıkları veya hedef izinlerini kanıtlamaz. Yetkili yalıtılmış ortamda yedek ve envanter doğrulanıp geri yüklenmeli. Yeniden boş model kurmadan, o kopyanın başlangıç tanımları ve izinleriyle dört geçişin gerekliliği kontrol edilmeli. Beklenmeyen tanım, izin veya kayıt farkında durulmalı. Geçiş ve geri dönüş o kopyada ayrıca karşılaştırılmadan 145 kapatılmamalı.
