# 146 · Dört ödev işlemi için geçiş ve geri dönüş

28 Aralık 2026 · 28c5080 tabanı · **Dosyalar hazır, yalıtılmış kabul geçti.** Otomatik Supabase dizini dışında tutulan bu dosyalar hiçbir uzak veritabanına uygulanmadı.

[Sonraki salt okunur test kontrolü](test-uyumu-146.md) uyumsuzluk gösterdi. Bu rapordaki kabul yalnız yalıtılmış kopyayı kapsar.

[Test alternatifi](test-gecis-146.md) ayrı şema içindir. İki geçiş birlikte uygulanmaz.

| İşlem | Kaynak |
| --- | --- |
| İleri | [20261228114602_homework_dispatch.sql](../database/reconcile/20261228114602_homework_dispatch.sql) |
| Geri | [rollback-20261228114602_homework_dispatch.sql](../database/reconcile/rollback-20261228114602_homework_dispatch.sql) |
| Bellek testi | [check-146-dispatch.mjs](../database/release/check-146-dispatch.mjs) |

## Kapsam ve önkoşullar

[28 Aralık paketinin](yedek-146.md) [rol uyarlaması yapılmış](izin-provasi-146.md) kopyasında önce [145 sırasındaki](gecis-145.md) 122, 125, 126 ve 134-A çalıştırıldı. 20261226224500 taslağı dışarıda bırakıldı. Sonra 20261228114602 tek SQL ifadesi olarak uygulandı. Önceki [oluşturma](odev-izin-146.md) ve [yönetim](odev-yonetimi-146.md) provalarındaki geçici yardımcılar kullanılmadı.

- teacher_assignment_create, student_portal_write, teacher_homework_approval ve teacher_homework_manage gövdelerinde yalnız ilgili çağrı değişir. Aynı sırayla create, submit, approval ve manage işlemleri sabitlenir. Onay geri alma üçüncü, düzenleme ve silme dördüncü yolu kullanır.
- Dört yeni education_private işlevi lgs_education_runtime rolüne aittir. Süper kullanıcılar dışında yalnız sahip ve postgres çalıştırabilir. postgres genel assessment_rpc izni almaz. İstemci rolleri ve service_role yardımcıları doğrudan çağıramaz. Mevcut işlev sahipleri, izinler ve kayıtlar korunur.
- Her dosya tek atomik DO bloğudur. İmza, sahip, güvenlik ayarları, kaynak gövde özeti ve çağrı eşleşmesi denetlenir. Aynı geçişin eşzamanlı çalışmasına karşı işlem kilidi kullanılır. Gövde veya yetki uyuşmazlığında durulur. Özeti değiştirmek veya yeni rol yetkisi vermek yerine hedef farkı incelenmelidir.
- Prova yerel isolated_bootstrap yetkisiyle yapıldı. Uzak yürütücünün özel şemada işlev oluşturma, postgres işlevlerini değiştirme ve sahipliği lgs_education_runtime rolüne devretme yetkisi doğrulanmadı. Dosyalar rol üyeliği veya şema CREATE yetkisi vermez. Uzak hedefin uyumu ve yetkiler ayrıca teyit edilmelidir.

## Geri dönüş

Önce 20261228114602 geri dönüş dosyasını tek ifade olarak çalıştır. Değişmiş çağrıların ters dönüşle ilk özetlerine ulaştığı ve yardımcıların beklenen gövde ve izinlere sahip olduğu denetlenir. Dört özgün çağrı geri gelir. Yalnız bu sürümün dört yardımcısı RESTRICT ile kaldırılır. Bağımlılık hatasında CASCADE kullanma. Önceki geçişlerin geri dönüşleri ayrı işlemdir. Geri dönüş eski 42501 davranışını da geri getirir.

## Kanıt

Hazırlanan kopyada açık işlem yokken checkDispatch146(db, true) çağrıldı. Modül yalnız bellek PGlite bağlantısı kabul eder. Paket açma, rol uyarlama ve önceki dört geçiş ayrı hazırlıktır.

- İki kademede seçim ve tekrar, yönetim, kısmi silme ve yeniden atama, kaynak ve teslim senaryoları 8/8 geçti. Sentetik kayıtlar geri alındı. Yanlış kademe ve ilerleme kilitleri sınandı.
- İki ileri ve geri turda 206 → 210 → 206 işlev görüldü. Dördüncü gövde özetini kasıtlı bozma ve aynı yönü iki kez uygulama denemeleri her iki yönde de reddedildi. Kısmi değişiklik kalmadı.
- 51 tabloda 5.677 satırın sayıları ve içerik özetleri eşleşti. Eski işlevlerin izinleri değişmedi. 145 dizisinin son geri dönüşünde 202 işlev ve 2.780 etkin izin eşleşti. Haftalık sayfalar ve sınav analizi de geçti.
- Üç şifreli dosyanın SHA-256 özetleri korundu. Kurtarma LIMITED kaldı. On belirsiz aktarım, 115, yeni paket ve anahtarın ayrı harici teyidi, sorumlular ve yayın onayı açık. 146 sürüyor, 147 başlatılmadı. Canlı, uzak test ve tarayıcı kontrolü yapılmadı.
