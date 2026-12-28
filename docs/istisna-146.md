# 146 · Geçmiş sınav aktarımları için istisna değerlendirmesi

28 Aralık 2026 · [Staging 6cf7181](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6cf7181c3cd87952f107c78c57d6bae16d6ad0f2)

**[Güncel karar](sinirli-kurtarma-115.md)** · 115 tamamlandı. Kullanıcı, 114 ve 146 yedeklerinde kimlikleri eşleşen on eski sınav aktarımının kaynak belirsizliğini kabul etti. Yalnız bu belirsizlik yayın engeli olmaktan çıktı. Teknik sonuç LIMITED olarak korunur.

## Karar öncesi değerlendirme

**Öneri — On eski aktarım için kaynak belirsizliği ayrı bir risk olarak belgelenebilir. Bugün istisna onaylanmadı.** Mevcut kabul koşulları altında bu kayıt, [115](yedek-115.md) için eksik kaynak kanıtını tamamlamaz veya [146](yayin-hazirligi-146.md) için yayın engelini kaldırmaz. 147 bekliyor.

## Hangi risk kabul edilebilir?

Yalnız belirli eski aktarımların özgün dosya türünü ve geçmişte başka bir PDF bulunup bulunmadığını kanıtlayamama riski. Sonradan bir sınav sonucuna itiraz edilirse özgün belgeyle karşılaştırma mümkün olmayabilir. On dosyanın kaybolduğu sonucuna varılamaz.

[Kaynak incelemesi](aktarim-kaniti-123.md) ve [28 Aralık yedek raporu](yedek-146.md) 14 etiketsiz aktarımda bir PDF bağlantısı, üç Excel düzeltme işareti ve on belirsiz kaynak bildiriyor. Dört destekleyici bulgu da bağımsız listenin yerini tutmaz. Staging arşivindeki altı belirsiz aktarım bu gruba dahil edilmez.

| Konu | Karar |
| --- | --- |
| Mevcut başlık, satır, sonuç, ilişki ve dosyaları koruma | Zorunlu. Boş türler korunur, tahminle doldurulmaz. |
| Yalıtılmış geri yükleme | [Önceki deneyde](kurtarma-kabulu-146.md) içerik eşleşti. LIMITED ve çıkış kodu 2 korunur. |
| Saptanan eksik PDF, değişen sonuç, bozuk dosya veya yeni etiketsiz aktarım | İstisna dışı. İşlemi durdur ve incele. |
| Tam teknik kabul | [105](kurtarma-dogrulama-105.md) için bağımsız liste ve standart kurtarma hâlâ gerekli. |
| Yayın | İstisna onayı verilse bile yayın izni vermez. [Yol haritası](../TASKS.md#plan-112) ve geri dönüş koşulları değişmedi. |

## Sayıyla sınırlamanın sınanması

Node 24.24.0 ve PGlite 0.6.4 ile [sentetik deneyin](../database/recovery/check-146.cjs) iki kopyası çalıştırıldı. İlkinde sıfırdan başlayan 1, 2, 3 indislerinde Excel düzeltme işareti vardı. İkinci geçici kopyada yalnız bu işaretlerin indisleri 1, 2, 4 olarak değiştirildi. Her kopyanın kendi sentetik paketi üretildi. İki deneyde toplam 12 test geçti, başarısız veya atlanan yok. Bu turda önceki 45 testin tümü tekrarlanmadı.

Her iki kopya da 706 satırı kendi başlangıcına göre korudu. İkisinde de 14 etiketsiz başlık, bir bağlantı, üç işaret ve on belirsiz kaynak bildirildi. Ancak 3 ve 4 indislerindeki aktarımların grupları yer değiştirdi. Aynı toplam, aynı on kaydın korunduğunu kanıtlamaz. Gerçek paket veya gerçek işlem kimlikleri incelenmedi. Uzak veritabanına ve canlıya erişilmedi.

## Önerilen karar kaydı

1. Yedek sorumlusu yetkili yalıtılmış ortamda, aynı yedek anına bağlı on aktarımı kurum, kademe ve aktarım kimliğiyle sabitlesin. Kapsam listesi, yedek özeti ve karşılaştırma kanıtı erişimi kısıtlı yerde kalsın. Git'e kimlik veya kişisel veri eklenmesin.
2. Her yeni provada listeyi iki yönlü karşılaştır. Beklenmeyen ekleme, çıkarma, ilişki veya içerik farkında önceki kararı otomatik uygulama. Yeni kanıt gelen kaydı incele ve kapsamı yeniden belirle.
3. Yetkili karar sahibi kabul ettiği riski, gerekçeyi, sürümü, tarihi, sorumluyu ve yeniden inceleme zamanını kaydetsin. Önerilen süre yalnız incelenen yedek ve sürümle sınırlıdır. Yeni aktarımlar [107 kurallarını](aktarim-turu-107.md) izlemeli.
4. Kanıt bulunursa özgün türü ve varsa PDF yolunu, boyutunu ve ham dosya özetini bağımsız listeyle doğrula. Gerçek kayıtları değiştirmeden standart kurtarmayı yeniden sına. Kanıt sağlanamazsa mevcut plan kapsamında sınırlı sonuç açık kalır. Farklı bir yayın ölçütü istenirse bunun için ayrıca açık karar gerekir.

**Karar öncesindeki durum** — Harici kopyalar için önceki kullanıcı teyidi geçerli. Sonraki [gerçek karşılaştırma](kimlik-146.md) 10/10 eşleşti. Bu tespit kaynak belirsizliğini kaldırmaz. Risk kabulü, kabul ölçütü değişikliği ve yayın onayı verilmedi.
