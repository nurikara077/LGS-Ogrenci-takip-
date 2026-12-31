# 188 · Test sonuçları

30 Aralık 2026 · Yerel geliştirme

**Öğrencilerim → öğrenci detayı → Kitaplar → Katalog ilerlemesi → Test sonuçları** bölümünde konu ve test numarası altında doğru, yanlış, boş ve çözülen soru sayıları bulunur.

- Çözülen = doğru + yanlış. Üç sayının her biri negatif olmayan tam sayı olmalıdır. Doğru + yanlış + boş, testin soru sayısına eşit olmalıdır. Mevcut sonuç girişindeki gibi en az bir soru çözülmüş olmalıdır.
- Ödev teslimi ile öğretmen kararı ayrı gösterilir. Onay, bekleme veya ret testin bağlı olduğu ödeve aittir. Ret, daha önce teslim edilen geçerli soru sayılarını silmez. Katalog sayacı çözümü ölçer.
- Bağımsız kayıtlara öğretmen onayı uygulanmaz. Geçerli sonuç yoksa sıfır doğru veya tümü boş gibi yanıltıcı değerler üretilmez.
- Aynı görev testinde önce en yüksek revizyon seçilir. Geri çekilmiş son sürüm eski teslimi tekrar etkinleştirmez. Aynı kitap ve test için öğretmenin görebildiği geçerli ödev sonucu bağımsız sonuca tercih edilir. Birden fazla ödevde çalışma tarihi, revizyon ve kayıt kimliği sırasıyla seçim yapılır. Testin konu toplamındaki katkısı en fazla birdir.
- Öğrenci, kurum, kademe, kaynak ve görev görünürlüğü denetlenir. Bağımsız sonuç güncel test sürümüne ait olmalıdır. Silinmiş çalışma ve pasif görev testi kullanılmaz. Katalog özeti ile ayrıntılar aynı kayıtlardan gelir. Arayüz eski özet yanıtını da destekler.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230235930_teacher_test_results.sql) 187 özel işlevini mevcut imza ve izinlerle günceller. Tablo, teslim yazma işlemi ve sayfa ödevleri değişmez. Geri dönüşte 187 özel işlev tanımını CREATE OR REPLACE ile geri yükleyin. Uzak ortama işlem yapılmadı. Gerçek katalog boyutunda yanıt süresi ölçülmedi.

## Yerel doğrulama

- Sentetik PGlite testinde aynı test için bağımsız sonuç ve iki teslim bir kez sayıldı. Son sürüm 6 doğru, 3 yanlış, 1 boş ve 9 çözülen soru verdi. Onay, ret ve bekleme denendi. Geri çekmede bağımsız sonuç kaldı. Bu sonucun toplamı bozulunca geçerli teslim kalmadı.
- Yetki dışı öğrenci, silinen çalışma, eski katalog sürümü, taslak test ve katalog boşaldığında eski sayfa ödevleri denetlendi. API ayrıştırıcısı yinelenmiş test kimliğini, tutarsız sayıları ve bilinmeyen onay durumlarını reddetti.
- 21 dosyada seçili 174 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde dört tarayıcı kontrolü geçti. Yatay taşma görülmedi. Gerçek kurum verileri kullanılmadı.
