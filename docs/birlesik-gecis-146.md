# 146 · 28 Aralık yedeğinde birleşik geçiş ve geri dönüş

28 Aralık 2026 · Staging 3a76444 tabanı · [146 yedeği](yedek-146.md) · [Bellek denetimi](../database/release/check-146-combined.mjs)

**Altı geçiş aynı yalıtılmış kopyada iki tur geçti.** Bu sonuç 10.41.35 TSİ veri anı içindir. Canlı, main, uzak test veritabanı ve Storage kullanılmadı. Uygulama değişmedi.

## Uygulama ve geri dönüş sırası

| Sıra | İleri dosyası | İşlev sayısı | Geri dönüş işlemi |
| --- | --- | ---: | --- |
| 1 | [122 · Haftalık sayfalar](../supabase/migrations/20261226193000_weekly_task_pages.sql) | 206 | Önce iki genel, sonra iki özel haftalık işlevi imzalarıyla kaldır |
| 2 | [125 · LGS puanı](../supabase/migrations/20261227094000_lgs_individual_points.sql) | 206 | İki okuma işlevini 1. adım sonuna döndür |
| 3 | [126 · YKS puanları](../supabase/migrations/20261227100500_yks_individual_points.sql) | 206 | Aynı iki işlevi LGS puanını koruyan 2. adım sonuna döndür |
| 4 | [134-A · Kaynak sayacı](../supabase/migrations/20261227103317_teacher_catalogue_test_count.sql) | 206 | Kaynak önizlemesinin hemen önceki tanımını geri getir |
| 5 | [146 · Ödev işlemleri](../database/reconcile/20261228114602_homework_dispatch.sql) | 210 | [Ödev geri dönüşü](../database/reconcile/rollback-20261228114602_homework_dispatch.sql) |
| 6 | [146 · Katalog](../database/reconcile/20261228163900_snapshot_assignment_catalog.sql) | 210 | [Katalog geri dönüşü](../database/reconcile/rollback-20261228163900_snapshot_assignment_catalog.sql) |

Geri dönüş 6 → 5 → 4 → 3 → 2 → 1. İlk dört adımın geri dönüş SQL’i aynı oturumda hemen önceki işlev tanımlarından ve yeni imzalardan üretildi. Kayıtlar eski yedekle değiştirilmedi. 20261226224500 taslağı ve farklı başlangıç isteyen 20261228123845 ile 20261228153300 alınmadı. 074 mevcut başlangıçta kaldı.

## Yöntem ve sonuçlar

- Node 20.11.0 ve PGlite 0.3.15. Şifreli yerel arşiv ve envanter scope-146.cjs ile doğrulandı. restore.cjs geçici araç kopyasıyla veriler yalnız belleğe alındı. Üç şifreli dosyanın (arşiv, envanter, izin ölçümü) SHA-256 özetleri prova öncesi ve sonrası aynı.
- [İzin modelinde](izin-provasi-146.md) yönetici isolated_bootstrap ile süper kullanıcı olmayan postgres ayrıldı. İlk denemede public şemasının CREATE hakkı eksikti. Yalnız bellek modelinde public ve education_private şemalarının, uygulama tablo ve görünümlerinin sahipliği postgres olarak ayarlandı. Önceki dört işlevin örtük izinleri yerelde aynı dört role tanımlandı. Geçişlere ek yetki eklenmedi.
- Açık işlem olmadan hazırlanan kopyada checkCombined146(db, eff, cols) çalıştırıldı. eff şifreli etkin izin ölçümünün, cols arşivdeki cols2 alanının bellekte açılmış halidir. 5. adım sahiplik devri nedeniyle yerel yöneticiyle, diğer adımlar postgres ile iki yönde sınandı.
- İlk turda her adım ayrı işlemde tamamlandı. Her ileri ve geri adımda 51 tablonun 5.677 satırı için tablo sayıları ve sıralı içerik özetleri, mevcut işlevlerin sahip ve izinleri, 48 politika, roller, üyelikler, şema ve nesne izinleri, varsayılan izinler ve kısıtlar kontrol edildi. Beş rolde 2.780 etkin izin ve 11 sütun izni ölçümle eşleşti. 111 dış anahtardan başlangıçta doğrulanmamış olanı geçiş sonrasında geçici işlemde doğrulanıp geri alındı.
- Haftalık dört işlevi sınırlı roller arasında yalnız postgres ve service_role, dört özel ödev yardımcısını yalnız postgres ve lgs_education_runtime çalıştırabiliyor. Yeni işlevler dışında yalnız beklenen sekiz mevcut işlev değişti. Geri dönüşte ara tanımlar ve 202 başlangıç işlevi bire bir eşleşti.
- Altı ileri adım sonunda ve altı geri adım sonunda ayrı ayrı kasıtlı hata üretildi. İlkinde başlangıç, ikincisinde tam geçiş durumu korundu. İkinci tam turda ileri sıra tek işlemde, geri sıra ayrı tek işlemde geçti.
- Haftalık iki senaryo ve sınav analizi geçti. İki kademede seçim, yönetim, kısmi silme ve kaynak senaryoları 8/8 geçti. Katalogda etkin bireysel atama, yayınevi, alıcı geçmişi, silinmiş ödev ayrımı ve 4–6 sayfa alanları doğrulandı. Sentetik veriler geri alındı.

## Kabul sınırı

Geri dönüş eski ödev yordamlarının bilinen 42501 davranışını da geri getirir. Eski uygulama sürümünü otomatik açma. Bu prova uzak yürütücü yetkisini, uygulama uyumunu, eşzamanlı yazmaları veya kesim anı güncelliğini doğrulamaz. On belirsiz aktarım için LIMITED ve 115 açık. [Yayın koşulları](yayin-hazirligi-146.md) tamamlanmadan 147 başlamaz.
