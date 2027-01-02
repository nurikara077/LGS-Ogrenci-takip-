# 228 · Büyük sınav dosyasında inceleme

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

## Başlangıç ve yeni kapsam

500 sonuç ve 1.000 aday için önceki Excel/PDF tablosu 500 × 1.000 = 500.000 aday seçeneğini (boş seçenek hariç) aynı anda üretiyordu. Onay kuyruğunda da benzer çoğaltma vardı.

[Sayfalama](../src/utils/examReviewPagination.ts) ve [ortak aday seçici](../src/components/admin/ExamCandidatePicker.tsx) ile sonuç tablosu 25 satır/sayfa, aday seçimi 25 kayıt/sayfa oldu. 500 satır 20 sayfa, 1.000 aday 40 sayfadır. Kapalı seçicide 0, açık seçicide en çok 25 aday seçeneği oluşturulur. Arama yalnız izinli ve maskelenmiş aday etiketlerini kullanır. 227'de ayrıştırılamayan adaylar seçilemez.

[Excel ve PDF önizlemeleri](../src/components/admin/AdminExamResultsView.tsx) tümü/eşleşen/inceleme/hariç filtrelerini ve sayfalamayı kullanır. Onay kuyruğu da sayfalıdır. Görünen satırın kaynak kimliği korunur; sayfa ve filtre değişimleri tam taslak dizisini değiştirmez. Sunucuya düzeltme doğrulamasında yalnız görünen sayfa değil, orijinal kapsamın tamamı gönderilir. Yeni dosyada sayfa/filtre sıfırlanır. Manuel kaydetme ve sunucu doğrulama kuralları korunur.

## Doğrulama

- 19/19 yerel Node kontrolü geçti. 500 satırın tüm kimlikleri, sınıflandırma, sayfa sınırı, düzeltme nedeni ve değerinin korunması, 1.000 aday araması sınandı.
- Tek yerel örnek: 500 satırın ilk sayfasını hesaplama 0,47 ms; düzenlenen satırı bulma ve tekrar sayfalama 1,19 ms; 1.000 adayda üç kelimeli arama 10,71 ms. Bunlar Node veri işlemi süreleridir, tarayıcı açılış süreleri değildir.
- [Tarayıcı senaryosu](../src/tests/exam-review-228.browser.test.ts) 500 PDF ve 500 Excel satırında 1.000 sentetik aday, tek seçici, filtre/sayfa dönüşü, tüm satırların doğrulamaya gönderilmesi ve onay kuyruğunu kapsar. Açılış ve eşleştirme süresini CI günlüğüne ölçer. Dosya ayrıştırma ve uzak API taklit edildiğinden sonuç gerçek ağ/dosya işleme süresi değildir.
- [Birim kontrolleri](../src/tests/exam-review-pagination-228.test.ts) eklendi. 227'deki TypeScript harita tipi düzeltildi; 226 ve 227'nin önceki 2123/2123 test sonucu korundu.
- [CI tarayıcı senaryosu](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53263609297) geçti. Tek koşuda PDF açılışı 295 ms, öğrenci eşleştirmesi 403 ms, Excel açılışı 158 ms, öğrenci eşleştirmesi 225 ms sürdü. Seçici kapalıyken 0, açıkken 25 aday görüntülendi. Bu koşuda 229 testleri kayıt öncesinde durdu. Gerçek kayıt veya veritabanı değişikliği yapılmadı.

Ana görev listesi ve geçmiş operasyon belgeleri bu değişikliğe dahil edilmedi.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
