# 109 · Ödev kapsamı ve sınıf atamaları

## 26 Aralık 2026 · 109 tamamlandı

[Staging e187bcc](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e187bcc7b6edbf50212e9cad90838f2b1c5fbfc3) ve test Supabase projesinin salt okunur şema tanımları kullanıldı. Mevcut kayıtlar okunmadan 50 boş tablo, 212 işlev ve 73 politika PGlite belleğinde kuruldu. Yerel kurulumda denetim tablosunun otomatik kimlik alanı desteklendi. Uzak SQL geçişi yapılmadı. Test işlemleri geri alındı. Canlıya bağlanılmadı.

| Kabul | Ortaokul · 8. sınıf | Lise · 10. sınıf |
| --- | --- | --- |
| [Konu ödevi](../tests/sql/teacher-school-access/class-topic-homework.sql) | Geçti | Kademe ve iki sınıf düzeyi değeri uyarlanarak geçti |
| Seçili öğrenci, ardından tüm sınıf | Yalnız eksik öğrenci aldı | Yalnız eksik öğrenci aldı |
| Kısmi test, tekrar, bireysel atama, kontrol tarihi | Geçti | Geçti |
| Eski konu ve tam sayfa eşleşmesi | Geçti | Geçti |
| Form temizliği ve atama ayrımı | Sınıf ve bireysel geçti | Sınıf ve bireysel geçti |

- Kapsam dışı öğrenci reddedildi. Aynı istek ikinci kayıt oluşturmadı. Yeni istekle aynı testi tekrar verme engellendi. Herkes tüm testleri alınca konu kilitlendi. Yeni yayımlanan test, test bazlı atamada yeniden seçilebildi. Seçenek ve oluşturma işlevlerinde çalıştırma yetkisi service_role için var, anon ve authenticated için yok.
- Ek sentetik SQL denemelerinde eski TOPIC_TARGET kimliği yeni yayımlanan test dahil aynı konuyu kapattı. Kimliksiz kayıtta yalnız tek yayımlanmış testle tam sayfa eşleşmesi sayıldı. Kısmi ve çakışan aralıklar, silinen kayıtlar ve üyelik öncesi atamalar engel oluşturmadı. İlk denemede değişmez grup tarihini güncelleme reddedildi. Son denemede grup doğru tarihle oluşturuldu ve üyelik tarihinin iki tarafı sınandı.
- [Öğretmen bileşeni](../src/components/teacher/TeacherSchoolHomeworkPreview.tsx) yerel Chrome’da 390 × 844 boyutunda sentetik API ile sınandı. Beş testin ikisi kapalıydı. Seçim üç test ve 39 sorudan bir test ve 12 soruya indi. Başarıdan sonra hedef, kitap ve testler temizlendi. Aynı başlıklı üç öğrenci kaydı iki atama kimliğine göre iki satırda kaldı. Vazgeçme istek üretmedi. Onaydan sonra tek silme isteği taklit sunucuya gitti. Altı dosyada 62/62 Vitest geçti. Tarayıcı ve SQL ayrı sınandı.
- [Eski grup denemesi](../tests/sql/teacher-school-access/legacy-group-removal.sql) ortaokulda yalnız iki uygun kayıtla geçti. Ortaokul beklentisi liseye taşındığında iki yerine sıfır kayıt döndü. [Grup yordamı](../supabase/migrations/20261225160000_partial_class_homework_delete.sql) üyeliği değişmiş eski TOPIC_TARGET grubu için istisnayı yalnız ortaokula tanıyor. Lisede silme kilidi ve sıfır kapsam ayrıca doğrulandı. Yetki genişletilmedi. [117](odev-silme-117.md) üyelik değişimi ve yeniden atama farkını doğruladı. [118](odev-kapsam-118.md) kimliksiz konu ile bağımsız sayfa ödevini ayrı karşılaştırdı.

## 26 Aralık 2026 · 112 sırasında kayıtlı önceki durum

- **109 o tarihte açıktı.** Kısmi sınıf ataması, bireysel atama ve tekrar engeli için aşağıdaki kanıtlar geçerli. İki kademenin SQL sonuçlarını ve yetki kapsamını ayrı kaydet. Eski konu kimliklerinin ve tam sayfa eşleşmelerinin nasıl sayıldığını doğrula. Formun başarılı kayıt sonrasında temizlendiğini ve aynı adlı atamaların ayrı kaldığını doğrula. [113](ortam-karsilastirma-113.md) iki ortamda güncel işlev gövdelerini doğruladı. 25 Aralık sürümleri iki geçmişte de ayrı kayıtlı değil. Önceki hazırlık notundan yayın veya yeniden uygulama sonucu çıkarma.
- **110 tamamlandı.** [PR #106](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/106) için aada6b0 kayıtlı. On grubun kapsamı ve öğretmen ekranında yedi atama doğrulandı. Gerçek silme yapılmadı. Aşağıdaki yeniden atama denemeleri staging’de geri alındı.
- **111 tamamlandı.** [PR #107](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/107) için e2d01d1 kayıtlı. Üç karma sınıf senaryosunda sırasıyla 3, 2 ve 3 başlanmamış görev silindi. Bireysel kilitler ayrıca staging’de sınandı. 117 ortak kabul içindir.

Kaynaklar [adım kayıtları](../AGENTS.md) ve [proje durumu](../PROJECT_STATUS.md). 112 sırasında yeni test, yayın veya veri işlemi yapılmadı.

25 Aralık 2026 · İlk incelemede canlı üzerinde yalnızca ekranlar okundu.

## Bulgular

- Konu modunda sınıftan seçim arayüzde gizleniyor. İstek ve 067 SQL yordamı seçili öğrenci listesini reddediyor.
- İncelenen hesapta listelenen 355 kayıt Konu hedefi türünde. Kapsam hesabı yalnız Test ödevi türünü okuyor. Ad veya sayfa benzerliğinden otomatik eşleştirme yapılmaz.
- Yeni form ilk açılışta geçmişi göstermedi. Mevcut kod kayıttan sonra listeye dönüyor.
- Bir sınıf atamasında grup doğrulanamadığı için silme kapalıydı. Üyeliği değişmiş, çalışmaya başlanmış veya eksik grupların koruması sürer.

## Kabul

1. Önce izole test veritabanında 067 sonrası yordamları karşılaştır. Yeni SQL geçişini tek işlemde uygula ve iki kademede class-topic-homework.sql senaryosunu çalıştır. Yetkili rol dışındaki istemcilerin erişemediğini doğrula.
2. Eski TOPIC_TARGET kaydı, aynı kurum, kademe, öğrenci, kitap ve konu kimliğinde konunun tamamını kapsar. Eski atamanın test sürümü bilinmediğinden sonradan eklenen testler de bu durumda kapalı kalır. Silinmiş veya sınıfa katılım öncesi değerlendirme kayıtlarını hariç tut. Kimliksiz geçmiş için önce salt okunur inceleme yap.
3. İki kişilik sınıfta ilk öğrenciyi seç, ardından tüm sınıfı seç. İkinci işlem yalnız ikinci öğrenciyi etkilemeli. İkisi de aldıktan sonra konu kilitlenmeli. Bireysel atama ve kısmi test seçiminde de tekrar olmamalı.
4. Form kayıttan sonra temizlenmeli. Yönetimde sınıf ve atama kimliğiyle tek grup görünmeli. Aynı adlı ödevler birleşmemeli. Silme yalnız sunucunun doğruladığı grup için onaydan sonra çalışmalı. Bir gönderim farklı eksik test kümeleri üretiyorsa her sunucu ataması ayrı kalır.
5. Yönetim ekranında görülen doğrulanamayan grup için özgün atama yanıtı, geçerli grup üyeleri ve görünürlük koşulları karşılaştırılmadan silme kilidini değiştirme.

Yerel doğrulama için 083 proje kopyasına GitHub'dan okunan ilgili kaynaklar ve değişiklikler uygulandı. 10 dosyada 91 Vitest testi, TypeScript ve Git farkı denetimi geçti. Bu ilk yerel kontrolde SQL ve tarayıcıda yazma senaryoları çalıştırılmadı.

## 25 Aralık 2026 · Kısmi atama ve tekrar kontrolü

**Kural.** Aynı kitaptaki bir konu için her test yalnızca o testi almamış öğrencilere atanır. Tüm sınıf seçildiğinde önceki alıcılar dışarıda kalır. Yayımlanmış testlerin tamamını herkes aldığında konu kapanır.

### Canlı · Salt okunur kontrol

- 8-A Fen Bilimleri sınıfında 18 aktif öğrenci ve 9 kitap incelendi. Beş kitapta 14 konu “Verildi” olarak kapalıydı. Her birinde 18 farklı aktif öğrencinin kaydı vardı. Örnek kitapta tek ve iki öğrenci seçilince de kapalı konular seçilemedi.
- Test içeren 8 kitapta 108 konu ve 838 yayımlanmış test vardı. 169 test herkes için kapalı, 669 test tüm sınıfa açıktı. Kısmi durumda test bulunmadığı için canlıda yeni atamayla deneme yapılmadı.
- Güncel sınıf listesiyle geçmiş kayıtlar karşılaştırıldı. “Mevsimler ve İklim” konusunda 17 Ekim'de 17 öğrencinin kaydı vardı. 23 Kasım'daki atama yalnızca eksik öğrenciyi tamamladı. Bazı eski konu kayıtları farklı sayfa aralıklarını kapsıyor. Kapsamı değerlendirirken satır sayısı yerine farklı öğrenci sayısı kullanıldı.

### Staging · Geçici atama ve öğretmen formu

- [Konu ödevi testindeki](../tests/sql/teacher-school-access/class-topic-homework.sql) örnek verilerden uyarlanan senaryo, iki öğrenci ve iki yayımlanmış testle öğretmen atama işlevlerinde çalıştırıldı. İlk öğrenci ödevi aldı. Tekrar isteği reddedildi. Konu açık kaldı ve iki testte de yalnızca ikinci öğrenci eksik göründü.
- Aynı ara durumdan iki ayrı yol denendi. Yalnız ikinci öğrenci seçildiğinde de “Tüm aktif sınıf” seçildiğinde de tek yeni ödev ikinci öğrenciye verildi. Her iki yolda toplam 2 ödev ve 4 benzersiz öğrenci-test eşleşmesi doğrulandı. Kalan öğrenci sayısı sıfıra indi, konu kapandı ve hem seçili öğrenci hem sınıf için tekrar reddedildi.
- İşlem geri alındı. Geçici kurum ve ödevlerin kalmadığı doğrulandı. Staging'de 47 ödev kaldı.
- Öğretmen formunda 8A Fen Bilimleri için “Mevsimler ve İklim” konusunun 11 testinde alıcı sayıları seçimle birlikte 1, 2 ve 6 olarak doğrulandı. Kapsam değişince konu yeniden seçildi. Formdan ödev gönderilmedi.

Bu kontroller için uygulama kodu veya şema değişmedi. Canlıda kayıt oluşturulmadı ya da silinmedi.

## 25 Aralık 2026 · Özel öğrenciye ödev verme

**Kural.** Aynı kitapta daha önce atanmış testler aynı öğrenciye tekrar verilmez. Konunun yayımlanmış tüm testleri verildiğinde konu o öğrenci için kapanır. Başka bir öğrencinin hakkı korunur. Konuya sonradan yeni bir test eklenirse yalnızca eksik test atanabilir.

### Canlı öğretmen paneli

“Özel öğrenci (bireysel)” listesindeki iki öğrenci için IQ 8. Sınıf Fen Bilimleri Soru Kütüphanesi kontrol edildi. Her iki seçimde de Mevsimler ve İklim, DNA ve Genetik Kod ve Basınç konuları “Verildi” olarak işaretli ve seçime kapalıydı. Madde ve Endüstri ile Basit Makineler seçilebiliyordu. Canlıda ödev gönderilmedi.

### Staging doğrulaması

- Sınıfa bağlı olmayan iki örnek öğrenci aynı özel ders öğretmenine ve kitaba bağlandı. İlk öğrenciye iki testlik konu verildi. Aynı istek yeniden gönderildiğinde yeni ödev oluşmadı. Konu kapandı ve tarihler değiştirilerek yapılan yeni istek de reddedildi.
- Konu ikinci öğrenci için açık kaldı. Atama başarılı oldu ve tekrar isteği reddedildi. İki öğrenci için toplam 2 ödev ve 4 benzersiz öğrenci-test eşleşmesi doğrulandı.
- [Sınıf ve bireysel atama testi](../tests/sql/teacher-school-access/class-topic-homework.sql) geçti. Sınıfta verilen testler bireysel seçimde kapalı kaldı. Sonradan yayımlanan test bir öğrenciye bireysel verildiğinde, sonraki sınıf ataması yalnızca diğer öğrenciye ulaştı.
- İki senaryonun işlemleri geri alındı. Her deneme sonunda staging’de 47 ödev vardı. Bu kontroller için kod, şema veya canlı sürüm değişmedi.

## 110 · Toplu silme sonrası yeniden atama

25 Aralık 2026’da staging veritabanında öğretmenin atama ve toplu silme işlevleri, iki örnek öğrenci ve iki yayımlanmış testle sınandı.

1. İki öğrenciye aynı konu verildi. Konu kapandı ve tekrar isteği reddedildi.
2. İki ödev tek işlemde silindi. Aktif ödev sayısı sıfıra indi. Konu yeniden açıldı ve her iki test için de iki öğrenci tekrar alıcı olarak göründü.
3. Aynı konu iki öğrenciye yeniden verildi. İki aktif ödev ve dört benzersiz öğrenci-test eşleşmesi oluştu. Konu tekrar kapandı ve yeni bir atama isteği reddedildi.

**Kayıt sayımı.** Silinen iki ödevin dört test bağlantısında `inactive_at` boş kaldı. İlk kontrolde yalnız bu alana bakıldığı için bağlantılar aktif sayıldı. Etkin eşleşmeleri sayarken bağlı ödevin de silinmemiş olması (`tasks.is_deleted = false`) gerekir. Eski bağlantılar yeniden atamayı engellemedi.

Test işlemi geri alındı. Staging’de 47 ödev kaldı. Canlıda silme veya yeniden atama yapılmadı.

## 110 · Özel öğrencinin ödevi silindikten sonra yeniden atama

25 Aralık 2026’da staging veritabanında öğretmenin bireysel atama ve silme işlevleri sınandı. Sınıfa bağlı olmayan iki örnek öğrenciye aynı kitaptan iki testlik bir konu verildi.

1. İki öğrenci için de konu kapandı. Bireysel silme işlemi yalnızca ikinci öğrencinin tek ödevini etkiledi.
2. İkinci öğrenci için konunun iki testi de yeniden açıldı. İlk öğrencinin ödevi korundu ve konu onun için kapalı kaldı.
3. İkinci öğrenciye aynı konu aynı tarihlerle yeniden verildi. Konu tekrar kapandı ve yeni bir tekrar isteği reddedildi.

Son kontrolde iki aktif ödev ve dört benzersiz öğrenci-test eşleşmesi doğrulandı. Test işlemi geri alındı ve staging’de 47 ödev kaldı. Canlıda işlem yapılmadı.

## 111 · Özel öğrencinin başladığı veya tamamladığı ödevin silinmesi

25 Aralık 2026’da staging veritabanında sınıfa bağlı olmayan iki örnek öğrenciye ikişer test içeren bireysel ödev verildi. Öğrenciler başlamadan önce her iki ödev için de silme izni vardı.

| Öğrencinin durumu | Silme izni | Güncel onayla silme | Öğrenci başlamadan alınan onayla silme |
| --- | --- | --- | --- |
| Bir testi çözdü (1/2, IN_PROGRESS) | Kapalı | Reddedildi | Reddedildi |
| İki testi de çözdü (2/2, COMPLETED) | Kapalı | Reddedildi | Reddedildi |

Öğretmenin silme işlevi dört isteği de PT409 koduyla reddetti. Denemelerden önce ve sonra ödev, çalışma ve test ilerleme kayıtları karşılaştırıldı. Hiçbiri değişmedi.

Kontrol sunucu tarafında yapıldı. Test işlemi geri alındı ve staging’de 47 ödev kaldı. Canlıda işlem yapılmadı.
