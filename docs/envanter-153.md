# 153 · Eski LGS ekran ve işlev envanteri

30 Kasım 2026 · [Kaynak sürüm](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc) · [152 ve sürüm kanıtı](referans-152.md) · [Görev planı](../TASKS.md#plan-152) · [Kontrol dizini](kontroller-153.md)

[154 karşılaştırması](eslestirme-154.md) · 154 sırasında Y01 görünürlüğü ve T06 yetki notu düzeltildi.

Bu belge 30 Kasım’daki kullanıcı yollarını tanımlar. 154’te aynı satırı güncel LGS ve kademe portalı için ayrı ayrı değerlendir. 155’te görünüm kanıtı ekle. Ekran kimlikleri uygulama içindeki sekme adlarıdır, tarayıcı adresi değildir. Rol ve özellik koşulları arayüzde görülen sınırlardır. Sunucu yetkisi ayrıca doğrulanmalıdır.

**Kapsam:** 8 öğrenci, 8 öğretmen, 11 yönetici ve 1 ortak öğrenci detayı olmak üzere 28 sekme. Giriş, oturum, pencereler ve yardımcı ekranlar ayrıca listelendi. [App yönlendirmesi](kontroller-153.md#app) ve alt bileşenler kaynak üzerinden incelendi. Bu görevde gerçek hesaplarla işlem yapılmadı. Önceki tarayıcı gözlemleri tüm veri durumlarını kapsamaz.

## Öğrenci

| Kimlik ve giriş | Görünüm ve işlemler | Beklenen ayrım |
|---|---|---|
| Ö01 · `student-dashboard` · giriş | [Ana sayfa](kontroller-153.md#studentdashboard) · Ad, tarih, LGS geri sayımı, Ödevlerim kartı, görev özeti, tamamlama çubuğu, üç menü kartı. | Bugünkü, tamamlanan ve geciken sayıları özet metnidir. Ödevlerime git düğmesi Ö03’e gider. Sayaca tıklama eski sürümde yoktur. |
| Ö02 · `student-tasks` · haftalık programdaki ödev bağlantısı | [Bugünkü görevler](kontroller-153.md#studenttodaytasksview) · Günlük plan, sayfa payı, durum, günlük çalışma kaydı veya ödev bildirimi. | Günlük payın bitmesi ile bütün ödevin teslimini ayır. |
| Ö03 · `student-all-tasks` · Ödevlerim | [Ödev listesi](kontroller-153.md#studenttasksview) · Tümü, Bugün, Gecikmiş, Onay Bekleyen, Tamamlanan. Sekme başına sayı, açıklama veya kitap araması ve ders filtresi. Kartta hedef, tarih, durum ve Ödevi Yaptım işlemi. | Katılım öncesi veya muaf kayıtları, filtrede sonuç yok durumunu ve onay bekleyenleri ayrı denetle. |
| Ö04 · `student-overdue` · kayıtlı sekme veya Ö03’te Gecikmiş | Ortak liste OVERDUE ile başlatılır. Gecikme uyarısı ve ilgili ders kapsamı. | Ö03 içindeki filtre geçişi ayrı sayfa açmaz. StudentOverdueTasksView kullanılmaz. |
| Ö05 · `student-completed` · kayıtlı sekme veya Ö03’te Tamamlanan | Ortak liste COMPLETED ile başlatılır. Arama ve ders filtresi korunur. | Reddedilen, teslim edilen ve doğrulanan kayıtları farklı örneklerle sına. |
| Ö06 · `student-weekly` · Haftalık Programım | [Haftalık görünüm](kontroller-153.md#studentweeklyprogram) · Önceki, bu ve sonraki hafta, Bugün, gün seçimi, görev sayıları, durum rozeti, kitap ve sayfa hedefi, gerçekleşen soru, süre ve sayfa bilgileri. | Boş gün, çok güne yayılan ödev, günlük kayıt ve Ö02’ye dönüş. Ana kart haftalık görev sayısını verir. |
| Ö07 · `student-resources` · Kaynaklarım | [Kitap listesi](kontroller-153.md#studentresourcesview) · Atanmış kaynak sayısı, tümü veya ders seçimi ve adetler, kitap seçimi, atanan sayfa aralığı, ilerleme, konular, sayfa matrisi. | Atama yok ile seçili derste sonuç yok ayrıdır. Sayfaya basınca ilgili kayıt ve doğrulama ayrıntısı açılır. |
| Ö08 · `student-performance` · Performansım | [Performans](kontroller-153.md#studentperformanceview) · Menüde onaylı görev ve bugünkü kayıt özeti. Ders başına haftalık çözülen sayfalar, Ekim yeşil ve Kasım mavi sütunları, eksenler, açıklama ve değer etiketleri. Özellik açıksa Deneme Sonuçları. | Karşılaştırma yerel yılın Ekim ve Kasım aylarına özgüdür. Genel tarih aralığı, yıllık soru sayacı veya tüm ayları seçme burada varsayılmamalı. |

## Öğretmen ve ortak öğrenci detayı

| Kimlik ve giriş | Görünüm ve işlemler | Beklenen ayrım |
|---|---|---|
| T01 · `teacher-dashboard` · giriş | [Öğretmen ana sayfası](kontroller-153.md#teacherdashboard) · Karşılama, tarih, branş, LGS geri sayımı, Ödevleri Yönet ve Ödev Ver. Öğrencilerim, aktif, kontrol bekleyen ve geciken kutuları. Tüm ödevler, planlayıcı, kaynaklar, raporlar. | Aktif, kontrol bekleyen ve geciken kutuları T02’yi farklı filtrelerle açar. Doğrulanamayan sayaç ile sıfırı ayır. |
| T02 · `teacher-tasks` · özet veya tümü | [Ödev takibi](kontroller-153.md#teachertasksview) · Tümü, Devam Eden, Bugün Teslim, Yaklaşan, Gecikenler, Kontrol Bekleyenler, Yapılmayanlar. Öğrenci, kitap ve açıklama araması, öğrenci ve onay kapsamı, yenileme. | Öğrenci detayı, doğrulama ve yapılmadı işlemlerini verilen ödev yönetiminden ayrı değerlendir. |
| T03 · `teacher-given-assignments` · Ödevleri Yönet | Aynı bileşenin GIVEN_ONLY görünümü. Verilen ödevler, düzenleme ve silme, kilit gerekçeleri. | İlerlemesi bulunan kayıtların korunmasını ve yetkisiz işlemlerin kapalı olmasını denetle. |
| T04 · `teacher-task-create` · Ödev Ver | [Tam ekran form](kontroller-153.md#taskmodal) · Öğrenci, sınıf veya özel öğrenci, telafi kapsamı, başlangıç ve son gün, ders, kitap veya serbest görev, konu ve ikinci aralık, öğretmen yönergesi. Geçmişi yeniden denetle, iptal, kaydet, geri. | Önceki sayfa atamaları ve kilitli aralıklar hedef kitleyi etkiler. Düzenleme ayrıca T03’ten açılır. |
| T05 · `teacher-planner` · menü veya detay | [Planlayıcı](kontroller-153.md#weeklyplanner) · Pazartesi–pazar planı, öğrenci seçimi, özel ders ayrımı, önceki ve sonraki hafta. | Detaydan gelince seçili öğrenciyi ve hafta değişimindeki tarihleri denetle. |
| T06 · `teacher-students` · Öğrencilerim | [Öğrenci listesi](kontroller-153.md#studentlist) · Ad, soyad veya numara arama, sınıf ve bireysel özel ders filtresi, sıfırlama, yeni öğrenci formu, satır veya karttan Detay. | Öğretmenin erişebildiği öğrenciler ve sınıflar. Yeni öğrenci düğmesi öğretmene kapalıdır. Okul numarası düzenleme yöneticiye özgüdür. |
| T07 · `teacher-resources` · menü veya Kaynak Ata | [Kaynak yönetimi](kontroller-153.md#resourcesview) · Kitap seçimi, konu ve sayfa aralıkları, öğrenciye atama, sınıf ve öğrenci bazında ödevler, kapsam ve ilerleme. | Detaydan gelindiğinde öğrenci bağlamını koru. Kitap yönetimi ve atama yetkilerini ayır. |
| T08 · `teacher-reports` · Raporlar | [Raporlar](kontroller-153.md#teacherreports) · Bugün, Bu Hafta, Bu Ay, sınıf filtresi, soru başarısı, süre ve görev tamamlama karşılaştırmaları. Öğrenci başarı sırası ve dikkat gerektiren görevler. | Planlanan ve gerçekleşen değerler, öğrenciye geçiş ve geciken kayıt olmaması. |
| D01 · `student-detail` · öğrenci seçimi | [Öğrenci profili](kontroller-153.md#studentdetail) · Listeye dön, ad, sınıf, numara, telefon, Kaynak Ata, öğretmen için haftalık program. Haftalık soru, süre, görev tamamlama ve öğretmen doğrulaması kartları. | Seçili öğrenci kimliği gerekir. Öğretmen ve yönetici sekmelerinin kapsamı aynı değildir. |

### D01 iç sekmeleri

| Sekme | İçerik ve denetim |
|---|---|
| Günlük Görevler ve Çalışma Kayıtları | Haftalık görev listesi, kitap ve hedef, çalışma kaydı, öğrenci notu, teslim ve öğretmen kararı. Kayıt olmayan günü ayrıca değerlendir. |
| Kaynak Ödevleri ve Sayfa Matrisi | Kaynak bazlı çubuklarda verilen sayfa turuncu, tamamlanan yeşil, yapılmayan kırmızı. Kitap kapsamı düzenleme, başlangıç ve bitiş, atama kaldırma ve sayfa ayrıntısı. |
| Ders ve Branş Dağılımı | Öğretmen ve ders dağılımı. Kaynakta başlıkta sabit “8-A” geçiyor. Farklı şube için gerçek sınıf adı doğrulanmalı. |
| Deneme Sonuçları | Yalnız öğretmen rolü ve etkin sınav özelliği ile seçilen öğrenciye ait ortak sonuç paneli. |
| İşlem Geçmişi ve Denetim İzleri | Öğrencinin işlem listesi, işlem türü, tarih ve notlar. Ayrıntılı kayıt penceresi ile boş geçmiş durumu. |

## Kurum yöneticisi

| Kimlik ve giriş | Görünüm ve işlemler | Beklenen ayrım |
|---|---|---|
| Y01 · `admin-dashboard` · giriş | [Kurum özeti](kontroller-153.md#institutedashboard) · [Menü kartları](kontroller-153.md#hometilegrid), sınıf, öğrenci ve öğretmen sayıları, sistem durumu, genel durum göstergeleri, sınıf ilerleme çubukları ve detay. | Sınav kartı koşulludur. Genel bakış, sistem durumu ve sınıf listesi kodda bulunur fakat ana menüde CSS ile gizlidir. 154’te 390 ve 1440 px için doğrulandı. |
| Y02 · `admin-teachers` · Öğretmenler | [Öğretmen yönetimi](kontroller-153.md#adminteachersview) · Aktif veya arşivlenen liste, ad, e-posta ve branş araması, branş filtresi, yeni öğretmen, ad, soyad, otomatik kurumsal e-posta, branş, telefon ve durum. | Şube ve öğrenci atama pencereleri ile mevcut atamaları ayır. |
| Y03 · `admin-classes` · Sınıflar | [Şubeler](kontroller-153.md#adminclassesview) · Sınıf adıyla ara, karttan detay, yeni sınıf veya şube adı, 5–12 seviyesi ve akademik yıl, oluştur veya iptal. | Seviye seçimi tek başına yeni kademe portalı anlamına gelmez. |
| Y04 · `admin-students` · Öğrenciler | T06 ile ortak liste. Yeni öğrenci, öğrenci tipi, ad, sınıf, kod ve iletişim alanları. Okul numarasını düzenleme ve detay. | Kurum ve bireysel öğrenci kapsamları ile düzenleme yetkisini kontrol et. |
| Y05 · `admin-exam-results` · Deneme Sonuçları | [Deneme işlemleri](kontroller-153.md#adminexamresultsview) · Sonuç girişi veya düzenleme, PDF ve Excel seçimi, ad ve tarih, Excel sütun eşleme, önizleme, öğrenci eşleştirme ve kayıt. Kayıtlı denemede ad veya tarih düzeltme. | Yönetici ve etkin sınav özelliği gerekir. Dosya seçimi, önizleme ve kalıcı kayıt ayrı adımlardır. |
| Y06 · `admin-resources` · Kaynaklar | T07 ile ortak kitap alanı. Kitap ekleme, düzenleme ve silme, konu satırları, sınıf ve bireysel atamalar, kapsamı düzenleme ve atamayı kaldırma. | Atamayı kaldırma ile kitabı silme etkilerini ayır. |
| Y07 · `admin-tasks` · Ödev Takibi | [Tüm öğretmenlerin ödevleri](kontroller-153.md#admintasksview) · Öğrenci, öğretmen, kitap veya açıklama arama. Öğretmen, öğrenci ve onay filtreleri. | Onaylandı, onaylanmadı ve yapılmadı olarak işaretlendi durumları. |
| Y08 · `admin-student-memberships` · Katılım Tarihleri | [Katılım](kontroller-153.md#adminstudentmembershipsview) · Öğrenci ve sınıf ilişkisi, kanıtlanan tarih, doğrulama kanıtı ve tarih doğrulama. | Katılım öncesi ödevlerin muafiyet ve metrik kapsamını Ö03 ile karşılaştır. |
| Y09 · `admin-reports` · Raporlar | T08 ile paylaşılan sıralama, hedefler, gecikmeler ve zaman filtreleri. | Eski başlık “Öğretmen Analiz & Raporlar” olsa da giriş yönetici menüsündedir. |
| Y10 · `admin-data-management` · Veri Yönetimi | [Hesap işlemleri](kontroller-153.md#datamanagementview) · Öğretmen seçme, seçili veya tüm kurumsal atamaları kaldırma, arşivleme, öğrenci seçme ve pasifleştirme, parola sıfırlama. Önizleme, korunacak kayıtlar ve işlem onayı. | Ortak parola eski uygulamanın tarihsel özelliğidir. Geri getirilmemeli. İşlev karşılığı güvenli hesap kurtarmadır. |
| Y11 · `admin-class-detail` · Y03 sınıf kartı | [Şube paneli](kontroller-153.md#classdetailview) · Şube değiştir, öğretim yılı ve mevcut, branşa öğretmen ata veya atamayı kaldır, yeni şube, numara ve tamamlama oranıyla öğrenci listesi, kaynak seç ve ata. | Yalnız seçili sınıftan kaldırma, diğer sınıfları ve kitap kütüphanesini etkilememeli. |

## Oturum, ortak pencereler ve yardımcı görünümler

| Kod | Yol ve görünüm | İşlem veya sınır |
|---|---|---|
| G01 | [Giriş](kontroller-153.md#loginview) · açılış logosu, kurum ve portal adı, e-posta, parola, göster veya gizle, Beni hatırla | Oturum açma, yükleniyor, hata ve mevcut oturumu geri yükleme. |
| G02 | [Zorunlu parola değişimi](kontroller-153.md#forcepasswordchangeview) | Yeni parola, tekrar, ayrı görünürlük düğmeleri, doğrulama, panele geçiş veya çıkış. |
| G03 | [Üst çubuk](kontroller-153.md#navbar) ve uygulama kabuğu | Geri, bildirimler ve oturumu kapat. Kullanıcıya göre kaydedilen sekme, öğrenci ve sınıf seçimi, tarayıcı geçmişi, kaydırma konumu ve yükleme durumu. |
| G04 | [Bildirimler](kontroller-153.md#notificationsmodal) | Gruplanmış kayıtlar, adet, son mesaj. Gruba basınca ilgili bildirimler okundu işaretlenir. Kapatma ayrı işlemdir. |
| G05 | [Geri sayım](kontroller-153.md#lgscountdown) | Öğrenci ve öğretmen ana ekranında LGS tarih ve kalan gün bilgisi. Sınav tarihi ve sonrası için kontrol örneği ayır. |
| G06 | [Türkçe tarih seçici](kontroller-153.md#turkishdatepicker) | Önceki veya sonraki ay, gün seçimi, Bugün, Temizle. Bağlı formun tarih sınırlarını dikkate al. |
| G07 | [Ödev bildirimi](kontroller-153.md#studyrecordmodal) | Günlük sayfa hedefi, öğretmene isteğe bağlı not, kaydet ve vazgeç. Tüm paylar bitince onaya gönderme ile tek seferlik Yaptım bildirimi farklıdır. |
| G08 | [Onay anahtarı](kontroller-153.md#taskapprovalswitch) | Görev etiketi ve doğrulama durumu. Kararı yalnız ilgili rolün işlem yapabildiği yerde değerlendir. |
| G09 | [Sayfa ayrıntısı](kontroller-153.md#pagematrixmodal) | Konu, sayfa aralığı, hedef soru ve dakika, kayıt tarihi, çalışma sayfaları, gerçek soru ve süre. Öğrencinin inceleme ve öğretmenin karar yetkilerini ayır. |
| G10 | [Denetim günlüğü](kontroller-153.md#auditlogmodal) | Not, aktör veya işlem ara. Doğrulama, yapılmadı, geç tamamlama, kopyalama ve sınav bilgisi değişikliği filtreleri. Sonuç yok ve kapatma. |
| G11 | [Deneme sonuçları](kontroller-153.md#examresultspanel) | Karneler ve Analizler, sınav adı, eğitim yılı ve filtre temizleme. Sözel, sayısal ve toplam net, önceki sınav, ders ortalamaları, öğrenci ayrıntısı, sınıf ve kurum sırası. İki geçerli oturum ve ders soru sayısı uyarılarını kontrol et. |
| G12 | [Sistem durumu](kontroller-153.md#databasestatusmodal) | Özet üzerindeki giriş gizlidir. Yetki uyarısı, sistem ve tablo durumu, yerel veri aktarımı, kurum izolasyonu, yedek ve geri dönüş sekmeleri. Arayüz varlığı bu işlemlerin başarı kanıtı değildir. Bu görevde çalıştırılmadı. |

## Görsel referanslar

| Kaynak | Eski görünüm | 155 için karşılaştırma noktası |
|---|---|---|
| [Genel stil](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/index.css) | Lacivert #102a43, koyu lacivert #0b1f33, kırmızı #b4232f, beyaz kart, zemin #f7f9fc, sınır #dce4ed, 16 px kart köşesi. | Üst çubuk, sabit kaynak başlığı, ana akış ve iç kaydırma. Menünün uzun metinleri kesip kesmediğini incele. |
| [Öğrenci stili](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.css) | Ödev kartı, üçlü metrik alanı, ilerleme ve menü. Menü 639 px ve altında tek, 640–1023 px arasında iki, 1024 px ve üstünde üç sütun. | 380 px ve altı, uzun isim, üç basamaklı sayılar, hareket azaltma tercihi ve klavye odağı. |
| [Geri sayım stili](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/LgsCountdown.css) | Tarih, sayı ve birim ayrı görsel öğelerdir. | Öğrenci ve öğretmen ana ekranlarında kısa ve uzun tarihleri karşılaştır. |
| Bileşen içi sınıflar | Öğrenci ve yönetici listeleri, sınıf kartları, görev satırları, grafikler, tam ekran ödev formu ve katmanlı pencereler. | Mobilde tablo yerine kart kullanılan yerleri, yatay tablo kaydırmasını, onay düğmelerini ve kapanıştan sonra odağı denetle. |

## Uygulama menüsüne bağlı olmayan kod

- [QuickSwitchModal](kontroller-153.md#quickswitchmodal), [StudentOverdueTasksView](kontroller-153.md#studentoverduetasksview) ve [ClassAnalytics](kontroller-153.md#classanalytics) dosyaları mevcut. Ana uygulamanın JSX ağacında çağrılmıyorlar. Bunları kaybolmuş çalışan ekran olarak sayma.
- [Öğrenci önizlemesi](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/dev/studentDashboardPreview.tsx) geliştirme girişidir. Ayrı bir öğrenci menüsü değildir.
- Eski sürümde erişilebilirliği doğrulanmayan bir isteği otomatik olarak kayıp sayma. Örneğin ana panel sayaçlarına ayrı tıklama eklemek, mevcut sayı gösterimini geri getirmekten farklı bir iştir.

## 154 için kayıt biçimi

Her satırda yukarıdaki kimliği, rolü, giriş yolunu, örnek veri koşulunu, eski davranışı, güncel LGS karşılığını, Tarhan360 karşılığını, kanıtı ve ilgili görev numarasını tut. Durum olarak **korunmuş**, **taşınmış**, **eksik**, **bilinçli kısıt** veya **doğrulanamadı** seç. Özellik kapalı, veri boş veya yetki yetersiz olduğunda kayıp hükmü verme.

Bu envanterdeki kaynak bağlantıları 30 Kasım sürümüne sabitlenmiştir. [Kontrol dizini](kontroller-153.md) 39 dosyada 553 arayüz tanımını gösterir. Bu sayı benzersiz özellik veya çalıştırılmış test sayısı değildir.

[208 · Regresyon sonuçları](regresyon-208.md) · [Kontrol kanıtları](kanit-208.md)
