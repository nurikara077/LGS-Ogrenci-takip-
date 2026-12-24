# 101 · Geri dönüş sırasında bekleyen öğretmen işlemleri

24 Aralık 2026 · Staging 8b50d64 · **[100](kilit-provasi-100.md) yarış koşulu yalıtılmış ortamda giderildi.** Uzak veritabanlarına bağlanılmadı. Mevcut kurulumlar kendiliğinden güncellenmez.

## Koruma

[074 üreticisi](../database/release/homework074.py) onay, onay iptali ve geçmiş çalışma işlemlerine yazmadan önce public.tasks üzerinde ROW EXCLUSIVE kilidi ekler. Kilit, 099 geri dönüş kilidiyle çakışır. İşlev kilidi aldıktan sonra ayrı bir sorguda kendi etkin tanımında 101 korumasının hâlâ mevcut olduğunu doğrular. Bu denetim için READ COMMITTED gereklidir. Desteklenmeyen işlem yalıtımında veya sürüm değiştiğinde PT409 döner.

- Öğretmen önce yazarsa geri dönüş kilidi beklemeden reddedilir. Kaydedilmiş DIRECT_074 kararlarında [099](geri-donus-korumasi-099.md) kontrolü devam eder.
- Geri dönüş önce başlar ve tamamlanırsa bekleyen iki işlem de reddedilir. [Eski oluşturma işlevi](staging-migrations/rollback-074.sql) yeniden gönderilen priorWork isteğini de reddeder. Aksi halde eski sürüm bu isteği normal ödev olarak kaydedebilirdi. Geri dönen işlev gövdelerinde beklenen tek fark bu rettir.
- Geri dönüş iptal edilirse sırada bekleyen işlemler normal yetki ve ödev kontrolleriyle devam edebilir. Mevcut API, PT409 sonucunu HTTP 409 olarak işler. Başarısız isteği otomatik yeniden gönderme. Görünümü yenile ve güncel durumu kontrol et.

## Hangi çıktıyı kullanmalı?

Depo kökünde aşağıdaki örnekler yalnızca SQL metni üretir. Varsayılan işlem ROLLBACK ile biter. Şema seçimi için [097](cift-sema-097.md) geçerlidir. Önceden üretilmiş SQL çıktılarını kullanma.

| Kurulum | İşlem |
| --- | --- |
| 074 henüz yok | Mevcut çağrının şemasıyla `python3 -B database/release/homework074.py up --schema education_private` örneğini uyarla. Yeni çıktı korumalıdır. |
| Eski 074 mevcut | 074’ü tekrarlama. Örneğin public kullanan düzen için `python3 -B database/release/homework074.py protect --schema public` üret. Beklenen üç tanım eşleşirse yalnız iki yazıcı işlev değiştirilir. Tekrarda veya beklenmeyen tanımda durur. |
| Korumalı 074 geri alınacak | İleri geçişteki şemayla `python3 -B database/release/homework074.py down --schema education_private` örneğini uyarla. Korumasız sürümün geri dönüşü reddedilir. 082, 081 ve 080 kaldırılmadan önce 074 kontrolünü aynı işlemde tamamla. |

Ham tarihsel 074 dosyası değiştirilmedi. Ham dosya tek başına 101 korumasını eklemez. Eski korumasız çağrılar geriye dönük korunamaz. İlk kurulum, protect ve geri dönüş öncesinde yeni yazmaları durdur, açık ve kuyruktaki isteklerin bitmesini doğrula. Geçiş boyunca trafiği kapalı tut. Uygulamadan önce ayrı hedef kontrolü, geri yükleme kanıtı ve onay gerekir. [095 yayın kararı](yayin-karari-095.md) değişmedi.

## Yalıtılmış doğrulama

- [Kilit denetimi](../database/release/check-100.mjs) PostgreSQL 17.6 üzerinde iki öğretmen işlemi, geri dönüş ve gözlemci için dört bağımsız yerel bağlantı kullandı. Her iki isteğin de geri dönüşü beklediği gözlendi. COMMIT sonrasında ikisi de PT409 döndürdü. Görev durumu, haftalık ve genel ilerleme ile ödev, bildirim ve işlem günlüğü sayıları değişmedi. Eski sürümde tekrar gönderilen geçmiş çalışma da reddedildi.
- ROLLBACK sonrasında her iki istek başarılı oldu. İlk yazan öğretmen, mükerrer onay reddi, korumalı yeniden yükseltme ve geçmiş çalışma kaydı geçti. Geçici sunucu kapatıldı.
- [074](../database/release/check-074.mjs) denetiminde dört şema düzeni, korumasız dönüş reddi, mevcut 074’e protect provası ve tekrar reddi geçti. [098](../database/release/check-098.mjs) denetiminde iki korumalı ret ve izin verilen toplu geri dönüş geçti. 50 tablo ve 151 işlev beklenen sonuçlarla eşleşti.
- Tam tarayıcı ve uygulama testleri tekrarlanmadı. Gerçek hesap ve güncel hedef yedeği kullanılmadı. Staging veritabanına protect uygulanmadı.
