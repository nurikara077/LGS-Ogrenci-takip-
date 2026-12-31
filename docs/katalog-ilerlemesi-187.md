# 187 · Katalog ilerlemesi

30 Aralık 2026 · Yerel geliştirme

**Öğrencilerim → öğrenci detayı → Kitaplar** yolunda her kişisel kitap kartında sayfa ilerlemesi ile ödev grafiği arasındaki Katalog ilerlemesi alanını inceleyin. Konu başına çözülen testler bölümünde ünite ve konu adlarıyla birlikte ayrı sayılar görünür.

| Gösterge | Hesap |
| --- | --- |
| Ünite | Kapsamdaki bütün testleri çözülmüş üniteler / testi bulunan üniteler |
| Konu | Kapsamdaki bütün testleri çözülmüş konular / testi bulunan konular |
| Test | En az bir geçerli sonucu olan benzersiz testler / kapsamdaki yayımlanmış testler |

Yalnızca öğrencinin atanmış sayfa aralığına uyan yayımlanmış testler değerlendirilir. Sayfa bağı olmayan testler de katalogdaki gibi dahildir. Arşivlenmiş üniteler dışarıda kalır. Ünitesiz konular konu ve test sayılarında yer alır. Ünite yoksa oran üretilmez. Çözülme bilgisi başarı yüzdesi veya öğretmen onayı anlamına gelmez.

Katalog boşsa açıklama gösterilir. Eski yanıtta katalog alanı eksikse ilerlemenin alınamadığı belirtilir. İki durumda da sayfa sayacı, eski ödev grafiği ve matris kendi verileriyle çalışır.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230235900_teacher_catalogue_progress.sql) önce var olan öğretmen ve öğrenci yetki kontrollerinden geçen kartları alır. Kişisel yanıta konu bazında sayılar ekler. Genel liste değişmez. Güncel revizyona ait bağımsız sonuçlar ve geçerli çalışma kaydıyla ilişkili ödev sonuçları kitap ve test kimliğiyle birleştirilir. Aynı test tek kez sayılır. Ham öğrenci sonuçları taşınmaz. Tablo, kayıt ve eski sayfa görevleri değişmez.

Uzak ortama uygulanmadı. Gelecekte 183–186 işlevleri ve katalog tabloları doğrulanmalı. Geri dönüşte public.education_teacher_book_cards işlevini 184 dosyasındaki CREATE OR REPLACE tanımıyla education_private.teacher_book_homework çağrısına döndürün. Sonra gerekirse education_private.teacher_catalogue_progress(text,text,public.education_level,text) kaldırılabilir.

## Yerel kontroller

- Bellek içi PGlite, sentetik tablolar ve öğrenci verileriyle iki konuda 1/2 ve 1/1 bulundu. Aynı test iki kanaldan tek kez sayıldı. Başka öğrenci, eski bağımsız revizyon, geri çekilmiş sonuç, silinen çalışma, arşivli ünite, taslak ve kapsam dışı test kontrol edildi.
- Katalogdaki tüm testler taslak yapıldığında 5/20 sayfa ilerlemesi ve 5 ödev korundu. Genel listeye kişisel katalog bilgisi eklenmedi.
- Tarayıcı örneğinde 1/2 ünite, 2/3 konu, 6/7 test ile eski kitaptaki 2/8 sayfa, 5/3/2 ödev grafiği ve matris kontrol edildi.
- 21 dosyada seçili 172 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenen CSS ile 320, 390, 768 ve 1440 pikselde dört tarayıcı kontrolü geçti. Yatay taşma görülmedi. Gerçek kurum verileri kullanılmadı.
