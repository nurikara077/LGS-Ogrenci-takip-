# 115 · On eski sınav aktarımı için sınırlı kurtarma kararı

28 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/17168a4f708375df0a131861d0c3102f0f11a7eb)

Sınırlı yöntemi kayıtları kurtarmak ve incelemek için yalıtılmış kopyada kullan. Kaynak belgelerin eksiksizliği için tam kabul verme. Risk kabulü ve yayın ölçütü değişikliği onaylanmadı. 115 ve 146 açık, 147 bekliyor.

## Kanıtın sınırı

[114 ve 146 karşılaştırması](kimlik-146.md) aynı kurum, kademe ve aktarım kimlikleriyle 10/10 eşleşme gösterdi. İki arşivde 14 başlık, 230 aktarım satırı ve 230 öğrenci sonucu aynıydı. [115 provası](yedek-115.md) ve [146 yedeği](yedek-146.md) mevcut tek PDF'yi doğruladı. Bu iki anın öncesinde eksik kalmış bir belge iki kopyada da görünmeyebilir. On aktarımın kaynağı belirsiz. On dosyanın kaybolduğu saptanmadı. Bir PDF bağlantısı ve üç Excel düzeltme işareti diğer dört başlığa ait. Test ortamındaki altı aktarım kapsam dışı.

| Risk | Kabul sınırı |
| --- | --- |
| Özgün belgeye dayalı itiraz veya yeniden hesaplama yapılamayabilir | Yalnız tanımlı on kaydın geçmiş kaynak belirsizliği için açık karar alınabilir. Dosya yokluğundan Excel sonucu çıkarma. |
| Sayı aynı kalırken kayıt veya puan değişebilir | Kimlik kümelerini iki yönlü ve içerikleri özetlerle karşılaştır. Fark varsa dur. |
| Yeni bir belirsiz kayıt eski istisnaya girebilir | [Kurtarma modu](../database/recovery/restore.cjs) tek başına kapsam izni vermez. [Kapsam denetimini](../database/recovery/scope-146.cjs) ayrıca uygula. Yeni veri anına otomatik taşıma. |
| Başarılı satır kontrolü tam kabul sanılabilir | Sınırlı mod yalnız bellekte çalışır. LIMITED ve çıkış 2 zorunlu. Dışa aktarma, canlıya yazma veya yayın yetkisi vermez. |

## Karar ve yeniden inceleme

1. Yetkili sorumlu arşiv ve envanter özetlerini, ayrı anahtar erişimini, kimlik kapsamını ve eşleşme kanıtını kısıtlı yerde saklar. Git'e kimlik veya öğrenci bilgisi yazılmaz.
2. Yalıtılmış provada satır, ilişki, sonuç, dosya ve izin kontrolleri geçmeli. Eksik olduğu kanıtlanan PDF, bozuk dosya, kaynak çelişkisi, yeni belirsizlik veya kapsam farkı istisnaya alınamaz. İşlemi durdur, özgün kayıtları koru ve incele.
3. Belge bulunamazsa yetkili karar sahibi yalnız kalan kaynak riskini, gerekçeyi, yedek ve sürümü, tarihi, sorumluyu ve yeniden inceleme zamanını açıkça kaydedebilir. Yeni kanıtta veya kapsam değişiminde karar yeniden değerlendirilir. Bu karar tek başına 115'i kapatmaz. [Yayın ölçütünü değiştirmek](istisna-146.md) ve yayın izni vermek ayrı kararlardır.
4. Tam kabul için aynı dönemin bağımsız yükleme listesi veya makbuzlarıyla 14 başlığı tek tek eşleştir. Her PDF için özgün yol, boyut ve ham SHA-256 doğrula. Gerçek satırları değiştirmeden ayrı envanterle [105](kurtarma-dogrulama-105.md) ve standart yalıtılmış geri yüklemeyi geçir. O zamana kadar [146 yayın koşulları](yayin-hazirligi-146.md) açık kalır.

## Bu turdaki doğrulama

Staging 17168a4 READY. Node 22.22.0 ve PGlite 0.3.15 ile kurtarma dosyalarının geçici kopyasında `node --test check-format.cjs check-146.cjs` çalıştı. 46 geçti, başarısız ve atlanan yok. [Sentetik senaryolarda](../database/recovery/check-146.cjs) 706 satır korundu. On belirsiz türle sınırlı mod LIMITED verdi. Standart yol UNKNOWN_KIND ile durdu. Bağımsız listede beklenen PDF yoksa MISSING_PDF, sayı aynıyken puan değişirse ret görüldü. Bilinen sentetik türlerle standart kontrol geçti.

Gerçek arşivlerin karşılaştırması önceki rapora dayanıyor. Bu turda gerçek yedek açılmadı, canlıya ve uzak veritabanlarına erişilmedi. Uygulama, SQL ve mevcut kayıtlar değiştirilmedi.
