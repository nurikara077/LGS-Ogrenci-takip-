# Tarhan360 – Bilinen sorunlar ve doğrulama bekleyen konular

Son değerlendirme 21 Aralık 2026. Bir konuyu kapatırken tarihi, ortamı, kanıtı ve ilgili sürümü ekle. İnceleme bekleyen bir uyarıyı doğrulanmış hata olarak raporlama.

| Konu | Son gözlem | Kapanış ölçütü | Görev |
| --- | --- | --- | --- |
| Açılış maliyeti · Kapandı | 21 Aralık 2026 · 14daaa5 ile logo 51.248 bayta indi. Yönetici açılışı 5 → 4 API isteği. | [Üç panelin karşılaştırması ve kademe kontrolleri](docs/performans-046.md) geçti. İlk modül açılışında ek indirme olabilir. | 046 |
| LGS önceki sınav karşılaştırması · Kapandı | 21 Aralık 2026 · 30c3ef7 üzerinde 021 son kabulünde arama ve eğitim yılı birlikte uygulandığında 40 → 48 için +8 görüldü. | [İlk görünür geçerli sınav, eksik oturum ve filtre sıfırlama testleri](CHANGELOG.md) geçti. | 045 |
| Belge puanı sıralaması · Kapandı | 21 Aralık 2026 · 5d62cc6 üzerinde 020 son kabulünde 460 puanlı iki öğrenci 14 ve 13 netle aynı puan sırasını aldı. | [Sınıf ve kurum rapor testleri](CHANGELOG.md) geçti. | 044 |
| Excel tekrar yükleme · Kapandı | 21 Aralık 2026 · Test geçişi 20261221194014 ile eski ortaokul içeriği ve farklı başlıklı aynı YKS grubu reddedildi. | [Geri alınan SQL testi](tests/sql/staging-duplicate-exam-batches.sql) geçti. 019 son kabulü 7a05f81 üzerinde 21 Aralık 2026 tarihinde geçti. | 043 |
| YKS belge puanı · Kapandı | 21 Aralık 2026 · f04e918 üzerinde 018 son kabulünde hatalı puan gizlendi, geçerli puanlar ve netler korundu. | [Beş türde sınır ve iki aşamalı okuma testleri](CHANGELOG.md) geçti. | 042 |
| Storage yedeği · Kapandı | 21 Aralık 2026 · CLI erişimi hâlâ sınırlı. Panelden indirilen PDF yedeklendi. | [Yerel geri yükleme](DATABASE_CHANGES.md) sırasında nesne yolu, sınav bağlantısı, boyut, ETag ve SHA-256 doğrulandı. | 041 |
| LGS son kabulü · Kapandı | 21 Aralık 2026 · Test sürümü 08b7f9f üzerinde 038–040 birlikte doğrulandı. | [Ders, oturum, toplam ve geçersiz kayıt kontrolleri](CHANGELOG.md) geçti. | 017 |
| LGS soru sınırı · Kapandı | 5 kaydın 30 ders satırında sınır aşımı sürüyor. Kayıtlar korundu. | Kartlarda net yerine uyarı gösteriliyor. Geçersiz sonuçlar karşılaştırma dışı. [Kontroller](CHANGELOG.md) | 038 |
| LGS oturumları · Kapandı | Oturum netleri detay, sıralama ve analizde ayrı gösteriliyor. | Doğru ve yanlışlardan hesaplanan toplam yuvarlanıyor. [Kontroller](CHANGELOG.md) | 039 |
| Sınav deposu testleri · Kapandı | Eksik yapılandırma işlevi ve testler arasında taşınan eşleştirme giderildi. | 51 depo testi normal ve karışık sırada geçti. [Sonuçlar](CHANGELOG.md) | 040 |
| Günlük dağılım ve kontrol tarihi · Kapandı | 036 ile iki panel ortak dağılım kullanıyor. Kontrol ve teslim tarihleri ayrıldı. | Haftalar arası ve aynı gün örnekleri doğrulandı. [Sonuçlar](CHANGELOG.md) | 036 |
| Güncel haftalık plan kartları · Kapandı | 037 ile karma hedefler ve geç tamamlanma dahil ödev durumları eşitlendi. | Sıfır hedefler gizli. [Sonuçlar](CHANGELOG.md) | 037 |
| Kitap ilerlemesi · Kapandı | 21 Aralık 2026 · edd4d7b ve test geçişi 20261221102207 ile öğretmende eksik görünen 131 sayfa doğrulandı. | 34 ortak eşleşmede sayaçlar aynı. [Sonuçlar](CHANGELOG.md) | 034 |
| Öğrenciye özel sayfa renkleri · Kapandı | 21 Aralık 2026 · 2f0d382 ve test geçişi 20261221103824 ile güncel öğretmen paneline sayfa takibi eklendi. | İki öğrencinin aynı kitaptaki sayfa durumları ayrıldı. [Sonuç](CHANGELOG.md) | 035 |
| Şube filtresi ve öğrenci formu · Kapandı | 21 Aralık 2026 · 013 sırasında saptanan sorun c256a76 sürümünde giderildi. Chrome testinde düzeltmeden önce tekrarlandı. Seçim artık filtrelenmiş listeyle sınırlı. | Şube, boş şube, bireysel ve arama geçişleri ile taslak iptal ve onay kontrolleri geçti. [033 doğrulaması](CHANGELOG.md) | 033 |
| Test adresinde panel seçimi · Kapandı | 21 Aralık 2026 · Staging ayarı düzeltildi. b1f97be ile sentetik kontroller geçti. Kapanışta sabit test adresinde 9c15819 hazırdı. | Kullanıcı üç rolün de test ortamında çalıştığını doğruladı. [Kanıt](CHANGELOG.md) | 031 |
| Yönetici | Raporlar ekranında öğretmen başlığı var. Yetki servisi 503 verdiğinde doğrulama hatasıyla birlikte yetki bulunamadığı yazıyor. | Role uygun başlığı ve kesintide yetkisizlik bildirilmediğini doğrula. | 032 |
| Öğretmen | Boş arama sonucunda başlık toplamı gösteriyor. Ödev özeti alınamadığında üç sayaç boş, yalnızca birinde açıklama var. | Toplamı ve eşleşen sayıyı ayır, kesinti açıklamasının tüm sayaçları kapsadığını doğrula. | 032 |
| Haftalık plan · Kapandı | 036 ve 037 sonrası güncel iki panelde günlük sayfa ile toplam soru ve süre birlikte göründü. | [016 son kabulü](CHANGELOG.md) güncel panellerde geçti. Eski ekranın T08 testi bu kabul kapsamında çalıştırılmadı. | 016 |
| Öğrenci | Boş kademe listesi ve servis kesintisi aynı profil uyarısını gösteriyor. | Bağlantı hatası ile etkin profil bulunmaması ayırt edilebilmeli. | 032 |
| Canlıya özgü önceki bulgular | Önceki incelemede üç değişken arama yolu ve 19 tabloda istemci rollerine TRUNCATE, TRIGGER ve REFERENCES izinleri görüldü. Testte bu izinler yok. | Olası canlı işlem için ayrı onayla işlevleri, tetikleyicileri ve izinleri yeniden değerlendir. Test SQL dosyasını canlıda kullanma. | 007 |
| İşlev izinleri | Önceki canlı incelemede rls_auto_enable için iki istemci uyarısı vardı. Testte bu işlev yok. | Ayrı onayla istemci ve PUBLIC çalıştırma izinlerini değerlendir. ensure_rls tetikleyicisini koru. | 007–008 |
| Sınav testleri | examResultsRepository.test.ts içinde değişiklik öncesi ve sonrası 19 hata. Supabase taklidinde productionSchoolPortalEnabled eksik. | Eksik taklidi ve bağımsız liste beklentilerini incele, testleri yeniden çalıştır. | 029 |
| Satır güvenliği | Bazı tablolarda RLS etkin ve istemci politikası yok. Bu durum yalnızca sunucudan erişilen tablolarda amaçlanmış olabilir. | Tablo bazında beklenen erişimi doğrula. Uyarı kaldırmak için genel erişim açma. | 007–008 |
| Öğrenci SQL senaryosu | Görev 015 sırasında advanced-homework.sql aynı aralığı yeni istekle tekrar yollayınca LGS_PAGE_OVERLAP ile durdu. Geçici kopyada beklenen ret doğrulanınca paket onayı geçti. Yerel student-portal.sql provasında 3–4 ve 4–5 sayfaları çakıştı (LGS_PAGE_OVERLAP). İkinci giriş yalnızca 5. sayfayla yinelenince test şemasına uyarlanan yerel provada gecikme bildirimi sayısı beklentisi karşılanmadı. | Kayıt ve bildirim davranışını eksiksiz sentetik şemada incele. Uygulama hatası olduğu doğrulanmadı. | 030 |
| Canlı geri yükleme | 011 yalnızca test verilerini kapsadı. Canlı ortamda geri yükleme doğrulanmadı. | Onaylı bir canlı yayın öncesinde yedek ve kurtarma durumunu ayrıca değerlendir. | [Yayın prosedürü](DEPLOYMENT.md) |

## Kapanan konular

- **011 · Test verisi ve PDF kurtarma** · 21 Aralık 2026. CLI erişimi 403 verdiği için kullanıcı PDF dosyasını kendisi indirip yerel doğrulama aracını çalıştırdı. Başarı bildirimiyle dosya kontrolü kapandı. Otomatik Storage erişimi doğrulanmadı. [Prova](DATABASE_CHANGES.md)

- **006 · Geçiş öncesi kayıtların görünümü** · 21 Aralık 2026, canlı ortam. Kullanıcı kabulü ve salt okunur sorgular öğrenci durumlarını doğruladı. Dört pasif öğrencinin açık sınıf üyeliği bulunuyor. Hesapları pasif, kademe erişimleri kapalı ve aktif öğrenci listesinde görünmüyorlar. Üyelikler değiştirilmedi. [Kontrol sonuçları](CHANGELOG.md)

- **024 · Sabit test adresi** · 20 Aralık 2026. Vercel test alan adı `staging` dalına bağlandı. Adres elle müdahale olmadan `ca40f59` sürümünden `904f003` dağıtımına geçti. [Yayın prosedürü](DEPLOYMENT.md)

- **002 · Yönetici kademe erişimi** · 20 Aralık 2026, canlı ortam. İlk incelemede ana panel görüntüsünde kademe denetimi görünmemişti. Kullanıcı daha sonra Sınıflar, Öğrenciler, Öğretmenler ve Kaynaklar bölümlerinde iki düğmeyi ve liste güncellemelerini canlı yönetici oturumunda doğruladı. Bu kabulde dağıtım sürümü yeniden doğrulanmadı. [Değişiklik geçmişi](CHANGELOG.md)

Yeni sorunlarda ilgili [görev numarasını](TASKS.md), yeniden üretme koşulunu, beklenen ve gözlenen davranışı, kullanıcı etkisini ve geçici çözümü belirt. Kişisel bilgi içeren ekran görüntülerini veya ham günlükleri ekleme.
