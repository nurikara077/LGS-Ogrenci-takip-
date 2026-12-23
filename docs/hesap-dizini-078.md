# 078 · Giriş öncesi hesap dizini kapatıldı

23 Aralık 2026 · [077 bulgusu](hesap-guvenligi-077.md) · [Staging uygulama sürümü 8653541](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8653541f708c852a0e5086b4b2052632a02035bc)

## Değişiklik

- [Kimlik doğrulama API’si](../api/auth.ts) eski dizin işlemini oturumdan bağımsız olarak veri sorgulamadan HTTP 403 ile reddediyor. Yanıtta hesap verisi yok. Önbellek politikası no-store.
- [Uygulama başlangıcı](../src/main.tsx) ana ekran yüklenmeden [eski liste anahtarını](../src/utils/preAuthQuickMenu.ts) yerel depodan kaldırıyor. Eski okuma, istek, birleştirme ve saklama yolları kaldırıldı. Oturum ve diğer önbellekler bu temizlikten etkilenmiyor.
- Temizlik tarayıcı ve adres bazında, yeni sürüm açıldığında gerçekleşir. Açık kalmış eski sekmeler yenilenmeli. Depolama engelliyse giriş engellenmez, sonraki açılışta yeniden denenir. Başka adreslerdeki ve henüz açılmayan cihazlardaki veriler uzaktan silinmedi.

## Doğrulama

- 19 dosyada 315 hedefli test geçti. Eski dizini kullanmayı bekleyen testler yeni ret ve temizlik kurallarına uyarlandı. İstek biçimleri, sorgu yapılmaması, hatalı önbellek, depolama engeli, üç rolde giriş, hatırlanan oturumun geri yüklenmesi, oturum açıkken dizin reddi ve çıkış doğrulandı.
- TypeScript, Vite ve sunucu derlemesi geçti. Vite 500 kB üzerinde paket uyarısı verdi. Tam test paketi çalıştırılmadı. Uygulama commit’i için GitHub Actions çalışması görülmedi.
- [Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) staging dalına bağlı. Vercel dpl_GHuYd8g4PGLqhy2q8hz9vk1U6L6v READY, 8653541. İki sağlık isteği HTTP 200 döndürdü. Uygulama oturumu olmadan gerçek test API’si eski dizin isteğini HTTP 403 ile reddetti. Veri alanı yoktu ve no-store doğrulandı.
- Yerel derlemede ve dağıtılan test arayüzünde Chrome ile yönetici, öğretmen ve öğrenci ayrı oturumlarda sınandı. Sentetik hesaplar ve taklit giriş yanıtları kullanıldı. Eski liste kaldırıldı, ilgisiz değer korundu, dizin isteği çıkmadı. Beni hatırla seçimi iletildi ve doğru hesapla zorunlu ilk parola değişimi ekranına ulaşıldı.
- Gerçek hesapla oturum açma, parola değişikliği, SQL geçişi, uzak kayıtlara yazma ve canlı kontrolü yapılmadı. #73 açık kaldı. Geçici parola teslim yöntemi [077 incelemesinde](hesap-guvenligi-077.md) ayrı bir karar olarak kaydedildi.
