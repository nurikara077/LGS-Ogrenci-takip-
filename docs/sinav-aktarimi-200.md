# 200 · PDF ve Excel sınav aktarımı

## Sonuç

YDT için seçilebilir metin içeren PDF ve iki satırlı XLSX üretildi. PDF’deki 001 ile Excel’de sayısal 1 ve 000 biçiminde yazılmış okul numarası aynı sentetik öğrenciye bağlandı. Excel’de Türkçe karakterli ikinci ad ve 002 numarası korundu. İki ayrı deneme başarıyla kaydedildi. Bellekte 3 öğrenci sonucu, 2 aktarım kaydı ve 3 denetim kaydı doğrulandı.

| Kontrol | Gözlem |
|---|---|
| PDF önizleme | 001 için 70 doğru ve 5 yanlış |
| Excel önizleme | 001 için 70 doğru ve 5 yanlış, 002 için 65 doğru ve 8 yanlış |
| Önizleme | Aktarım öncesi sonuç, aktarım ve denetim tabloları boş |
| Eksik veya birden çok öğrenci eşleşmesi, tekrarlı satır | Önizleme durduruldu |
| Aynı istek yeniden gönderildi | Mevcut kayıt döndü, yeni sonuç oluşmadı |
| Aynı istek kimliğiyle kaynak değişti | PT409 ile reddedildi |
| PDF ile aynı tek öğrenci ve sonuç Excel’den başka başlıkla gönderildi | 23505 ile reddedildi |
| İki satırlı aktarımda ikinci öğrenci sonradan pasifleştirildi | 42501 ile tüm işlem geri alındı. Önceki PDF kaydı korundu |
| Öğrenci yeniden etkinleştirildi | İki satır birlikte kaydedildi. Yeni istek kimliğiyle aynısı reddedildi |

Mükerrer içerik denetimi sınav türü, tarih, öğrenci kümesi ve test sonuçlarını birlikte ele alır. Aynı gün farklı başlık ve farklı öğrenci kümesi içeren iki toplu aktarımın ortak satırları tek başına mükerrer sayılmaz.

## Kaynak bilgileri

- PDF kaydındaki tür PDF, SHA-256 değeri `8d0b8030535a3d597177905776fd1cd006bb8e4c70ebd38858adf224406b5c43`. Dosya baytlarından bağımsız hesaplanan değerle eşleşti.
- Excel kaydındaki tür EXCEL, PDF özeti boş. Mevcut YKS sözleşmesinde dosya adı, çalışma sayfası adı veya Excel özeti saklanmıyor.
- src/utils/yksFileImport.ts içindeki yksFileSource, PDF okuyucusu tamponu devralmadan önce özeti hesaplar. Yönetici paneli ve bütünleşme testi aynı yardımcıyı kullanır. YKS kaynağı tarayıcı beyanıdır.

## Doğrulama sınırları

- tests/sql/exam-import-200.cjs proje kökünden Node ile çalışır. tsx ve @electric-sql/pglite gerekir. İsteğe bağlı çıktı dizinine örnekler yazılır. Var olan dosyaların üzerine yazılmaz.
- Bellekteki test gerçek ayrıştırıcıları, YKS kayıt işlevini, toplu içerik denetimini ve mevcut 107 SQL dosyasındaki YKS kaynak sütunları ile kayıt ifadesini kullanır. Yetki sağlayıcısı sentetiktir. 107 geçişinin tamamı uygulanmadı.
- 18 dosyada 209 test geçti. LGS PDF ayrıştırma ve Excel aktarımı mevcut testlerde sınandı. LGS sunucu kayıt çağrıları taklit edildi. Bellek içi uçtan uca kayıt YDT örnekleriyle yapıldı.
- Vite üretim derlemesi ve TypeScript kontrolü başarılı. Tarayıcıda manuel yükleme, OCR veya uzak depolama denenmedi. Gerçek öğrenci verisi ve canlı sistem kullanılmadı.
