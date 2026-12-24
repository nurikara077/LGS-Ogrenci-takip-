# 079 · Eski ortak parola ve hesap kurtarma

24 Aralık 2026 · [Staging uygulaması 0452284](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/04522842fb46d37bf69a1ad89a027d738d6f88ba) · [Önceki kapsam kontrolü](pr-73-kapsam-058.md)

## Karar ve kullanım

Kullanıcı eski ortak parolanın hemen devre dışı bırakılmasını istedi. Bu nedenle #73 taslağındaki 60 günlük geçiş başlatılmadı. [Sunucu](../api/auth.ts) bu değeri tüm rollerde giriş için, ayrıca mevcut ve yeni parola olarak reddediyor. Yönetici için yapılandırılmış alternatif doğrulama da bu değeri kabul edemiyor. Ret yanıtı normal hatalı girişle aynı. Parola özetleri değiştirilmedi, hesaplar pasifleştirilmedi ve toplu oturum iptali yapılmadı. Kişisel parolalar korunuyor.

İki kademe yetkisi olan yönetici [Öğrenciler veya Öğretmenler](../src/components/admin/AdminSchoolWorkspace.tsx) bölümünde **Sayıyı göster** düğmesini kullanır. İki ekran da aynı kurum toplamını verir. [Sunucu](../api/_lib/adminSchoolPreview.ts) yöneticinin kurumunu oturumdan alır ve kademe yetkilerini denetler. Öğretmen, öğrenci ve tek kademeli yönetici kurum toplamına erişemez.

[Sayaç](../api/_lib/retiredPasswordCount.ts) aktif öğrenci ve öğretmen hesaplarını 50’şer kişilik gruplarda kontrol eder. Yönetici hesapları, pasif hesaplar ve parola kaydı olmayanlar sayılmaz. Kimlik, ad, parola ve özet gönderilmez. Kullanıcıya yalnızca toplam sayı gösterilir. Eksik veya hatalı okumada sayı gösterilmez. Hesap sayısı arttıkça kontrol süresi uzayabilir. Büyük kurum yük testi yapılmadı.

## Kurtarma

Kullanıcının kimliğini doğrulayan yetkili yönetici [geçici şifre oluşturur](parola-teslimi-058.md). Geçici parola başarılı işlemden sonra bir kez gösterilir ve yönetici tarafından özel kanaldan iletilir. İlk girişte değişiklik gerekir. Parola sıfırlaması ilgili hesabın eski oturumlarını iptal eder. Sayaç güncel sonucu kullanıcının isteğiyle yeniden hesaplar.

## Doğrulama

- 20 dosyada 344 hedefli test geçti. Üç rolde eski ortak parola reddi, kişisel parolalar, iki rolde kurtarma, tek kullanımlık gösterim, yetki sınırları, eksik okuma, sayfalama ve sıfır sonucu sınandı. İlk TypeScript kontrolünde sayaç bileşeninin key tipi eksikti. Düzeltme sonrası TypeScript, testler, Vite ve sunucu derlemesi geçti. Vite 500 kB üzerindeki parçalar için uyarı verdi.
- Bellekte PGlite üzerinde mevcut ve eksik kimlik kayıtlarıyla öğrenci ve öğretmen kurtarması dört senaryoda geçti. Tekrarlanan sıfırlamada ilk değer korundu. Önceki oturum, ilk değişim sonrası geçici parola ve başka hesabın etkilenmediği kontrol edildi. İşlemler geri alındı, örnek kullanıcı kalmadı.
- [Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) staging 0452284, dağıtım dpl_5qA6PEbVRKhCFwta8EP9wwRPpMqK READY. Gerçek sağlık istekleri HTTP 200, uygulama oturumu olmadan sayaç isteği HTTP 401 döndürdü. Chrome’da dağıtılmış arayüz üzerinde öğrenci ve öğretmen ekranlarında sentetik yönetici ve taklit veri yanıtlarıyla sayının gösterimi, hata, yenileme, kurtarma, tek gösterim ve sıfır sonucu geçti.
- Gerçek kullanıcıyla giriş, gerçek kurum toplamı, uzak parola sıfırlaması ve tam test paketi sınanmadı. Uygulama commit’i için GitHub Actions çalışması görülmedi. SQL geçişi veya uzak kayıt değişikliği yapılmadı. Canlıya bağlanılmadı. PR #73 açık, 058 kapsamında kabul kararı gerekiyor.
