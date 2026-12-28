# 146 · 28 Aralık 2026 yedeği ve yalıtılmış geri yükleme

**Yedek alındı. Satır ve PDF doğrulaması geçti. Tam kabul açık.** [Staging ffcbef7](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/ffcbef7151fb568f58ea3afa4c9bdad5ef23123d) tabanında çalışıldı. Kullanıcı canlı uygulama verileri ve yüklenen dosyalar için salt okunur yedeklemeye izin verdi. Canlı SQL yazması, yükleme, yayın, ayar veya main değişikliği yapılmadı.

## Kapsam ve zaman

28 Aralık 2026 07.41.35 UTC / 10.41.35 Türkiye saati. Supabase CLI 3.8.0 ile doğru proje kimliği ve transaction_read_only=on doğrulandı. Uygulama verileri, şema ve izinler tek PostgreSQL sorgusunda alındı. İkinci okumada her tablonun sıralı JSONB içeriğinin SHA-256 değeri ve sayısı eşleşti. Şema, nesne ve sütun izinleri iki okumada aynıydı. Storage ayrı hizmettir. İki indirme ve başlangıç ile son envanter kontrolleri eşleşti.

| Alan | Sonuç |
| --- | --- |
| Veri | public ve education_private altında 48 uygulama tablosu ile storage.buckets, storage.objects ve supabase_migrations.schema_migrations dahil 51 tablo, 5.677 satır |
| Önceki yedek | [114](yedek-114.md) ile tablo özetleri yalnız public.auth_sessions için farklı. Satır sayısı 2 fazla. PDF içeriği aynı. |
| Depolama | Bir alan, tek PDF, 91.316 bayt. Nesne yolu, sürüm, boyut, ETag ve SHA-256 eşleşti. Poppler tek sayfayı bellekte görüntüledi. Sayfa boş değildi. |
| Şema | 526 sütun, 2 görünüm, 202 işlev, 277 kısıt, 66 bağımsız indeks, 25 tetikleyici ve 48 politika |
| Sınır | auth.users boş. Uygulama yedeği platformun tam fiziksel imajını, hizmet sırlarını veya tüm yönetilen şemalarını kapsamaz. |

## Yalıtılmış kontrol

Yeni disk paketleri ayrı anahtarla açıldı. Yanlış anahtar ve bellekte değiştirilmiş kopya reddedildi. [Kurtarma aracında](../database/recovery/restore.cjs) Node 20.11.0 ve PGlite 0.3.15 ile --legacy-isolated seçildi. Bellekteki 51 tablo ve 5.677 satırın tamamı içerik ve özet denetiminden geçti. Ek oturumda bağımsız envanterle karşılaştırıldı. 202 işlev gövdesi ve sahibi eşleşti. 111 yabancı anahtardan başlangıçta doğrulanmamış bir tanesi yalnız yerel işlemde doğrulandı ve işlem geri alındı. Bellek oturumları kapandı. Uzak Storage’a yükleme yapılmadı.

14 tür alanı boş, 230 aktarım satırı ve 230 sonuç korundu. Bir PDF bağlantısı, üç Excel düzeltme işareti ve 10 belirsiz kaynak var. Standart checkFiles denetimi UNKNOWN_KIND ile durdu. Sınırlı kurtarma LIMITED (2) verdi. Yalnızca mevcut nesnenin tamlığı doğrulandı. Geçmişte başka PDF beklenip beklenmediği belirsiz.

## İzin farkları

- 11 sütun izni eşleşti. 1.050 açık izin kaydı arasında yerel kopyada postgres için 81 eksik ve dört ek kayıt görüldü. Araç postgres yetkilerini tek tek uygulamıyor. Katalog farkı ve etkin izin farkı ayrı ölçüldü.
- Yedek alındıktan sonra ayrı salt okunur sorguyla beş rol için işlev, tablo, görünüm ve şema izinleri ölçüldü. Rol başına 556 karşılaştırma, toplam 2.780 sonuçtan 2.763 eşleşme, 17 fark.
- Dört tetikleyici işlevi için kaynakta proacl boş (NULL). Yerelde genel çalıştırma izni kaldırılıyor. anon, authenticated, service_role ve lgs_education_runtime rollerinde guard_lgs_page_submission, reject_class_task_assignment_batch_mutation, set_updated_at ve sync_lgs_plan için EXECUTE kaynakta var, yerelde yok. Bu ölçüm kullanıcıların tetikleyicileri doğrudan çağırabildiğini kanıtlamaz.
- postgres kaynakta süper kullanıcı değil, PGlite’ta süper kullanıcı. education_private.assessment_rpc için yerelde EXECUTE var, kaynakta yok. Eşitlik sağlamak amacıyla izin genişletilmedi. Kaynağın güvenlik modeliyle uyumlu bir ortamda fiilî rol denetimi tekrarlanmalı.

## Teslim ve takip

Tarhan360-146-20261228.zip (5.969.394 bayt) içindeki sekiz dosya tek tek doğrulandı. Şifreli veri ve envanter, şifreli izin kontrolü, manifest, üç araç ve kurtarma yönergesi var. Anahtar ayrı yerel klasörde. ZIP kendi başına parola korumalı değil. Hassas veri dosyaları AES-256-GCM ile şifreli. Anahtar, paket ve içerik listeleri Git’e eklenmedi.

| Dosya | SHA-256 |
| --- | --- |
| ZIP | a428dbbe0039093af05d0a5b50bb2cdb4fb100e67c3f30487ae77e6ce4809494 |
| backup.t360 | 28470a636f0abdf5e0ec296ebfa5d50ef9d0cca41d60de80b001c1afff828adb |
| inventory.t360 | 10a16f93c8871872df374ebe30ccf3e5b8b9ba2633ea9817f465878be91ee168 |
| permissions.t360 | 8e2dc9e20e660475015312f62068daa82e2af0e686ef80a5f8c6a38f7c5aef2c |

114 için harici kopya teyidi bu yeni paket ve anahtarı kapsamaz. İkisini ayrı harici ortamlarda doğrula. 115 ve 146 açık. [Önceki prova](gecis-145.md) yalnız 114 anına ait. [Sonraki yalıtılmış provada](izin-provasi-146.md) 17 etkin fark giderildi, geçiş ve geri dönüş tekrarlandı. [42501 denemesi](odev-izin-146.md) yalnız bellek kopyasında geçti. Yeni yedek veri anından sonraki değişiklikleri kanıtlamaz. Sorumlular ve yayın onayı teyit edilmedi. 147 başlatılmadı.
