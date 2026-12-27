# 114 · Canlı uygulama yedeği

27 Aralık 2026 · [123 incelemesi](aktarim-kaniti-123.md) · Üç Excel düzeltme etiketi ve bir PDF bağlantısı bulundu. On aktarım belirsiz. 105 sıkı denetimi geçmedi. 115 açık.

26 Aralık 2026 · 18.08.41 UTC · Staging tabanı 6362063 · **Yedekleme ve mevcut nesne envanteri tamamlandı.** [115](../TASKS.md#plan-112) geri yükleme provası ve geçmiş kaynak türlerinin doğrulanması ayrı izlenir. Yayın kararı alınmadı.

## Veri anı ve kapsam

Canlı Supabase projesinde yalnız okuma modunda tek SQL sorgusu, satırları, şema tanımlarını, yetki kayıtlarını ve nesne envanterini aynı PostgreSQL anında aldı. Kaynak değişmedi. Önceki yedekler korundu.

| Kapsam | Sonuç |
| --- | --- |
| Uygulama verisi | public ve education_private içinde 48 tablo, ayrıca storage.buckets, storage.objects ve supabase_migrations.schema_migrations ile toplam 51 tablo ve 5.675 satır |
| Şema | 2 görünüm, 202 işlev, 48 uygulama politikası, 277 kısıt, 66 bağımsız indeks ve 25 uygulama tetikleyicisi |
| Dosyalar | Bir alan, bir PDF, 91.316 bayt. İki bağımsız indirmede içerik, SHA-256, boyut, ETag ve PDF başlangıç ve bitiş işaretleri eşleşti. |
| Arşiv | 5.756.589 baytlık backup.t360 ve ayrı şifreli inventory.t360. [065 biçimi](../database/recovery/format.cjs), AES-256-GCM. |
| Anahtar | Yeni 32 baytlık rastgele anahtar ayrı erişim kısıtlı klasörde. Diskten açma başarılı. Yanlış anahtar ve değiştirilmiş kopya reddedildi. |

Bağımsız sorguda aynı 51 tablo için satır sayıları ve sıralanmış JSONB verisinin SHA-256 özetleri eşleşti. Şema ile izin dökümleri aynı kaldı. Önceki, eşzamanlı ve sonraki nesne ve aktarım listeleri eşleşti. Storage ayrı hizmet olduğu için PDF iki okumayla karşılaştırıldı. Geçici PDF silindi. Yönetilen hizmetin fiziksel disk görüntüsü alınmadı. auth.users sayısı sıfırdı. Platform içi şemalar, hizmet sırları ve yapılandırmaları uygulama yedeğine dahil edilmedi.

## Kurtarma için devir

Yerel Tarhan360-114 klasöründeki manifest.json, verify.cjs ve KURTARMA.txt ile denetimi tekrarla. Arşiv SHA-256 değeri `b5511dde5f0ba23a91b2e0b6033b2f23d55782b9bfcf445349fdeb953b590beb`. Şifreli envanter SHA-256 değeri `df32d9b311bf93369ba48557d5cc40d4458c837cb5b9831e4c534a3c32d722db`. Anahtar ve arşiv aynı bilgisayarda ayrı klasörlerde. Harici kopya doğrulanmadı. Hiçbir yedek, anahtar veya içerik envanteri Git deposuna eklenmedi.

[105 denetimi](kurtarma-dogrulama-105.md) kayıt sahibi, kurum, kademe, aktarım satırı ve öğrenci sonuçları kontrollerini geçti. Sonra UNKNOWN_KIND ile durdu. 14 aktarımın hiçbirinde açık kaynak etiketi yok. Bir yol doğrulanmış PDF ile eşleşti. Diğer 13 yol için nesne yok. Excel veya kayıp PDF sonucu çıkarılamaz. [106](aktarim-kaynagi-106.md) test bulgularını canlıya genelleme. 123 kapsamında bağımsız kaynak kanıtı ara.

115 için disk özetlerini önce doğrula. Envanter dosyası şifreli bir kapsayıcıdır. Doğrudan JSON olarak verme. [restore.cjs](../database/recovery/restore.cjs) belirsiz türlerde veritabanını kurmadan durur. Şema ve satır geri yüklemesini yalıtılmış ortamda ayrı sına. Türleri değiştirme veya sıkı denetimi geçti sayma. [115](yedek-115.md) sırasında PDF açıldı ve veritabanı geri yüklendi. Kaynak türü kabulü açık.
