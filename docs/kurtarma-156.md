# 156 · Yerel yedekler ve geri dönüş hazırlığı

29 Aralık 2026 · 22.16 TSİ · [60 görevlik plan](../TASKS.md#plan-152)

**Yerel doğrulama tamamlandı.** 150 paketinden bellekte kurtarma tekrarlandı. Sonuç beklenen LIMITED (2). [151](harici-151.md) harici kopya kontrolü açık. Bu çalışma canlıya dönüş veya yayın onayı vermez.

## 1. Bu oturumda yeniden doğrulananlar

| Varlık | Kontrol | Sonuç |
|---|---|---|
| [150 · 29 Aralık 12.41.34](yedek-150.md) | 48.792.963 baytlık ZIP ile ayrı SHA-256 kaydı | Eşleşti. ZIP içindeki 347 dosyanın özetleri bağımsız kurtarma klasöründeki 347 dosyayla eşleşti. |
| 150 · paket ve anahtar | Doğrulanmış paket çalışma zamanı ve ayrı anahtar ile verify.cjs | Çıkış 0. Anahtar içeriği rapora alınmadı. |
| 150 · kurtarma | restore.cjs, legacy-isolated kipinde bellek içi PGlite | Çıkış 2. Aşağıdaki sayılar paket yönergesiyle eşleşti. Kalıcı hedefe yükleme yapılmadı. |
| [146 · 28 Aralık 10.41.35](yedek-146.md) | ZIP girdileri ve yerel dosyalar, paketin doğrulayıcısı ve kendi anahtarı | 8/8 dosya aynı. Çıkış 0. |
| [146 · 28 Aralık 22.59.17](son-yedek-146.md) | ZIP girdileri ve yerel dosyalar, paketin doğrulayıcısı ve kendi anahtarı | 8/8 dosya aynı. Çıkış 0. |
| [146 · geri dönüş SQL’i](geri-donus-paketi-146.md) | Arşivden okunan SQL ve [depo kopyası](../database/reconcile/rollback-146-keep-20261228223000.sql) UTF-8 ve LF ile belgedeki SHA-256 değerine karşı sınandı | İkisi de eşleşti. SQL çalıştırılmadı. |
| Git çalışma tabanı | Yerel staging, origin/staging ve GitHub staging kimliği, Git nesne bağlantıları | Üçü de 4b7f2bc. Bağlantı denetimi geçti. f99af06 ile bu sürüm arasındaki kayıtlı farklar yalnızca Markdown. Önceki görevlerin yerel belgeleri ve PNG’leri korunuyor. |

146 için bu turdaki karşılaştırma ZIP ile çıkarılmış dosyalar arasındadır. Önceki bağımsız özet doğrulamasının kapsamı [146 son prova kaydında](son-yedek-146.md) açıklanır. Eski iki arşiv için bu turda ayrıca geri yükleme yapılmadı. Git kontrolü, henüz kaydedilmemiş belge ve görsellerin ayrı bir yedeği olduğu anlamına gelmez.

## 2. 150 bellek içi kurtarma sonucu

Paket içindeki Node yalnız kurtarma klasörü ve ilgili anahtar için dosya okuma izniyle çalıştırıldı. Uygulama verileri dışa aktarılmadı. Canlı ve test hizmetlerine bağlanılmadı.

| Ölçüm | Bu prova |
|---|---:|
| Tablo / satır | 51 / 6.390 |
| İşlev / görünüm / politika | 217 / 24 / 48 |
| Yabancı anahtar | 111 |
| Etkin izin karşılaştırması | 3.625 |
| Başlangıç farkı / kalan fark | 16 / 0 |
| Sütun izni | 11 |
| PDF / bayt | 1 / 91.316 |
| Tür etiketi olmayan aktarım | 14 |
| Dosya bağlantısı / Excel işareti | 1 / 3 |
| Belirsiz aktarım | 10 |

[115 kapsamındaki](sinirli-kurtarma-115.md) on geçmiş aktarım için kaynak türü kanıtlanamıyor. Beklenen çıkış kodu yalnızca yukarıdaki ölçümlerle birlikte kabul edildi. Belirsiz kayıtlar için dosya türü atanmadı. Eksik dosya sayısı çıkarılamaz. Kod 1, yeni fark veya farklı sayılar yeniden inceleme gerektirir.

## 3. Hangi durumda hangi geri dönüş yolu kullanılabilir?

| Durum | Karar |
|---|---|
| Yalnız arayüz değişikliği | Bu turda uygulama kodu değişmedi. İleride önceki uyumlu sürümü izole ortamda mevcut şema ile sınayın. Yerel değişiklikleri silmeyin. 30 Kasım görünüm referansı doğrudan yayın hedefi değildir. |
| Uygulama verilerinin kurtarılması | 150 paketi yalnız 29 Aralık 12.41.34 anını kapsar. Daha sonraki işlemler, hizmet sırları, dağıtım ayarları ve tam platform imajı kapsam dışındadır. Eski oturumları etkinleştirmeyin. Yeni kayıtların üzerine yazmayın. |
| Şema geri dönüşü | [146 paketi](geri-donus-paketi-146.md) yalnızca beşinci adımı 20261228223000 olan altı geçişte, beşinci düzeltmeyi koruyarak 6, 4, 3, 2 ve 1’i tersine çevirmek içindir. Beşinci adım sorunluysa kullanılmaz. Önceki tam dönüşte 42501 ve API 403 gözlendi. Dosya özeti güncel hedef uyumluluğunu kanıtlamaz. |
| Cihaz veya disk kaybı | Yerelde tek fiziksel disk görüldü. Harici kopyalar ve ikinci bilgisayar kurtarması doğrulanmadı. 146’ya ilişkin geçmiş teyit 150 için geçerli sayılmaz. |

## 4. Açık kontroller

- [151](harici-151.md) için harici arşiv ve anahtar ortamlarını ayrı doğrula. Arşivi bağımsız özetle karşılaştır ve yalıtılmış ikinci cihazda aynı sonuçları ara. Yerel doğrulama harici dayanıklılığı kanıtlamaz.
- Gerçek bir dönüş kararı öncesinde hedefe uygun güncel kesim yedeği, yazma durdurma ve bekleyen işlemlerin boşaltılması, sürüm eşleşmesi, yürütücü yetkileri ve ayrı bir prova gerekir. [Yayın prosedürü](../DEPLOYMENT.md) ve yeni açık onay olmadan uzak işlem yapma.
- [147 denetimindeki](yayin-147.md) geçmiş yayın kanıtları güncel canlı kontrolü yerine kullanılmadı. 156 sırasında ana dal, canlı site, test sitesi ve gerçek veritabanları üzerinde işlem yapılmadı. Sonraki görev 157 yerel başlangıç ölçümleridir.

[209 · Yalıtılmış karşılaştırma](yalitilmis-kontrol-209.md)
