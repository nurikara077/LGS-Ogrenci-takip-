# 134 · Kaynak ve öğrenci ilerlemesi

**Güncelleme** · [134-A](test-sayaclari-134-a.md) ile sayaç farkı staging’de kapatıldı. Aşağıda ilk inceleme korunuyor.

27 Aralık 2026 · [staging 2edff18](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2edff18d615fd5cae03695a6bcdad23443acb99c) · **Kısmen tamamlandı**. İki kademede bağımsız test sayacı farklı çıktı.

## Yerel doğrulama

16 dosyada 83 hedefli Vitest testi geçti. [Kaynak kapsamı](../tests/sql/teacher-school-access/resource-scope.sql) ve [öğrenci kitap araması](../tests/sql/teacher-school-access/student-book-search.sql) bellek içi PGlite üzerinde geçti. Portal test şemasında eksik etkinlik, silinme, arşiv ve zaman varsayılanları yalnızca yerelde tamamlandı. Öğretmen kitap ilerlemesi, sayfa renkleri ve öğrenci kitap araması geçişleri kullanıldı. Sabit test adresinde 2edff18 READY doğrulandı. Uzak hesapla oturum testi yapılmadı.

- 8. ve 9. sınıfta birer kitap, bir konu, bir yayımlı test, 12 soru ve ikişer öğrenci karşılaştırıldı. Yetkisiz kademe, gizli kaynak ve kaldırılan atama kontrolleri geçti.
- İlk öğrencide 1–3, 4–5 ve 19–22 aralıkları 9/50 (%18), diğerinde 0/50. Bireysel kapsam 3–20 olunca iki okuyucu da 5/18 (%27,8) verdi. Kitap toplamı 9 kaldı.
- Yerel SQL yanıtlarıyla Chromium’da öğretmenin Atamalar ve ilerleme ekranında 200 hücrenin durum etiketi doğrulandı. İki kademede de ilk öğrencide 1, 2 ve 19–22 sarı (onay bekliyor), 3 yeşil (onaylandı), 4 mavi (geç onaylı), 5 ve 7 kırmızı (gecikmiş veya reddedilmiş), kalanlar beyaz (planlı veya boş). İkinci öğrencide 50 sayfanın tamamı beyaz. Renk ödev durumunu, sayaç çalışma kaydı bulunan benzersiz sayfaları gösterir.

## Açık bulgu ve kabul ölçütü

Kaynak kapsamı senaryosunda sınıf ataması kaldırılmadan önce ilk öğrenciye ödevden bağımsız bir çalışma ve aynı yayımlı test için catalogue_attempts kaydı ekle. 9 doğru, 2 yanlış ve 1 boş kullan. [Öğrenci sorgusu](../supabase/migrations/20261224073221_student_book_search.sql) completed=true döndürdü. [Öğretmen sorgusu](../supabase/migrations/20261221103458_teacher_student_page_colors.sql) yalnızca student_test_progress üzerinden saydığı için ekranda 0/1 görüldü. İki kademede de tekrarlandı. Deneme geri alındı. Sentetik kurum, deneme ve çalışma satırı kalmadı.

Öğretmen kitap toplamında iki kaynağı aynı öğrenci, kademe, kurum ve kitap içinde yayımlı test kimliğiyle tekilleştir. Bağımsız çözümde 1/1, aynı test ödevle de tamamlanınca yine 1/1, diğer öğrencide 0/1 beklenir. Ödev onayını değiştirme. Bu raporda düzeltme veya uzak SQL uygulaması yapılmadı.

## Sayfa ve test çakışması

[118](odev-kapsam-118.md) ve [120](odev-sayilari-120.md) bulgularına göre aynı öğrenci ve kitapta sayfa aralığı tek yayımlı testle tam eşleşiyorsa her iki atama sırasında da uyarı ve açık teyit önerilir. Tekrar ödevi gerekebileceği için zorunlu engel önerilmedi. Kısmi veya belirsiz eşleşmeleri otomatik birleştirme. Geçmiş kayıtlar ve atama kuralları değişmedi.
