# 189 · Kaynak filtreleri

30 Aralık 2026 · Yerel geliştirme

Öğretmen panelindeki **Kaynaklarım** ile **Öğrencilerim → öğrenci detayı → Kitaplar** ekranları aynı filtreleri kullanır. Tüm koşullar birlikte uygulanır. Sonuç sayısı gösterilen ve yüklenen kitap sayılarını belirtir. Mevcut 500 kitap sınırı aşılırsa uyarı görünür. Filtreler yalnızca yüklenen kitaplarda çalışır.

| Alan | Davranış | Tekli test sonucu |
| --- | --- | --- |
| Kaynak | Kitap, yayınevi veya ders adında Türkçe büyük/küçük harf duyarsız arama | ışık → Işık Matematik ve Işık Fen |
| Yayınevi | Tam eşleşme, eksik yayınevi ayrı seçenek | İz Yayınları → iki kitap |
| Ders | Kitabın dersi | Matematik → iki kitap |
| Sınıf | Kitabın sınıf düzeyi | 8 → iki kitap |
| Sayfa ilerlemesi | Başlanmadı, devam ediyor, tamamlandı ve hesaplanamadı | Her durumda farklı bir kitap |

Kaynaklarım ekranında izinli öğrencilerin toplam sayfa ilerlemesi, kişisel listede seçili öğrencinin ilerlemesi kullanılır. Hesaplanamayan ilerleme sıfır değildir. Ödev ve test yüzdeleri bu filtreyi etkilemez.

## Yerel kontroller

- İki öğretmen ekranında da dört sentetik kitapla her seçim ayrı sınandı. Her temizlemede dört kart geri geldi.
- Beş koşul birlikte yalnızca Işık Matematik kitabını bıraktı. Sınıfı 7 olarak değiştirince boş sonuç mesajı geldi. 8 seçilince tek kitap geri döndü.
- Yenileme sırasında 503 yanıtı verildi. Hata ekranında eski kartlar yoktu. Tekrar dene beş seçimi korudu. Filtreleri temizle tüm sonuçları geri getirdi.
- Öğrenci portalındaki mevcut kitap arama testi genişletildi. Kitap 25 ve Fen seçiliyken 503 sonrası tekrar deneme seçimi korudu. Kademe değişiminde seçimler temizlendi. Bu portalın uygulama kodu değişmedi.
- SQL, veri yazma ve yetki akışları değişmedi. Gerçek kurum verisi kullanılmadı, yayın yapılmadı.
- 21 dosyada 176 test, Vite derlemesi ve TypeScript kontrolü geçti. Öğrenci tekrar deneme testi ayrıca çalıştırıldı. Derlenen CSS ile 320, 390, 768 ve 1440 pikselde iki öğretmen listesinde yatay taşma kontrol edildi. Odak çizgisiyle etiket arasındaki boşluk artırıldı ve derleme ile dört genişlik testi tekrarlandı.
