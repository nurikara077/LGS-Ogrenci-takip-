# 058 · Yeni sohbet için devir ve PR #73 kararı

24 Aralık 2026 · İncelenen GitHub sürümleri staging `f98a48c`, main `6ba0bcc`. Bu tarihte yalnızca belgeler güncellendi. Canlı uygulama ve veritabanları sorgulanmadı.

## Buradan başla

[AGENTS.md](../AGENTS.md) ve [proje durumu](../PROJECT_STATUS.md) ile başla. Her adımda AGENTS.md kaydını güncelle. Tek açık görev 058. Bu belge ek işlem yetkisi vermez.

## PR #73 · Güncel karar

[073](parola-duzeltme-073.md), [076](hesap-olusturma-076.md), [077](hesap-guvenligi-077.md) ve [078](hesap-dizini-078.md) sonrasında kalan yönetici sıfırlama farkı [babc48e ile testte giderildi](parola-teslimi-058.md). Sunucu üretir, yöneticiye ilk başarılı yanıtta bir kez gösterilir. Hesap sahibine güvenli teslim yöneticidedir. Yeni hesap ve pasif hesap etkinleştirme akışları bu değişikliğin dışında kaldı. [Taslak #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) main hedefli ve açık. [Önceki eksikler](pr-73-kapsam-058.md) için [079](eski-parola-079.md) uygulandı. Kullanıcı kararıyla eski ortak parola beklemeden reddediliyor. 60 günlük geçiş başlatma. Yönetici sayacı ve kurtarma doğrulandı. [079 sonrası son kontrolde](pr-73-kabul-079-sonrasi.md) kişi kendi parolasını değiştirdiğinde eski çerez yenilenmediği için #73 açık kaldı. İlk iş oturum yenileme eksikliğini ele almak. Onaysız kapatma, birleştirme veya yayın yapma.

| Konu | Doğrulanmış durum |
| --- | --- |
| İlk giriş ve eski yollar | [073](parola-duzeltme-073.md) geçici parolayı doğruluyor. Eski sıfırlama yolları kapalı kalmalı. |
| Yeni hesap | [076](hesap-olusturma-076.md) dört eski giriş noktasında sunucuda rastgele parola üretir. Güncel [kademe ekranı](../src/components/admin/AdminSchoolWorkspace.tsx) ayrı bir akıştır. |
| Eksik parola kaydı | [077](hesap-guvenligi-077.md) ile iki rolde eksik ve mevcut kayıtlar için dört yalıtılmış kurtarma senaryosu geçti. Mevcut yordam eksik kaydı oluşturuyor, eski oturumları iptal ediyor. İkinci bir kurtarma yolu gerekmiyor. |
| Giriş öncesi görünürlük | [078](hesap-dizini-078.md) ile eski liste isteği 403 dönüyor. Önbellek yeni sürüm açıldığında ilgili tarayıcıda temizleniyor. 315 hedefli test ve üç rolde sentetik Chrome kontrolü geçti. |
| babc48e öncesindeki teslim farkı | [Yönetim ekranı](../src/components/admin/AdminLifecyclePanel.tsx) parolayı tarayıcıda üretebiliyor veya yöneticinin girmesine izin veriyor. Kaydetmeden önce not edilmesini istiyor ve başarıda formu temizliyor. [Sunucu](../api/_lib/adminLifecyclePreview.ts) parolayı özetleyerek veritabanına iletiyor. [PR kodu](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/api/auth.ts) sıfırlama parolasını sunucuda üretip başarılı kaydı doğruladıktan sonra no-store yanıtında döndürüyor. |

## 058 kapsamında kalan temizlik

1. [26 dal silindi](dal-temizligi-058.md). [#88, #90, #91 ve #103 kapatıldı](pr-son-kontrol-058.md). GitHub’da 49 dal kaldı. 47 çalışma dalını koru. İlk listeyi yeniden silme işlemi için kullanma. Yerel Git yedeği başka bir bilgisayarda bulunmayabilir.
2. [068](dal-incelemesi-068.md) kapsamındaki altı dal için kaynak arama ve ders filtresi, haftalık veya genel ilerleme, mobil düzen, önizleme arşivi ve isteğe bağlı Excel test girdisi kararlarını kaydet. Güvenlik geçmişini koru. Diğer dallarda yeni bir silme onayı yok.
3. [058 envanterini](temizlik-058.md) güncel kodda yeniden tara. Önceki beş aday QuickSwitchModal, StudentOverdueTasksView, ClassAnalytics, educationDatabaseClient ve supabaseUsersRepository. Son ikisinin tanılama ve kurtarma işlevini kontrol et. 078 ile preAuthQuickMenu artık açılışta kullanılıyor. Eski sınıflandırmaya dayanarak kaldırma.
4. motion, autoprefixer ve @google/genai kullanımlarını ve Vite’ın iki listede tanımlanmasını yeniden incele. Önceki ek TypeScript taramasındaki 94 tanıyı yeniden ölç. Onaylı grupları ayrı ayrı temiz kurulum, test, derleme ve ilgili ekranlarla doğrula. 070 genel SQL örneğindeki sınıf aktarımı ve öğretmen etkinleştirme kontrollerini ayrı izle. Paket boyutu uyarısını da raporla.

## Son kabul ve olası yayın

- Main’e aktarılmamış uygulama işleri [073](parola-duzeltme-073.md), [074](ogretmen-onayi-074.md), [075](pdf-kayit-075.md), [076](hesap-olusturma-076.md) ve [078](hesap-dizini-078.md). 077 incelemedir. 058 parola teslimi de main’e aktarılmadı. 079 da yalnızca staging’de. Son doğrulanmış test uygulaması 0452284. Belge commit’i ile dağıtım kimliğini ayrı kontrol et.
- Son değişikliklerden sonra tüm otomatik testleri, TypeScript ve iki derlemeyi, üç paneli, oturumları, yetkileri ve değişen ekranları staging’de yeniden doğrula. Önceki hedefli testler yeni tam kabul yerine geçmez.
- Son Git farkında tek sürümlü geçiş [074](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql). Testte uygulandı. [Geri dönüş](staging-migrations/rollback-074.sql), [veritabanı kaydı](../DATABASE_CHANGES.md) ve [yayın prosedürünü](../DEPLOYMENT.md) kontrol et. Yayın öncesi güncel farkı ve izinleri yeniden değerlendir.
- Yeni açık onay olmadan canlıya bağlanma, main’i değiştirme veya geçiş uygulama. Onaylı yayın hazırlığında veritabanı ve dosya yedeğinin güncelliğini, bağımsız kurtarma kopyasını ve ayrı anahtarı, yalıtılmış geri yükleme ve geçiş provasını doğrula. [065 provası](kurtarma-065.md) geçti. Önceki harici kopya istisnası yeni yayın için onay sayılmaz.
- Yayın onaylanır ve kontroller geçerse kayıtları koruyarak dal eşitlemesi, Vercel hedefi, üç panel ve veri bütünlüğü kontrolünü tamamla. Her görev için proje hafızasını güncelle ve ayrı rapor ver.
