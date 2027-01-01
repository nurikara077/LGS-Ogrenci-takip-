# 210 · Öğrenci mobil panelinin hazır olma süresi

> [210 · Dosya yükleme ölçümleri](dosya-yukleme-210.md) · 1 Ocak 2027 · Başlangıç JS ve CSS toplamı gzip ile 245,81 → 215,84 kB. Sabit gecikmede genel ortanca 566 → 559 ms, 320 px ekran 12,5 ms daha geç hazır oldu. 124 hedefli test geçti. Fiziksel cihaz doğrulaması açık.

1 Ocak 2027 · Önceki sürüm 5419a06. [Önceki açılış raporundaki](tablet-mobil-210.md) genel kare ölçütü korundu. Haftalık kartın erken görünmesi tek başına başarı sayılmadı.

## Değişiklik

[Giriş betiği](../src/main.tsx) mevcut oturum kontrolünü uygulama modülü yüklenirken başlatıyor. [Tek kullanımlık istek](../src/utils/startupSession.ts) yanıtı yalnız ilk oturum denetimine veriyor. Sonraki kontroller yeni istek açıyor. Uygulama yüklenemezse, sayfadan ayrılınırsa veya başka bir sekmeden oturum değişikliği gelirse henüz teslim edilmemiş istek iptal ediliyor. Yeni bir kalıcı depolama alanı yok. Kimlik ve yetki kararları sunucuda kaldı. Ortak giriş betiği tüm rolleri etkiliyor.

## Öğrenci ölçümleri

Yerel üretim derlemeleri, Chromium 156, sentetik hesap ve API. Her açılış yeni tarayıcı bağlamında, önceki ve yeni sürüm sırası dönüşümlü. “Haftalık ilerleme” görünür metne girdikten sonraki ilk kareye kadar geçen sürenin ortancası ölçüldü. Değerler ms. Her satırda sürüm başına sekiz açılış. Ek bekleme statik dosyaların her birine ve oturum yanıtına ayrı uygulandı. Bant genişliği ve işlemci kısıtlanmadı.

| Genişlik | Statik dosya | Oturum | Oturum isteği başlangıcı | Panel hazır | İlk içerik |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 | 0 | 0 | 167 → 104,5 | 336 → 304,5 | 92 → 100 |
| 390 | 80 | 0 | 319 → 278 | 472 → 505 | 254 → 258 |
| 320 | 80 | 150 | 327 → 279 | 646,5 → 611 | 262 → 256 |
| 390 | 80 | 150 | 345 → 283 | 668,5 → 631,5 | 272 → 260 |
| 430 | 80 | 150 | 321,5 → 275 | 623 → 582 | 260 → 260 |

Yalnız dosya gecikmesi olduğunda ilk turda 33 ms yavaşlama görüldü. Başlangıç sırası ters çevrilerek sürüm başına 12 yeni açılış yapıldı. İstek başlangıcı 328,5 → 280 ms, hazır süresi 493 → 494 ms, ilk içerik 260 → 264 ms. Bu koşulda hızlanma doğrulanmadı. Oturumun da geciktiği üç genişlikte panel 35,5–41 ms erken hazır oldu. Sonuçlar gerçek ağ hızını garanti etmez.

## Doğrulama

- 104 açılışın her birinde tek oturum sorgusu ve toplam 10 yanıt görüldü. Oturum yanıtından önce veri isteği, yatay taşma, HTTP hatası, başarısız istek, konsol hatası veya uyarısı görülmedi. Ortanca yerleşim kayma puanları değişmedi.
- Oturum yanıtı bekletildiğinde öğrenci, öğretmen ve yönetici ekranları onaydan önce veri istemedi. Süresi dolmuş oturum ve sekmeler arası hesap değişikliği ayrı denendi. Uygulama betiği bekletildiğinde de oturum isteği başladı, hesap değişince önceki sonuç kullanılmadı. Her iki denemede geçersiz oturum giriş ekranında kaldı.
- Vite üretim derlemesi, başlangıç dosyası kontrolü, TypeScript ve yedi dosyada 100/100 hedefli test geçti. [Yeni testler](../src/tests/startup-session.test.ts) ilk yanıtın tek kullanımı, oturum değişimi, depolamanın temizlenmesi, sayfadan ayrılma ve ağ hatasını kapsıyor. Büyük paket uyarısı sürüyor. Tam paket ve fiziksel cihazlar denenmedi.
- Sırada gerçek telefonda ilk çizim ve oturum zamanlaması ile yalnız statik dosyaların yavaş olduğu koşulu kontrol etmek var. Bu turda canlıya veya veritabanına müdahale edilmedi.
