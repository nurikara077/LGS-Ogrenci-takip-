# 109 · Ödev kapsamı ve sınıf atamaları

25 Aralık 2026 · Staging için düzeltme adayı. Canlı üzerinde yalnızca ekranlar okundu.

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

Yerel doğrulama için 083 proje kopyasına GitHub'dan okunan ilgili kaynaklar ve değişiklikler uygulandı. 10 dosyada 91 Vitest testi, TypeScript ve Git farkı denetimi geçti. SQL ve tarayıcıda yazma senaryoları çalıştırılmadı.
