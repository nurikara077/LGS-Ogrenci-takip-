# 097 · 074 için çift şema desteği

24 Aralık 2026 · Staging 8e06c1b · **Araç ve yalıtılmış kabul tamamlandı.** Uzak veritabanına bağlanılmadı. Geçiş geçmişi, ham 074 ve geri dönüş SQL dosyaları değişmedi.

## Seçim kuralı

096’daki salt okunur incelemede test_homework_teacher_scope beş text parametresiyle hem public hem education_private içinde bulundu. İki gövde aynıydı. Hizmet rolünün izinleri farklıydı. Mevcut portal_homework_can_approve çağrısı education_private kullanıyordu. [088](gecis-uyumu-088.md) sürümü ikinci imzayı koşulsuz reddediyordu.

[Üretici](../database/release/homework074.py) mevcut şemayı korur. Yalnızca portal_homework_can_approve, teacher_homework_approval ve teacher_homework_create tanımlarını değiştirir. Kapsam yardımcılarını oluşturmaz, silmez, taşımaz ve izinlerini eşitlemez.

- Tek şemada önceki imza ve çağrı denetimi sürer. İmza yoksa işlem durur.
- Çift şemada iki yardımcı da [arşivdeki](schema-recovery/staging/functions-public.sql) gövdeye, beklenen parametre adlarına, SQL diline, tek boolean sonuca, STABLE, SECURITY INVOKER, boş arama yoluna ve aynı sahibe sahip olmalı. Uyum yoksa dur.
- Seçilen şemada ileri yön için üç mevcut gövde [074 öncesi tanımlarla](staging-migrations/rollback-074.sql), geri yön için [074 sonrası tanımlarla](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql) karşılaştırılır. Baş ve son boşluklar temizlenir. İç biçim farkı bile inceleme gerektirir. Yanlış şemada, değiştirilmiş tanımda veya aynı yön yeniden istendiğinde çift şema kontrolü işlemi durdurur.

## Çevrimdışı kullanım

096 gözlemindeki düzen için depo kökünde aşağıdaki komutlar SQL metni üretir. Bağlantı kurmazlar. Her çıktı kendi işlemini açar ve varsayılan olarak ROLLBACK ile biter. Geri dönüşün önkoşulu, ileri değişikliklerin önce yalıtılmış kopyada uygulanmış olmasıdır.

```sh
python3 -B database/release/homework074.py up --schema education_private
python3 -B database/release/homework074.py down --schema education_private
```

İki işlev bulunan başka bir kurulumda mevcut onay işlevi public kullanıyorsa her iki komutta public seç. Seçimi güncel tanımlarla doğrula. Çelişkiyi aşmak için yardımcı silme veya ham 074 dosyasını çalıştırma. Staging’de zaten uygulanmış 074’ü tekrarlama.

## Yalıtılmış sonuç

[Hedefli denetim](../database/release/check-074.mjs) Node 24 ve PGlite 0.6.4 ile bellek içinde çalıştı. Komut database/release dizininde `node portal-check.mjs --check-074` oldu.

| Yardımcıların konumu | Mevcut çağrı | Varsayılan prova, ileri ve geri |
| --- | --- | --- |
| education_private | education_private | Geçti |
| public ve education_private | education_private | Geçti |
| public ve education_private | public | Geçti |
| public | public | Geçti |

Her düzende yardımcıların kimlikleri, tanımları, sahipleri ve izinleri korundu. Çift düzende hizmet rolü yalnız public yardımcısını doğrudan çalıştırabiliyordu. Üç portal işlevinin kimliği, sahibi, güvenlik modu, ayarları ve izinleri korundu. Geri dönüşte üç özgün gövde de eşleşti.

Altı hizmet imzası, öğretmen kapsamı, öğrenci reddi, doğrudan onay ve geri alma, geçmiş çalışma, yinelenen istek ve normal teslim onayı sınandı. Geri dönüşte teslimsiz doğrudan onay reddedildi. Eksik yardımcı, uyumsuz ikinci tanım, farklı çalışma niteliği, yanlış şema ve yinelenen çift şema yükseltmesi engellendi. Tam tarayıcı ve uygulama paketleri tekrarlanmadı.

## Yayın sınırı

096 bulguları uygulama yetkisi vermez. 074, 080, 081 ve 082 için [093 planı](sql-gecis-plani-093.md) geçerli. 089 koruması 096’da zaten mevcuttu. Güncel hedef kopyasıyla prova, kurtarma ve yönetici erişimi ayrı koşullardır. Gerçek geri dönüşten önce DIRECT_074 kararlarını ve yeni çalışmaları koru. [095 yayın kararı](yayin-karari-095.md) beklemede.
