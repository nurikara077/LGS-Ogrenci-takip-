# 128 · Gelişim grafikleri ve geçerli sınav karşılaştırması

27 Aralık 2026 · [Staging cfd6409](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/cfd6409d607a0a409a9135db20678205884ca6a2) · Testte tamamlandı

## LGS karnesi

Yerel Chrome’da 1280 ve 390 piksel genişlikte sekiz filtre durumu sınandı. 31 Ağustos ve 1 Eylül kayıtları farklı eğitim yıllarına ayrıldı. 18 Aralık'ta matematikte 21 doğru bulunan geçersiz sınav ve 19 Aralık'ta yalnız sayısal oturumu bulunan sınav, 20 Aralık'taki son geçerli sınavın toplam net farkını etkilemedi.

| Filtre | Grafikte eskiden yeniye toplam net | Son karne farkı |
| --- | --- | --- |
| Tümü | 36, 30, 42, 48 | +6 |
| Seri araması | 36, 30, 48 | +18 |
| Seri ve 2026–2027 | 30, 48 | +18 |
| Yalnız 2026–2027 | 30, 42, 48 | +6 |
| Yalnız son sınav | 48 | — |
| Yalnız eksik sonuç | Nokta yok | — |
| Eşleşmeyen arama | Nokta yok | Karne yok |
| Filtreler temizlendi | 36, 30, 42, 48 | +6 |

Birleşik filtrede sayısal grafik 10, 6, 16 ve sözel grafik 20, 16, 32 gösterdi. Toplamı bulunmayan sonuçların geçerli oturumları kendi grafiklerinde korundu.

## Okul panelleri

- Öğretmen ve öğrenci bireysel ekranlarında TYT, AYT, YDT ve tekrar AYT seçildi. Aynı gün 8 ve 12 netin ortalaması 10 oldu. Günlük grafik değerleri 4, 10, 15 olarak eşleşti. İlk güne göre değişim +11, önceki geçerli güne göre ders farkı +5 oldu.
- AYT matematik ve fen ayrı gruplarda kaldı. Tek günlük 30 netlik fen kaydı için fark sütunu gösterilmedi.
- LGS, TYT, AYT ve YDT için yönetici raporunda Tümü → A → B → Tümü, öğretmende yetkili kapsam sınandı. 20 görünümde grafik nokta sayıları ve veri tabloları doğrulandı. Kurumda 10, 13, 12, A şubesinde ve öğretmende 10, 13, 16, B şubesinde tek değer 8 görüldü.
- SQL tarih aralığı 2 Aralık 2026 ile sınırlandığında kurum, A ve öğretmen için yalnız 13 kaldı. B şubesinde kayıt ve karşılaştırma grubu sayısı sıfırdı.

## Doğrulama sınırları

17 dosyada 120 hedefli test geçti. Test şeması salt okunur alındı. Bellekteki boş kopyada sınav kapsamı ve analiz SQL testleri, iki tarih aralığında toplam 32 kapsam kontrolü geçti. Sentetik işlemler geri alındı. Tarayıcı kontrolleri yerel Chrome’da sentetik yanıtlarla yapıldı. Sabit test adresinde cfd6409 READY doğrulandı. Uzak hesapla oturum, tam test paketi, derleme ve canlı kontrolü yapılmadı. Yalnız belgeler değişti.
