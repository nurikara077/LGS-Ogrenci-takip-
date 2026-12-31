# 184 · Kaynak bazlı ödev grafikleri

30 Aralık 2026 · Yerel geliştirme

Öğretmen panelinde **Öğrencilerim → öğrenci detayı → Kitaplar** yolunu izleyin. Her kitapta sayfa ilerlemesinin altında üç yatay çubuk vardır. Sayılar renklerden bağımsız okunabilir. Her çubuğun ölçeği o kitabın atanan ödev sayısıdır.

| Gösterge | Kapsam |
| --- | --- |
| Atanan | Öğretmenin seçili öğrenciye o kitap üzerinden atadığı tüm görünür ödevler. Tarih filtresi yoktur. |
| Tamamlanan | Öğretmen onaylı, teslim edilen ve geç tamamlanan ödevler. Ret, eski tamamlanma işaretinden önce değerlendirilir. |
| Yapılmayan | Atanan eksi tamamlanan. Reddedilen, devam eden, henüz vadesi gelmemiş açık ve geciken ödevleri içerir. |

Ödev yoksa grafik yerine açıklama görünür. Ödev sayıları gelmezse kart sıfır göstermez. Tamamlanan sayısı atanandan büyükse veya sayılar negatif ya da kesirliyse yanıt reddedilir. Sayfa ilerlemesi ve ödev sayısı bağımsızdır.

## Veri ve yetki

[SQL dosyası](../supabase/migrations/20261230233000_teacher_book_homework.sql) 183 numaralı kart sorgusunu kullanır. Öğrencinin ve öğretmenin kurum, kademe, kaynak ve görev yetkileri korunur. Kitap adı yerine kaynak kimliğiyle eşleştirme yapılır. Aynı görev kimliği bir kez sayılır. Kişisel kartlara yalnızca sayılar eklenir. Genel listeye ve öğrenci portalına ödev verisi eklenmez. Mevcut 500 kitap sınırı geçerlidir.

Uzak ortama uygulanmadı. İleride önce 183 işlevleri ve portal_visible_homework doğrulanmalı. Geri dönüş için public.education_teacher_book_cards işlevini CREATE OR REPLACE ile 183 sürümündeki education_private.teacher_book_cards çağrısına döndürün. Ardından education_private.teacher_book_homework(text,text,public.education_level,text) kaldırılabilir. Tablo ve kayıt değişikliği yoktur.

## Yerel doğrulama

- Bellek içi PGlite, sentetik veriler, mevcut görev görünürlüğü ve 183 kart sorgusu ile 5 atanan, 3 tamamlanan ve 2 yapılmayan ödev doğrulandı. Başka öğretmen, farklı ders, silinmiş ve kaynaksız görevler sayılmadı. Yetki dışı öğrenci reddedildi. Genel listede ödev alanı yoktu. Öğretmenin görevleri kaldırıldığında sayılar sıfırlandı.
- Tarayıcı testi 5/3/2 etiketlerini, %100/%60/%40 genişliklerini, ödev atanmamış ikinci kitabı ve tutarsız yanıt sonrası eski grafiğin kaldırılmasını denetler.
- 21 dosyada 166 seçili test geçti. Vite derlemesi ve TypeScript kontrolü başarılı. Derlenmiş CSS ile 320, 390, 768 ve 1440 piksel genişlikte dört tarayıcı kontrolü geçti. Canlı veya gerçek kurum verileri kullanılmadı.
