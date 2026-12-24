# 080 · Parola değişiminde oturum yenileme

24 Aralık 2026 · Yalnız staging. [079 sonrası bulgu](pr-73-kabul-079-sonrasi.md) için portalın normal ve zorunlu parola değişimi ele alındı.

[API](../api/auth.ts) imzalı çerezden kullanıcıyı ve oturum kimliğini alır. [Sunucu](../api/_lib/portalSession.ts) yeni bir UUID üretir. [SQL](../supabase/migrations/20261224071514_portal_rotate_password.sql) aynı işlemde eski parola özetini ve oturumu doğrular, parolayı değiştirir, başlatan ve diğer oturumları iptal eder, yeni oturumu açar. İlk süreden (8 saat veya 30 gün) tercih belirlenir. İstek gövdesi tercihi değiştiremez. Başarıdan sonra imzalı HttpOnly çerez verilir. Yanıt bağlantı nedeniyle kaybolursa yeni parolayla giriş gerekir.

- [API testlerinde](../api/_lib/passwordRotation.test.ts) gerçek imza ve işleyici, taklit RPC ile kullanıldı. Yönetici, öğretmen ve öğrenci için iki tercihte de eski çerezle geri yükleme, parola değişikliği ve korumalı API denetimi 401 döndü. Yeni çerez geri yükleme ve erişim denetiminden geçti. Kalıcı çerez 2.592.000 saniye, diğerinde Max-Age yok.
- [SQL provası](../tests/sql/teacher-school-access/password-rotation.sql) PGlite ve test Supabase üzerinde altışar senaryoda geçti. Yanlış özet reddedildi. Kimlik çakışmasında işlem geri alındı. Başarıda eski ve ikinci oturum reddedildi. Yeni oturum ve süresi doğrulandı. Diğer hesaplar korundu. İşlemler geri alındı, sentetik kullanıcı kalmadı.
- 21 dosyada 350 hedefli test, TypeScript, Vite ve sunucu derlemesi geçti. Vite 500 kB paket uyarısı verdi. Tam paket ve gerçek hesapla uçtan uca parola değişikliği çalıştırılmadı.

[c2e663d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/c2e663d39106222a3d3d8e7a846f6314c402dc18) sabit test adresinde READY olarak doğrulandı. Sağlık ve veritabanı 200, oturumsuz geri yükleme ve parola değişimi 401 döndü. Çerez verilmedi. GitHub Actions kaydı görülmedi. #73 açık.
