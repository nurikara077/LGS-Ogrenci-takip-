# 212 · Oturum doğrulama süresi

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

İlk oturum isteğinin başlamasından itibaren 12 saniye içinde yanıtın tamamı alınamazsa istek iptal edilir. Bu değer bir mühendislik tercihidir. Panelin veya tüm statik dosyaların 12 saniyede açılacağı anlamına gelmez. Uygulama paketi yüklenirken geçen süre de ilk isteğin süresinden sayılır.

- Öğrenci, öğretmen ve yönetici doğrulama bitmeden panel içeriğini görmez.
- Ağ hatası veya zaman aşımında Tekrar dene aynı sayfada yeni bir kontrol başlatır. Otomatik tekrar yapılmaz. Oturum değişiminde önceki kontrol iptal edilir ve eski yanıt dikkate alınmaz.
- Geçerli ve etkin hesap mevcut yetki kontrollerinden geçer. HTTP 401 mevcut giriş akışını kullanır.

## Yerel doğrulama

- Vitest 5 dosyada 34/34 geçti. startup-session, session-scope-consistency, remembered-session, student-dashboard-app-routing ve module-scroll-consistency çalıştırıldı.
- Yerel üretim derlemesi ve 320 × 680 Chrome, sentetik API ile 4/4 geçti. Yanıtsız istek, çevrimdışı istek ve sekmeler arası oturum değişimi sonrasında 401 giriş ekranına döndü. Dördüncü senaryoda çevrimdışı durumdan sonra başarılı doğrulama öğrenci profil seçimini açtı. Her senaryoda bir başarısız veya iptal edilmiş istek ve bir yeni kontrol gözlendi.
- TypeScript ve üretim derlemesi geçti. 500 kB üzeri paket uyarısı sürüyor. Tam test paketi, gerçek hesap ve fiziksel cihaz bu turda sınanmadı. SQL değişmedi.

Sonraki görev 213, sonradan yüklenen panel dosyalarının hata yönetimidir.
