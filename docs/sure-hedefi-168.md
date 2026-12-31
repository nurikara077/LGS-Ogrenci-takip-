# 168 · Çalışma süresi

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Dönem ve hesap

StudentPerformancePanel ekranında bugün, pazartesiden bugüne, ay başından bugüne ve 1 Eylül’den bugüne karşılaştırma yapılır. Tarih aralıkları 167 görevindeki soru toplamlarıyla aynıdır.

- Hedef, dönem içinde atanmış ödevlerin pozitif targetMinutes değerlerinin toplamıdır. Her kimlik bir kez sayılır. Birkaç güne yayılan görev, verildiği gün hesaba girer.
- Gerçekleşen süre o dönemde kaydedilen çalışma dakikalarıdır. Öğrenci geçmişinde ödev bağlantısı bulunmadığı için serbest çalışmalar da dahildir. Bu gösterge süre hedefini karşılaştırır, ödevin teslim veya öğretmen onayı durumunu değiştirmez.
- Tamamlanma yüzdesi gerçekleşen dakika × 100 / hedef dakikanın tam kısmıdır. En fazla %100 gösterilir. Aşım ayrı belirtilir.
- Hedef yoksa veya sıfırsa yüzde ve çubuk gösterilmez. Gerçekleşen dakika görünür. Pozitif hedef ve sıfır çalışma varsa %0 görünür.
- 500 ödev veya 300 çalışma sınırı bir dönemi kesebiliyorsa o dönem için yüzde hesaplanmaz. İlk günün bir kısmının gelmiş olması da eksik veri sayılır.

## Yerel doğrulama

| Hedef | Gerçekleşen | Beklenen |
|---|---|---|
| Yok | 30 dk | Hedef belirlenmedi, oran yok |
| 60 dk | 0 dk | %0 |
| 60 dk | 30 dk | %50 |
| 60 dk | 75 dk | %100 ve 15 dk aşım |
| 500 dk | 499 dk | %99 |
| Eksik ödev veya çalışma geçmişi | Herhangi | Oran yok |

13 dosyada 83 ilgili test, Vite ön yüz derlemesi ve TypeScript geçti. Tam regresyon paketi çalıştırılmadı. Chromium 156 ile 320, 390, 768 ve 1440 px genişliklerde iki kademe için hedefli ve hedefsiz 16 görünüm kontrol edildi. Çalışmalarım ve Sınavlar bağlantıları çalıştı. Yatay taşma, konsol veya sayfa hatası görülmedi.

Sentetik veriler kullanıldı. Canlı sistem veya kalıcı veritabanına bağlanılmadı. Sırada 169 var.
