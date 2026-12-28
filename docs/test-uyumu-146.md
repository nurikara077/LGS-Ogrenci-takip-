# 146 · Test veritabanı uyumluluğu ve yürütücü yetkisi

**Karar · 20261228114602 mevcut haliyle teste uygulanmamalı.** [Yalıtılmış kabul](odev-gecis-146.md) farklı bir kaynak sürümüne ait. Bu inceleme testte 42501 oluştuğunu kanıtlamaz.

28 Aralık 2026, 11.52–11.54 Türkiye saati · staging 522570c · PostgreSQL 17.11. Yerel bağlantı adı ve kimliği ile CLI hedefi eşleşti. Yalnız lgs-takip-staging projesinin varsayılan veritabanında açık proje kimliği ve --read-only ile SELECT çalıştırıldı. CLI bu test projesinin kendi varsayılan dalını production olarak etiketliyor. Uygulamanın canlı projesine bağlanılmadı. transaction_read_only açık. Sistem katalogları ve geçiş geçmişi okundu. Hesap, öğrenci ve ödev verileri alınmadı.

## [İleri SQL](../database/reconcile/20261228114602_homework_dispatch.sql) karşılaştırması

122, 125, 126 ve 134-A sürümleri geçmişte mevcut. Son kayıt 20261227103317. 20261226224500 taslağı ve 20261228114602 yok. Dört yeni yardımcı adı boş. Beş işlevin imzası, sahibi, SECURITY DEFINER niteliği, jsonb dönüşü ve beklenen yapılandırması eşleşti. Dört çağıranın her birinde tek beklenen çağrı bulundu.

| İşlev | SQL dosyasındaki SHA-256 ile karşılaştırma |
| --- | --- |
| teacher_assignment_create | Eşleşti |
| student_portal_write | Eşleşti |
| teacher_homework_approval | Ham özet farklı. Test metnini CRLF biçimine çevirince eşleşti. |
| teacher_homework_manage | Ham, LF ve CRLF özetleri farklı. Neden açık. |
| assessment_rpc | Ham, LF ve CRLF özetleri farklı. Neden açık. |

İlk koruma assessment_rpc gövdesi ve izinleri nedeniyle durur. anon ve authenticated genel yordamı çalıştıramıyor. service_role doğrudan EXECUTE sahibi. postgres bu rolün izinlerini devralıyor ve etkin EXECUTE sahibi. Geçiş her ikisinde de bu yetkinin kapalı olmasını bekliyor. Testteki diğer çağrılar değerlendirilmeden bu izni kaldırmak risklidir.

## Hesap ve rol sınırı

- Gerçek sorgu rolü ve oturum rolü supabase_read_only_user. Özel şemada CREATE ve mevcut işlevlerin sahiplik yetkisi yok. Yazma oturumu açılmadığı için ileride kullanılacak oturumun kimliği ve yönetim API’sinin yazma izni doğrulanmadı.
- postgres özel şema ve dört işlevin sahibi, CREATE yetkili. Süper kullanıcı değil. cli_login_postgres bu role geçebilir. İki rol de lgs_education_runtime rolüne geçemiyor. lgs_education_runtime özel şemada USAGE sahibi, CREATE sahibi değil.
- [PostgreSQL 17 sahiplik devri koşulları](https://www.postgresql.org/docs/17/sql-alterfunction.html) sağlanmıyor. Süper kullanıcı olmayan yürütücünün yeni sahibe geçebilmesi ve yeni sahibin şemada CREATE yetkisi olması gerekiyor. Mevcut sahip yetkisini devralan, şemada oluşturabilen ve hedef role geçebilen normal rol sayısı sıfır.

## Takip

[İki işlevin farkı ve alternatif geçiş](test-gecis-146.md) yalıtılmış ortamda doğrulandı. İlk inceleme sırasındaki öneri aşağıdadır.

Yalnız yalıtılmış ortamda iki açıklanamayan gövde farkını ve service_role bağımlılıklarını incele. Teste uygun dağıtım yolunu mevcut yetkilerle prova et. Özet korumalarını atlama. Bu kontrolde SQL dosyaları, uzak roller, izinler ve veriler değiştirilmedi. Geçiş, geri dönüş ve işlevsel test çalıştırılmadı. 115 ve 146 açık, 147 beklemede.
