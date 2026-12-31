# 162 · Öğrenci ilerleme kartları

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Görünüm ve hesap

StudentProgress.tsx, StudentDashboard.css içindeki LGS ilerleme kartı, çubuk ve açıklama stillerini kullanır. Haftalık kartta pazartesi–pazar tarih aralığı, genel kartta bugüne kadar verilen görevler gösterilir. Her kart kendi döneminin özetini kullanır.

Yeşil bölüm öğretmen onaylı görevleri, kırmızı bölüm kalan görevleri gösterir. Teslim edilip onay bekleyenler, bekleyenler ve gecikenler ayrı ayrı gösterilir. Paket parçaları ayrı sayılır. İlerleme yüzdesi öğretmen onaylı görev sayısının dönemin toplamına oranıdır. Çubuklar kesin oranı, metin yuvarlanmış yüzdeyi gösterir.

Ödev varsa ve henüz öğretmen onayı yoksa ilerleme %0 görünür. Ödev olmayan dönemde çubuk ve yüzde yerine “Bu dönemde ödev yok.” yazılır. Özet alınamadığında StudentSchoolPortal.tsx ayrı bir hata mesajı gösterir.

## Doğrulama

- student-progress-082.test.tsx genişletildi. İki renkli çubuk, öğretmen onayı, boş hafta, boş genel dönem, tümü onay bekleyen ödevler ve yıl geçişi kontrol edildi. İlgili 9 dosyada 64 test geçti. Tam regresyon paketi çalıştırılmadı.
- TypeScript ve Vite ön yüz derlemesi geçti. Chromium 156 üzerinde ortaokul ve lise için 320, 390, 768 ve 1440 px genişliklerde ödevli ve ödevsiz toplam 16 görünüm sınandı.
- Ödevli örnekte haftalık 0/3 (%0), genel 1/5 (%20) doğrulandı. Ödevsiz örnekte iki dönem için de mesaj gösterildi ve çubuk oluşturulmadı. Tümünü gör çalıştı. Yatay taşma, konsol ve sayfa hatası görülmedi.
- Yalnız yerel sentetik veriler kullanıldı. Canlı sistem ve kalıcı veritabanına bağlanılmadı. Sırada 163 var.
