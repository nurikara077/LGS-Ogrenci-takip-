# 214 · Öğrenci tesliminde kayıp yanıt

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

Sunucu aynı işlem kimliği ve aynı içerik için önceki sonucu döndürüyor. Eski form kapanınca bu kimlik kayboluyordu. [Öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) artık belirsiz kalan işlemin kimliğini açık profilin belleğinde tutuyor. Hesap, kademe, öğrenci ve gönderilen alanlar eşleşirse aynı kimlikle tekrar deneniyor. Kesin başarı sonrasında kimlik siliniyor.

Yanıt kesilirse, yanıt kimliği uyuşmazsa veya 15 saniye dolarsa başarı gösterilmez. Öğrenci bilgileri değiştirmeden **Tekrar dene** seçeneğini kullanabilir. Otomatik gönderim yoktur. 400, 401, 403 ve 409 yanıtları sunucunun reddi olarak ayrı gösterilir.

## Doğrulama

- [Chrome senaryoları](../src/tests/scope-transitions-133.browser.test.ts) · Üç hedefli test geçti. İlk kayıt sonrası bağlantı kesildi, form kapatılıp açıldı, yanlış kimlikli yanıt reddedildi ve doğrulanmış tekrarda başarı gösterildi. Ayrı testte 15 saniye boyunca ikinci istek çıkmadı. Onaydan sonra aynı değerlerle yeni çalışmaya farklı kimlik verildi. Profil geçişi testi de geçti. Dosyadaki diğer 45 test filtre dışıydı.
- student-school-portal, studentSchoolPreview ve student-study-periods-167 testleri 21/21 geçti. TypeScript kontrolü ve üretim derlemesi başarılı. Büyük paket uyarısı sürüyor.
- [Bellek içi SQL testi](../tests/sql/student-retry-214.cjs) · Proje kökünde @electric-sql/pglite ile node tests/sql/student-retry-214.cjs çalıştırılır. Depodaki school_study_and_overdue_notifications.sql içinden öğrenci yazma işlevi kullanıldı. Şema ve görünürlük yardımcıları sentetiktir. İlk işlem tamamlanıp yanıtı atıldı. Tekrar önceki sonucu döndürdü. Aynı kimlikle 16 soru gönderildiğinde PT409 alındı.

| Kademe | Çalışma | Soru | Dakika | Teslim | Bildirim | İşlem kaydı |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ortaokul | 1 | 15 | 8 | 1 | 1 | 1 |
| Lise | 1 | 15 | 8 | 1 | 1 | 1 |

## Sınırlar

Sayfa yenilenirse, profil kapanırsa veya kademe değiştirilirse bellek temizlenir. Bu durumda yeni girişten önce çalışma geçmişi kontrol edilmeli. Değiştirilmiş içerik ayrı işlemdir. Notlar ve istek kimlikleri kalıcı tarayıcı depolamasına yazılmaz. SQL provası soru hedefli ödevle sınırlıdır. Tam test paketi, gerçek hesap ve fiziksel cihaz sınanmadı. Uzak veritabanı veya şema değiştirilmedi.

Sıradaki görev 215 · Öğretmen toplu ödevinde tekrar deneme.
