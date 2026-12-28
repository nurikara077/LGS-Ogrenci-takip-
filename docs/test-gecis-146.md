# 146 · Test şemasına özgü ödev geçişi

28 Aralık 2026 · 83f2593 tabanı · **Yalıtılmış doğrulama geçti.** Test projesinde yalnız kataloglar okundu. Uzak veri satırları alınmadı. Yerel karşılaştırmada 28 Aralık yedeğinden gelen tanımlar kullanıldı. Canlı sisteme bağlanılmadı.

[İleri SQL](../database/reconcile/20261228123845_staging_homework.sql) · [Geri dönüş](../database/reconcile/rollback-20261228123845_staging_homework.sql) · [Bellek testi](../database/release/check-146-staging.mjs)

## İki farkın açıklaması

1. teacher_homework_manage işlevinin satır boşlukları ayıklandığında kalan tek fark test_homework_teacher_scope çağrısının şemasıdır. Testte public, yedekte education_private kullanılıyor. Testte ilgili kapsam işlevi public altında bulunuyor. Yeni dosya bu çağrıyı değiştirmez.
2. Yedekte assessment_rpc dört ödev işlemini education_private altındaki işlevlere iletiyor. Test sürümü aynı dört işlemi public altına yönlendiriyor. Ayrıca aktör ve kademe kontrolleri, kitap kataloğu, eski ödev işlemleri, sınıf kurulumu ve sınav içe aktarma, onay ve üstveri işlemleri var. Bu yüzden yedekteki gövdeyi testte kullanmak başka işlemleri kaybettirebilir. Onay işlevinde daha önce saptanan satır sonu farkı da test sürümünün kendi özetiyle korunuyor.

## İzinler ve tasarım

[Uygulama](../api/_lib/assessmentRpc.ts) kapsamlı isteklerde public.education_assessment_rpc çağırıyor. Bu işlev SECURITY INVOKER ile çağıranın izinlerini kullanır. Testte ayrıca dört özel ödev işlevi doğrudan education_private.assessment_rpc çağırıyor. Genel yordamın sahibi lgs_education_runtime. service_role doğrudan EXECUTE sahibi, postgres bu izni service_role üyeliği üzerinden devralıyor. postgres hedef çalışma rolüne geçemiyor. anon ve authenticated genel yordamı çalıştıramıyor.

Geçiş öncesi yerel seçim ve yönetim senaryoları geçti. Önceki 42501 bu modelde tekrarlanmadı. Yeni geçiş isteğe bağlıdır. Dört sabit ödev çağrısının yalnız hedefini mevcut public.education_assessment_rpc girişine taşır. Aynı özel yordam çalışmaya devam eder. Genel iznin kaldırılması bu yolu ve diğer uygulama çağrılarını etkileyebilir. Yeni yetki, nesne, üyelik ve sahiplik devri yok. Mevcut genel yetki daraltılmadı.

## Uygulama sınırı ve geri dönüş

- 20261228123845 test düzeni içindir. [20261228114602](odev-gecis-146.md) farklı yedek düzeni içindir. Birlikte veya art arda uygulanmaz. İki çift de otomatik geçiş dizini dışında. Testteki sonuç diğer şemaya genellenemez.
- İleri ve geri SQL tek atomik ifade olarak süper kullanıcı olmayan postgres oturumu için tasarlandı. İşlev gövdeleri, sahipler, güvenlik ayarları ve izin önkoşulları kontrol edilir. Beklenmeyen durumda işlem kesilir. Yeni gövdeyi sonradan düzenleyen değişikliklerin üzerine yazılmaz. Geri dönüş yalnız dört çağrıyı testteki doğrudan biçimine çevirir.
- Uzak uygulama ve tarayıcı testi yapılmadı. [Önceki kontrolde](test-uyumu-146.md) sorgu rolü salt okunurdu. Gerçek yazma oturumunun postgres olarak çalışacağı doğrulanmadı. Uzak uygulama için ayrı karar ve onay gerekir.

## Yerel kanıt

Test projesinin public ve education_private katalogları kullanılarak boş PGlite modeli oluşturuldu. Yalnız ilgili roller, üyelikler ve izinler modellendi. Kurulum ve sentetik veri hazırlığından ayrı olarak geçişler postgres, ödev işlemleri service_role kimliğiyle sınandı. checkStaging146(db) hazırlanmış, boş ve açık işlemi olmayan bellek modeli bekler. Şema çıkarımı ve yerel model Git dışında tutuldu.

- Ortaokul ve lisede seçim ve tekrar, düzenleme ve onay geri alma, kısmi silme ve yeniden atama, kaynak ve öğrenci teslimi 8/8 geçti.
- Başlangıç ve son durumda 50 tablo boş. 216 işlevden yalnız dört gövde değişti. Roller, üyelikler, şema ve nesne izinleri ile 73 politika eşleşti. İki ileri ve geri tur sonunda işlev tanımları başlangıca döndü.
- Eksik üyelik, istemci rolleri, yinelenen uygulama ve son gövdede kasıtlı uyumsuzluk denemeleri reddedildi. İlk çalışmada test aracında oturum sıfırlama sorunu giderildikten sonra tüm senaryolar yeniden çalıştırıldı.

146 açık. 115, 10 belirsiz aktarım, yeni harici kopyaların teyidi, sorumlular ve yayın onayı bekleniyor. 147 başlatılmadı.
