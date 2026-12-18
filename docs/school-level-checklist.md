# Tarhan360 — Kademe geçişi kontrol listesi
Tek kurum, tek yönetici paneli, tek öğretmen e-posta hesabı. Okul kademesi seçiminden sonra bütün veriler ve işlemler sunucuda yeniden yetkilendirilir. Ortaokul ve lise aynı işlevleri kullanır. 
   
**Çalışma kuralı:** Her aşama staging şemasında yalnız sentetik/geri alınan veriyle, GitHub CI ve mümkünse uçtan uca tarayıcıyla kontrol edilir. Bir aşamanın kodlanması canlıda kullanılabilir olduğu anlamına gelmez. Canlıya alma en son; yedek, fark denetimi, geri dönüş planı ve kabul testleri olmadan birleştirme yok.

| Sıra | İş | Kabul ölçütü | Durum |
|---|---|---|---|
| 1 | Kademe temeli | 5–8/9–12, doğru ders ve sınıf seviyeleri | Staging hazır |
| 2 | Otomatik erişim | Tek/çift/atamasız, iptal, bireysel öğrenci | Staging hazır |
| 3 | Üst menü geçişi | Tek kademe sabit ad, ikili başlangıç ortaokul, temiz kapsam | Staging hazır |
| 4 | Öğrenci/sınıf listesi ve detay | Aktif atama, filtreler, öğrenci ayrıntısı | Liste, çalışma ayrıntısı ve sınav sonucu hazır; kişisel profil açık |
| 5 | Ödev yönetimi | Bireysel, sınıf, alt grup, kitap/test, onay, kilit ve geçmiş | Temel ve 1–10 parçalı atomik karma paket (çoklu sayfa, konu, test, soru, süre, serbest görev), öğrenci bazlı parça/paket yüzdesi, parça teslimi ve tüm paket onayı staging hazır; paket adı/tarih, sayfa/test/soru düzenleme ve toplu kaldırma hazır. Eski yüzde hedefi eşleme ve gerçek tarayıcı kabulü açık |
| 6 | Kaynak kütüphanesi | Yetkili kitap, konu/test kataloğu, sınıf/bireysel atama ve ilerleme; admin katalog yazma | Öğretmen kütüphanesi hazır (staging); admin kitap/ünite/konu/test taslağı, yayımlama, sınıf/öğrenci/öğretmen atamaları staging hazır; 100 satırlık atomik kitap/ünite/konu/test CSV ve Excel yapıştırma içe aktarma hazır; kitap ve test arşiv/geri açma, ünite ad/kod düzeltme ve boş ünite arşivi, konu ad ve kullanılmamış yapı düzeltmesi, kullanılmamış yayımlanmış test düzeltmesi staging hazır; yeni baskı için ayrı kitap formu hazır. Bağımsız konu arşivi ve baskılar arası sürüm bağlantısı açık |
| 7 | Haftalık plan | Mevcut ödev akışından Pazartesi–Pazar takvimi, öğrenci ve hafta seçimi | Staging hazır |
| 8 | Çalışma kayıtları | Yetkili öğrenci/ders/kitap, aktif çalışma/test sonuçları ve geçmiş | Öğretmen okuma hazır; öğrenci teslimi açık |
| 9 | Raporlar ve öğrenci ayrıntısı | Tutarlı tarih, soru, süre, ödev, sınav istatistikleri | Çalışma/ödev ve bireysel sınav sonucu hazır; kademe/rol/sınıf/tarih/tür bazlı sınav analizi, öğrenci gelişimi, sınıf ve ders ortalamaları, Excel ve yazdır/PDF hazır (staging); gerçek tarayıcı kabulü açık |
| 10 | Sınav | LGS ve YKS TYT/AYT/YDT ayrı formatlar, sonuç içe aktarma, net/puan, roller | Öğretmen sonucu ve yönetici lise manuel/Excel satırları ve CSV/TSV dosya girişi hazır; XLSX sayfa/sütun eşleme ve desteklenen metin tablolu PDF içe aktarma hazır (staging); deneme adı, tarih ve test grubuna göre net sırası, net oranı, yönetici YKS doğru/yanlış düzeltmesi ve işlem geçmişi hazır. Taranmış PDF/OCR, özel PDF düzenleri ve sınav puanı açık |
| 11 | Sayaçlar | Resmî LGS/YKS tarihleri | Öğretmen ve öğrenci sayaçları mevcut. Tarih doğrulaması yayın öncesi yapılacak |
| 12 | Bildirimler | Hesap ve kademe kapsamı; okundu, yeni ödev/onay, duyurular | Öğretmen paneli, yönetici duyurusu ve öğrenci okuma API hazır; teslim ve çalışma bildirimleri hazır. Bildirim listesi açıldığında son 7 günlük gecikmeler kaydedilir. Eski bildirim eşleme açık |
| 13 | Yönetici paneli | Kademe filtreleri, kaynak/sınıf/öğrenci/branş, otomatik öğretmen ataması; tek panel | Tek hesap, branş, sınıf/bireysel atama ve iptal ile dört kademe görünümü staging hazır; yeni öğretmen hesabı ve ilk giriş şifresi, global pasifleştirme, sınıf ekleme/ad düzenleme staging hazır; güvenli şifre sıfırlama/yeniden etkinleştirme, sınıf arşivi/açma ve iptal edilebilir staging oturumları hazır; kitap ve kaynak katalog/atama yazma staging hazır; öğrenci oluşturma, profil düzenleme, sınıf geçiş geçmişi ve tek-kademe öğrenci pasifleştirme staging hazır; kademeler arası nakil, çift profil düzeltme ve hesap yeniden etkinleştirme/şifre sıfırlama staging hazır; iki kademe yönetici yetkisi ve gerçek tarayıcı kabulü açık |
| 14 | Öğrenci portalı | Otomatik kademe, ödev teslimi, çalışma/kitap, plan, sınav, bildirim | Tek aktif profil+yetki, öğrenci kapsamlı portal, ödev/test teslimi, kitap çalışma kaydı, haftalık ödev planı, sınavlar ve bildirimler staging geliştirmesi; bağımsız katalog sonucu girişi hazır. Uçtan uca kabul ve toplu/eski kayıtlar açık |
| 15 | UX | Tüm sayfalarda mobil/masaüstü ve erişilebilirlik | Açık |
| 16 | Veri geçişi | Mevcut kaynak/ödev/çalışma/sınav kayıtları, şema farkı, yedek/geri dönüş | Açık |
| 17 | Uçtan uca | Gerçek test hesabı, no-cache, izolasyon, bütün API yüzeyi ve işlev eşitliği | Açık |
| 18 | Yayın | Staging kabulü, sıfır veri kaybı, üretim sonrası doğrulama | En son |

Ayrıntılı migration ve doğrulama kaydı: [school-level-rollout.md](school-level-rollout.md).

