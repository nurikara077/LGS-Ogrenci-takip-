# 058 · Yeni sohbet için devir ve PR #73 kararı

24 Aralık 2026 · İncelenen GitHub sürümleri staging `f98a48c`, main `6ba0bcc`. Bu tarihte yalnızca belgeler güncellendi. Canlı uygulama ve veritabanları sorgulanmadı.

## Buradan başla

[AGENTS.md](../AGENTS.md) ile [proje durumunu](../PROJECT_STATUS.md) ve diğer hafıza dosyalarını oku. Güncel GitHub uçlarını, yerel değişiklikleri ve PR durumunu yeniden kontrol et. Eski raporlar yazıldıkları tarihin durumunu gösterir. [Görev listesinde](../TASKS.md) tek açık numara **058**. Aşağıdaki adımlar plan ve karar noktalarıdır. Bu devir uygulama, silme, PR kapatma, veritabanına yazma veya yayın izni vermez.

**İlk karar** — Kademe yönetiminde öğretmen ve öğrenci parolası sıfırlanırken geçici parola sunucuda üretilip yalnızca başarılı işlemden sonra yetkili yöneticiye bir kez gösterilsin mi? Öneri bu yöntemi kullanmak. Yeni hesap oluşturma ve pasif hesabı yeniden etkinleştirme akışlarının aynı değişikliğe dahil edilip edilmeyeceğini ayrıca netleştir.

## Tek açık taslak [PR #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73)

Kaynak `security/auth-first-login-hardening-20261101` · `89f05b615b94aab4d1bd379dae01c3e3df3aa806` · hedef main. İnceleme tamamlandı. Taslak birleştirilmedi ve kapatılmadı. Eski PR’ı doğrudan birleştirmeden kalan ihtiyacı güncel kademe yönetiminde ele al.

| Konu | Doğrulanmış durum |
| --- | --- |
| İlk giriş ve eski yollar | [073](parola-duzeltme-073.md) geçici parolayı doğruluyor. Eski sıfırlama yolları kapalı kalmalı. |
| Yeni hesap | [076](hesap-olusturma-076.md) dört eski giriş noktasında sunucuda rastgele parola üretir. Güncel [kademe ekranı](../src/components/admin/AdminSchoolWorkspace.tsx) ayrı bir akıştır. |
| Eksik parola kaydı | [077](hesap-guvenligi-077.md) ile iki rolde eksik ve mevcut kayıtlar için dört yalıtılmış kurtarma senaryosu geçti. Mevcut yordam eksik kaydı oluşturuyor, eski oturumları iptal ediyor. İkinci bir kurtarma yolu gerekmiyor. |
| Giriş öncesi görünürlük | [078](hesap-dizini-078.md) ile eski liste isteği 403 dönüyor. Önbellek yeni sürüm açıldığında ilgili tarayıcıda temizleniyor. 315 hedefli test ve üç rolde sentetik Chrome kontrolü geçti. |
| Kalan fark | [Yönetim ekranı](../src/components/admin/AdminLifecyclePanel.tsx) parolayı tarayıcıda üretebiliyor veya yöneticinin girmesine izin veriyor. Kaydetmeden önce not edilmesini istiyor ve başarıda formu temizliyor. [Sunucu](../api/_lib/adminLifecyclePreview.ts) parolayı özetleyerek veritabanına iletiyor. [PR kodu](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/api/auth.ts) sıfırlama parolasını sunucuda üretip başarılı kaydı doğruladıktan sonra no-store yanıtında döndürüyor. |

**Teslim sorumluluğu** — Yöneticiye gösterim ile hesap sahibine teslim ayrı adımlardır. Taslakta otomatik e-posta veya SMS teslimi doğrulanmadı. Öneri, yöneticinin alıcı kimliğini doğrulayıp kurumun onaylı özel kanalını kullanması. Kanal ve uygulama kararı henüz verilmedi.

### Karar sonrasında kabul ölçütleri

- Yetkili kurum, kademe, hedef rol ve etkinlik kısıtlarını koru. Eksik ve mevcut parola kaydıyla öğrenci ve öğretmeni, yetkisiz yöneticiyi ve başarısız kayıtları sentetik verilerle dene.
- Sunucuda üretim seçilirse geçici değeri yalnızca doğrulanan ilk başarıda göster. Pencere kapanınca temizle. Günlük, tarayıcı deposu, profil, denetim kaydı, hata ve tekrar yanıtlarında düz metin bulunmamalı.
- [Mevcut yordamın](staging-migrations/admin_school_lifecycle.sql) istek kimliği ve parola parmak izi kontrollerini koru. Aynı isteğin tekrarında yeni rastgele değer üretiminin çakışmaya veya ikinci parola değişimine yol açmadığını dene. Yanıt kaybolursa yöneticiye güvenli yeniden sıfırlama seçeneği sun. Eski oturum iptali ve zorunlu ilk değişimi yeniden doğrula.
- Önce yalıtılmış testler, sonra onaylı test ortamı ve üç rolün kabulü. #73 için kalan farkın sonucunu kaydet. Kapatma kararı ayrıca alınmalı.

## 058 kapsamında kalan temizlik

1. [26 dal silindi](dal-temizligi-058.md). [#88, #90, #91 ve #103 kapatıldı](pr-son-kontrol-058.md). GitHub’da 49 dal kaldı. 47 çalışma dalını koru. İlk listeyi yeniden silme işlemi için kullanma. Yerel Git yedeği başka bir bilgisayarda bulunmayabilir.
2. [068](dal-incelemesi-068.md) kapsamındaki altı dal için kaynak arama ve ders filtresi, haftalık veya genel ilerleme, mobil düzen, önizleme arşivi ve isteğe bağlı Excel test girdisi kararlarını kaydet. Güvenlik geçmişini koru. Diğer dallarda yeni bir silme onayı yok.
3. [058 envanterini](temizlik-058.md) güncel kodda yeniden tara. Önceki beş aday QuickSwitchModal, StudentOverdueTasksView, ClassAnalytics, educationDatabaseClient ve supabaseUsersRepository. Son ikisinin tanılama ve kurtarma işlevini kontrol et. 078 ile preAuthQuickMenu artık açılışta kullanılıyor. Eski sınıflandırmaya dayanarak kaldırma.
4. motion, autoprefixer ve @google/genai kullanımlarını ve Vite’ın iki listede tanımlanmasını yeniden incele. Önceki ek TypeScript taramasındaki 94 tanıyı yeniden ölç. Onaylı grupları ayrı ayrı temiz kurulum, test, derleme ve ilgili ekranlarla doğrula. 070 genel SQL örneğindeki sınıf aktarımı ve öğretmen etkinleştirme kontrollerini ayrı izle. Paket boyutu uyarısını da raporla.

## Son kabul ve olası yayın

- Main’e aktarılmamış uygulama işleri [073](parola-duzeltme-073.md), [074](ogretmen-onayi-074.md), [075](pdf-kayit-075.md), [076](hesap-olusturma-076.md) ve [078](hesap-dizini-078.md). 077 incelemedir. Son doğrulanmış test uygulaması 8653541. Belge commit’i ile dağıtım kimliğini ayrı kontrol et.
- Son değişikliklerden sonra tüm otomatik testleri, TypeScript ve iki derlemeyi, üç paneli, oturumları, yetkileri ve değişen ekranları staging’de yeniden doğrula. Önceki hedefli testler yeni tam kabul yerine geçmez.
- Son Git farkında tek sürümlü geçiş [074](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql). Testte uygulandı. [Geri dönüş](staging-migrations/rollback-074.sql), [veritabanı kaydı](../DATABASE_CHANGES.md) ve [yayın prosedürünü](../DEPLOYMENT.md) kontrol et. Yayın öncesi güncel farkı ve izinleri yeniden değerlendir.
- Yeni açık onay olmadan canlıya bağlanma, main’i değiştirme veya geçiş uygulama. Onaylı yayın hazırlığında veritabanı ve dosya yedeğinin güncelliğini, bağımsız kurtarma kopyasını ve ayrı anahtarı, yalıtılmış geri yükleme ve geçiş provasını doğrula. [065 provası](kurtarma-065.md) geçti. Önceki harici kopya istisnası yeni yayın için onay sayılmaz.
- Yayın onaylanır ve kontroller geçerse kayıtları koruyarak dal eşitlemesi, Vercel hedefi, üç panel ve veri bütünlüğü kontrolünü tamamla. Her görev için proje hafızasını güncelle ve ayrı rapor ver.
