# 164 · Kaynaklarım

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Hesap ve kapsam

StudentSchoolPortal.tsx içinde kart ve kaynak listesi başlığı useStudentBookSummary.ts ile aynı özeti gösterir. Arama, ders ve sayfa seçimi yalnızca sonuç listesini etkiler. Kart listeyi en üstten açar.

- Atanmış kitap sayısı öğrencinin seçili kademesindeki tüm kitapları kapsar.
- Sayfa aralığının iki ucu dahildir. Örneğin 3–20 arası 18 sayfadır. Tamamlanan sayfalar tüm kitapların toplam sayfa sayısına bölünür. Yüzde tam sayıya yuvarlanır. Tüm sayfalar bitmeden %100 gösterilmez.
- Kitabın tüm sayfaları bittiğinde Tamamlandı etiketi görünür. Test sonuçları ayrı tutulur.
- 300 kitaba kadar panel verisi yeterlidir. Daha büyük listelerde mevcut 24 kitaplık arama sayfaları kullanılır. Ortak satırların kimlikleri ve toplam kontrol edilir. Çakışma veya hata halinde kısmi ilerleme gösterilmez. Başka bir oturumda yapılan değişiklikler için panel yenilenmelidir.

## Yerel doğrulama

- 11 dosyada 71 ilgili test, TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- scope-transitions-133.browser.test.ts içinde 3 kitapta 1 tamamlanan, 15/50 sayfa ve %30 ilerleme doğrulandı. Arama 1 sonuç döndürdüğünde genel özet korundu. Boş kaynak ve 301. kitabın tek tamamlanan olduğu 13 sayfalık liste sınandı.
- Chromium 156 denemelerinde iki yerel taklit yanıt aynı kitap ve sayfa aralığıyla hazırlandı. Ortaokul ve lise için 320, 390, 768 ve 1440 px genişlikte boş ve dolu toplam 16 görünüm doğrulandı. 5/18 sayfa kartta %28 olarak göründü ve liste çubuğuyla eşleşti. Yatay taşma, konsol veya sayfa hatası görülmedi.
- Canlı sistem, gerçek öğrenci oturumu ve kalıcı veritabanı kullanılmadı. Sırada 165 var.
