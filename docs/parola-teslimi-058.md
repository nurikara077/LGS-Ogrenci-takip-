# 058 · PR #73 · Yönetici parola sıfırlaması

24 Aralık 2026 · [Staging uygulaması babc48e](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/babc48e7d6e09e717ae64e27d2b7dea5b2dafb6a) · [Devir notu](oturum-devri-058.md)

## Davranış

Yetkili yönetici kademe yönetiminde etkin öğrenci veya öğretmeni seçer, sıfırlamayı kontrol eder ve onaylar. Tarayıcı kendi parolasını gönderemez. Sunucu her işlem için kriptografik rastgele 18 bayttan 24 karakter üretir. Veritabanına yalnızca tuzlu PBKDF2 özeti ve işlem doğrulama bilgileri iletilir. Mevcut kurum, rol ve kademe izinleri, eski oturumların iptali ve ilk girişte parola değiştirme zorunluluğu korunur.

Yalnızca eşleşen ilk başarılı işlem yanıtı geçici parolayı içerir. Yanıt no-store olarak işaretlidir. Yönetici parolayı açılan pencerede görür. Alıcının kimliğini doğrulayarak özel bir kanaldan kendisi iletir. Otomatik e-posta veya SMS gönderilmez. Pencere kapanınca veya sayfadan ayrılınca değer temizlenir. Tek gösterim, bir kişinin gördüğü değeri kaydetmesini önlemez.

Aynı istek tekrarlandığında sunucu işlem kimliğine ve hedefe bağlı aynı parmak izini kullanır. Mevcut SQL yordamı kayıtlı işlem sonucunu döndürür. İkinci bir parola atanmaz veya gösterilmez. Başarılı yanıt kaybolduysa ve parola alınamadıysa listeyi yenileyip yeni bir sıfırlama başlatmak gerekir. Yeni hesap oluşturma ve pasif hesabı yeniden etkinleştirme akışları bu çalışmanın dışında kaldı.

## Kanıt

- 19 dosyada 334 hedefli Vitest testi geçti. [API testleri](../api/_lib/adminLifecyclePreview.test.ts) öğrenci ve öğretmen için üretilen parolanın özetle eşleşmesini, tekrarda gizlenmesini, yetki reddini, değiştirilmiş veya eksik yanıtı, istemciden parola reddini ve öğretmen etkinleştirmesini denetledi. TypeScript, Vite ve sunucu derlemesi geçti. Vite 500 kB üzerindeki parçalar için uyarı verdi.
- Yerel Chrome bileşeninde iki hesap türünde ilk başarı, tekrarlanan yanıt, hata ve kayıp yanıt sonrası aynı isteği yeniden gönderme olmak üzere sekiz senaryo geçti. Kapatma düğmesi ve Escape sınandı.
- Bellekte PGlite ile [yerel kurulum](../database/release/portal-check.mjs) ve [sentetik örnek](../tests/sql/teacher-school-access/admin-lifecycle.sql) kullanıldı. 077’deki yerel şema uyarlamalarıyla iki rolde eksik ve mevcut parola kayıtları sınandı. Aynı istek ve farklı özetle tekrarda ilk parola geçerli kaldı. İkinci değer ve eski oturum reddedildi. Tek kimlik kaydı ve ilk değişim işareti doğrulandı. Dört işlem geri alındı, örnek kullanıcı kalmadı.
- [Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) staging dalına bağlı. Vercel dpl_1mw9Z6kWusa1UwLUEbQ7Cx7R2uSa READY, babc48e. İki sağlık isteği HTTP 200. Dağıtılmış arayüzde Chrome ile öğrenci ve öğretmen sıfırlaması sentetik yönetici ve taklit API yanıtlarıyla geçti. Başarı öncesinde parola yoktu. Sonrasında pencere açıldı, tarayıcı deposuna yazılmadı ve kapatılınca sayfadan temizlendi.
- Gerçek hesapla uçtan uca sıfırlama, tam test paketi ve canlı kontrolü yapılmadı. Uygulama commit’i için GitHub Actions çalışması görülmedi. SQL geçişi veya uzak kayıt değişikliği yok. #73 taslağı açık. Birleştirme, kapatma ve yayın yapılmadı.
