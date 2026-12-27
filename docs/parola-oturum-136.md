# 136 · Parola ve oturum akışları

27 Aralık 2026 · [staging 204e168](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/204e16816bfb848beb3b961fd85de3474c33a2a0) · Katman bazında kontroller tamamlandı. Uygulama kodu ve şema değişmedi.

## Staging Supabase

Üç SQL testi yalnızca geçici kurum ve hesaplarda çalıştı. Her işlem ROLLBACK ile kapatıldı. Oturum işlevlerine sentetik parola özeti verildi. Parola üretimi ve form davranışı ayrı sınandı.

- [İlk giriş ve sıfırlama](../tests/sql/teacher-school-access/first-login-reset.sql) ortaokul ve lisede öğrenci ve öğretmen hesaplarını yönetici işlevleriyle oluşturdu. İlk girişte değişim zorunlu oldu. Parola değişimi eski oturumu geçersiz kıldı. Yönetici sıfırlaması önceki erişimi kapattı ve tekrar zorunlu değişim istedi. Aynı sıfırlama isteğini tekrarlamak yeni parolayı ve oturumu bozmadı. Çıkıştan sonra oturum reddedildi.
- [Oturum yenileme](../tests/sql/teacher-school-access/password-rotation.sql) yönetici, öğretmen ve öğrenci için 8 saat ve 30 gün seçeneklerinde geçti. Parola değişince eski ve diğer açık oturumlar kapandı. Yeni oturum seçilen süreyi korudu. Yanlış eski parola özeti reddedildi. Kimlik çakışmasında önceki oturum korundu.
- [Çıkış ve süre sonu](../tests/sql/teacher-school-access/session-revocation.sql) çıkış yapılan oturumu ve süresi dolan oturumu reddetti. Normal çıkış diğer oturumu kapatmadı. Yetki kaldırılınca öğrenci verisi, hesap pasife alınınca oturum erişimi engellendi.

## API ve tarayıcı

- 22 dosyada 199 Vitest testi geçti. API testlerinde taklit veritabanı yanıtlarıyla ilk giriş koruması, eski çerezin reddi ve yeni çerezin geçerliliği doğrulandı. Sıfırlamada 24 karakterlik geçici parola ilk başarılı yanıtta verildi. Tekrar yanıtında gösterilmedi.
- Ek yerel Chromium kontrolünde iki kademede öğretmen ve öğrenci formlarında sekiz farklı parola üretildi. Gizleme çalıştı. Parolalar yerel depolama ve oturum depolamasında görülmedi.
- Beş Playwright senaryosu yerel Supabase sağlayıcılı derlemede sentetik API yanıtlarıyla geçti. [Tek gösterim](../e2e/admin-account-reset-request.pw.ts) öğrenci ve öğretmen için onay, kapatma ve kayıp yanıttan sonra tekrar denemeyi kapsadı. [Beni hatırla](../e2e/remember-login.pw.ts) 390 ve 1440 pikselde varsayılan olarak kapalıydı. [İlk giriş ve çıkış](../e2e/first-login-logout.pw.ts) iki tercihte de eşleşmeyen parolaları durdurdu. Hesap değişimi, çıkış ve yenileme sonrası e-posta ve parola alanları boştu.
- Yeni Playwright dosyasının TypeScript kontrolü ve Vite derlemesi geçti. Vite 500 kB paket uyarısı verdi. Sabit staging adresi 204e168 READY olarak doğrulandı. Uzak web formundan gerçek çerezle uçtan uca oturum açılmadı. Tarayıcı parola yöneticisinin otomatik doldurması sınanmadı.

## Kayıt kontrolü

Önce ve sonra 13 kullanıcı, 13 kimlik bilgisi, 4 zorunlu değişim, 21 oturum, 15 iptal edilmiş oturum, 31 denetim kaydı, 11 öğrenci ve 47 ödev vardı. Test kurumları kalmadı. Mevcut hesaplarda işlem yapılmadı. Canlıya erişilmedi. Sırada 137 var.
