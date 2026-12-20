# Tarhan360 – Veritabanı değişiklikleri

Test ve canlı Supabase projelerini ayrı izle. Her kayıt için tarih, ortam, geçiş adı, ilgili dosya, uygulama sonucu, veri kontrolü ve geri dönüş koşullarını yaz. Hazırlanmış SQL ile uygulanmış işlemi ayır. Gizli değerleri ve satır içeriklerini kaydetme.

## 20 Aralık 2026 – Canlı · Uygulandı

| Alan | Kayıt |
| --- | --- |
| Sürüm | `8fc74e7` |
| Supabase geçişi | `20261220191505` · `lgs_school_portal_cutover_8fc74e7` |
| Kaynak | [Birleşik paket](database/release/PORTAL.md) ve [üretici](database/release/build.py) |
| Kapsam | Oturumlar, haftalık plan uyumluluğu, sınav eşleştirme, sayfa koruması, kademe alanları, erişim, YKS ve portal işlevleri |
| Kayıt koruması | 31 tablonun eski alanları işlem içinde karşılaştırıldı. Geçiş öncesi ve sonrası temel kayıt sayıları eşleşti. |
| Erişim | 39 genel şema tablosunda satır düzeyinde güvenlik açıktı. 43 portal işlevinde doğrudan anonim veya oturum açmış istemciye çalıştırma yetkisi bulunmadı. |
| Kabul | Üç panelin sunucu sorguları salt okunur doğrulamadan geçti. Gerçek hesaplarla tarayıcı kontrolü açık. |

İlk denemede Supabase, fonksiyon tanımındaki özel oturum ayarını reddetti. İşlem geri alındı ve eski şema doğrulandı. [Ödev yordamı](database/release/portal-runtime.sql) ayarları işlem içinde değiştirip önceki kapsamı geri yükleyecek şekilde düzenlendi. Sonraki geçiş başarıyla tamamlandı.

**Yedek durumu** · Bu yayına özel açık risk kabulüyle doğrulanmış yedek olmadan geçildi. Geçişte hedef ve kayıt sayıları ayrıca denetlendi. Standart paketteki geri yükleme denetimi korundu. Bu istisna gelecekteki bir yayın için onay sağlamaz.

## Gelecek değişiklikler

- [Eski LGS paketi](database/release/README.md) ve birleşik paket ilk geçiş içindir. Güncellenmiş veritabanına yeniden uygulama. Güncel şemaya göre yalnızca gereken farkı hazırla.
- [Staging değişiklikleri](database/staging-applied/) ve [geçmiş SQL dosyaları](docs/staging-migrations/) inceleme kaynağıdır. Hedef projenin gerçek geçiş geçmişini doğrula.
- Test ortamında izinleri, veri bütünlüğünü, hata halinde geri almayı ve gerektiğinde çakışma davranışını kontrol et. Canlıya geçmeden [yayın prosedürünü](DEPLOYMENT.md) izle.
- Yedek ve dosya depolamasının geri yüklenebilirliğini ayrı doğrula. SQL işlemi tamamlandıktan sonra uygulama sürümünü geri almak veritabanını eski durumuna döndürmez.

**001** yalnızca belge değişikliğidir. Herhangi bir veritabanı işlemi gerektirmez.

## 20 Aralık 2026 – 028 · Sınıfa konu ödevi · Test ortamında uygulandı

- [Sürümlü geçiş](supabase/migrations/20261220202057_teacher_class_topic_homework.sql) mevcut ödev seçenekleri ve kayıt yordamlarını genişletir. Önceki sınıf ödevlerini, öğrenci listesinin bugünkü durumundan bağımsız olarak sınıf ödevi geçmişinden okur. Geçiş veri satırı eklemez, güncellemez veya silmez.
- Test Supabase geçiş kaydı `20261220203035` · `teacher_class_topic_homework`. Ödev, ödev testi ve sınıf atama sayıları uygulama öncesi ve sonrasında eşleşti. Okuma ve kayıt yordamlarına erişim sunucu rolüyle sınırlandı.
- Test veritabanı okuma kontrolünde örnek bir kitabın altı konusu listelendi. Önceden verilen konu kapalıydı, diğer beş konunun yayımlanmış testleri döndü. Yeni ödev yazma, yeniden gönderim ve geçmiş konu engeli yalıtılmış provada sentetik kayıtlarla doğrulandı. [SQL kabul senaryosu](tests/sql/teacher-school-access/class-topic-homework.sql)
- Geri dönüşte önce önceki uygulama derlemesini geri al. Sonra `education_teacher_assignment_options` yordamını [önceki tanımına](docs/staging-migrations/advanced_school_homework.sql), `education_teacher_assignment_create` yordamını [önceki tanımına](docs/staging-migrations/teacher_portal_assignment_preview.sql) döndür. Yalnızca bu geçişte eklenen dört özel yardımcı yordamı kaldır. Mevcut ödev kayıtlarını koru.
