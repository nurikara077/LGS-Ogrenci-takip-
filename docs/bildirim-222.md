# 222 · Bildirimden ilgili kayda dönüş

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212) · [Bildirim kapsamı ve okuma işlemleri](bildirimler-135.md)

## Hedefler

| Bildirim | Öğrenci | Öğretmen |
| --- | --- | --- |
| Yeni ödev | Atanan ödev | Gönderilmiyor |
| Tamamlanan ödev | Öğretmenin onayladığı ödev | Öğrencinin teslim ettiği ödev |
| Geciken ödev | Kendi ödevi | Yetkili olduğu ödev |
| Çalışma girildi | Gönderilmiyor | Bağlı ödev veya bağımsız çalışma |
| Duyuru | Metin | Metin |

[Ortak bildirim penceresinde](../src/components/common/SchoolNotifications.tsx) Ödevi aç veya Kaydı aç ile salt okunur ayrıntı görüntülenir. Arkadaki ekran ve açık form korunur. Tarayıcıda Geri, Bildirimlere dön veya Escape ile listeye dönülür. Yeni bir bildirim üste eklense bile seçili satırın konumu ve düğme odağı korunur. Kaydı açmak, Okundu işlemini başlatmaz.

## Erişim ve sınırlar

[Sunucu](../api/_lib/schoolNotificationTarget.ts) hedefi oturumdaki kurum, kullanıcı, kademe ve bildirim kimliğiyle çözer. Öğrenci veya ödev kimliği istemciden kabul edilmez. Ödevin atama haftasında kullanıcının okuyabildiği sayfalar taranır. Yalnız eşleşen kaydın ayrıntıları döner. Silinen, erişimi kapanan veya doğrulanamayan hedefte nedenleri açıklayan ortak mesaj gösterilir.

[Bağımsız çalışma bildirimi](staging-migrations/school_study_and_overdue_notifications.sql) doğrudan çalışma kimliği taşımıyor. [Tablo tanımlarında](schema-recovery/staging/tables.sql) iki kaydın oluşturulma zamanı aynı işlemde now() ile atanıyor. Aynı kurum, kademe, öğrenci ve tam zaman damgası için tek bir bağımsız kayıt aranır. Yakın saatle eşleştirme yapılmaz. Kayıt silinmişse, eşleşme belirsizse veya [yetkili günlük listede](../supabase/migrations/20261230140000_teacher_day_study.sql) yer almıyorsa ayrıntı açılmaz. Günlük liste en fazla 300 kayıt içerir.

## Testler

- [Sunucu testleri](../api/_lib/schoolNotificationTarget.test.ts) dahil altı dosyada 22 test geçti. İki rolde erişim kaybı, silinme, başka kimlik, bağımsız çalışma eşleşmesi ve ikinci sayfadaki 501. ödev sınandı.
- [Chromium](../src/tests/scope-transitions-133.browser.test.ts) ile öğrenci ve öğretmen için 35 bildirimlik listede ayrıntı, erişilemeyen kayıt, Geri, düğme, Escape, listeye yeni satır eklenmesi ve odak doğrulandı. İki senaryo derlenmiş stillerle ve yalın test ortamında geçti.
- Sentetik yanıtlar kullanıldı. Gerçek hesapla uzak kayıt açılmadı. Veritabanına yazılmadı, SQL değişmedi ve bildirim gönderilmedi.

Sırada 223 var.
