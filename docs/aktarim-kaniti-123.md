# 123 · Geçmiş sınav aktarımlarının kaynak kanıtları

27 Aralık 2026 · Staging 6dea1a4 · İnceleme tamamlandı. [115](yedek-115.md) açık.

Yalnız mevcut yerel arşivler, Git geçmişi ve raporlar incelendi. Uzak uygulamalara, veritabanlarına veya Storage’a bağlanılmadı. Karşılaştırmalar bellekte yapıldı. Kayıt kimlikleri, satır verileri, anahtarlar ve paketler rapora eklenmedi.

## Test · 6 belirsiz

011 arşivinde 7 aktarım, 34 satır ve 20 sonuç sayıldı. [106](aktarim-kaynagi-106.md) ile toplu dağılım uyumlu. Bu uyum tek başına iki anın kayıt bazında özdeşliğini kanıtlamaz. Bir nesneyle ilişkili yedinci aktarım altı kaydın dışında.

| Dosyasız grup | Sayı | Karar |
| --- | ---: | --- |
| Yalnız önizleme kullanımı | 2 | İki türde de mümkün |
| Yalnız günlük bağlantısı | 2 | Kaynak türü belirtilmemiş |
| Bu işaretlerin ikisi de yok | 2 | Belirsiz |

Düzeltme kaynağı veya açık dosya etiketi bulunmadı. [107](aktarim-turu-107.md) yeni alanların geçmiş aktarımlarda boş kaldığını doğruluyor. Altı kayda tür atanmadı.

## 114 anı · 14 etiketsiz aktarım

[114](yedek-114.md) arşivi ve şifreli envanterinin SHA-256 değerleri raporla eşleşti. Tüm başlıkların kaynak ve ham PDF özeti boş. 230 aktarım satırı ve 230 sonuç, aktarım kimliği, kurum ve kademeye göre karşılaştırıldı. [065](kurtarma-065.md) ile 114 arasında 14 başlığın kimliği, kurum, kademe, oluşturan, oluşturma zamanı ve yolu eşleşti.

| Kanıt | Adet | Değerlendirme |
| --- | ---: | --- |
| Düzeltme satırında açık EXCEL | 3 | Excel akışı doğrudan destekleniyor. Özgün dosya teslim makbuzu bulunmadı. |
| Tam yol ve ham bayt eşleşmesi | 1 | PDF bağlantısı doğrulandı. Özgün yükleme akışı için ayrı makbuz yok. |
| Kalan dosyasız ve etiketsiz | 10 | Belirsiz. Excel veya kayıp PDF sonucu çıkarılamaz. |

Üç ayrı aktarımda birer düzeltilmiş satırın manual_correction.source değeri EXCEL. İlgili öğrenci sonucundaki bilgi aynı. Altı etiket üç olaya ait. Önceki pakette de düzeltmeler aynı. [Tarihsel sunucu kodu](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/6c09314/api/_lib/examResultsRepository.ts) iki akış için farklı etiket üretir. Kaynak satır numarası ile [veritabanının verdiği sıra](../supabase/migrations/202611220001_exam_result_manual_corrections.sql) ayrı alanlardır. Kopyalanan sonuç ve ikinci yedek bağımsız birer işlem makbuzu sayılmadı.

Tek PDF iki pakette aynı baytlara sahip. 91.316 bayt, beklenen yol, Storage nesnesi, PDF işaretleri ve 114 envanter özeti eşleşti. Diğer 13 aktarımda önizleme kullanımı var. İkisinde ayrıca ad veya tarih değişikliği günlüğü var. Bunlar tür belirtmiyor. YKS makbuzu yok. Sonuç özeti ham dosya özeti olarak kullanılmadı.

## 115 için karar

[105](kurtarma-dogrulama-105.md) sıkı denetimi hem özgün envanterde hem üç Excel işareti ve bir PDF bağlantısının yalnız bellekte işlendiği tanısal kopyada UNKNOWN_KIND ile durdu. Kopya bağımsız envanter değildir. Boş türler varsayımla doldurulmadı. Paket ve envanter değişmedi.

115’teki 51 tablo, 5.675 satır, 277 kısıt, 202 işlev ve tek PDF için geri yükleme kanıtı geçerli. Veritabanı geri yüklemesi ayrı sınandı. Bu incelemede yeniden kurulmadı. Tüm dosyaların eksiksizliği ve standart kurtarma akışının uçtan uca kabulü açık.

Öncelik kalan 10 aktarım için işlem kimliğine bağlı özgün yükleme günlüğü veya güvenilir makbuz bulmak. Dört destekli kaydı da aynı veri anına ait bağımsız listeyle karşılaştır. PDF türü doğrulanan her kayıt için gerçek dosya ve içerik özeti gerekir. Tam liste sağlanınca 105 ve standart geri yüklemeyi yalıtılmış ortamda tekrarla. Harici kopya teyidi ayrıca bekliyor. Testteki altı kayıt 114 envanterine dahil değil.
