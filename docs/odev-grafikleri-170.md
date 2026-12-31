# 170 · Ödev grafikleri ve liste eşleşmesi

30 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

StudentSchoolPortal.tsx içinde filtre satırları ve grafik değerleri aynı öğrenci verisinden birlikte hazırlanır. StudentPerformancePanel.tsx içindeki Ödev durumu bölümünde her çubuk ilgili filtreyi açar. Kayıt yoksa grafik yerine boş durum mesajı gösterilir.

## Sayım kuralları

| Grafik | Sayılan satırlar | Payda |
|---|---|---|
| Tamamlanan | Tamamlanmış işaretli tekil ödev ve paketler | Tümü filtresindeki satırlar |
| Bekleyen | Henüz tamamlanmamış tekil ödev ve paketler | Tümü filtresindeki satırlar |
| Öğretmen onaylı | Bugüne kadar verilmiş, VERIFIED durumundaki görevler | Bugüne kadar verilen ve listelenebilen görevler |

İlk iki grafikte paket parçaları tekil ödev olarak tekrar sayılmaz. Öğretmen onayında her parça ayrı değerlendirilir. Onay bekleyen teslimler Tamamlanan listesinde bulunabilir. Üç çubuk toplanmaz. Tarih ve gruplama kapsamı farklı olduğu için paydalar farklı olabilir.

Son 500 görev ve 200 paket sınırlarında grafik yalnızca gösterilebilen ayrıntıları sayar. Genel onay toplamı daha yüksekse filtreli listedeki kapsam bilgisi korunur.

## Yerel doğrulama

- scope-transitions-133.browser.test.ts içinde iki parçalı kısmen tamamlanmış paket ve gelecek tarihli görev dahil 5 liste satırında 2 tamamlanan, 3 bekleyen ve 2 öğretmen onaylı satır doğrulandı. 501 kayıt örneğinde 1 görünür onaylı satır doğrulandı.
- İlk koşuda düğmenin erişilebilir adı eşleşmedi. Filtre adı, sayılar ve listeye erişim açıkça etiketlendi. Son koşuda 14 dosyada 87 ilgili test geçti. TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 ile iki kademede 320, 390, 768 ve 1440 px genişlikte 8 dolu ve 8 boş görünüm kontrol edildi. Dolu örnekte 3 tamamlanan, 2 bekleyen ve 1 öğretmen onaylı satır görüldü. 24 bağlantıda sayı ve liste eşleşti. Boş örnekte grafik gösterilmedi. Yatay taşma, konsol veya sayfa hatası görülmedi.
- Sentetik oturumlar kullanıldı. Canlı sisteme veya kalıcı veritabanına bağlanılmadı. Sırada 171 var.
