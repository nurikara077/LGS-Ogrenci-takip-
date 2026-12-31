# 186 · Sayfa durumları

30 Aralık 2026 · Yerel geliştirme

**Öğrencilerim → öğrenci detayı → Kitaplar → Sayfa matrisi** altında, kitap genelindeki benzersiz sayfa sayıları ve görünür bölümün hücreleri aynı aralıklardan hesaplanır. Her hücrenin erişilebilir adı ve açıklamasında sayfa numarası ile durum yer alır. Renklerin yanında simge ve metin açıklaması bulunur.

| Durum | Renk ve simge | Kapsam |
| --- | --- | --- |
| Atanmış | Mavi • | Açık ve süresi geçmemiş ödev |
| Tamamlanmış | Yeşil ✓ | Onay, teslim veya geç tamamlama |
| Yapılmamış | Kırmızı ! | Ret ya da İstanbul tarihine göre süresi geçmiş açık ödev |
| Atanmamış | Gri – | Öğretmenin bu öğrenciye verdiği görünür bir sayfa ödevi yok. Kişisel aralık dışı sayfalar da bu gruptadır. |

Bir sayfa birden fazla görevdeyse mevcut sayfa takibindeki öncelik uygulanır. Önce onay, ardından ret, teslim, gecikme ve açık görev gelir. Sayfa ödevleri kişisel aralıkla sınırlandırılır. Aynı öncelikteki aralıklar birleştirilir ve daha yüksek öncelikte sayılan sayfalar diğerlerinden çıkarılır. Dört grup toplamı kitabın iki sınır dahil uzunluğudur. Sayfa aralığı olmayan görevler ödev grafiğinde kalır. Çalışma ilerlemesi ve Kaynaklarım ekranındaki ayrıntılı onay renkleri korunur.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230235500_teacher_page_states.sql) 184 özel işlevini aynı imza ve izinlerle günceller. Kişisel kartlar için pageStates alanı eklenir. Genel listeye öğrenci bilgisi eklenmez. API sıralanmamış, çakışan, atama dışı ve tanımsız durumlu aralıkları reddeder. Boş dizi görünür sayfa görevi olmadığını belirtir. Alan eksikse sayılar üretilmez ve eski numara görünümü açıklamayla korunur.

Uzak ortama işlem yapılmadı. Geri dönüşte 185 arayüzüne dönülebilir. Gerekirse 184 dosyasındaki education_private.teacher_book_homework işlev gövdesini CREATE OR REPLACE ile geri yükleyin. 185 kitap sınırları ve tablolar değişmez.

## Yerel doğrulama

- Bellek içi PGlite ile 7–95 kitabının 11–30 kişisel aralığında çakışan görevler denendi. 11–14 ve 18–21 tamamlanmış, 15–17 yapılmamış, 22–30 atanmış çıktı. 8 + 3 + 9 + 69 = 89 sayfa. Açık görevin vadesi geçmişe alındığında son aralık yapılmamış oldu. Yetkisiz öğrenci, başka öğretmen, silinmiş görevler ve boş durum denetlendi.
- İki yeni test aralık doğrulamasını, 100 sayfalık bölüm geçişini, tüm kitap sayılarını ve erişilebilir hücre adlarını kontrol etti.
- 21 dosyada 168 mevcut test ve ayrı çalıştırılan iki yeni test geçti. Vite derlemesi ve TypeScript kontrolü başarılı. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde dört tarayıcı kontrolü geçti. Dört basamaklı sayılar en az 14 piksel, hücreler en az 44 piksel yüksekliğindeydi. Yatay taşma görülmedi. Tüm veriler sentetiktir.
