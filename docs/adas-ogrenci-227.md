# 227 · Adaş öğrenci eşleştirmesi

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

## Başlangıç bulgusu

Excel önizlemesi, PDF önizlemesi ve onay kuyruğunda adaylar yalnız öğrenci adıyla gösteriliyordu. Mevcut otomatik eşleştirme, okul numarası verilmişse tek numara ile adın birlikte doğrulanmasını; numara yoksa tek ad eşleşmesini şart koşuyordu. Belirsiz eşleşme için otomatik öğrenci kaydı yerine inceleme akışı korunur.

## Düzenleme

[Ortak aday seçeneği](../src/utils/examStudentOptions.ts) doğrulanmış sınıf seviyesi ve şube adını kullanır. Aynı sınıf/şubedeki adaşlarda, gerektiğinde en çok iki son karakter ve en az bir karakter gizlenerek okul numarası maskelenir. Tek karakterli numara gösterilmez. Aynı maske veya eksik bilgiler nedeniyle ayırt edilemeyen aday elle seçilemez; yeni bilgi uydurulmaz.

[Üç seçim alanı](../src/components/admin/AdminExamResultsView.tsx) aynı etiketi, öğrenci kimliğini ve geçerli seçim kontrolünü kullanır. Önceden yöneticiye izinli sınıf ve öğrenci verisi esas alınır. Kademe aday uç noktası kurum, kademe ve aktif sınıf kapsamını yeniden uygular; yalnız hazırlanmış etiket gönderir, tam okul numarasını göndermez. Öğrenci listesi 500 satırlık sayfalarla ve kullanıcı/sınıf bilgisi 200 kimliklik gruplarla okunur. Böylece ikinci sayfaya düşen adaşın gözden kaçması önlenir. Yetki ve otomatik eşleşme kuralı değiştirilmedi.

## Doğrulama

- 26/26 yerel hedefli Node kontrolü geçti: ayrı şube, aynı şube, Türkçe ad varyantları, maskelenmiş numara, maske çakışması, eksik bağlam, geçersiz seçim ve aday sözleşmesi.
- [Seçim bileşeni testi](../src/tests/exam-student-options-227.test.tsx) ve [sunucu testleri](../api/_lib/examResultsRepository.test.ts) eklendi. Sunucu testleri 501 kayıt, yetkisiz sınıf, diğer kurum/kademe, eksik bilgi, maskeli çıktı ve çift okul numaralı adaşın öğrenci sonucu yerine incelemeye kalmasını sentetik kayıtla sınar.
- CI ve staging dağıtım doğrulaması bekleniyor. Gerçek öğrenci kaydı kullanılmadı.

Ana görev listesi ve geçmiş operasyon belgeleri bu değişikliğe dahil edilmedi.
