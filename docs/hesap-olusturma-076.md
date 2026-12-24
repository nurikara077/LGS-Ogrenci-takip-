# 076 · Eski hesap oluşturma yollarında geçici parola

23 Aralık 2026 · [058 bulgusu](temizlik-058.md) · [073 ilk giriş kuralları](parola-duzeltme-073.md) · Uygulama sürümü [d096677](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d09667712a83a86e0c888a0082a737198780631e)

## Değişiklik

- auth API içindeki create-student ve create-user ile data API içindeki supabase-teacher-create ve Ogretmenler/create yolları sunucuda her yeni hesap için 18 kriptografik rastgele bayttan 24 karakterlik geçici parola üretir. İstemci başlangıç parolasını belirleyemez.
- Kimlik bilgisi kaydına tuzlu PBKDF2 özeti yazılır. İlk girişte parola değişikliği zorunludur. Düz metin yalnızca başarılı yeni hesap yanıtında profilden ayrı iletilir. Yanıt no-store olarak işaretlenir. Mevcut öğretmen bulunduğunda parola verilmez veya yenilenmez.
- Eski öğretmen ve öğrenci ekranları parolayı oluşturma penceresinde gösterir. Yanıt eksikse uyarı görünür ve kopyalama kapatılır. Eski arayüz açık kalmışsa hesap oluşturmadan önce yenilenmelidir. Kademe portalının mevcut akışı ve erişim kuralları değiştirilmedi.

## Doğrulama

- Yalıtılmış testlerde 21 dosyada 349 test geçti. Rastgele üretim, parola ve özet eşleşmesi, profil ayrımı, ilk giriş, yetki reddi, mevcut hesap ve eski öğretmen işlemleri kontrol edildi. İlk tip kontrolünde eksik yanıt alanı bulundu, düzeltildi. Tekrarlanan testler, TypeScript, Vite ve sunucu derlemesi geçti. Vite 500 kB üzerindeki parçalar için uyarı verdi. Tam paket çalıştırılmadı. Uygulama commit’i için GitHub Actions çalışması görülmedi.
- Vercel test projesinde sabit alan adı staging dalına bağlı. dpl_J8hSftX8oBpNwaBCfnV9hd9X1rKu dağıtımı READY, commit d096677. [Test adresinde](https://lgs-ogrenci-takip-staging.vercel.app) /api/health ve /api/db-health HTTP 200 döndürdü. /api/auth GET isteğini beklendiği gibi HTTP 405 ile reddetti.
- Eski yolların davranışı sentetik verilerle sınandı. Test sitesinde portal ayarı değiştirilmedi, gerçek hesap oluşturulmadı ve oturumlu uçtan uca giriş yapılmadı. Sağlık kontrolü salt okunurdu. SQL geçişi, mevcut hesap güncellemesi veya canlı işlem yok.
- 058 temizlik kararı ve PR #73 değerlendirmesi ayrı tutuldu. Geri dönüş gerekirse sabit parola üreten eski akışı etkinleştirmeden kademe portalı kısıtlarını koruyun.
