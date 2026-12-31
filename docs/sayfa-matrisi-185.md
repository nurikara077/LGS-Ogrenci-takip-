# 185 · Sayfa matrisi

30 Aralık 2026 · Yerel geliştirme

**Öğrencilerim → öğrenci detayı → Kitaplar → Sayfa matrisi** yoluyla kitabın sayfalarını açın. **Kaynaklarım → İncele → Atamalar ve ilerleme** altındaki renkli sayfa takibi de aynı sınır hesabını kullanır. Öğrenci detayındaki numara matrisi atama kapsamını gösterir. Tek tek ödevlerin renk ve durum açıklamaları 186 kapsamındadır.

- İlk ve son sayfa dahildir. Numara 1’e sıfırlanmaz. Matris 100 sayfalık bölümlerle ilerler. Son bölüm kalan sayfa kadar hücre içerir.
- Atama dışında kalan hücreler gri gösterilir. Sayfa ilerlemesi yalnızca atanan aralığı esas alır. Kişisel ödev grafiği korunur.
- Kitap sınırları eksik veya ters ise geçerli atama aralığı açıklamayla gösterilir. İki aralık da geçersizse hücre üretilmez.
- Mobilde sütun sayısı alan genişliğine ve basamak sayısına göre değişir. Durum simgeleri numaranın altında yer alır. Önceki ve Sonraki düğmeleri dar alanda alt satıra geçebilir.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230234500_teacher_book_bounds.sql) 183 özel işlevini aynı imza ve izinlerle günceller. bookStartPage ve bookEndPage kitap sınırlarını, kişisel karttaki startPage ve endPage atama sınırlarını taşır. 184 ödev sayıları ve genel liste korunur. Yeni istek veya tablo gerekmez.

Geri dönüş için önce 184 arayüzüne dönün. Gerekirse 183 dosyasındaki yalnızca education_private.teacher_book_cards tanımını CREATE OR REPLACE ile geri yükleyin. 184 genel işlevini değiştirmeyin. Uzak ortama işlem yapılmadı.

## Yerel doğrulama

- Bellek içi PGlite ile kitap 7–95, öğrenci 11–30, kişisel ilerleme 5/20, toplam 10/40 ve ödev sayıları 5 atanan, 3 tamamlanan olarak doğrulandı. Yetki dışı öğrenci reddedildi.
- Birim testleri tek sayfa, 100 ve 101 sayfa, eski konum, eksik ve ters aralıkları kapsar. Tarayıcıda 993–1092 ve 1093–1104 bölümleri, 1095–1102 ataması, dört kapsam dışı hücre ve geri geçiş sınandı.
- 21 dosyada 168 seçili test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile öğrenci detayında 320, 390, 768 ve 1440 pikselde dört kontrol geçti. Son bölümde numaralar en az 14 piksel, hücreler en az 44 piksel yüksekliğindeydi. Hücrelerde ve belgede yatay taşma olmadı. Tüm veriler sentetiktir.
