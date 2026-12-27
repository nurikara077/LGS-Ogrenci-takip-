# 124 · Excel ve PDF sınav aktarımı

27 Aralık 2026 · [Staging eab815a](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/eab815ab15e37d05f041343a218ead88350a77e3) · Test kabulü tamamlandı.

## Dosyadan onaya

Dört yerel Chrome denemesinde gerçek React bileşenleri, sentetik XLSX ve metinli PDF dosyaları kullanıldı. Ağ istekleri tarayıcıda karşılandı. Sunucu ve dosya deposu yanıtları taklit edildi. Her biçimde eksik alanlar kayıt işlemini engelledi. Önizlemede kayıt veya PDF yüklemesi yapılmadı. Kullanıcı onayıyla tek kayıt isteği oluştu.

| Ekran | Doğrulanan davranış |
| --- | --- |
| [Ortaokul](../src/components/admin/AdminExamResultsView.tsx) Excel | Ad ve tarih tamamlanınca kayıt öncesi yeniden doğrulama yapıldı. Son istek düzeltilen bilgileri ve yeni önizleme belirtecini taşıdı. |
| Ortaokul PDF | Her alan değişikliğinde eski önizleme kaldırıldı. Yeniden önizleme sonrası onayla gönderilen baytlar, SHA-256, ad ve tarih eşleşti. Tarayıcıdaki öğrenci yanıtı sentetikti. |
| [Lise](../src/components/admin/AdminYksResultsSection.tsx) Excel ve PDF | YDT örneğinde 001 numarası ve adı aynı öğrenciyle eşleşti. 70 doğru ve 5 yanlış korundu. Ad ve tarih ayrı ayrı değiştirildiğinde eski onay kaldırıldı. Yeni önizlemeden sonra yalnız lise kapsamında doğru kaynak türüyle tek istek gönderildi. |

İlk tarayıcı denemelerinde yanlış dosya sekmesi, eksik dizin yanıtı ve iki biçim için farklı başarı metinleri deneme düzeneğinde düzeltildi. Uygulama değişmedi. Son dört senaryo geçti.

## Ayrıştırma ve kayıt kuralları

10 dosyada 139 Vitest testi geçti. Başarısız veya atlanan test yok. [Ortaokul kayıt testleri](../api/_lib/examResultsRepository.test.ts) 18 sentetik Excel öğrencisinin eşleştirilmesini, belirsiz satırların incelemeye ayrılmasını, eski önizleme ve değişen PDF reddini, algılanan adın, tarihin veya ikisinin düzeltilmesini kapsadı. [YKS dosya testleri](../src/tests/yks-file-import.test.ts) yanlış kimliği, yinelenen satırı ve geçersiz toplamı reddetti. [Excel ayrıştırıcısı](../src/utils/okulistikExcelParser.test.ts) ve [PDF ayrıştırıcısı](../api/_lib/examResultsPdf.integration.test.ts) ayrıca sınandı.

Staging şeması salt okunur alındı. 50 boş tablo, 216 işlev ve 73 politika ile PGlite belleğinde iki SQL dosyası çalıştırıldı.

- [Mükerrer sınav](../tests/sql/staging-duplicate-exam-batches.sql) ortaokulda başlık ve dosya özeti değişse de aynı sonuçları reddetti. Değişik sonuç kabul edildi. TYT, AYT ve YDT için aynı isteğin tekrarı yeni satır oluşturmadı. Farklı istek kimliği ve başlıkla aynı grup reddedildi. Farklı tarih kabul edildi.
- [Kademe ve öğrenci](../tests/sql/teacher-school-access/exam-scope.sql) ortaokul için YKS kaydını, kapsam dışı öğrenci içeren toplu işlemi ve yanlış kurum erişimini engelledi. Kısmi kayıt kalmadı.

İşlemler geri alındı. Aktarım başlığı, satır, öğrenci sonucu, YKS sonucu ve makbuz tablolarının toplamı sıfırdı. Uzak veritabanına ve Storage’a yazılmadı. Gerçek hesapla uçtan uca yükleme, taranmış PDF için OCR, tam test paketi ve canlı kontrolü yapılmadı. [123](aktarim-kaniti-123.md) kapsamında belirsiz kalan kaynakların durumu değişmedi. 115 açık. Sırada 125 var.
