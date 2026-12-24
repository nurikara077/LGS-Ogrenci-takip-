# 099 · Öğretmen kararlarını ve öğrenci ilerlemesini koruyan geri dönüş

24 Aralık 2026 · Staging a605f51 · **Koruma eklendi ve bellekte doğrulandı.** Uygulama, ileri geçiş, gerçek kayıtlar ve uzak ortamlar değişmedi.

> [100 güncellemesi](kilit-provasi-100.md) · Dönüş sırasında sıraya giren bir onay eski sürüme geçildikten sonra kaydedilebildi. Yazmaları kapatmadan dönüş yapma.

## Karar

[098](birlikte-gecis-098.md) sırasında eski onay iptalinin önceki durumu silebildiği görüldü. [074 ters kaynağı](staging-migrations/rollback-074.sql) artık public.tasks içinde verification_note alanı tam olarak `DIRECT_074:` ile başlayan tek kayıt bile bulursa P7099 ile durur. Durum, kurum, kademe ve silinme filtresi kullanılmaz. İşaretler otomatik temizlenmez. Öğretmen kararları geri alınmaz.

[Üreticinin](../database/release/homework074.py) down çıktısı korumayı içerir. Önceki üretilmiş dosyalar güncellenmez. Geri dönüş gerektiğinde çıktıyı güncel kaynaktan, doğrulanmış şemayla yeniden üret. [097](cift-sema-097.md) çift şema denetimi geçerlidir. Ham dosyayı uygulama yöntemi olarak kullanma.

## İşlem sınırı

1. Yazmaları durdur ve devam eden isteklerin bitmesini bekle. Yeni READ COMMITTED işleminde görev tablosuna SHARE ROW EXCLUSIVE kilidi beklemeden alınır. Kilit çakışırsa veya rol RLS nedeniyle tüm satırları göremiyorsa işlem durur. Kilit işlem sonuna kadar yazmaları dışlar.
2. Kontrol ve üç eski işlev tanımı aynı DO bloğundadır. Toplu dönüşte bu blok ilk sıradadır. 082, 081 ve 080 işlevlerini önceden kaldırma. Yalnızca kapsamı onaylanan, bağımlılığı kalmamış kaldırmaları aynı işlemde, koruma sonrasında ve son COMMIT öncesinde değerlendir. 074 üreticisi tek başına diğer işlevleri kaldırmaz.
3. P7099 veya başka bir hata varsa işlemi geri al. Mevcut sürümü ve yeni kayıtları koru. Engeli aşmak için onay iptali, veri silme veya işaret değiştirme yapma. Eski yazma yolunu açmadan önce uyumlu bir dönüş planı ve ayrı onay gerekir.

## Kanıt

[Birleşik test](../database/release/check-098.mjs) Node 24 ve PGlite 0.6.4 ile database/release dizininde `node portal-check.mjs --check-098` kullanılarak çalıştırıldı. Yalnızca sentetik veriler kullanıldı.

| Senaryo | Sonuç |
| --- | --- |
| Bir doğrudan onay ve bir geçmiş çalışma | Toplu dönüş P7099 ile engellendi. Haftalık ve genel onay sayısı 2 kaldı. |
| Sadece geçmiş çalışma onaylı | Tekil 074 dönüşü P7099 ile engellendi. Haftalık ve genel onay sayısı 1 kaldı. |
| Her iki ret sonrası | Tüm tablo içerik özetleri, izinler, politikalar, işlevler ve ilerleme özeti eşleşti. Yeni oturum geçerli kaldı. Eski oturum reddedildi. |
| Korunan karar yok | Yalnız testte sentetik öğretmen mevcut 074 API’siyle kararlarını geri aldı. Bu işlemler geri dönüş betiğinin parçası değildir. Ardından tek işlemde 074, 082, 081, 080 geri döndü. 151 işlev başlangıçla, 50 tablonun içeriği dönüş öncesiyle eşleşti. İki ödev de korundu. |
| Ayrı küçük bellek kontrolü | Ham kaynak tek bir DIRECT_074:OVERDUE kaydında durdu. RLS ile sınırlı rol ve REPEATABLE READ işlemi reddedildi. |

Eşzamanlı iki bağlantıyla kilit yarışı veya güncel hedef yedeğinde prova yapılmadı. Tam uygulama testleri tekrarlanmadı. [095 kararı](yayin-karari-095.md) ve [092 ertelemesi](cevrimdisi-kontrol-092.md) sürüyor. Koruma, işaretli kayıtlar varken eski sürüme geçmeye izin vermez.
