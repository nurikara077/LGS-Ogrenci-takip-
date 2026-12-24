# 100 · Eşzamanlı öğretmen onayı ve geri dönüş

24 Aralık 2026 · Staging f8d5125 · **İnceleme tamamlandı. Geri dönüş güvenlik kabulü başarısız.**

[099 koruması](geri-donus-korumasi-099.md) önceden kaydedilmiş kararları ve devam eden yazmayı algılıyor. Geri dönüş kilidi alındıktan sonra başlayan bir öğretmen çağrısı ise kilidi bekleyip eski işlevler geri geldikten sonra yeni biçimde karar yazabildi. **Yazma trafiği açıkken 074 geri dönüşü yapılmamalı.**

> [101 güncellemesi](bekleyen-islemler-101.md) · Aşağıdaki sonuçlar 100 sürümüne aittir. Yeni üretici yalıtılmış denetimi geçti.

## Sonuçlar

| Sıra | Gözlenen sonuç |
| --- | --- |
| Öğretmen onayı henüz kaydedilmeden dönüş istendi | NOWAIT, 55P03 ile durdu. Diğer oturum onaylanmamış kaydı görmedi. Öğretmen işlemi kaydedilince P7099 dönüşü engelledi. Onay ve ilerleme korundu. |
| Aynı öğretmen iki oturumdan aynı ödevi onayladı | İkinci istek ilkini bekledi ve PT409 ile reddedildi. Haftalık ve genel toplamda bir onay kaldı. |
| Dönüş kilidi önce alındı, dönüş iptal edildi | Öğretmen bekledi. ROLLBACK sonrasında onay başarıyla kaydedildi. Ödev ve iki ilerleme özeti tutarlıydı. |
| Dönüş kilidi önce alındı, dönüş tamamlandı | **Başarısız.** Bekleyen onay COMMIT sonrasında VERIFIED döndürdü. Eski onay işlevi etkin olduğu halde görevde DIRECT_074:PLANNED oluştu. |
| Ardından eski işlevle onay iptali denendi | İşaret silindi. Öğrenci teslimi yokken ödev tamamlanmış kaldı. Genel ilerlemede onaylı sayı 1’den 0’a, inceleme bekleyen sayı 0’dan 1’e geçti. Bu tanı işlemi geri alındı ve onaylı durum tekrar doğrulandı. |

Geri dönüşün kendisi kayıt silmedi. Tutarsızlık, sırada bekleyen isteğin geçişten sonra yazdığı kaydın eski işlevle işlenmesiyle ortaya çıktı. Bu, [098](birlikte-gecis-098.md) bulgusuna giden yeni bir işlem sırasıdır.

## Yalıtılmış yöntem

[Denetim](../database/release/check-100.mjs) yeni ve geçici PostgreSQL 17.6 sunucusu başlattı. Yalnızca 127.0.0.1 üzerinde dinledi. Üç ayrı bağlantının veri dizini ve sunucu adresi kontrol edildi. İki işlem bağlantısını üçüncü bağlantı pg_locks ve pg_blocking_pids üzerinden gözlemledi. Beklemeler zaman tahminiyle belirlenmedi.

[Ortak sentetik kurulum](../database/release/portal-test-setup.mjs), iki şemadaki kapsam yardımcıları, 074 üreticisi ve 082 özeti kullanıldı. Tek ödev, bir öğretmen ve bir öğrenciyle sınandı. 080, 081, tam kabul ve tarayıcı testleri tekrarlanmadı. Hedef yedeği kullanılmadı. Uzak SQL veya canlı erişimi yok. Test bitiminde sunucu kapatıldı ve geçici veri dizini kaldırıldı.

Tekrar için ayrı Linux test kopyasında Node 24, Python 3, pg 8.16.3 ve PATH üzerinde PostgreSQL 17.6 initdb, pg_ctl, postgres gerekir. Bu çalışmada @embedded-postgres/linux-x64 17.6.0-beta.15 kullanıldı. Uygulamanın paket dosyaları değiştirilmedi. database/release dizininde `node check-100.mjs` çalıştırılır. Test bağlantı adresi istemez. HOLD ve çıkış kodu 2 riskin yeniden üretildiğini gösterir.

## Karar

Eski sürüme dönmeden önce yeni yazma isteklerini engelle, başlamış ve kilit bekleyen işlemlerin bitmesini sağla. Geçiş süresince bu engeli koru. Garanti sağlanamıyorsa geri dönüşü başlatma. Kilit tek başına yeterli değil. İşaret silme, toplu onay iptali veya ödev düzeltmesi yapma.

**101 önerisi** · Geri dönüş sırasında sıraya giren onayların eski sürüm etkinleştikten sonra kaydedilmesini engelle. Geçmiş çalışma oluşturma yolunu da denetle. Bu testi ve normal onay davranışını yalıtılmış ortamda doğrula. Bu görevde uygulama ve geçiş SQL’i değiştirilmedi.
