# 085 · Kullanılmayan arayüzler ve bağımlılıklar

24 Aralık 2026 · Başlangıç [staging e12b19e](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e12b19eb563fc13105e2fc3993019a2aaa8cc8f2). Kapsam [058 taramasında](kod-taramasi-058.md) belirlenen ve kullanıcı tarafından onaylanan üç arayüz, üç paket ve Vite tekrar kaydı.

## Değişiklik

- QuickSwitchModal, StudentOverdueTasksView ve ClassAnalytics kaldırıldı. Çalışan ekranlarda bu bileşenleri çağıran kod yoktu. Eski sürümlerin sabit dosya kimliklerini içeren kurtarma betiği korunuyor.
- [Paket listesinden](../package.json) motion, @google/genai ve autoprefixer çıkarıldı. [Sunucu](../server.ts) Vite kullandığı için Vite yalnızca dependencies içinde kaldı. Kilit dosyasından 41 paket kaydı çıktı. Kalan paketlerin sürümleri ve bütünlük değerleri aynı.
- [educationDatabaseClient](../api/_lib/educationDatabaseClient.ts), [supabaseUsersRepository](../api/_lib/supabaseUsersRepository.ts) ve giriş öncesi hızlı menü değişmedi. Veritabanı, kayıtlar, ortam ayarları ve dallar değişmedi.

## Doğrulama

Yalıtılmış dizinde npm ci ile 434 paket kuruldu. npm ls --depth=0 geçti. Üç paket kurulumda yok. 15 dosyada 68 hedefli test geçti. Hızlı menü, gezinme, öğrenci ödev kartları ve listeleri, öğretmen sınıf durumu, gecikme sayıları ve rapor filtreleri kapsandı.

Standart TypeScript denetimi ve istemci ile sunucu derlemeleri geçti. App 658,53 kB ve ExcelJS 940,03 kB ile 500 kB uyarısı sürüyor. Kullanılmayan sembollere ilişkin ek denetim ve tam kabul tekrarlanmadı. 058 kapsamında ayrıca izlenecek.

Geri dönüş gerekirse uygulama değişikliğinin beş dosyasını başlangıç sürümünden geri yükleyip temiz kurulum ve etkilenen kontrolleri çalıştırın. SQL geri dönüşü yok.

## Test yayını

[adf25d0](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/adf25d0faeca2d97fafa152913f331eff9584cc6) için lgs-ogrenci-takip-staging projesinin staging dağıtımı READY durumuna geçti. [Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) aynı dağıtımı sundu (dpl_3i7tdicjeff2fXfH9tvDUjKG9CBL). Ana sayfa, /api/health ve /api/db-health HTTP 200 döndü. Test veritabanı kontrolü salt okunurdu. İki kritik dosya Git üzerinden başlangıçla yeniden karşılaştırıldı, fark yok.

Doğrudan dal kaydında GitHub Actions çalışması bulunmadı. CI çekme istekleri için tanımlı. Oturum açılarak üç panel kabulü yapılmadı. Bu adım 058 kapsamında. Canlıya erişilmedi.
