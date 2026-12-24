# Ortaokul ve lise portalı • birleşik geçiş

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — 20 Aralık 2026 tarihinde birleşik portal geçişi uygulandı. Bu eski tek kademeli şema talimatlarını mevcut test veya canlı veritabanında yeniden çalıştırmayın. [Proje durumu](../../PROJECT_STATUS.md) · [Veritabanı kaydı](../../DATABASE_CHANGES.md) · [Yayın prosedürü](../../DEPLOYMENT.md)


Bu seçenek henüz ilk geçiş yapılmamış eski LGS şeması içindir. Staging veritabanına uygulanmaz. Temel release.sql ile birlikte çalıştırmayın. Eski ve yeni uygulama sürümlerini aynı anda yazmaya açmayın.

053 · Üretici, TO ifadesi sonraki satırda olan sunucu izinlerini de korur. Kurulum sonunda ödev özeti, oluşturma ve onay için üç iç ve üç dış işlev denetlenir. [Mevcut ortamların kontrolü](../../docs/yetki-incelemesi-050.md) için yalnız izinli hedefte katalog sorgusu kullanılır. Kurulum paketi mevcut izinleri onarmak amacıyla çalıştırılmaz.

074 · [Şema uyumu ve geri dönüş](../../docs/gecis-uyumu-088.md) ve [çift şema](../../docs/cift-sema-097.md) için homework074.py kullanılır. Birleşik kurulum kapsam işlevini education_private içinde oluşturur. 074 bu temel paketle otomatik uygulanmaz.

[098 birleşik provası](../../docs/birlikte-gecis-098.md) için bu dizinde `node portal-check.mjs --check-098` çalıştırılır. [099](../../docs/geri-donus-korumasi-099.md) ile bu denetim P7099 reddini ve işaretsiz güvenli dönüşü sınar.

[100 kilit provası](../../docs/kilit-provasi-100.md) için ayrı yerel PostgreSQL ortamında `node check-100.mjs` kullanılır. [101](../../docs/bekleyen-islemler-101.md) ile bekleyen onay ve geçmiş çalışma istekleri birlikte sınanır. Mevcut 074 için protect seçeneğini incele.

## Paketi üretme

Bu klasörde aynı Git sürümünden üretin. Üretici ağ bağlantısı açmaz ve SQL çalıştırmaz.

```sh
python3 -B build.py --with-portal > portal-rehearsal.sql
python3 -B build.py --with-portal --apply-script > portal-release.sql
node portal-check.mjs
```

İlk dosya ROLLBACK, ikinci dosya COMMIT ile biter. İkisi de tek işlemde önce eski LGS kayıtlarını doğrular, sonra portalı kurup 31 tabloyu yeniden karşılaştırır. portal-order.txt sırası önemlidir. İki sürüm denetimli öğrenci yaması farklı fonksiyon gövdesiyle karşılaşırsa işlemi durdurur. Portal kurulum parçalarını ayrı ayrı çalıştırmayın.

## Ön koşullar

1. [Temel paket](README.md) ön kontrolü, yedek, geri yükleme ve yazma durdurma adımları geçerlidir. İlk provayı gerçek şemayla eşleşen yalıtılmış kopyada yapın. Bellek testi sadeleştirilmiş tablo tanımları kullanır. Gerçek Supabase sahiplikleri, ek politikalar, tetikleyiciler ve mevcut tüm veriler bu provada yoktur.
2. Bakım rolü RLS kapsamındaki tüm eski satırları görebilmeli, rol oluşturabilmeli, üyelik ve fonksiyon sahipliği verebilmelidir. lgs_education_runtime önceden varsa kurulumu durdurun. Var olan rolü silmeyin. education_private şemasını PostgREST erişimine açmayın.
3. Aynı yeni bakım bağlantısında temel ayarlara ek olarak lgs.portal_org ve lgs.portal_admin için açıkça yetkilendirilen kurum ve aktif ADMIN kullanıcı kimliğini belirleyin. lgs.portal_approved ve lgs.restore_verified değerleri confirmed olmalıdır. Bunlar operatör beyanlarıdır. Kalıcı dosya ayrıca lgs.release_approved onayını gerektirir. Yalnızca ilgili ortam için onay verildikten sonra psql -X -v ON_ERROR_STOP=1 kullanın. Çalıştırma yetkisi ya da onay bu belgeyle verilmez.
4. Aktif yöneticilere ve aktif ortaokul profili olan öğrencilere ortaokul erişimi korunur. Yalnız seçilen yöneticiye lise erişimi eklenir. Öğretmen yetkisi aktif atamalardan gelir. Lise öğrenci erişimi ayrı aktif profil ve aynı kurumda geri alınmamış yetki gerektirir. Otomatik öğrenci taşıması yapılmaz. Çift profilli kullanıcıda aktif profil benzersizliği kademe bazındadır.
5. Önce SQL kurulumunu ve COMMIT sonucunu doğrulayın. Trafik kapalıyken aynı uygulama sürümünün sunucu tarafında SCHOOL_PORTAL_PRODUCTION_PROJECT_ID değerini doğrulanmış canlı Vercel proje kimliğine, EXPECTED_SUPABASE_PROJECT_REF değerini doğrulanmış canlı Supabase referansına ayarlayın. SUPABASE_URL ve mevcut sunucu anahtarı aynı canlı projeye ait olmalıdır. SCHOOL_PORTAL_PRODUCTION=1 yalnız onaylı canlı dağıtımda kullanılır. Önizleme bayrağı canlıyı açmaz. Hatalı proje veya hedef erişimi engeller. Kullanıcılar yeni portal oturumu için tekrar giriş yapmalıdır.
6. Trafik öncesinde kurum ve kademe sınırlarını, eski kayıtları, oturum iptalini ve bir izinli ödev işlemini doğrulayın. SQL kurulumundan sonra eski uygulamanın sınırsız sorgularıyla lise verisi sunmayın.

## Yetki ve geri dönüş sınırları

API işlevleri anon ve authenticated rollerine kapalıdır. Kimlik, aktiflik ve kurum uygulama sunucusunda doğrulanır. Test ödevlerinin oluşturma, teslim, düzenleme ve onay işlemleri oturum açamayan RLS rolü üzerinden çalışır. Bu rol yalnız oluşturulan işlev için kullanılır. Sunucu anahtarını tarayıcıya vermeyin.

İşlem sırasında hata olursa ROLLBACK yapın. COMMIT sonrasında lise verisi varsa yalnızca bayrağı kapatmak güvenli bir geri dönüş sağlamaz. Trafiği kapalı tutun, yedeği ayrı ortama geri yükleyip geçiş sonrası yazıları uzlaştırın ve önceki uygulama sürümüyle birlikte doğrulayın. Rol, şema veya öğrenci kayıtlarını topluca silmeyin.

## İşlem günlüğü

Birleşik paket üretilirken portal.py, işlem günlüğüne kullanıcı bilgisi eklemeyen yönetim işlemlerinde portal-audit.sql içindeki yordamı kullanır. Mevcut öğretmen günlükleri korunur. Yardımcı işlev yalnız aynı kurumun etkin yönetici veya öğretmen hesabından actorName ve actorRole alır. Geçersiz hesap veya boş ad durumunda ilgili işlemin tamamı geri alınır. Eski günlükler yeniden yazılmaz ve audit_logs_actor_snapshot_chk korunur.

portal-check.mjs, canlıdaki günlük kısıtını örnek verilerle sınar. YDT sonucu tekrar gönderildiğinde tek günlük kaydı oluştuğunu, içeriğinin korunduğunu ve kurum dışı hesapların reddedildiğini denetler.
