# 118 · Eski konu, sayfa ve yeni test ödevleri

26 Aralık 2026 · [Staging 28a76ac](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/28a76aced9916ee6e07db56c21f6d5ca6067c0fd) · **Karşılaştırma tamamlandı.** Aynı sayfalar ayrı bir sayfa ödeviyle ve test ödeviyle iki kez verilebiliyor. Bu durum iki kademede de görüldü. Kurallar ve geçmiş kayıtlar değiştirilmedi.

## Test projesindeki kayıtlar

Yalnız toplu sayılar okundu. Silinmemiş 30 TOPIC_TARGET kaydı yedi kitap ve konu çiftine ait. Tümünde konu kimliği aynı kitaptaki geçerli konuya bağlı. Katılım öncesi sayılan kayıt yok. Bir ödevin konusunda yayımlanmış test var, kalan 29 kaydın konusunda şu anda yok. Bu sayı kayıp test veya eksik kayıt kanıtı değildir. İki TEST_TARGET ödevinin üç etkin test bağlantısı da yayımlanmış testlere ait. Dokuz serbest ödev karşılaştırma dışında kaldı.

Bu kayıtlar ortaokula ait. Lise, bağımsız PAGE_TARGET ve kimliksiz konu senaryoları için boş test kopyasında sentetik örnekler kullanıldı.

## Aynı öğrenci ve kitapta sonuçlar

8. ve 10. sınıfta sonuçlar aynıydı. İlk test 1–4, ikinci test 5–8. sayfalardaydı. Tablodaki her satır ayrı örnektir.

| Önceki ödev | Test atamasında gözlenen kapsam |
| --- | --- |
| Konu kimlikli TOPIC_TARGET, sayfa 1–4 | İki test de kapalı. Sonradan yayımlanan üçüncü test de kapalı. |
| Aynı adlı, farklı kimlikli konu | İki test de açık. |
| Kimliksiz TOPIC_TARGET, sayfa 1–4 | Tek ve tam eşleşen ilk test kapalı. İkinci ve sonradan eklenen test açık. |
| Kimliksiz, sayfa 1–3 veya 1–8 | Kısmi eşleşme veya iki testi kapsayan aralık otomatik sayılmadı. |
| Kimliksiz, 1–4 tam eşleşmesi yanında 4–7 aralığında başka yayımlanmış test | Çakışma nedeniyle ilk test de açık kaldı. |
| Silinmiş eski konu | İki test de açık. |
| Bağımsız PAGE_TARGET, sayfa 1–4 | İlk test dahil iki test de açık. İlk test ayrıca kaydedilebildi. |
| TEST_TARGET, yalnız ilk test | İlk test kapalı. İkinci ve sonradan yayımlanan test açık. |
| İlk test atanmış, ikinci test kimliksiz eski ödevle tam eşleşmiş | İki test de kapalı. |

Konu seçeneklerindeki kalan alıcı sayıları ile ilk testi kaydetme sonucu karşılaştırıldı. Kapsanan test için yeni istek PT409 aldı. Açık olan ilk test bir kez kaydedildi, tekrar reddedildi. Önceki sentetik ödev ve test bağlantıları değişmedi. [Sınıf ve bireysel atama senaryosu](../tests/sql/teacher-school-access/class-topic-homework.sql) iki kademede tekrar geçti.

## Sayfa tekrarları ve karar

- Aynı sayfa ödevi aynı istek kimliğiyle yeniden gönderildiğinde tek kayıt kaldı. Yeni istekle aynı aralık veya 3–6 gibi çakışan aralık PT409 ile reddedildi.
- 1–4 aralığı eski konu ödevinde kayıtlıysa aynı sayfa isteği hem kimlikli hem kimliksiz örnekte reddedildi.
- Önce ilk test sonra 1–4 sayfa ödevi verildiğinde ikisi de kaydedildi. Tersi de mümkün. [Kapsam işlevi](../supabase/migrations/20261225110000_legacy_topic_exact_pages.sql) kimliksiz TOPIC_TARGET için dar bir eşleşme kullanıyor. Bağımsız PAGE_TARGET aynı kurala dahil değil.
- Öğretmen aynı içeriği farklı türle tekrar verebilir. [120](odev-sayilari-120.md) iki yönü doğruladı. 134 sırasında tam eşleşmede uyarı veya engel gerekip gerekmediğini değerlendir. Sayfa çalışması ile test çözümünün aynı amaçta olduğu varsayılmadı. Belirsiz geçmişi otomatik dönüştürme.

## Yöntem

Test projesinden salt okunur katalog ve toplu sayılar alındı. PGlite belleğinde 50 boş tablo, 212 işlev ve 73 politika kuruldu. [109](odev-kapsami-109.md) örneği değiştirilmeden, bellekte ek senaryolarla çalıştırıldı. Her senaryo sonrası işlem geri alındı. Kurum, ödev, ödev testi, çalışma ve test ilerleme tablolarının boşluğu kontrol edildi. Uzak yazma, veri dönüşümü, tarayıcı testi veya canlı erişimi yapılmadı.
