# 130 · Yönetici menüleri, temel işlemler ve hata durumları

27 Aralık 2026 · [Staging 49494fe](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/49494fe06efb10e646c9372a725a947ac27c286e) · Açık

## Kabulü engelleyen iki durum

1. [Katılım Tarihleri](../src/components/admin/AdminStudentMembershipsView.tsx) açıldığında liste isteğine HTTP 503 döndürülürse “Katılım kayıtları yüklenemedi.” ve “Doğrulama bekleyen üyelik kaydı yok.” birlikte görünüyor. Ekranda yeniden deneme düğmesi yok. Hata varken boş durum gizlenmeli. Tekrar deneme sonrasında yalnız başarılı ve boş yanıt için kayıt yok iletisi gösterilmeli.
2. [Lise sonuç girişi](../src/components/admin/AdminYksResultsSection.tsx) için yönetici kademe yetkisi doğrulandıktan sonra öğrenci listesi isteği HTTP 503 alırsa form kayboluyor. Yerel hata veya listeyi yeniden yükleme seçeneği görünmüyor. Ortaokulda aynı durumda açıklama ve Tekrar dene var. Yetkisiz durumda içerik göstermeden geçici hatayı ayırmak gerekiyor. Başarılı fakat boş lise listesinde seçim alanında yalnız “Seçiniz” var. Öğrenci olmadığını da açıkça belirtmek önerilir.

Son kabulde iki ekran için hata → yeniden deneme → boş ve dolu yanıt akışlarını sınayın. Kod değişikliği yapılmadı.

## Doğrulanan kapsam

- Yerel Chrome’da kurum yöneticisi, sınav ve kademe yetkileri özellikleri açıkken gösterge panelindeki 10 kartın yönlendirme hedefleri doğrulandı. Hedef bileşenleri sentetik verilerle ayrı ayrı açıldı.
- Sınıflar, Öğrenciler, Öğretmenler, Kaynaklar, Ödev Takibi ve Deneme Sonuçları analizinde boş liste, erişim veya veri isteği hatası, yenileme ve lise seçimi sınandı. Yenileme sonrası hatalar kalktı.
- Boş sınıf adıyla önizleme kapalıydı. Geçerli adla onay ekranı açıldı ve kayıt isteği gönderilmedi. Öğrenci, öğretmen ve kaynak form testlerinde istekler yerelde karşılandı. Kademe duyurularında erişim ve hedef kitle önizlemesi sınandı.
- Kademe Yetkileri aramasında boş liste ve yükleme hatası, Raporlar ekranında boş veriler, Veri Yönetimi içinde öğretmen ve öğrenci seçimi ile Kaynaklar ve Ödevler bağlantıları kontrol edildi. Silme veya kalıcı işlem yapılmadı.
- Ortaokul sonuç girişinde boş eşleştirme listesi ve öğrenci listesi hatası, lisede TYT, AYT ve YDT seçenekleri kontrol edildi. Gerçek dosya yüklenmedi.

## Test kanıtları

11 dosyada 57 hedefli uygulama testi geçti. Test şemasının boş kopyasında yedi yönetici SQL senaryosu ve sınav analizi geçti. Kurum kayıtları, öğrenci yönetimi, kaynak yönetimi ve içe aktarma ile yetki sınırları kapsandı. Geçici işlemler geri alındı.

Ek öğretmen testi [management-scope.sql](../tests/sql/teacher-school-access/management-scope.sql) başarısız oldu. Teslim öncesi onayın reddini bekliyor. Bellekteki ek denemede onay ve geri alma sonrasında da kısmi silmeyi tamamen kilitli beklediği görüldü. Bunlar [121’de belgelenen](odev-yonetimi-121.md) 074 ve 111 uyumsuzluklarıdır. Özgün test değiştirilmedi ve başarılı sayılmadı.

Sabit test adresinde 49494fe READY doğrulandı. Uzak kullanıcı oturumu, tam test paketi, derleme ve canlı kontrolü yapılmadı. Test şeması salt okunur alındı. Uzak veritabanına yazılmadı. Yalnız belgeler değişti.
