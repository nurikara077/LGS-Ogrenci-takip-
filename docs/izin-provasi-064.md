# 064 · Öğretmen ve veritabanı izinleri

22 Aralık 2026 · [Başlangıç sürümü bdede81](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/bdede818fefacbf724b82b802b44bbdcef6d869c) · [056 yedeği](yedek-056.md) ile bellek içi PGlite provası geçti. Canlıya ve uzak test sistemine erişilmedi. Uygulama kodu değişmedi.

## Kapsam ve bulgular

| Kontrol | Önce | Yerel düzeltmeden sonra |
| --- | --- | --- |
| service_role ile öğretmen ödev işlevleri | 3 dış imza uygun, 3 iç imzada EXECUTE eksik | 6/6 uygun |
| 19 tabloda anon ve authenticated | 114 TRUNCATE, TRIGGER ve REFERENCES izni, ayrıca 38 MAINTAIN | 0 |
| Satır güvenliği | 3 özel tabloda kapalı | 48 uygulama tablosunda etkin |
| Sabit arama yolu | 3 işlevde yok, iki yükleme işlevinde gereğinden geniş | 5 işlevde boş arama yolu, dört sınav imzası uygun |
| rls_auto_enable | PUBLIC üzerinden istemci erişimi | İstemci erişimi kapalı, yerel olay tetikleyicisi çalışıyor |

[SQL değişiklikleri](../database/reconcile/permissions-064.sql) otomatik geçiş dizininin dışındadır. İşlev gövdesi, sahibi, arama yolu, güvenlik modu veya istemci izinleri beklenen koşulları sağlamıyorsa iç öğretmen işlevlerine izin verilmez. Başka bir role yeni izin tanımlanmadı. catalogue_attempts, reported_exam_points ve resource_editions için RLS açıldı. İstemci politikası eklenmedi. Mevcut tablo sahibi yetkisiyle çalışan sunucu işlevleri korundu.

## Kanıtlar

- [Kontrol modülü](../database/reconcile/check-064.mjs) açıkça memory:// ile oluşturulan geçici 056 kopyasında rehearsePermissions(db, verify) ile çalıştırıldı. verify her tablonun satır adedini ve SHA-256 özetini yedekle karşılaştırır. Modülü doğrudan açmak test başlatmaz. Başlangıç ölçümü [050](../database/reconcile/permissions-050.sql) ile yapıldı. MAINTAIN ayrıca sorgulandı. Prova motoru MAINTAIN iznini destekliyor.
- Öğretmen önizlemesinin izin hatası düzeltmeden önce yeniden üretildi. Değiştirilmiş işlev güvenlik modu ile kurulum engellendi. 23 öğretmen çağrısı service_role altında çalıştı. İki kademede listeleme, ödev oluşturma, aynı isteği yineleme, onay, geri alma, atanmamış öğrenci, başka öğretmen, yanlış ders, farklı kademe ve iptal edilmiş erişim beklentileri geçti.
- İki istemci rolü de öğretmen önizlemesine, görev tablosuna ve özel puan tablosuna doğrudan erişemedi. Yedek yönetilen olay tetikleyicisini içermediğinden ensure_rls bağlantısı yalnızca yerel kopyada yeniden kuruldu. Yetki kaldırıldıktan sonra yeni deneme tablosunda RLS otomatik açıldı.
- Sınav analizi, yönetici kaynak yönetimi ve öğrenci paneli SQL senaryoları geçti. Analiz örneğinde 056 şemasının zorunlu özet alanı için sentetik değer verildi. [063](tekrar-korumasi-063.md) gerçek kayıt işlevleriyle ayrı çalıştırıldı. Ortak sınav, TYT, AYT ve YDT koruması geçti.
- Yalnız 064 ve ayrıca 028 → 034 → 035 → 036 → 063 sonrası 064 denendi. İşlem içinde ve ROLLBACK sonrasında 51 tablo ve 5.648 satır eşleşti. İzinler, işlev ayarları, RLS ve tetikleyici bağlantısı başlangıca döndü. Ayrı bellek kopyasında düzeltme etkin halde 063 denendi. İlgili 16 dosyada 194 Vitest kontrolü geçti.

## Yayın sınırı

SQL yalnızca yalıtılmış prova içindir. Denemede açık işlem geri alındı. Kalıcı olarak uygulanmış bir yayının geri dönüşü ayrıca hazırlanmalıdır. Hedefte PostgreSQL sürümü, rol üyelikleri, izinler, tablo ve işlev sahipliği, RLS politikaları ve gerçek olay tetikleyicisi yeniden doğrulanmadan bu betik çalıştırılmamalıdır. Yeni kurulan tabloların varsayılan izinleri değiştirilmedi. 056 bağımsız kurtarma doğrulamasını bekliyor. Yayın onayı yok.
