# 058 · Görev 079 sonrası PR #73 kabulü

24 Aralık 2026 · [Staging 1036469](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/1036469f13d368058415ad28d8c86f42162536ee) · [PR #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) · Kaynak 89f05b6, hedef main

**Karar** — Kabul tamamlanmadı. Taslak açık bırakıldı. Görev 079’daki doğrudan engelleme kararı geçerlidir. Eski parolaya 60 günlük erişim açılmayacak.

## Karşılanan ölçütler

- [079](eski-parola-079.md) ile eski ortak parola reddediliyor. Yetkili yöneticiye yalnız kurum toplamı gösteriliyor. Yönetici kurtarması, zorunlu ilk değişim ve kişisel parolayla giriş testleri geçti.
- [073](parola-duzeltme-073.md), [076](hesap-olusturma-076.md), [077](hesap-guvenligi-077.md), [078](hesap-dizini-078.md) ve [tek gösterim](parola-teslimi-058.md) kanıtları gözden geçirildi. 0452284 sonrasındaki 1036469 değişiklikleri yalnızca belgelerdi.
- 20 dosyada 344 hedefli Vitest testi yeniden geçti. Mevcut testler aşağıdaki ek PR ölçütünü doğrulamıyor.

## Açık kabul ölçütü

[PR’ın oturum testi](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/api/auth-session-invalidation.test.ts) kullanıcı kendi parolasını değiştirdiğinde önceki çerezle korumalı isteğin reddini, yeni çerezle başarıyı ve Beni hatırla seçiminin korunmasını bekliyor.

[Staging API’si](../api/auth.ts) başarılı parola değişiminde yeni oturum çerezi vermiyor. [Oturum yordamı](staging-migrations/admin_school_portal_sessions.sql) diğer oturumları iptal ediyor, işlem yapılan oturum kimliğini koruyor. [Doğrulama](../api/_lib/portalSession.ts) aynı kimliği kabul etmeye devam ediyor. Önceki çerezin bir kopyası varsa parola değişiminden sonra da kullanılabilme riski var. Yönetici sıfırlaması ise önceki oturumları iptal ediyor.

## Yalıtılmış kanıt

Bellekte PGlite ile [079 provası](eski-parola-079.md) genişletildi. Öğrenci ve öğretmen için iki farklı işlem sırası sınandı. İlk kimlik kaydının sıfırlamadan hemen önce oluşturulması ve kişisel parola değişiminin sıfırlamadan önce tamamlanması taklit edildi. Bunlar sıralı senaryolardır. Eşzamanlı iki veritabanı bağlantısı kullanılmadı.

Dört senaryoda da yönetici sıfırlaması başarılı oldu. Sıfırlama öncesi oturumdan gelen geç değişiklik kabul edilmedi. Ardından geçici parolayla iki oturum açıldı. Kullanıcı kendi parolasını değiştirince ikinci oturum reddedildi. Dördünde de işlem yapan oturumun önceki kimliği doğrulanmaya devam etti. İşlemler geri alındı, örnek kullanıcı kalmadı.

**Sonraki iş** — Yalnızca onaylı test kapsamında parola değişimiyle birlikte oturum kimliğini yenile, eski kimliği iptal et ve yeni çerezde oturum tercihini koru. Eski çerezle geri yükleme, parola değişimi ve korumalı API reddini, yeni çerezin geçerliliğini ve Beni hatırla açık/kapalı durumlarını doğrula. Sonra #73 kararını yeniden değerlendir.

Bu incelemede uygulama, PR ve SQL dosyaları değişmedi. Yalnız staging belgeleri güncellendi. Tam test paketi, derleme, tarayıcı, uzak veritabanı ve canlı kontrolleri yapılmadı.
