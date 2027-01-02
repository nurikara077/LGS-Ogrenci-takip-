# 231 · Eski aktarımların kurtarma sınırı

2 Ocak 2027 · **LIMITED (2)**. Kaynak türü belirsiz on aktarım var. Kayıp dosya sayısı bilinmiyor.

## Kapsam ve karar

[156](kurtarma-156.md) raporunda 14 etiketsiz başlığın birinde PDF bağlantısı, üçünde Excel düzeltme işareti var. Kalan on başlığın her biri aşağıdaki ortak kanıt açığını taşıyor. [209](yalitilmis-kontrol-209.md) aynı sınırı sentetik verilerle sınadı. [146](kimlik-146.md) yalnızca 114 ve 146 arşivlerinde 10/10 kimlik eşleşmesini belgeledi. Bu incelemede güncel kimlik eşleştirmesi yapılmadı.

| Kapsam | Eksik kanıt | Karar |
|---|---|---|
| On aktarımın her biri | Kaynak türü ve ham PDF özeti boş. Eşleşen dosya ve Excel düzeltme işareti yok. | Kaynak türünü açık bırak. PDF yokluğundan Excel sonucu çıkarma. |
| Aynı on aktarım için tam doğrulama | Bağımsız yükleme listesi veya makbuzla başlık eşleşmesi. PDF ise özgün yol, boyut ve ham SHA-256. | 14 başlığı ayrı envanterle tek tek doğrula. Standart kurtarma tüm denetimleri geçmeden tam başarı verme. |
| Yeni veri anı | Kurum, kademe ve aktarım kimliği kümelerinin iki yönlü eşleşmesi, satır, sonuç, ilişki ve dosya bütünlüğü | Kapsamı yeniden doğrula. Fark, çelişki, yeni belirsizlik veya kanıtlı dosya eksikliğinde dur ve yeniden değerlendir. |

[115 kararı](sinirli-kurtarma-115.md) yalnız doğrulanmış on eski aktarımın belirsizliğini kabul ediyor. Aynı kapsam için yeniden karar gerekmiyor. Kapsam değişirse yeni değerlendirme gerekir. Altı staging kaydı ve yeni aktarımlar kapsam dışı. Kimlikler yayımlanmadı. [151](harici-151.md) ayrı açık kontroldür.

## Sentetik prova

[Mevcut araç](../database/recovery/restore.cjs) envantersiz paket kontrolünde artık PASS yazmaz ve LIMITED için 2 döndürür. Bu yolu kullanan otomasyonlar 2 kodunu sınırlı sonuç olarak işlemelidir. Hata kodu 1 korunur.

`node --test database/recovery/check-231.cjs` · Node 24.24.0 · **5/5 geçti**.

- Sentetik 14 başlıktan tam olarak beklenen on tanesi belirsiz kaldı. Girdi değişmedi. Yalıtılmış sonuç LIMITED, standart kontrol UNKNOWN_KIND oldu.
- Bu on başlığın her birinde tek eksik tür ayrı ayrı standart başarıyı engelledi.
- Geçerli tek PDF ile envantersiz kontrol LIMITED verdi.
- Beklenen PDF kaldırılınca iki yol da durdu.
- Eksiksiz sentetik envanter standart kontrolü geçti.

Bu prova dosya, kapsam ve sonuç kodu işlevlerini bellekte çalıştırdı. 209'daki 706 satırlık PGlite provası tekrarlanmadı. Yeni yedek, gerçek arşiv erişimi, SQL işlemi veya canlı ortam değişikliği yapılmadı.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
