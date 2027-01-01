# 210 · Yönetici kademe geçişi

1 Ocak 2027 · Staging uygulaması 3b336ea · 201 testindeki eski kademe isteği giderildi. 211 başlatılmadı.

## Neden ve düzeltme

Raporlardan ana panele dönüldüğünde düğmeler, yetki sorgusu tamamlanmadan görünüyordu. Tarayıcı önce yetkili kademeleri okuyor, ardından her kademe için öğrenci dizini, öğretmen dizini ve ödev kimliklerini ayrı ayrı istiyordu. Testte ortaokul yetkisini yanıt hazırlandıktan hemen sonra kaldırınca eski kod iki dizin ve bir ödev isteği gönderdi. Sentetik tarayıcı testi bunları durdurdu. Bu bulgu bir veri ifşası kanıtı değildir.

Ana panel ve yönetici raporları artık admin-report-scope ile tek istek gönderir. İstemci kademe belirtemez. API rolü ve kurumu doğrulanmış oturumdan alır. Dizinleri izinli kademeler için okur, dönen izinleri karşılaştırır ve ödev kimliklerini okumadan önce ve yanıt vermeden önce yetkiyi yeniden denetler. Kapsam değişirse kısmi veri dönmez. Yanıt yalnızca kapsam için gereken kimlikleri ve sınıf eşleştirmelerini içerir. Mevcut yönetim ekranlarının ayrı dizin ve ödev işlemleri korunur.

## Doğrulama

- Gecikmiş yetki yanıtı canlandırıldığında eski sürümde üç hatalı istek görüldü. Yeni akışta aynı test geçti. API testleri, istemciden kademe gönderilmesini, dizin ve ödev okumalarında yetki kaybını ve kurum kapsamını denetledi.
- TypeScript geçti. 213 dosyada 2.064/2.064 test iki işçiyle geçti. Önceki iki turda hata veren üç dosya ve yönetici API testleri üç işçiyle 94/94 geçti. Üç işçide tam paket tekrarlanmadı. Süre sınırları değişmedi.
- Staging üzerinde iki kademenin öğrenci ve öğretmen dizinlerindeki yetki listeleri salt okunur kontrolde yönetici yetkisiyle eşleşti.

| Chrome · aynı geçici yönetici oturumu | Ana panel | Rapor |
|---|---|---|
| Ortaokul | 3 sınıf, 9 öğrenci, 1 öğretmen | 5Z, 8A, 8B |
| Yetki kaldırıldı | Geri dönüşte eski sayaçlar kalktı | Kayıtlar gösterilmedi, Yeniden dene sunuldu |
| Yalnız lise | 4 sınıf, 1 öğrenci, 1 öğretmen | Yeniden dene yalnız 9-A, 10-A, 11-A, 12-A getirdi |
| Her iki kademe | 7 sınıf, 10 öğrenci, 1 öğretmen | Yedi şube, öğretmen tek sayıldı |

Staging testi ekran geçişlerinde yapıldı. İstek sürerken yetkinin değiştiği an otomatik testte denetlendi. Açık bir ekran için anlık yetki bildirimi eklenmedi. Geçici hesap kapatıldı, giriş bilgisi kaldırıldı. Etkin hesap, yetki, oturum ve parola kaydı toplamı sıfır. Pasif hesap ve denetim geçmişi korundu. Şema, mevcut hesaplar ve akademik kayıtlar değiştirilmedi. Canlıya erişilmedi.
