# 058 · Yeni sohbet için devir ve PR #73 kararı

24 Aralık 2026 · [090](yayin-kabul-090.md) kapsamında staging c648385 ve test dağıtımı eşleşti. Canlıya dokunulmadı.

## Buradan başla

[AGENTS.md](../AGENTS.md) ve [proje durumu](../PROJECT_STATUS.md) ile başla. Her adımda AGENTS.md kaydını güncelle. 058 açık. [092](cevrimdisi-kontrol-092.md) ertelendi. Kullanıcı yeni yedek almadan devam etmek istiyor. [093](sql-gecis-plani-093.md) çevrimdışı SQL planı tamamlandı. 094 önerisi yönetici erişimi ve güvenli parola teslim planı. Bu belge ek işlem yetkisi vermez.

## PR #73 · Güncel karar

[073](parola-duzeltme-073.md), [076](hesap-olusturma-076.md), [077](hesap-guvenligi-077.md) ve [078](hesap-dizini-078.md) sonrasında kalan yönetici sıfırlama farkı [babc48e ile testte giderildi](parola-teslimi-058.md). Sunucu üretir, yöneticiye ilk başarılı yanıtta bir kez gösterilir. Hesap sahibine güvenli teslim yöneticidedir. Yeni hesap ve pasif hesap etkinleştirme akışları bu değişikliğin dışında kaldı. [Taslak #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) main hedefliydi ve birleştirilmeden kapatıldı. [Önceki eksikler](pr-73-kapsam-058.md) için [079](eski-parola-079.md) uygulandı. Kullanıcı kararıyla eski ortak parola beklemeden reddediliyor. 60 günlük geçiş başlatma. Yönetici sayacı ve kurtarma doğrulandı. [079 sonrası son kontrolde](pr-73-kabul-079-sonrasi.md) kişi kendi parolasını değiştirdiğinde eski çerez yenilenmediği için #73 açık kaldı. [080](oturum-yenileme-080.md) bu eksikliği testte giderdi. [Son kabul](pr-73-kapanis-058.md) geçti. Açık PR kalmadı. [Altı dal incelendi](alti-dal-son-kontrol-058.md). [Kod taraması](kod-taramasi-058.md) tamamlandı.

| Konu | Doğrulanmış durum |
| --- | --- |
| İlk giriş ve eski yollar | [073](parola-duzeltme-073.md) geçici parolayı doğruluyor. Eski sıfırlama yolları kapalı kalmalı. |
| Yeni hesap | [076](hesap-olusturma-076.md) dört eski giriş noktasında sunucuda rastgele parola üretir. Güncel [kademe ekranı](../src/components/admin/AdminSchoolWorkspace.tsx) ayrı bir akıştır. |
| Eksik parola kaydı | [077](hesap-guvenligi-077.md) ile iki rolde eksik ve mevcut kayıtlar için dört yalıtılmış kurtarma senaryosu geçti. Mevcut yordam eksik kaydı oluşturuyor, eski oturumları iptal ediyor. İkinci bir kurtarma yolu gerekmiyor. |
| Giriş öncesi görünürlük | [078](hesap-dizini-078.md) ile eski liste isteği 403 dönüyor. Önbellek yeni sürüm açıldığında ilgili tarayıcıda temizleniyor. 315 hedefli test ve üç rolde sentetik Chrome kontrolü geçti. |

## 058 kapsamında kalan temizlik

1. [26 dal silindi](dal-temizligi-058.md). [#88, #90, #91 ve #103 kapatıldı](pr-son-kontrol-058.md). [#73 de kapatıldı](pr-73-kapanis-058.md). GitHub’da 49 dal kaldı. 47 çalışma dalını koru. İlk listeyi yeniden silme işlemi için kullanma. Yerel Git yedeği başka bir bilgisayarda bulunmayabilir.
2. [068](dal-incelemesi-068.md) kapsamındaki altı dalın [son karşılaştırması](alti-dal-son-kontrol-058.md) geçti. [081](ogrenci-kaynak-arama-081.md) ile kaynak arama ve ders filtresi testte tamamlandı. [082](ogrenci-ilerleme-082.md) ilerleme göstergelerini ayırdı. [084](arsiv-excel-084.md) ile iki dalın kararları kaydedildi. Güvenlik geçmişini koru. Diğer dallarda yeni bir silme onayı yok.
3. [Güncel tarama](kod-taramasi-058.md) tamamlandı. Öğrenci menüleri telefonda tek sütun. [083](ogrenci-kartlari-083.md) ile 375, 768 ve 1440 px görsel kontrolü tamamlandı. Mevcut yerleşimi ve sabit Excel girdisini koru. Yedi önizleme yerel ZIP içinde doğrulandı. Kaynak dalı koru.
4. [085](temizlik-085.md) ile onaylanan üç arayüz ve üç paket kaldırıldı. Vite tekilleştirildi. İki sunucu yardımcısını ve preAuthQuickMenu dosyasını koru. Vite sunucuda kullanılıyor. Ek TypeScript kontrolünde 94 tanı ve istemci derlemesinde boyut uyarısı sürdü. 085 kapsamında temiz kurulum, 68 hedefli test, TypeScript ve derleme geçti. Onaylanan silmeleri tekrarlama. 070 genel SQL örneğindeki sınıf aktarımı ve öğretmen etkinleştirme kontrollerini ayrı izle.

## Son kabul ve olası yayın

- Main’e aktarılmamış uygulama işleri [073](parola-duzeltme-073.md), [074](ogretmen-onayi-074.md), [075](pdf-kayit-075.md), [076](hesap-olusturma-076.md) ve [078](hesap-dizini-078.md). 077 incelemedir. 058 parola teslimi de main’e aktarılmadı. 079 ve [080](oturum-yenileme-080.md) da yalnızca staging’de. 081, 082 ve 085 de yalnız testte. Son doğrulanan dağıtım c648385, uygulama adf25d0 ile aynı. Belge commit’i ile dağıtım kimliğini ayrı kontrol et.
- [086](son-kabul-086.md) incelemesi tamamlandı. Kabul açık. [087](parola-testleri-087.md) ile üç eski parola testi güncellendi ve geçti. [088](gecis-uyumu-088.md) ile 074 uyumu doğrulandı. 074 için ham dosya yerine şemaya uygun üreticiyi kullan. Staging’de tekrar uygulama. [089](rls-089.md) ile üç özel tabloda RLS açıldı. [090](yayin-kabul-090.md) ile 086 bulguları kapandı. [091](kurtarma-hazirligi-091.md) ile yedek hazırlığı değerlendirildi. Kullanıcı ZIP ve 065 anahtarının ayrı güvenli ortamlarda saklandığını teyit etti. 092 için 066–067 öncesi ZIP bütünlüğü ve farkın geri yüklenmesi doğrulanmadı. Anahtarı sohbete veya depoya ekleme. 057 ve 066–067 birleşik geçmişini dikkate al. 089 zaten karşılanmış olabilir. Beş dosyayı topluca çalıştırma. 070 yerel denemesi tetikleyici ve varsayılanlar tamamlanınca geçti. Değişmeyen kontrolleri gereksiz yere tekrarlama.
- [074](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql), [080](../supabase/migrations/20261224071514_portal_rotate_password.sql), [081](../supabase/migrations/20261224073221_student_book_search.sql), [082](../supabase/migrations/20261224074143_student_progress_snapshot.sql) ve [089](../supabase/migrations/20261224182526_enable_private_portal_rls.sql) geçişleri testte uygulandı. [Geri dönüş](staging-migrations/rollback-074.sql), [veritabanı kaydı](../DATABASE_CHANGES.md) ve [yayın prosedürünü](../DEPLOYMENT.md) kontrol et. Yayın öncesi güncel farkı ve izinleri yeniden değerlendir.
- Yeni açık onay olmadan canlıya bağlanma, main’i değiştirme veya geçiş uygulama. Onaylı yayın hazırlığında veritabanı ve dosya yedeğinin güncelliğini, bağımsız kurtarma kopyasını ve ayrı anahtarı, yalıtılmış geri yükleme ve geçiş provasını doğrula. [065 provası](kurtarma-065.md) geçti. Önceki harici kopya istisnası yeni yayın için onay sayılmaz.
- Yayın onaylanır ve kontroller geçerse kayıtları koruyarak dal eşitlemesi, Vercel hedefi, üç panel ve veri bütünlüğü kontrolünü tamamla. Her görev için proje hafızasını güncelle ve ayrı rapor ver.
