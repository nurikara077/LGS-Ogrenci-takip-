# Tarhan360 — Ortaokul ve lise kademe ayrımı

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — Kademe alanlarının bulunmadığı ve öğretmen panelinin henüz etkin olmadığı notlar geçiş öncesine aittir. 20 Aralık geçişi kademe alanlarını ve portal işlevlerini kapsadı. Öğretmen erişimi etkin atamalara bağlıdır. [Proje durumu](../PROJECT_STATUS.md) · [Veritabanı kaydı](../DATABASE_CHANGES.md) · [Yayın prosedürü](../DEPLOYMENT.md)


## Ürün kararı
- Tek kurum, tek yönetici paneli, tek öğretmen hesabı, tek ortak uygulama ve veri tabanı.
- 5–8 ortaokul; 9–12 lise. Mevcut Tarhan360 görünümü ve özellikleri korunur.
- Yetkiler aktif öğretmen–sınıf/branş ve öğretmen–öğrenci atamalarından türetilir.
- Yalnızca lise → doğrudan lise; yalnızca ortaokul → doğrudan ortaokul; ikisi → yeni girişte ortaokul ve üst menüde küçük geçiş kontrolü.
- Geçiş seçimi yetkisiz bir seviyeyi açamaz. Oturum kapandığında seçim sıfırlanır.
- Atama yoksa atama bekleyen durum; sınıfı ve doğrulanmış seviyesi olmayan bireysel kayıt yönetici tarafından incelenir. Bu kayıtlar otomatik olarak ortaokula atanmaz veya silinmez.

## Önceki staging çalışmasının durumu (15 Aralık 2026)
Salt okunur incelemede staging şemasında `education_level` enum'u (MIDDLE_SCHOOL, HIGH_SCHOOL),
sınıf, bireysel öğrenci, öğretmen ataması, kaynak ve değerlendirme tablolarında kademe alanları,
`user_education_level_access` tablosu ve kademe kapsamlı katalog/dizin/değerlendirme RPC'leri doğrulandı.
11–12 Aralık tarihli yedi kademe geçişi staging migration geçmişinde mevcut; ana GitHub dalında yok.
Canlı şemada henüz `education_level` alanları bulunmuyor. Bu nedenle mevcut staging şemasını
yeniden kurmak yerine önce geçiş kaynaklarını, erişim davranışlarını ve uyumluluğu doğrulamak gerekir.
Veritabanında hiçbir yazma veya migration yapılmadı.

## Aşama 1 — bu değişiklik
- Ortak kademe ve erişim hedefi hesaplama fonksiyonları: `src/utils/schoolLevelScope.ts`.
- Sentetik testler: `src/tests/school-level-scope.test.ts`.
- Tek yönetici panelinde sınıfların kademe filtresi; mevcut varsayılan “Tümü”.
- Öğretmen portalında yeni kademe seçimi henüz etkin değildir. Saf hesaplayıcı tek başına bir yetkilendirme sınırı sayılmaz.
- Canlı Supabase verisine, mevcut kayıtlarına, oturumuna ve Vercel üretim ayarlarına müdahale edilmez.

## Aşama 2 — sunucu kademe doğrulaması (16 Aralık 2026)
- Staging şemasında bir oturum hesabının birden fazla aktif öğretmen profili olabildiği doğrulandı. Hesap düzeyindeki yeni hesaplayıcı aynı hesaba ait, doğru organizasyon ve kademe kapsamındaki profilleri birleştirir.
- `POST /api/data` ve `action: teacher-school-access-preview` salt okunur, sadece doğrulanmış staging Preview ortamında çalışan metadata işlemi. Mevcut oturum ve parola kontrolü kullanılır; istemciden öğretmen/kurum kimliği alınmaz.
- Aktif sınıf/branş ve bireysel öğrenci atamaları, öğrencinin aktif hesabı ve kayıtların açık kademe alanları doğrulanır. Atamalardan türeyen kademeler, aktif `user_education_level_access` kayıtlarıyla karşılaştırılır. Uyuşmazlık varsa otomatik giriş değil `ACCESS_SYNC_REQUIRED` döner; atama yoksa `NO_ASSIGNMENTS`.
- Yanıtta öğrenci, sınıf veya öğretmen profil kimlikleri ve kişisel bilgiler yoktur. Başarısız okuma yetki yokmuş gibi sessiz boş sonuç üretmez. Her istekte yeniden okunur, önbelleğe alınmaz.
- Bu işlem yalnızca önizleme metadata sunar, **öğretmen panelini henüz değiştirmez** ve veri işlemlerini yetkilendirmez. Ayrı PostgREST okumaları tek veritabanı anlık görüntüsü değildir; sonraki aşamada gerçek okuma/yazma yetkilendirmesi işlem içinde yeniden doğrulanmalıdır.
- Canlı veri tabanı ve staging veritabanı üzerinde yazma işlemi yapılmadı.

## Aşama 2.1 — otomatik öğretmen kademe yetkisi (16 Aralık 2026)
- Staging migration `20261216101145_teacher_assignment_effective_access` başarılı. Kaynak: `docs/staging-migrations/teacher_assignment_effective_access.sql`. Aynı migration işleminde `tests/sql/teacher-school-access/automatic-access.sql` sentetik senaryoları başarılı ve kayıtları geri alındı. GitHub ana dalına veya canlı veritabanına uygulanmadı.
- `education_private.teacher_assignment_levels` aktif öğretmen hesabı, profili, sınıf/branş ataması veya aktif bireysel öğrenciden yetkiyi tek sorguda hesaplar. RLS kademe kontrolü artık öğretmen için geçmiş manuel kayıtları değil bu hesaplamayı kullanır. En son atama pasifleştirildiğinde ilgili kademeye erişim kapanır. Yönetici/öğrenci kayıtları mevcut erişim tablosundan değerlendirilir.
- Yönetici, öğretmenin ilk sınıf/branş atamasını önceden manuel kademe izni olmadan yapabilir. Yönetici erişim listesinde öğretmenin hesaplanan kademeleri gösterilir; manuel öğretmen izin düzenlemesi sunucuda reddedilir. Arayüzde bu düzenleme kontrolü kaldırılmalıdır. Öğretmen başka bir role çevrilirse eski öğretmen izinleri geri alınır; rol değişimi ayrıca değerlendirilmelidir.
- Yeni servis hesabına özel `education_teacher_school_access` RPC'si yalnızca kademe metadata verir. Önizleme API'si bunu tek anlık görüntüden okur; geçersiz veya tutarsız cevapları reddeder. Eski karşılaştırma kodu yalnızca teşhis/test amaçlıdır. Doğrudan anonim ve oturumlu istemci RPC erişimi kapalıdır.
- SQL provaları: atamasız hesap ve eski manuel kayıt; ilk lise sınıfı; iki kademe ve ortaokul başlangıcı; son lise sınıfının iptali; bireysel öğrenci, öğrencinin ve hesabının pasifleştirilmesi; pasif sınıf veya branş; açıkça kademelendirilmiş sınıfsız bireysel öğrenci; pasif öğretmen; farklı kurum; manuel öğretmen izni reddi ve RPC izinleri. Staging'deki sentetik kurum artığı sıfır. Bu testler canlı veri üzerinde çalıştırılmaz.
- Kademe erişimi RLS tabanlı işlemleri kapsar. Bütün mevcut portal işlemlerinin kademe kapsamlı API'lere taşınması, ilk bireysel atamanın yönetici akışının doğrulanması, sınıfsız eski kayıtların seviye denetimi, yönetici arayüzü ve öğretmen paneli geçişi henüz tamamlanmadı.

## Aşama 2 — kalan şema ve sunucu güvenliği
1. Yedek ve izole staging doğrulaması: mevcut aktif sınıflar, öğrenciler, öğretmen ilişkileri, bireysel öğrenciler, çalışma/ödev kayıtları ve kaynak ilişkileri. Yalnızca sentetik veya izole veriyle test edilir.
2. Staging ortamındaki `classes.grade_level` ve `classes.education_level` tutarlı olmalıdır. Sınıfa bağlı öğrenci sınıfın seviyesini kullanır; sınıfsız öğrenci için mevcut `students.education_level` alanı yönetici tarafından doğrulanmalıdır. Var olan varsayılanların eski öğrenciler için doğruluğu incelenir. Bilinmeyen seviyeler için tahmin, toplu varsayılan veya kayıp veri yok. Geçiş tarihi ve tarihsel ödev/sınav kayıtları için sınıf üyeliği geçmişi ayrıca değerlendirilir.
3. Staging ortamındaki kademe erişim tablosu ve RPC politikaları incelenir: öğretmenin iki kademe erişimi aktif sınıf ve bireysel öğrenci atamalarından otomatik türemeli; bağımsız manuel yetki otomatik atamayla çelişmemeli. Sunucuda oturum sahibi aktif öğretmenin kurumu, aktif sınıf ve branş atamaları ile öğrencilerin aktif hesapları doğrulanır. Staging verisinde profilin ana branşından farklı sınıf/branş atamaları bulunduğu için giriş kademesi yalnızca ana branşı kontrol ederek belirlenmemeli; atanan branş aktif katalog ve kademeyle eşleşmeli. Ödev ve kaynak işlemlerinde gerçek sınıf/branş ilişkisi ayrıca yetkilendirilir. İstekten gelen kademe yalnızca seçimdir; erişim hakkı değildir. Bu seçime göre her okuma ve yazmada sınıf/öğrenci/kaynak/ödev/sınav doğrulanır. Kademe değiştirmek eski yetki kontrollerini gevşetmez.
4. Kademeye göre ayrı, kullanıcı ve kurum kapsamlı snapshot/cache anahtarları. Atama kaldırıldıktan sonra eski snapshot açılmaz. Geçersiz veya başarısız okuma sessizce boş/varsayılan yetki sayılmaz.
5. Kaynak grade_level ile ayrılır; doğrudan veya şube/öğrenci kaynak yetkileri mevcut kurallara ek olarak korunur. Öğrenciye şube atamadan yalnızca bireysel atama yapılabilmesi devam eder.

## Aşama 3 — portal
- Aynı React bileşenlerini kullan; yetkili kademe seçiminden gelen sunucu kapsamına bağla. Üst çubukta küçük Ortaokul/Lise kontrolü yalnızca iki kademe varsa görünür. Seçim değişince açık detay, modal, form, geçmiş ve filtreler sıfırlanır.
- Öğrenci listesi, raporlar, ödev sayıları/işlemleri, haftalık plan, kaynaklar, bildirimler ve çalışma kayıtları aynı kapsamı kullanır.
- Lise için YKS geri sayımı; doğrulanmış sınav tarihleri kullanılır. TYT/AYT sonuç modeli ve içe aktarma formatları ayrı doğrulanır; mevcut LGS altı dersli ayrıştırıcısı lise sonuçlarına olduğu gibi uygulanmaz.
- Yönetici ortak panelde her iki kademenin kayıtlarını yönetmeye devam eder.

## Yayın için kabul ölçütleri
- Her tek/çift/atamasız giriş ve bireysel öğrenci senaryosu, atama iptali ve geçersiz kademe isteği.
- Sahte öğrenci/sınıf/kaynak kimlikleri, farklı kurum, başka öğretmen, farklı branş, pasif sınıf/hesap, yanlış kademe ve eski oturum önbelleği reddi.
- İki kademede eşdeğer işlevler, sayı ve listelerin tutarlılığı, telefon ve masaüstü görünümü.
- Mevcut testler, TypeScript, production build ve uçtan uca staging testleri başarılı; yedekten geri dönüş planı doğrulanmış.
- Üretim dağıtımı veya veritabanı geçişi yalnızca ayrı kullanıcı onayıyla.


## Aşama 3.1 — öğretmen kademe paneli, salt okunur öğrenci görünümü (16 Aralık 2026)
- Staging migration `20261216102800_teacher_portal_students_preview` uygulandı. Kaynak `docs/staging-migrations/teacher_portal_students_preview.sql`; atomik sentetik prova `tests/sql/teacher-school-access/portal-student-scope.sql`. Geçici kayıt artığı yok; RPC sadece servis rolüne açık.
- Yeni `teacher-school-portal-preview` işlemi seçilen (veya varsayılan) kademeyi ve yalnız o kademedeki aktif sınıf/branş veya bireysel atamaya bağlı aktif öğrencileri aynı veritabanı anlık görüntüsünden döndürür. İstemcinin öğretmen/kurum kimliği kabul edilmez. Öğrenci isimleri ve sınıf gösterilir; iletişim bilgileri ve notlar dönmez. En fazla 500 kayıt gösterilir, toplam ayrıca iletilir. İptal ve yetkisiz kademe isteği reddedilir.
- Mevcut Tarhan360 üst menüsündeki küçük Ortaokul/Lise seçici yalnız doğrulanmış iki kademe varsa görünür. Yeni oturum/yenilemede varsayılan ortaokul, yalnız lise varsa lise. Öğrenci listesi aranabilir. Kademe değiştirilince önce eski satırlar, seçim ve arama temizlenir; her istek sunucuda yeniden doğrulanır. 30 saniyede bir ve pencere odağında yenilenir.
- Önizleme **yalnız** doğrulanmış staging Vercel Preview + sunucu ortam değişkeni `TEACHER_SCHOOL_PORTAL_PREVIEW=1` ile açılır. Varsayılan olarak kapalıdır. Auth giriş/oturum restorasyonu sunucu bayrağını iletir; önizleme öğretmeni legacy snapshot okumalarına düşmez. `/api/data` eski işlemleri ve auth üzerinden eski öğrenci/hesap oluşturma işlemleri bu opt-in öğretmenler için kapalıdır. Diğer kademesiz API'ler ve admin/öğrenci işlemleri henüz genel yayın için denetlenmedi. Öğretmen oturumu yenilenirken eski arayüzü göstermek yerine doğrulama beklenir.
- Ödev, kaynak, rapor, haftalık plan, bildirim, sınıf/öğrenci ayrıntı ve yazma işlemleri bu salt okunur önizlemede bilinçli olarak kapalı; tamamlanmış lise portalı değildir. İlk bireysel lise atama yönetici akışı, diğer modüller, tüm API yüzeyi, tarayıcı uçtan uca testleri ve YKS geri sayımı sıradadır. Vercel bayrağının ayarlandığı veya dağıtımın çalıştığı henüz doğrulanmadı. Canlı veritabanı ve üretim dalı değiştirilmedi.


## Aşama 3.2 — kademe kapsamlı ödev önizlemesi (16 Aralık 2026)
- Staging migration `20261216120518_teacher_portal_homework_preview` uygulandı. Kaynak `docs/staging-migrations/teacher_portal_homework_preview.sql`; `tests/sql/teacher-school-access/homework-scope.sql` sentetik provası aynı işlemde ve genişletilmiş haliyle tekrar başarılı. Geçici kurum artığı yok.
- Öğretmenin seçili kademedeki aktif öğrenci/branş atamaları ve kendi öğretmen profili üzerinden ödev listesi, sayılar ve öğrenci-ders seçenekleri hesaplanır. Kaynaklı ödevlerin görünürlüğünde etkin kaynak ve öğrenci/sınıf kaynak ataması şartı korunur. Silinmiş ve sınıfa katılım öncesi muaf tutulmuş ödevler sayılmaz. İlk 500 ödev ve ilk 1000 hedef seçeneği gösterilir; filtreler görünen kayıtları kapsar.
- Salt okunur öğrenci önizlemesine Ödevlerim eklendi. Bireysel serbest ödev, soru hedefi ve süre hedefi (kaynak/haftalık plan olmadan) verilmesi; bu türde öğrencinin tamamladığı bağımsız ödevin onaylanması/geri alınması desteklenir. Sunucu kimliğe, kuruma, kademeye, öğrenciye, öğretmen profiline ve ders atamasına göre tekrar doğrular. Oluşturma UUID ile idempotenttir, onay önceki durumu doğrular; onay ve denetim kaydı/bildirim tek işlemde yazılır.
- Sınıflı öğrenci için aktif sınıf-ders ataması; sınıfsız bireysel öğrenci için aktif PRIVATE_TUTOR ilişkisi ve öğretmen branşı gerekir. Diğer öğretmenin veya farklı kademenin ödevleri görünmez. Eski kitap/test ve toplu sınıf ödevleri için yazma yolları bu aşamada açılmadı.
- Hâlâ yalnız `TEACHER_SCHOOL_PORTAL_PREVIEW=1` doğrulanmış staging önizleme ortamında; canlıya yayınlanmadı ve gerçek tarayıcı oturumu denenmedi. Diğer eski modüller, test/kitap/sayfa ödevi yazma, sınıfa toplu ödev, düzenleme/silme, haftalık plan, öğrenci tarafı kademe işlemleri ve uçtan uca doğrulama bekliyor. Yeni ödev oluşturma bildirimi henüz bağlanmadı; onay bildirimi ve audit kaydı atomik.

## Aşama 3.3 — kitap, katalog testi ve sınıf ödevi (16 Aralık 2026)
- Yeni önizleme işlemleri yalnız seçili kademe/aktif atama kapsamında hedefleri, ortak atanmış kitapları ve yayımlanmış katalog testlerini listeler. Katalog revizyonu, öğrenci listesi ve güncel kaynak ilişkisi kayıtta tekrar doğrulanır.
- Bireysel sayfa aralığı, bireysel katalog testi (mevcut sınıflı öğrenci için MAKEUP), tüm aktif sınıfa sayfa/test veya serbest/soru/süre hedefi. Sınıf en fazla 100 öğrenci; ilk 1.500 hedef, 500 kaynak, 2.000 test seçeneği. Sınıf kayıtları toplu ve atomik, sayfa çakışmaları engellenir; test yaratma mevcut kademe kapsamlı assessment RPC üzerinden katalog ve test kilitlerini korur. Yeni atama bildirimi idempotent.
- Sınıfı alt gruplara bölerek tek toplu işlem, branş dışı kitaplar, kaynak/konu seçmeli karma ödev ve birden çok sayfa bölümü henüz eklenmedi; mevcut test RPC branş eşleşmesi şartını korur. Kaynaklı ve sınıf ödevlerinde kontrol/onay, düzenleme/silme ve gerçek tarayıcı uçtan uca testi sonraki aşamada tamamlanacak.
- Staging migration `20261216123119_teacher_portal_assignment_preview` ve sentetik SQL provası dışında canlı değişiklik yok; staging Vercel önizleme bayrağı henüz etkin değil.

### Kademe geçişi arayüzü (16 Aralık 2026)
- Üst çubuğun solunda okul adı açılır liste olarak gösterilir: Özel Başakşehir Tarhan Ortaokulu ve Özel Başakşehir Tarhan Anadolu Lisesi. Mevcut Tarhan360 logosu ve renkleri korunur.
- Yalnız iki kademede doğrulanmış yetki varsa seçim yapılabilir. Tek kademe için yalnız okul adı gösterilir; veri doğrulama veya ödev yazma sürerken geçiş kilitlidir. Varsayılan giriş ve sunucu kapsam doğrulaması değişmedi.

## Aşama 3.4 — ödev kontrolü, güvenli yönetim ve seçili öğrenci grubu (16 Aralık 2026)
- Staging migration `20261216125847_teacher_portal_homework_management` ve `20261216130158_teacher_portal_assignment_selection` uygulandı. Kaynaklar `docs/staging-migrations/teacher_portal_homework_management.sql` ve `docs/staging-migrations/teacher_portal_assignment_selection.sql`. `management-scope.sql`, genişletilmiş `homework-scope.sql` ve `assignment-selection.sql` sentetik provaları başarılı; iki kademede aynı kurallar, geçici kurum/ödev artığı sıfır.
- Kontrol panelinde seçilen öğrencinin ödevine bağlı çalışma kaydı sayısı, soru toplamı, dakika, katalog testlerinin tamamlanma durumu ve doğru/yanlış/boş değerleri görünür. Tamamlanmış kaynaklı, bireysel ve sınıf ödevlerinin onay/geri alma işlemleri; katalog testi için atanmış gerçek ilerleme ve mevcut assessment RPC şartı, sahte hızlı bildirim ve katılım öncesi kayıtları onaylamama. Öğrencinin test/çalışma sonuçları değiştirilmez.
- Düzenleme/silme yalnız erişimi güncel, planlanmış, onaysız, çalışılmamış ve haftalık plana bağlı olmayan kayıtlar için. Tarihler, açıklama, ilgili soru/süre/sayfa hedefi güncellenebilir; öğrenci, ders, tür, kitap ve test seçimleri değişmez. Test ödevlerinde yalnız açıklama/tarih; çok parçalı veya farklılaşmış sınıf ödevleri düzenlenmez. Sınıf grubunun tamamı doğrulanıp atomik işlem yapılır; tek bir öğrencinin çalışması bile bütün grubun düzenleme/silme işlemini kilitler. Silme fiziksel değil mantıksaldır; eski çalışma kayıtları korunur. Sürüm belirteci ve satır kilitleri eşzamanlı eski düzenlemeyi reddeder; denetim kaydı yazılır.
- Sınıf ödevi tüm aktif öğrencilere veya açıkça seçilen güncel öğrenci alt kümesine verilebilir. Seçilmeyen sınıf üyelerine ödev oluşturulmaz, sonradan kapsam değişmez. Alt kümede de tüm sınıfın ortak atanmış kitap seçenekleri kullanılır (yalnız alt kümeye ortak olan kitaplar henüz listelenmez); tek öğrenciye özel kitap için bireysel hedef seçilir. Eski ALL varsayılanı tam güncel sınıf listesini gerektirir.
- Önizleme gate değişmedi; Vercel staging önizleme bayrağı etkinleştirilmedi, gerçek tarayıcı uçtan uca doğrulama henüz yok. Canlı veritabanı/ana dal hiç değiştirilmedi. Haftalık plan, kaynak yönetimi, rapor/istatistik, sınav sonuçları, öğrenci tarafı ve yönetici atama arayüzü kalan modüllerdir.


## Aşama 3.5 — öğretmen kaynak kütüphanesi (16 Aralık 2026)
- Staging migration `20261216143707_teacher_portal_resources` uygulandı; geçici kurum ve sayfa artığı sıfır.
- Kademe kapsamlı salt okunur kitap listesi ve kaynak detay RPC'si. Aktif sınıf/branş kaynakları ve aktif bireysel öğrenci atamaları; sınıfsız özel öğrencinin açık kaynak ataması mevcut davranışa göre branş dışı da olabilir. Arşivli, silinmiş, atanmamış kaynaklar görünmez. Yalnız servis rolü doğrudan erişebilir.
- Kitap adı, yayınevi, gerçek sınıf seviyesi, konu/ünite, yayımlanmış testler, katalog soru toplamı ve mevcut sayfa aralıkları. Tanımlanmamış test sayfa aralıkları boş kalır.
- Öğrenci/sınıf atama listeleri; tekilleştirilmiş tamamlanmış sayfalar (yüzde için kitabın toplam sayfa sayısı), atanmış sayfa kapsamı, yayımlanmış testlerde geçerli tamamlanma, öğretmenin ödevleri, çalışma soru/dakika toplamı. İlk 500 kitap, sınıf, öğrenci ve konu; ilk 2.000 test. Sınır aşımı belirtilir. Geçişte eski durum temizlenir, düzenli yeniden yetki doğrulaması yapılır.
- Öğretmen katalog ve kitap ataması yazma yetkisine sahip değildir; mevcut uygulamadaki yönetici yetkisi korunur. Katalog oluşturma, düzenleme, arşiv ve atama işlemlerinin kademe kapsamlı yönetici arayüzüne taşınması Aşama 13 kapsamındadır. Gerçek Vercel test oturumu henüz doğrulanmadı; canlıya yazılmadı.
- SQL fixture `tests/sql/teacher-school-access/resource-scope.sql` her iki kademede başarılı: kitap, atama, konu, test, sayfa/çalışma ilerlemesi, yanlış kademe, atama iptali.

## Aşama 3.6 — haftalık ödev takvimi, çalışma kayıtları ve öğretmen raporları (16 Aralık 2026)
- Staging migration `20261216144149_teacher_portal_learning` uygulandı; sentetik kurum ve çalışma kaydı artığı sıfır.
- Mevcut Haftalık Plan arayüzü ayrı plan oluşturmaz; ana ödev akışındaki görevleri öğrenci için Pazartesi–Pazar gösterir. Aynı davranış iki kademeye taşındı. Öğrenci, hafta ve her görev sunucuda doğrulanır. İlk 500 haftalık görev; geçmiş/gelecek hafta seçilebilir.
- Günlük, haftalık ve aylık okul zamanı (Europe/Istanbul) kapsamlı rapor; sınıf filtresi, öğrenci toplamları, planlanan/gerçekleşen soru, dakika, tamamlanan ödev, tüm geçmişten geciken ödev. Öğrenci listesinden çalışma raporu açılabilir. İlk 500 öğrenci gösterilir, toplamlar tüm yetkili kapsamı kapsar; bireysel rapor son 300 çalışma ve ilk 300 geciken ödevi gösterir.
- Çalışmalar silinmemiş ve kademe/kurum/öğrenci kapsamında olmalı. Göreve bağlı çalışmada görünür görev, bağımsız çalışmada güncel ders ya da atanmış kaynak gerekir. Mevcut görev metrik muafiyetleri korunur. Raporlar öğrenci çalışma kaydı yazmaz veya değiştirmez; öğrenci teslimi ve sınav raporu sonraki aşamadadır.
- `tests/sql/teacher-school-access/learning-scope.sql` iki kademede başarılı: hafta, günlük/haftalık/aylık rapor, sınıf filtresi, çalışma detayı, geçmiş geciken, atanmamış kaynak, yanlış kademe ve iptal. Gerçek tarayıcı testi ve canlı yayın yapılmadı.


## Aşama 3.7 — LGS ve YKS sayaçları
- MEB'in [2027 merkezi sınav duyurusu](https://meb.gov.tr/lgs-kapsamindaki-merkezi-sinavin-tarihi-belli-oldu//haber/42348/tr) ve [ÖSYM resmî sınav takvimi](https://osym.gov.tr/Sayfa/SinavTakvimi/tr-TR) 16 Aralık 2026 tarihinde doğrulandı: LGS 13 Haziran, TYT 19 Haziran, AYT/YDT 20 Haziran 2027.
- Mevcut ortaokul LGS sayacı korunur; lise öğretmen portalında YKS sayaç bileşeni TYT, ardından AYT/YDT tarihini gösterir; negatif gün veya doğrulanmamış tarih kullanmaz. Öğrenci portalında aynı bileşen sonraki aşamada bağlanacak.

## Aşama 3.8 — LGS ve YKS deneme sonuçları
- Staging migration `20261216182405_teacher_portal_exam_results` uygulandı. Sadece staging veritabanında 15 ortaokul sonucu yerinde; sentetik kurum, YKS sonucu ve makbuz artığı sıfır. Anon/authenticated RPC kullanamaz; servis rolü kullanabilir.
- Mevcut LGS sonuç tablosu ve kayıtları korunur. Öğretmen seçili kademedeki güncel atamalı öğrencinin son 200 deneme sonucunu ve toplam kayıt sayısını görür; LGS ve TYT/AYT/YDT verileri karışmaz.
- Lise için bağımsız özel şema sonuç tablosu ve idempotent kayıt makbuzu. Tek yönetici yalnız güncel lise yetkisiyle, lise öğrencisinin güncel kimliğini tekrar doğrulayarak tekli veya 100 satıra kadar toplu kayıt yapar. Excel sekmeli ve noktalı virgüllü satır yapıştırma, önizleme, açık kaydetme. Ad-soyad ve okul numarası eşleşmeyen veya belirsiz satır reddedilir; tahminî eşleştirme yok. Kayıtlar atomik, UUID tekrarı güvenli, aynı öğrenci/tür/tarih/ad ikinci kez yazılamaz. Denetim kaydı tutulur.
- TYT dört test, AYT bir ila dört test (katılmadığı test boş bırakılır), YDT tek test. ÖSYM test sınırları ve dört yanlışın bir doğruyu götürmesi; LGS üç yanlış kuralı korunur. Kaydedilen test neti gösterilir; eksik AYT testi sıfır kabul edilmez, YKS yerleştirme puanı tahmin edilmez. Eski LGS kayıtlarında eksik soru sayısı yalnız tanınan geçerli LGS dersi için mevcut uygulamanın sabit soru sayısı ile gösterilir.
- Staging SQL fixture `tests/sql/teacher-school-access/exam-scope.sql`: iki kademede okuma, yönetici yetkisi, öğretmen yazma reddi, ortaokula YKS reddi, yanlış test sayısı reddi, kayıt tekrarı, farklı istek, yanlış kademe ve iptal kontrolü.
- Otomatik PDF/XLSX dosya eşleme, sonuç düzeltme/silme, toplu gelişim grafikleri/puan ve öğrenci portalı henüz tamamlanmadı. Mevcut LGS dosya içe aktarma arayüzü değiştirilmedi. Önizleme bayrağı ve gerçek tarayıcı testi henüz doğrulanmadı; canlıya yazılmadı.

## Aşama 3.9 — Kademe bazlı bildirimler ve duyurular
- Staging migration `20261216193109_teacher_portal_notifications` uygulandı. Bildirim tablosuna nullable kademe, kaynak öğrenci ve görev kimliği eklendi. Eski 64 bildirim aynen korundu; kademe kaynağı kesin olmadığı için önizlemenin kademe listesinde gösterilmez, otomatik ortaokul etiketi verilmez. Canlı sistem değiştirilmedi.
- Bireysel serbest/soru/süre ödevi, sınıf ve seçili grup ödevi, kitap/test ve onay işlemlerinde yeni bildirim gerçek görev ve öğrenci kademesinden, işlemle birlikte yazılır. İstek tekrarı yeni bildirim oluşturmaz. Sınıf veya öğrenciye atanmış görevler silinirse ilgili bildirim kapsam dışı kalır. Öğretmen bağlantılı öğrenci ve görev bildiriminde güncel görev/öğrenci yetkisi gerekir.
- Öğretmen portalı üst çubuğunda aktif okul için bildirim zili, okunmamış toplamı, ayrı bildirim penceresi, tekli ve tümünü okundu işaretleme. İlk 200 kayıt; toplamlar tam görünür kapsamı içerir. Geçişte eski liste temizlenir; 30 saniyede bir ve pencere odağında yeniden doğrulama. Okundu işlemi diğer kademeyi veya başka hesabı değiştirmez.
- Ortak yönetici panelinde seçili kademenin aktif atanmış öğretmenlerine veya aktif yetkili öğrencilerine 1–1000 alıcılı duyuru. Gönderimden önce güncel alıcı sayısı ve kimlik listesinin hash'i önizlenir; kayıt sırasında aynı güncel alıcı kümesi ve yetki tekrar kontrol edilir. Açık gönder butonu, UUID idempotent makbuz ve audit. Yönetici olmayan hesaplar gönderemez; anon/authenticated RPC kullanamaz.
- Öğrenci için kendi kademe bildirimlerini okuma/okundu API'si hazır; öğrenci portalında zil, teslim ve çalışma kaydından öğretmene bildirim, geciken ödev otomasyonu ve eski bildirimlerin güvenli eşlenmesi henüz tamamlanmadı. Legacy admin/öğrenci arayüzleri bu aşamada değiştirilmedi (yeni yönetici duyuru alanı hariç); öğretmen önizlemesi eski bildirime geri düşmez.
- `tests/sql/teacher-school-access/notification-scope.sql` iki okul, yeni ödev ve onay, bildirim kaynağı, başka kullanıcı, yanlış kademe/kurum ve atanmamış öğrenci, tekli/toplu okundu, idempotent duyuru, hatalı önizleme ve iptal testleri başarılı. `homework-scope.sql`, `assignment-scope.sql`, `assignment-selection.sql`, `management-scope.sql` tekrar başarılı; test kurumu/bildirim/makbuz artığı sıfır, 64 eski kayıt değişmedi. Staging güvenlik kontrolünde yeni uyarı yok, dört eski LGS import fonksiyonunun search_path uyarısı mevcut. Gerçek tarayıcı önizlemesi ve canlı yayın yapılmadı.

## Aşama 3.10 — Tek öğretmen hesabı ve yönetici kademe atamaları
- Staging migration `20261217114203_admin_school_management` uygulandı; sadece sentetik ve geri alınan verilerle prova. Yeni yönetici RPC'leri yalnız servis rolü üzerinden, aktif ADMIN kullanıcı ve açık kademe yetkisiyle çalışır. Bir öğretmen hesabı tek `users.id` ve e-posta; her kademede en fazla bir aktif profil ve ayrı branş.
- Yönetici Öğretmenler sekmesinde aynı hesap bir kez listelenir; seçili kademe branşını tanımlama, mevcut kademeye ders/branş ekleme, sınıf veya bireysel öğrenci atama ve atamayı mantıksal iptal. Branş tek başına giriş yetkisi vermez; aktif atamalar belirler. Aynı hesap her iki kademede çalışabilir; ikili erişim varsayılan ortaokul, yalnız lise varsa lise, son atama iptalinde erişim yok. Geçmiş ilişkiler ve ödevler korunur. Geçmiş sınıf/öğrenci/ödev kaydı olan profilin branşı değiştirilmez. Şu anda var olan aktif öğretmen hesapları yönetilir; yeni kullanıcı/şifre/arşiv akışı ayrı aşamada taşınacak.
- Önizleme yönetici Öğretmenler, Sınıflar, Öğrenciler, Kaynaklar sekmeleri sunucu kapsamlı kademe listeleri; seçilen kademe dört sekmede korunur. Sınıf seviyesi, öğrenci sınıfı/bireysel ve kaynak dersi/sınıf seviyesi filtreleri. Öğrenci sınıfsızsa açık veritabanı kademesi kullanılır. Sınıf/öğrenci/kaynak listeleri bu aşamada okuma ve filtreleme; oluşturma, detay düzenleme, kitap katalog/atama yazmaları henüz taşınmadı.
- Tüm yeni yazmalar UUID idempotent, audit kayıtlı, öğretmen hesabı ve kademe profilinin beklenen eski branşı ile eşzamanlı değişim doğrulanır. İptal fiziksel silme değildir; eski öğretmen ilişki/profil yazma API'leri opt-in staging yönetici için kapalı. Diğer legacy yönetici modülleri ve uçtan uca tüm API yüzeyi denetimi açık; ana dal ve canlı veritabanı değişmedi.
- `tests/sql/teacher-school-access/admin-school-scope.sql` iki kademe, tek login, yanlış/eksik kademe, rol ve yetki, branş tek başına erişim vermeme, sınıf ve bireysel öğrenci ataması, çift/tek/atamasız yönlendirme, tekrar, eski branş değişikliği kilidi ve geçmişin korunması başarılı; sentetik kurum ve makbuz artığı sıfır. Staging mevcut yönetici hesabında yalnız ortaokul erişimi var; lise erişimi ayrıca yetkilendirilmeden menüde görünmez. Çift yönetici yetkisi sentetik provada doğrulandı; gerçek hesap grant'ı değiştirilmedi. Vercel opt-in gerçek tarayıcı testi henüz yapılmadı.

### Öğrenci portalı — staging
- Tek aktif öğrenci profili ile tek geçerli okul izni eşleşir; öğrenci kademe seçmez. Belirsiz çift profilli hesaplar yönetici düzeltmesi olmadan açılmaz. Mevcut tek-kademeli ortaokul kayıtları salt okunur doğrulandı (8 hesap, 23 ödev, 72 öğrenci-kaynak ilişkisi görünümü, 2 çalışma kaydı). Gerçek veri değişikliği yok.
- Yeni portal aynı doğrulanmış Preview bayrağı altında açılır. Kimlik yalnız oturumdan; eski `/api/data` ve sınav yoluna fallback yok. Öğrenci panelinde ödev, kaynak, çalışma, haftalık plan, ilgili sınav sonuçları ve bildirimleri gösterir; renk ve okul adı kademeye göre değişir.
- Ödev tesliminde soru/süre/sayfa toplamı ve sayfa aralığı birleşimi hesaplanır; test doğru/yanlış/boş girişi mevcut kapsamlı assessment işlemini kullanır. Onaylı ödev kilidi, idempotency ve öğretmene tamamlanma bildirimi işlemseldir. Kitap çalışma kayıtları yalnız etkin atamaya ve atanan sayfalara yazılır.
- `student_school_portal.sql`, `student_school_portal_permissions.sql`, `student_school_portal_write_fix.sql` staging'de sırayla uygulanmıştır. `tests/sql/teacher-school-access/student-portal.sql` iki kademe, servis rolü, yabancı öğrenci ve kademe, atanmamış kitap, kısmi/tam teslim, tekrar, onay kilidi, test revizyonu, ilerleme ve yetki iptalini sentetik geri alınan veride doğruladı.
- Sınırlamalar: son 500 ödev, 300 kaynak/çalışma, 200 sınav; kaynak başına ilk 1.000 test. Bağımsız test sonucu yazma, geçmiş kayıt düzenleme, geniş sayfalama ve tarayıcı kabulü açık. Canlıya alınmadı.


### Yönetici hesap yaşam döngüsü ve nakil — staging
- Geliştirme kapsamı: öğretmen / öğrenci geçici şifre sıfırlama, pasif hesabı tekrar açma, kademeler arası yeni öğrenci profiliyle nakil, açıkça seçilen kademeyi koruyarak çift aktif profil/izin düzeltme, boş sınıfı arşivleme ve yeniden açma. Öğretmen hesabı ve kademeler arası işlemler iki okul yetkisi ister.
- Eski profil / sınıf / ödev / çalışma / sınav kayıtları silinmez veya başka kademeye taşınmaz. Nakilde eski öğrenci üyeliği, öğretmen ve bireysel kaynak atamaları kapanır; yeni kademe için yeni öğrenci kimliği açılır. Yeniden etkinleştirme eski doğrudan atamaları otomatik geri yüklemez. Sınıf arşivinde aktif öğrenci/açık üyelik engeli var.
- `admin_school_lifecycle.sql`, `admin_school_lifecycle_hardening.sql`, `admin_school_portal_sessions.sql` staging'de sırayla uygulandı. Önizlemede eski stateless çerezler kabul edilmez; yeni giriş sunucu tarafında rastgele oturum kimliğine bağlanır ve her korumalı istekte doğrulanır. Şifre sıfırlama, pasifleştirme, nakil ve kademe düzeltmesi hedef hesabın oturumlarını kapatır. Zorunlu şifre değişikliği oturum ve beklenen eski credential üzerinden atomik; diğer oturumlar kapanır. Canlı bayrak kapalı kaldığı sürece eski davranış korunur.
- Sentetik geri alınan SQL testleri: `admin-lifecycle.sql` (iki kademe, gerçek service-role RPC, eski şifre/oturum reddi, şifre değişikliği, sınıf arşivi engeli, çift profil düzeltme, tarihi kayıt korunması, nakil, yeniden etkinleştirme ve logout); önceki öğrenci, yönetici ve bildirim testleri de geçti. Gerçek staging yönetici hesabında yalnız ortaokul izni bulundu; bu nedenle iki kademe hesap işlemlerini gerçek kullanıcıyla denemek için yetki hazırlığı gerekiyor. Hiçbir gerçek hesap veya izin değiştirilmedi.
- Canlı geçişten önce tüm API uçları, eski oturumlardan yeni oturumlara geçiş ve tarayıcı kabulü ayrıca denetlenecek.

### Atomik toplu kaynak ve lise CSV sonuç girişi
- Staging migration: `admin_school_resource_import.sql`. Tek kademede tek türde 1–100 satır; kayıtlar ya tamamen yazılır ya tamamen geri alınır. Başarılı istek tekrarları makbuzdan döner, mevcut yayımlanmış testler değiştirilmez.
- Yönetici Kaynaklar panelinde kitaplar, seçili kitapta üniteler/konular/testler (aynı seçili konu) için UTF-8 CSV/TSV veya Excel yapıştırma, önizleme ve onay. Yayımlamak için her testte doğrulama kaynağı gereklidir.
- Lise sonuçlarında CSV/TSV dosyası; sınav türü, tarih, ad, öğrenci numarası + adı ve doğru/yanlış sütunları doğrulanır. Ortaokul mevcut Excel/PDF akışı korunur. Doğrudan lise XLSX/PDF ve yayınlanmış katalog düzeltmesi hâlâ açık.
- SQL prova: `tests/sql/teacher-school-access/admin-resource-import.sql`. Yeni işlevin canlıya aktarımı yapılmaz.

### Sınav analizleri ve raporlama (staging)
- `school_exam_analytics.sql` sadece aktif yönetici kademe yetkisi veya öğretmenin atanmış öğrencileri için okuma yapar. Aktif güncel sınıf üyeliği, 366 güne kadar tarih aralığı, LGS/TYT/AYT/YDT ayrı ayrı; 2.000 kayıttan büyük aralıklar için eksik hesap yerine daraltma istenir.
- Aynı sınav türü ve aynı ders/test soru sayısı kombinasyonu karşılaştırılır; AYT girilmeyen testler sıfır sayılmaz. Ortalama kayıt başına, tarih grafiği günlük ortalama, geçmiş sınıf yerine güncel sınıf; geçersiz/belirsiz sonuçlar dışlanıp sayılır. Resmî puan veya sıralama hesaplanmaz.
- Yönetici kademe seçip analiz/sonuç girişi; öğretmen sınıf/ders analizi ve öğrenci gelişimi; öğrenci kendi gelişim grafiği. Excel (XLSX), yazdır/PDF ile seçili grup raporu. Eski LGS PDF/Excel akışı opt-in ortamında yalnız ortaokul yetkili yönetici ve ortaokul kayıtlarına sınırlandı; üretim yolu değişmedi.
- SQL sentetik prova: `tests/sql/teacher-school-access/exam-analytics.sql`. Canlıya alma ve gerçek tarayıcı kabulü açık.

### Lise XLSX/PDF dosya içe aktarma (staging)
- Yönetici lise sonuç girişinde XLSX/PDF dosyası seçimi ve sınav türüne göre indirilebilir XLSX şablonu. Dosya tarayıcıda okunur, ham belge yüklenmez; yalnız yönetici onaylı sonuç satırları mevcut okul kapsamlı/atomik YKS RPC ile kaydedilir.
- XLSX: görünür çalışma sayfası, başlık ve ilk/son veri satırı, sütun önerisi + açık eşleme; 5 MB, 15 sayfa, sayfa başına 500 satır/80 sütun, işlem başına 100 öğrenci. Öğrenci numarası başındaki sıfırlar metin veya açık sıfır biçiminde korunur. Formüllü/belirsiz hücre, tekrar eden öğrenci, yanlış numara/ad veya geçersiz skor kaydı bloke eder.
- PDF: 5 MB, 20 sayfa, her sayfada aynı tek satırlı açık No/Ad Soyad ve D/Y test başlıkları; geometrik sütunlar, belirsiz taşmalar reddedilir. OCR, taranmış ve özel çok satırlı yayıncı tabloları desteklenmez. AYT girilmeyen test boş kalır; TYT/YDT tam test çifti zorunlu.
- Önce örnek tablo ve tüm doğrulanmış öğrenci/numara/test sonuçları önizlemesi, sonra açık kaydetme onayı. Dosya/başlık/kademe/sütun/aralık değişince önceki onay geçersiz. Gerçek yayıncı dosyası ve tarayıcı kabulü yapılacak; canlıya aktarım yok.

### Kaynak/katalog düzeltme ve arşiv (staging)
- `admin_school_resource_lifecycle.sql` önceki admin katalog, öğrenci ve öğretmen atama migration'larından sonra uygulanır. Yalnız mevcut kademe kapsamlı fonksiyonlar güncellenir, servis dışı çağırma hakları değişmez; canlı uygulama yok.
- Yönetici aktif/arşiv kaynakları kademe, sınıf ve dersle süzer. Kitap adı/yayınevi düzenlenebilir; kitap sayfa sınırı yalnız hiçbir katalog konusu, çalışma, ödev veya atama geçmişi olmayan kitapta değişir. Ders/kademe değişmez. Doğrulanmamış ödev varken kitap arşivlenemez; uygun atamalar korunur, geri açıldığında yeniden görünür, arşiv süresince yeni seçim yok.
- Ünite ad/kod düzeltme, yalnız boş ünitede arşiv ve geri açma; konu adı düzeltme, yalnız hiç testi/ödevi olmayan konuda sayfa/ünite düzeltme. Bağımsız konu arşivi bu aşamada yok.
- Yayımlanmış test yalnız hiç ödev referansı olmadığında aynı test numarası ve konu kimliğini koruyarak, açık kaynak kanıtıyla düzeltilebilir. Kullanılmış testin soruları değişmez. Test arşiv/geri açma revizyonu artırır; yalnız geçerli kanıta/sayfa aralığına sahip test yeniden yayımlanır. Ödev snapshot'ı ve teslim sonucu değişmez; arşivli testin önceki ödevi tamamlanabilir. Aynı numarayla yeni baskı/sürüm iş akışı ayrı geliştirme.
- Yeni işlemler kitap sürümünü yeniler, idempotent istek ve önce/sonra denetim alanlarını kullanır. Staging öğretmen atama işlemi kaynak satırını paylaşım kilidiyle alır; arşiv/düzeltme ile aynı kaynakta yarış engellenir. Diğer kademe ve kurum erişemez. Gerçek tarayıcı kabulü ve eski üretim veri yolu uyumu yayın öncesi ayrıca kontrol edilecek.
- Sentetik geri alınan prova: `tests/sql/teacher-school-access/admin-resource-lifecycle.sql`; eski kaynak, içe aktarma, öğretmen atama/ödev ve öğrenci portalı testleri tekrar çalıştırılır.

### Gelişmiş ödev paketleri (staging)
- `advanced_school_homework.sql` kaynak yaşam döngüsü aşamasından sonra uygulanır. Yeni özel şema tabloları RLS etkin ve tarayıcı rollerine kapalı; öğretmen ve öğrenci için mevcut oturum/kademe kapsamı yeniden doğrulanır.
- Öğretmen, yetkili sınıfa/tüm veya seçili öğrencilere ya da bireysel öğrenciye 1–10 parçalı paket verir (bir pakette en çok 100 öğrenci ve 500 öğrenci × parça kaydı). Sayfa, konu (katalogdaki tüm atanmış sayfalar, kimlik ve aralık doğrulaması), seçilmiş yayımlı testler, soru, süre, serbest görev birleştirilebilir. Parçalar farklı atanmış kitaplardan olabilir ancak aynı seçili ders ve kademe içindedir. Sınıf kitap aralığı tüm sınıftaki ortak yetkiyle sınırlı kalır. Ödevlerin tarihleri ortak.
- Bir parça çakışır, katalog güncelliğini kaybeder veya yetki dışına çıkarsa tüm paket, bildirim ve kayıtlar geri alınır; aynı istek kimliği güvenli tekrar edilir. Konular kaynak konu kimliğiyle mevcut sayfa ödevi olarak kaydedilir. Paket parçaları eski görev, test snapshot'ı ve çalışma kayıtlarını yeniden kullanır; bağımsız edit/silme kilitli (paket geneli edit/iptal sonraki aşama).
- Yüzde: sayfa aralıklarının birleşimi (yinelenen sayfa bir kez), çözülen soru/hedef, süre/hedef, teslim edilen test/seçili test, serbest görev teslimi. Parça yüzdeleri tam sayı tabana yuvarlanır, paket eşit ağırlıklı parça ortalamasıdır; tüm parçalar tamamlanmadıkça %100 olmaz. Doğruluk oranı değildir. Ayrı bir yüzde hedefi türü veya eski PERCENT_TARGET kayıtlarının dönüşümü yok.
- Öğrenci ödevler sayfasında paket ve parça ilerlemesi, mevcut teslim formları; öğretmen her öğrenci için tüm tamamlanmış parçaları atomik onaylar, önceki tekil onay yöntemleri sürer. En yeni 200 öğrenci paketi ve mevcut 500 ödev sınırı; daha eski ödevler tekil listelerin sınırlarıyla gösterilir. Gerçek tarayıcı kabulü ve canlıya alma açık.
- `tests/sql/teacher-school-access/advanced-homework.sql`: her iki kademede paket/alt grup, çoklu sayfa, konu, test, sayı/süre, serbest hedef, çakışma ve atomiklik, yüzde, teslim, onay, kilit, yanlış kademe ve yanlış öğrenci, tekrar. Sentetik veri geri alınır.
