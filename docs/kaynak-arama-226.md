# 226 · Kaynak aramayı kolaylaştır

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

## Başlangıç bulgusu

Ödev atama, ödev paketi ve geçmiş çalışmayı onaylama ekranları aynı kitap seçiciyi kullanıyordu. Kitap adı ve yayınevi görünüyordu, ancak çok sayıda izinli kitap içinde arama alanı yoktu. [189 kaynak listesi filtreleri](kaynak-filtreleri-189.md) farklı bir ekrandır ve değiştirilmedi.

## Değişiklik

[Ortak arama](../src/utils/assignmentBookSearch.ts) kitap adı ve mevcut yayınevi alanında çalışır. Türkçe I/ı/İ/i ve diğer Türkçe karakterlerin klavye varyantları arama için eşleştirilir. Birden fazla kelime farklı alanlarda eşleşebilir. Kayıt kimliği ve ilk sıra korunur; benzer kitaplar birleştirilmez. Ayrı bir yazar alanı mevcut sözleşmede sunulmadığı için yazar araması vaat edilmez.

[Kitap seçici](../src/components/teacher/AssignmentBookSelect.tsx) yalnız kendisine verilen yetkili kitapları filtreler. Aramayı temizleme sınıf, ders, alıcı ve seçili kitap değerini değiştirmez; eşleşmeyen seçili kitap ayrıca işaretlenir. Sınıf veya ders değişince önceki arama ve seçim taşınmaz. Arama yazmak veya Enter tuşu ödev oluşturmaz. Yeni kaynak sorgusu, yetki gevşetme ve veri modeli değişikliği yoktur.

## Doğrulama

- 26/26 hedefli Node doğrulaması geçti: Türkçe yazım varyantları, yayınevi, birleşik arama, benzer adlar, boş sonuçlar, temizleme ve yetkili alt liste.
- [Birim testi](../src/tests/assignment-book-search.test.ts) ve [tarayıcı senaryosu](../src/tests/scope-transitions-133.browser.test.ts) eklendi. Tarayıcı senaryosu tekil atama ve paket seçiciyi, sınıf/ders değişimini, seçimin korunmasını ve aramanın yeni istek oluşturmamasını sentetik kayıtlarla sınar.
- İlk staging dağıtımı READY oldu. İlk CI çalışmasında 2115/2116 test geçti. Yeni tarayıcı senaryosundaki sınıf seçimi için tam etiket eşleşmesi zaman aşımına uğradı; mevcut başarılı senaryolardaki seçici ve sabit hedef kimliği kullanılarak düzeltildi. 227 ile birlikte çalıştırılan CI'da 226 tarayıcı senaryosu ve 2123/2123 test geçti; 227'ye ait TypeScript düzeltmesi sonraki commit'e dahil edildi.

Ana görev listesi ve geçmiş operasyon belgeleri bu değişikliğe dahil edilmedi.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
