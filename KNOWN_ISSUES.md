# Tarhan360 – Bilinen sorunlar ve doğrulama bekleyen konular

Son değerlendirme 21 Aralık 2026. Bir konuyu kapatırken tarihi, ortamı, kanıtı ve ilgili sürümü ekle. İnceleme bekleyen bir uyarıyı doğrulanmış hata olarak raporlama.

| Konu | Son gözlem | Kapanış ölçütü | Görev |
| --- | --- | --- | --- |
| Canlıya özgü önceki bulgular | Önceki incelemede üç değişken arama yolu ve 19 tabloda istemci rollerine TRUNCATE, TRIGGER ve REFERENCES izinleri görüldü. Testte bu izinler yok. | Olası canlı işlem için ayrı onayla işlevleri, tetikleyicileri ve izinleri yeniden değerlendir. Test SQL dosyasını canlıda kullanma. | 007 |
| İşlev izinleri | Önceki canlı incelemede rls_auto_enable için iki istemci uyarısı vardı. Testte bu işlev yok. | Ayrı onayla istemci ve PUBLIC çalıştırma izinlerini değerlendir. ensure_rls tetikleyicisini koru. | 007–008 |
| Sınav testleri | examResultsRepository.test.ts içinde değişiklik öncesi ve sonrası 19 hata. Supabase taklidinde productionSchoolPortalEnabled eksik. | Eksik taklidi ve bağımsız liste beklentilerini incele, testleri yeniden çalıştır. | 029 |
| Satır güvenliği | Bazı tablolarda RLS etkin ve istemci politikası yok. Bu durum yalnızca sunucudan erişilen tablolarda amaçlanmış olabilir. | Tablo bazında beklenen erişimi doğrula. Uyarı kaldırmak için genel erişim açma. | 007–008 |
| Öğrenci SQL senaryosu | Yerel student-portal.sql provasında 3–4 ve 4–5 sayfaları çakıştı (LGS_PAGE_OVERLAP). İkinci giriş yalnızca 5. sayfayla yinelenince test şemasına uyarlanan yerel provada gecikme bildirimi sayısı beklentisi karşılanmadı. | Kayıt ve bildirim davranışını eksiksiz sentetik şemada incele. Uygulama hatası olduğu doğrulanmadı. | 030 |
| Canlı geri yükleme | 011 yalnızca test verilerini kapsadı. Canlı ortamda geri yükleme doğrulanmadı. | Onaylı bir canlı yayın öncesinde yedek ve kurtarma durumunu ayrıca değerlendir. | [Yayın prosedürü](DEPLOYMENT.md) |

## Kapanan konular

- **011 · Test verisi ve PDF kurtarma** · 21 Aralık 2026. CLI erişimi 403 verdiği için kullanıcı PDF dosyasını kendisi indirip yerel doğrulama aracını çalıştırdı. Başarı bildirimiyle dosya kontrolü kapandı. Otomatik Storage erişimi doğrulanmadı. [Prova](DATABASE_CHANGES.md)

- **006 · Geçiş öncesi kayıtların görünümü** · 21 Aralık 2026, canlı ortam. Kullanıcı kabulü ve salt okunur sorgular öğrenci durumlarını doğruladı. Dört pasif öğrencinin açık sınıf üyeliği bulunuyor. Hesapları pasif, kademe erişimleri kapalı ve aktif öğrenci listesinde görünmüyorlar. Üyelikler değiştirilmedi. [Kontrol sonuçları](CHANGELOG.md)

- **024 · Sabit test adresi** · 20 Aralık 2026. Vercel test alan adı `staging` dalına bağlandı. Adres elle müdahale olmadan `ca40f59` sürümünden `904f003` dağıtımına geçti. [Yayın prosedürü](DEPLOYMENT.md)

- **002 · Yönetici kademe erişimi** · 20 Aralık 2026, canlı ortam. İlk incelemede ana panel görüntüsünde kademe denetimi görünmemişti. Kullanıcı daha sonra Sınıflar, Öğrenciler, Öğretmenler ve Kaynaklar bölümlerinde iki düğmeyi ve liste güncellemelerini canlı yönetici oturumunda doğruladı. Bu kabulde dağıtım sürümü yeniden doğrulanmadı. [Değişiklik geçmişi](CHANGELOG.md)

Yeni sorunlarda ilgili [görev numarasını](TASKS.md), yeniden üretme koşulunu, beklenen ve gözlenen davranışı, kullanıcı etkisini ve geçici çözümü belirt. Kişisel bilgi içeren ekran görüntülerini veya ham günlükleri ekleme.
