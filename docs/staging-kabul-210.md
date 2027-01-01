# 210 · Staging kabul raporu

> [1 Ocak 2027 · 210 ve 211 güncellemesi](devir-211.md) · 4f50508 yayımlandı. Geri ve İleri ayrı ayrı 18/18 geçti. Staging SQL geçmişi 19/19. Sırada mobil yerleşim kayması, harici yedek ve kalan kabul kontrolleri var. Önceki yayın bekleme notları tarihseldir.

> [210 · Yönetici kademe geçişi](yonetici-kademe-210.md) · 3b336ea · Eski kademe istekleri giderildi. Staging kontrolü ve iki işçili tam test turu 2064/2064 geçti.

> [210 · Yayın hazırlığı](yayin-hazirligi-210.md) · 1 Ocak 2027 · Yayını bekletin. SQL geçmişi, kurtarma ve kullanıcı kararları açık. 211 başlamadı.

> [210 · Eksik TYT tekrar testi](gercek-oturum-210.md) · 202e603 · Eksik TYT panel hatası staging’de kapandı. 36 test ve gerçek öğrenci oturumuyla tekrar doğrulandı.

> [210 · Gerçek oturumlar](gercek-oturum-210.md) · 1 Ocak 2027 · Staging tarayıcı kontrolleri 6/6 geçti. Geçici erişimler kapatıldı. Kullanıcı kararı 0/6, yayın onayı yok.

> [K3 tekrar testi](k3-staging-210.md) · 502fdf9 staging · Teknik kontrol 6/6, kullanıcı onayı 0/6. Öğretmen ana panelinden açılış sorunu giderildi. Aşağıdaki bulgular önceki ölçüme aittir.

**1 Ocak 2027 güncellemesi** · [Staging aktarımı ve K1–K6 sonuçları](staging-test-210.md). Aşağıdaki rapor aktarım öncesi durumu kaydeder.

31 Aralık 2026 · Tarhan360 · [Test ortamı](https://lgs-ogrenci-takip-staging.vercel.app)

**Karar — Kullanıcı kabulü beklemede.** Altı rol ve kademe birleşiminin hiçbirinde yerel aday için doğrulanmış kullanıcı kararı yok. Ret de kaydedilmedi. Karşılaştırmalı rapor tamamlandı. Yayın kararı verilmedi.

## Hangi sürüm incelendi?

| Kaynak | Gözlenen durum |
|---|---|
| GitHub staging ve yerel HEAD | `4b7f2bc5624d0d2244dbe18c43f78d7bfe87e1ab` |
| Vercel staging adresi | 29 Aralık 2026 tarihli `dpl_3nPEnTndBYM3rQPtNzLxFdw7XtPi` dağıtımı READY. Aynı Git kimliği doğrulandı. |
| Yerel aday | src ve api altında 58 izlenen dosyada fark, 25 izlenmeyen dosya var. Bu değişiklikler doğrulanan dağıtımda yok. Ayrı bir aday commit'i oluşturulmadı. |
| Yerel kanıt | src ve api içindeki 473 TS, TSX ve CSS dosyası satır sonları normalleştirilerek yalıtılmış test kopyasıyla karşılaştırıldı. Fark yok. Bu kontrol dağıtılmış paket eşitliğini kapsamaz. |
| Kabul kayıtları | 206–209 belgelerinde aday için insan onayı yok. Vercel staging dalında açık veya çözümlenmiş yorum dizisi bulunmadı. Sessizlik kabul sayılmadı. |

## Kullanıcı kabul tutanağı

Aşağıdaki ekran kodları [208 yerel kanıtına](regresyon-208.md) aittir. Kullanıcının gördüğü sonuçlar henüz bildirilmedi. İlgili kişi her senaryonun tamamını aynı aday üzerinde sentetik kayıtlarla sınamalı. Kayıt alanları sürüm, tarih, anonim katılımcı kodu, cihaz, gözlem, karar ve kanıt bağlantısıdır. Gerçek hesap, parola ve öğrenci bilgisi kaydedilmez.

|No|Rol ve kademe|Senaryo|Beklenen sonuç|İlgili yerel ekran|Kullanıcı kararı|
|---|---|---|---|---|---|
|K1|Öğrenci · Ortaokul|Bugünkü ve geciken ödevlerden listeye geç. LGS sonuçlarını aç.|Sayaç ve filtre aynı kayıtları gösterir. Onaylı ödev gecikmez. Yalnız kendi sonucu görünür.|O01, O03, G11|Bekliyor|
|K2|Öğrenci · Lise|Haftalık planı, kaynakları ve TYT/AYT/YDT sonuçlarını aç.|Ödev ve kaynak doğru öğrenciye aittir. Eksik oturum sıfır sayılmaz. Net ve belge puanı ayrıdır.|O06, O07, G11|Bekliyor|
|K3|Öğretmen · Ortaokul|320 px genişlikte öğrenciler, kaynaklar, plan ve raporlara geç. Yetkisiz şubeyi denetle.|Başlık ve ilk satır okunur. Başka şube verisi açılmaz. Geri dönüşte doğru liste görünür.|T01, T05–T08|Bekliyor|
|K4|Öğretmen · Lise|Yetkili branşta ödev taslağı oluştur. Kademe değiştirip sınav analizini aç.|Önceki öğrenciler temizlenir. Yetkisiz alıcı seçilemez. Sınav türleri karışmaz.|T04, T06, T09|Bekliyor|
|K5|Yönetici · Ortaokul|Tek kademe hesabıyla şube, öğrenci, rapor ve veri yönetimine geç.|Lise kayıtları ve sayıları görünmez. Düzenleme ve önceki onay temizlenir.|Y03, Y04, Y09, Y10|Bekliyor|
|K6|Yönetici · Lise|İki kademe ve yalnız lise yetkilerini ayrı örneklerde karşılaştır. Sınav ve hesap ekranını incele.|Öğretmen bir kez sayılır. Katılmayan öğrenci ortalamaya girmez. Yetkisiz parola işlemi açılamaz.|Y01, Y02, Y05, Y09|Bekliyor|

## Karşılaştırmalı sonuçlar

| Alan | Başlangıç | Yerel aday ve yorum |
|---|---|---|
| [Envanter](kanit-208.md) | 153–154’te 40 grup, 553 kontrol | 553 kaynak bağlantısı kontrol edildi. 484 eşleşme, 36 çoklu aday, 5 değişen ve 28 kaldırılan satır var. Bağımsız etkileşim kanıtı sınırlı. |
| [Görsel](gorsel-gezinme-207.md) | 155’te Tarhan360 için 42 görünüm | 207’de 25 görünüm × 9 boyut, 225 çekim ve 450 karşılaştırma. 198 uygulama içi dönüş başarılı. |
| [İki kademe](regresyon-208.md) | 390 ve 1440 px | 100 çekim ve 88 başarılı uygulama içi dönüş. 46 lise çekiminde ortaokul düzeni referans alındı. |
| [Otomatik test](regresyon-208.md) | 157’de tam paket 1.945/1.945 | 208’de ilk tur 2.053/2.055. İki test güncellendi, bir test eklendi. İlgili dört dosyada 40/40. Birleştirilmiş sonuç 2.056 geçti. Tam paket ikinci kez çalıştırılmadı. |
| [Hedefli test](yalitilmis-kontrol-209.md) | 157 sürümünde 320/320 | 209’da 377/377. Yetki 102, izolasyon 192, kayıt 80, gezinme 3. 320 ortak test ve 57 ek kontrol. |
| [Kurtarma](kurtarma-156.md) | 46/46 sentetik | 46/46 tekrar geçti. Eksik kaynak örneğinde 706 satır denetlendi ve LIMITED sonucu korundu. Gerçek geri dönüş denenmedi. |

## Açık riskler ve yeniden kontrol

Öncelikler bu raporun önerisidir. Kullanıcıların riskleri kabul ettiğine dair kayıt yoktur.

|Öncelik|Bulgu|Kapanış kanıtı|
|---|---|---|
|Kabulü engelliyor|Aday staging üzerinde doğrulanamadı. Altı kullanıcı kararı eksik.|Adayın dağıtım kimliğiyle eşleşen K1–K6 gözlemleri, kararları ve varsa gerekçeli istisnalar.|
|Yüksek|[206](mobil-kontrol-206.md) kapsamında 320 px öğretmen kartında metin çakışıyor. Uzun sınıf adı dört genişlikte kısalıyor. 448 ölçümün 143’ünde kısa kenar 44 px altında.|320, 360, 390, 430 px tekrarında okunabilir etiketler, tam sınıf adını doğrulama ve fiziksel cihazda dokunma kontrolü.|
|Yüksek|[207](gorsel-gezinme-207.md) kapsamında öğrenci ve öğretmende tarayıcı Geri komutu 18/18 kez portal dışına çıktı. Yönetici 9/9 ana panele döndü. 320 px öğretmen ekranında dört hedef 126–298 px aşağıda açıldı.|Tarayıcı ve uygulama içi dönüş ayrı sınanmalı. Beklenen hedef ve kaydırma konumu kaydedilmeli.|
|Yüksek|[209](yalitilmis-kontrol-209.md) ölçümünde 390 px öğretmen hazır süresi 266 → 494 ms. CLS 0,8337 kaldı. Öğrenci tablette 389 → 597 ms. Yönetici mobil CLS 0 → 0,0387.|Eş koşullarda yeniden ölçüm, kullanıcı gözlemi ve kabul edilen eşik. Üç tekrarlı yerel ölçümler canlı performans garantisi vermez.|
|Yüksek|[151](harici-151.md) harici kopya teyidi açık. Eski aktarımlarda eksik kaynak sınırı sürüyor.|Bağımsız kopya doğrulaması, geri yükleme kanıtı ve kurtarma sınırına ilişkin açık karar.|
|Kapsam|Gerçek staging veritabanı yetkileri ve adayın tüm alt ekranları bu turda doğrulanmadı.|Test projesinde yetkili ve yetkisiz senaryoların kanıtı, doğrudan karşılaştırılamayan ekranların ayrı kaydı.|

## Karar ve geri dönüş

Bu görevde dağıtım, hesap değişikliği veya veri yazımı yapılmadı. Geri alınacak staging işlemi yok. Aday daha sonra test ortamına alınırsa önce o anki staging dağıtımı ve test verisi korunmalı. Yetki sızıntısı, kayıt bozulması veya erişim kaybında deneme durdurulmalı. Yalnız test ortamında doğrulanmış önceki dağıtıma dönülüp roller ve kayıtlar yeniden kontrol edilmeli. Kodun geri alınması veri kurtarmayı sağlamaz.

211 kapsam dışı kalır. Canlı yasağı kaldırılmadan ve ayrıca açık yayın onayı verilmeden canlı işlem yapılmaz.
