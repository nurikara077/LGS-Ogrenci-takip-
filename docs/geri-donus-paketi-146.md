# 146 · Beşinci geçişi koruyan geri dönüş paketi

28 Aralık 2026 · [Staging cd41477](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/cd4147789340c7a67beda396c791686f1878f3d8) tabanında, [146 yedeğinin](yedek-146.md) 10.41.35 TSİ anına ait yalıtılmış bellek kopyasında doğrulandı. Canlıya ve uzak veritabanlarına erişilmedi.

## Paket ve hedef

[Tek SQL dosyası](../database/reconcile/rollback-146-keep-20261228223000.sql) önceki oturumdaki geçici işlev tanımlarına ihtiyaç duymaz. UTF-8 ve LF ile SHA-256 özeti `cb1203137f5a6108048d1dc87f6ccf6b93df5d67d61440a6c2d6ae238851dc98`. Otomatik geçiş dizini dışındadır. Yalnız [altı adımın](birlesik-gecis-146.md) beşincisi olarak [20261228223000](devirsiz-gecis-146.md) kullanılan sürüm içindir.

| Ters sıra | İleri sürüm | Etki |
| --- | --- | --- |
| 6 | 20261228163900 | Önceki ödev kataloğu tanımı geri gelir. |
| 4 | 20261227103317 | Kaynak test sayacı eski hesaplamaya döner. |
| 3 | 20261227100500 | Bireysel sonuçların YKS belge puanı alanı geri alınır. |
| 2 | 20261227094000 | Bireysel sonuçların LGS belge puanı alanı geri alınır. |
| 1 | 20261226193000 | Dört yeni haftalık okuma işlevi bağımlılık yoksa kaldırılır. |

Beşinci düzeltmenin 11 özel işlevi, 22 görünümü ve dört çağrı değişikliği kalır. Paket veri satırlarını, geçiş geçmişini veya yetkileri değiştirecek komut içermez. Eski arayüz davranışları geri gelebilir. Yeni uygulama bu şemada kullanılmamalıdır. Beşinci geçişin kendisinde sorun varsa bu paket uygun değildir.

## Çalıştırma sınırları

1. [Yayın prosedürünü](../DEPLOYMENT.md) izle. Kesim anının arşivini, envanterini, anahtarını ve [115 kapsamını](sinirli-kurtarma-115.md) doğrula. Ayrı izin almadan uzak ortamda çalıştırma. Sürümleri ve önceki uygulama hedefini sabitle. Yeni yazmaları durdur, bekleyen işlemleri boşalt. Bir tablo kilidi tek başına yeterli değildir.
2. Yalıtılmış kopyada yeni READ COMMITTED işleminde süper kullanıcı olmayan postgres rolüyle dosyanın tamamını tek parça kullan. Uygun yürütücü, işlem kilidi, tasks kilidi, tam görünürlük, [074 koruması](geri-donus-korumasi-099.md), beşinci geçişin nesne damgası ve ilgili işlevlerin tanım, sahip ve erişim özeti doğrulanır. Başlangıç ve sonuç ayrı kontrol edilir.
3. Kilit hatası, P7101, P7099, P7146, P7147, bağımlılık veya başka bir hatada işlemi geri al. İşaretleri silme, özetleri atlama, zorla kaldırma yapma. Bağlantı kesilirse şemayı yeniden doğrulamadan tekrar çalıştırma. Başarıdan sonra da kayıt, etkin izin, uygulama ve şema uyumunu doğrula. Tam ters sırayı ek olarak çalıştırma.

## Test sonuçları

[Birleşik test](../database/release/check-146-combined.mjs) ve [önceki sürüm testi](../database/release/check-146-previous.mjs) için `checkCombined146(db, eff, cols, {scoped:true, previous:true})` kullanıldı. Gerçek SQL dosyası önce bağımsız işlemde, sonra sentetik ödevler üzerinde sınandı.

- 217 işlevden 213 kaldı. Hedef tanımlar başlangıç ve beşinci adımın kayıtlı karşılığıyla bire bir eşleşti. Beş adım yeniden uygulandığında 217 işlevli duruma dönüldü.
- Görünüm sapması P7146, izin sapması ve ikinci çalıştırma P7147, son kaldırmayı engelleyen bağımlılık 2BP01 üretti. İşlem içi kasıtlı hata sonrasında başlangıç korundu. Her iki kademedeki sentetik doğrudan onayda P7099 işlemi durdurdu ve karar işareti korundu.
- [e2d01d1 API testi](onceki-surum-146.md) iki kademede paket sonrası 12/12 test ödevi işlemini geçti. Tam geri dönüş karşılaştırmasında 12/12 çağrı beklenen 42501 ve API 403 ile reddedildi. Gerçek tarayıcı ve eşzamanlı kullanıcı trafiği sınanmadı.
- 51 tablo ve 5.677 satırın özetleri, 48 politika, 2.780 etkin izin ve 11 sütun izni korundu. 111 yabancı anahtar sınandı. Yerel kurulumun [açık izin gösterimi farkı](izin-provasi-146.md) sürüyor. Sentetik işlemler geri alındı. 115 sonucu LIMITED olarak kaldı.

**146 açık, 147 bekliyor.** [Hedef incelemesindeki](hedef-kontrol-146.md) oturum ve bildirim farkları nedeniyle kesim yedeği, gerçek yürütücü ve bu paketle yeni prova, bakım planı ve sürüme özel onay gerekli.

## 29 Aralık 2026 · Sonraki kontrol

[156 · Kurtarma hazırlığı](kurtarma-156.md) · Arşiv ve depo SQL dosyalarının özetleri yukarıdaki kayıtla eşleşti. SQL çalıştırılmadı.
