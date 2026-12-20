# Tarhan360 – Bilinen sorunlar ve doğrulama bekleyen konular

Son değerlendirme 21 Aralık 2026. Bir konuyu kapatırken tarihi, ortamı, kanıtı ve ilgili sürümü ekle. İnceleme bekleyen bir uyarıyı doğrulanmış hata olarak raporlama.

| Konu | Son gözlem | Kapanış ölçütü | Görev |
| --- | --- | --- | --- |
| Supabase işlevleri | `set_updated_at`, `update_exam_result_import_metadata` ve `approve_exam_result_import_row` için değiştirilebilir arama yolu uyarısı var. | Bağımlılıkları incele, gerekiyorsa güvenli arama yolunu test et ve danışman sonucunu karşılaştır | 007 |
| İşlev izinleri | `rls_auto_enable` için anonim ve oturum açmış rollere ilişkin çalıştırma uyarıları var. | İşlevin sahibini, tetikleyici ilişkisini ve gerekli izinlerini doğrula. Etkisini belirlemeden izinleri değiştirme. | 007–008 |
| Satır güvenliği | Bazı tablolarda RLS etkin ve istemci politikası yok. Bu durum yalnızca sunucudan erişilen tablolarda amaçlanmış olabilir. | Tablo bazında beklenen erişimi doğrula. Uyarı kaldırmak için genel erişim açma. | 007–008 |
| Geri yükleme | Son geçişte geri yüklenebilir yedek doğrulanmadı. | Veritabanı ve yüklenmiş dosyalar için kapsamın belgelenmesi ve yalıtılmış geri yükleme kanıtı | 010–011 |

## Kapanan konular

- **006 · Geçiş öncesi kayıtların görünümü** · 21 Aralık 2026, canlı ortam. Kullanıcı kabulü ve salt okunur sorgular öğrenci durumlarını doğruladı. Dört pasif öğrencinin açık sınıf üyeliği bulunuyor. Hesapları pasif, kademe erişimleri kapalı ve aktif öğrenci listesinde görünmüyorlar. Üyelikler değiştirilmedi. [Kontrol sonuçları](CHANGELOG.md)

- **024 · Sabit test adresi** · 20 Aralık 2026. Vercel test alan adı `staging` dalına bağlandı. Adres elle müdahale olmadan `ca40f59` sürümünden `904f003` dağıtımına geçti. [Yayın prosedürü](DEPLOYMENT.md)

- **002 · Yönetici kademe erişimi** · 20 Aralık 2026, canlı ortam. İlk incelemede ana panel görüntüsünde kademe denetimi görünmemişti. Kullanıcı daha sonra Sınıflar, Öğrenciler, Öğretmenler ve Kaynaklar bölümlerinde iki düğmeyi ve liste güncellemelerini canlı yönetici oturumunda doğruladı. Bu kabulde dağıtım sürümü yeniden doğrulanmadı. [Değişiklik geçmişi](CHANGELOG.md)

Yeni sorunlarda ilgili [görev numarasını](TASKS.md), yeniden üretme koşulunu, beklenen ve gözlenen davranışı, kullanıcı etkisini ve geçici çözümü belirt. Kişisel bilgi içeren ekran görüntülerini veya ham günlükleri ekleme.
