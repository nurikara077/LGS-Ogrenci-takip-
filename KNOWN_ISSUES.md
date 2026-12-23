# Tarhan360 – Bilinen sorunlar ve doğrulama bekleyen konular

Son değerlendirme 23 Aralık 2026. Bir konuyu kapatırken tarihi, ortamı, kanıtı ve ilgili sürümü ekle. İnceleme bekleyen bir uyarıyı doğrulanmış hata olarak raporlama.

| Konu | Son gözlem | Kapanış ölçütü | Görev |
| --- | --- | --- | --- |
| Öğrenci kaynakları ve ana kartlar · Karar bekliyor | [068 raporu](docs/dal-incelemesi-068.md) · Okul portalında ders ve metin filtresi yok. Haftalık ve genel ilerleme ölçümleri farklı. | Arama, haftalık gösterim ve mobil düzen kararlarını kaydet. Görsel arşiv kararına kadar dalları koru. | 058, 068 |
| 055 son kabul · Kapandı | 22 Aralık 2026 · Yerel staging 8caf7bc. İlk turdaki iki zaman aşımı tam tekrarda görülmedi. | [Son kabul](docs/son-kabul-055.md) geçti. Paket boyutu uyarısı sürüyor. check-049 çalıştırılırken PASS 051 çıktısını doğrula. | 055 |
| API testleri | 22 Aralık 2026 · Yerel staging, 9c484a8 tabanında [055](docs/son-kabul-055.md) sırasında görülen 17 hata giderildi. | Kapandı. Yetki beklentileri korundu. [18/18 ve genişletilmiş 113/113](CHANGELOG.md). | 060 |
| Plan ve rapor testleri | 22 Aralık 2026 · Yerel staging, 7e0c005 tabanı. Gün dağılımı, rol başlığı ve hedef beklentileri güncellendi. | Kapandı. [70/70 Vitest, 7/7 Playwright](CHANGELOG.md). | 061 |
| Ödev sayfa kilitleri | 22 Aralık 2026 · Yerel staging, 0e8c97f tabanı. Dördüncü istekten sonra önceki kitaba dönüş önbellekten karşılanıyor. | Kapandı. [T14](CHANGELOG.md) eski sınıf yanıtının kaydı açmadığını ve atama sonrasında kilitlerin yenilendiğini doğruladı. | 062 |
| Eski öğrenci paneli yönlendirme testi · Kapandı | 22 Aralık 2026 · [054 bulgusu](docs/dal-incelemesi-054.md) 83727c0 üzerinde tekrarlandı. Test artık panel hazır olunca çıktıyı okuyor. | [Yönlendirme, menü ve stil beklentileri ile 107 hedefli kontrol geçti](CHANGELOG.md). | 059 |
| Ödev işlevleri · Kurulum düzeltildi | 22 Aralık 2026 · [050 bulgusu](docs/yetki-incelemesi-050.md) 053 ile kapandı. Üretilen pakette üç çağrı geçti. Test projesindeki altı imza doğru. | [İzin kontrolü](CHANGELOG.md) yeni kurulumlarda çalışır. Mevcut canlı izinler ayrı onayla doğrulanmalı. | 050, 053 |
| Açılış maliyeti · Kapandı | 21 Aralık 2026 · 14daaa5 ile logo 51.248 bayta indi. Yönetici açılışı 5 → 4 API isteği. | [Üç panelin karşılaştırması ve kademe kontrolleri](docs/performans-046.md) geçti. İlk modül açılışında ek indirme olabilir. | 046 |
| LGS önceki sınav karşılaştırması · Kapandı | 21 Aralık 2026 · 30c3ef7 üzerinde 021 son kabulünde arama ve eğitim yılı birlikte uygulandığında 40 → 48 için +8 görüldü. | [İlk görünür geçerli sınav, eksik oturum ve filtre sıfırlama testleri](CHANGELOG.md) geçti. | 045 |
| Belge puanı sıralaması · Kapandı | 21 Aralık 2026 · 5d62cc6 üzerinde 020 son kabulünde 460 puanlı iki öğrenci 14 ve 13 netle aynı puan sırasını aldı. | [Sınıf ve kurum rapor testleri](CHANGELOG.md) geçti. | 044 |
| Excel tekrar yükleme · Kapandı | 21 Aralık 2026 · Test geçişi 20261221194014 ile eski ortaokul içeriği ve farklı başlıklı aynı YKS grubu reddedildi. | [Geri alınan SQL testi](tests/sql/staging-duplicate-exam-batches.sql) geçti. 019 son kabulü 7a05f81 üzerinde 21 Aralık 2026 tarihinde geçti. | 043 |
| YKS belge puanı · Kapandı | 21 Aralık 2026 · f04e918 üzerinde 018 son kabulünde hatalı puan gizlendi, geçerli puanlar ve netler korundu. | [Beş türde sınır ve iki aşamalı okuma testleri](CHANGELOG.md) geçti. | 042 |
| Storage yedeği · Kapandı | 21 Aralık 2026 · CLI erişimi hâlâ sınırlı. Panelden indirilen PDF yedeklendi. | [Yerel geri yükleme](DATABASE_CHANGES.md) sırasında nesne yolu, sınav bağlantısı, boyut, ETag ve SHA-256 doğrulandı. | 041 |
| LGS son kabulü · Kapandı | 21 Aralık 2026 · Test sürümü 08b7f9f üzerinde 038–040 birlikte doğrulandı. | [Ders, oturum, toplam ve geçersiz kayıt kontrolleri](CHANGELOG.md) geçti. | 017 |
| LGS soru sınırı · Kapandı | 5 kaydın 30 ders satırında sınır aşımı sürüyor. Kayıtlar korundu. | Kartlarda net yerine uyarı gösteriliyor. Geçersiz sonuçlar karşılaştırma dışı. [Kontroller](CHANGELOG.md) | 038 |
| LGS oturumları · Kapandı | Oturum netleri detay, sıralama ve analizde ayrı gösteriliyor. | Doğru ve yanlışlardan hesaplanan toplam yuvarlanıyor. [Kontroller](CHANGELOG.md) | 039 |
| Sınav deposu testleri · Kapandı | 21 Aralık 2026 · 029’daki 19 hata 040 ile giderildi. Yapılandırma işlevi eklendi ve testler arası eşleştirme bağımlılığı kaldırıldı. | 51 test normal ve iki karışık sırada geçti. [029 karşılaştırması](CHANGELOG.md) kurum, rol ve kademe kontrollerinin korunduğunu doğruladı. | 029, 040 |
| Günlük dağılım ve kontrol tarihi · Kapandı | 036 ile iki panel ortak dağılım kullanıyor. Kontrol ve teslim tarihleri ayrıldı. | Haftalar arası ve aynı gün örnekleri doğrulandı. [Sonuçlar](CHANGELOG.md) | 036 |
| Güncel haftalık plan kartları · Kapandı | 037 ile karma hedefler ve geç tamamlanma dahil ödev durumları eşitlendi. | Sıfır hedefler gizli. [Sonuçlar](CHANGELOG.md) | 037 |
| Kitap ilerlemesi · Kapandı | 21 Aralık 2026 · edd4d7b ve test geçişi 20261221102207 ile öğretmende eksik görünen 131 sayfa doğrulandı. | 34 ortak eşleşmede sayaçlar aynı. [Sonuçlar](CHANGELOG.md) | 034 |
| Öğrenciye özel sayfa renkleri · Kapandı | 21 Aralık 2026 · 2f0d382 ve test geçişi 20261221103824 ile güncel öğretmen paneline sayfa takibi eklendi. | İki öğrencinin aynı kitaptaki sayfa durumları ayrıldı. [Sonuç](CHANGELOG.md) | 035 |
| Şube filtresi ve öğrenci formu · Kapandı | 21 Aralık 2026 · 013 sırasında saptanan sorun c256a76 sürümünde giderildi. Chrome testinde düzeltmeden önce tekrarlandı. Seçim artık filtrelenmiş listeyle sınırlı. | Şube, boş şube, bireysel ve arama geçişleri ile taslak iptal ve onay kontrolleri geçti. [033 doğrulaması](CHANGELOG.md) | 033 |
| Test adresinde panel seçimi · Kapandı | 21 Aralık 2026 · Staging ayarı düzeltildi. b1f97be ile sentetik kontroller geçti. Kapanışta sabit test adresinde 9c15819 hazırdı. | Kullanıcı üç rolün de test ortamında çalıştığını doğruladı. [Kanıt](CHANGELOG.md) | 031 |
| [057 yayın](docs/yayin-057.md) · Tamamlandı | [065 kurtarması](docs/kurtarma-065.md) geçti. ZIP ve anahtar aynı fiziksel diskte. | Cihaz kaybı riski sürüyor. Yeni kayıtlar için yedeği güncelle. | 056–057, 065 |
| 043 hedef uyumu · 063 uygulandı | Canlıda 057 ve [066–067](docs/yayin-066-067.md) birleşik geçişlerdir. | Geçmişi uzlaştırmadan toplu geçiş yapma. 043 doğrudan uygulanmaz. | 057, 063 |
| Yönetici · Kapandı | 22 Aralık 2026 · Yönetici Raporları başlığı gösterildi. Servis kesintisinde yetki yok mesajı çıkmadı. | [Sentetik tarayıcı kontrolü](src/tests/panel-feedback.browser.test.ts) geçti. [Sürüm kaydı](CHANGELOG.md) | 032 |
| Öğretmen · Kapandı | 22 Aralık 2026 · Aramada eşleşme ve toplam ayrıldı. Üç ödev sayacında kesinti ve gerçek sıfır değerleri ayırt edildi. | [Sentetik tarayıcı kontrolü](src/tests/panel-feedback.browser.test.ts) geçti. [Sürüm kaydı](CHANGELOG.md) | 032 |
| Haftalık plan · Kapandı | 036 ve 037 sonrası güncel iki panelde günlük sayfa ile toplam soru ve süre birlikte göründü. | [016 son kabulü](CHANGELOG.md) güncel panellerde geçti. Eski ekranın T08 testi bu kabul kapsamında çalıştırılmadı. | 016 |
| Öğrenci · Kapandı | 22 Aralık 2026 · Boş kademe listesi, erişim reddi ve hizmet kesintisi farklı mesajlarla gösterildi. | [Sentetik tarayıcı kontrolü](src/tests/panel-feedback.browser.test.ts) geçti. [Sürüm kaydı](CHANGELOG.md) | 032 |
| Canlıya özgü önceki bulgular | Önceki incelemede üç değişken arama yolu ve 19 tabloda istemci rollerine TRUNCATE, TRIGGER ve REFERENCES izinleri görüldü. Testte bu izinler yok. | [064 izin provası](docs/izin-provasi-064.md) 38 MAINTAIN dahil 152 izni kaldırdı. 057 ile canlıda doğrulandı. Test SQL dosyasını canlıda kullanma. | 007 |
| İşlev izinleri | Önceki canlı incelemede rls_auto_enable için iki istemci uyarısı vardı. Testte bu işlev yok. | 057 canlıda istemci ve PUBLIC erişimini kaldırdı. ensure_rls tetikleyicisini koru. | 007–008 |
| Satır güvenliği | Bazı tablolarda RLS etkin ve istemci politikası yok. Bu durum yalnızca sunucudan erişilen tablolarda amaçlanmış olabilir. | 057 ile 48 uygulama tablosunda canlı RLS doğrulandı. Uyarı kaldırmak için genel erişim açma. | 007–008 |
| Öğrenci ve paket SQL testleri · Kapandı | 21 Aralık 2026 · 3–4 sonrasında 4–5 ve aynı aralığın yeni istekle gönderilmesi artık beklenen hatayla reddediliyor. | İki kademede tek gecikme bildirimi ve paket onayı [yerel provada](CHANGELOG.md) geçti. Önceki bildirim sayısı farkı yeniden üretilemedi. | 030 |
| Canlı geri yükleme | 041 kapsamında şifreli yedek ve PDF yerelde doğrulandı. [049](docs/gecis-provasi-049.md) kaydedilmiş işlemlerin geri dönüşünü sentetik verilerle doğruladı. [051](docs/kurtarma-051.md) şifreli geçici dosyadan sentetik YKS özetlerini geri yükledi. Kalıcı güncel yedekten ve ayrı cihazda kurtarma açık. | Onaylı bir canlı yayın öncesinde yedek ve kurtarma durumunu ayrıca değerlendir. | [Yayın prosedürü](DEPLOYMENT.md) |

## Kapanan konular

- **011 · Test verisi ve PDF kurtarma** · 21 Aralık 2026. CLI erişimi 403 verdiği için kullanıcı PDF dosyasını kendisi indirip yerel doğrulama aracını çalıştırdı. Başarı bildirimiyle dosya kontrolü kapandı. Otomatik Storage erişimi doğrulanmadı. [Prova](DATABASE_CHANGES.md)

- **006 · Geçiş öncesi kayıtların görünümü** · 21 Aralık 2026, canlı ortam. Kullanıcı kabulü ve salt okunur sorgular öğrenci durumlarını doğruladı. Dört pasif öğrencinin açık sınıf üyeliği bulunuyor. Hesapları pasif, kademe erişimleri kapalı ve aktif öğrenci listesinde görünmüyorlar. Üyelikler değiştirilmedi. [Kontrol sonuçları](CHANGELOG.md)

- **024 · Sabit test adresi** · 20 Aralık 2026. Vercel test alan adı `staging` dalına bağlandı. Adres elle müdahale olmadan `ca40f59` sürümünden `904f003` dağıtımına geçti. [Yayın prosedürü](DEPLOYMENT.md)

- **002 · Yönetici kademe erişimi** · 20 Aralık 2026, canlı ortam. İlk incelemede ana panel görüntüsünde kademe denetimi görünmemişti. Kullanıcı daha sonra Sınıflar, Öğrenciler, Öğretmenler ve Kaynaklar bölümlerinde iki düğmeyi ve liste güncellemelerini canlı yönetici oturumunda doğruladı. Bu kabulde dağıtım sürümü yeniden doğrulanmadı. [Değişiklik geçmişi](CHANGELOG.md)

Yeni sorunlarda ilgili [görev numarasını](TASKS.md), yeniden üretme koşulunu, beklenen ve gözlenen davranışı, kullanıcı etkisini ve geçici çözümü belirt. Kişisel bilgi içeren ekran görüntülerini veya ham günlükleri ekleme.
