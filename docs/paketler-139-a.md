# 139-A · Sekiz ekranın ihtiyaç anında yüklenmesi

27 Aralık 2026 · [Staging f18f5b3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f18f5b3b2a3f6dcd47c1c008d7bc065d95e161f7) sabit test adresinde READY. [139 denemesi](paketler-139.md) uygulandı. [App.tsx](../src/App.tsx) içinde StudentList, TaskModal, StudentTodayTasksView, StudentTasksView, StudentWeeklyProgram, StudentResourcesView, HighSchoolHomeworkView ve ExamResultsPanel React.lazy kullanıyor. Mevcut PanelBoundary yükleme ve hata ekranları korundu.

## Boyutlar

Supabase sağlayıcılı Vite derlemesi ile Vercel staging günlüğünde giriş ve App dosyaları eşleşti. Açılış hesabı iki JavaScript ve iki CSS dosyasını içerir. HTML, görseller ve API yanıtları hariçtir.

| Ölçüm | Önce | Sonra | Azalma |
| --- | ---: | ---: | ---: |
| App JS | 659.086 B | 485.372 B | %26,4 |
| Açılış JS ve CSS | 987.960 B | 814.246 B | %17,6 |
| Dosya başına gzip toplamı | 260.343 B | 216.621 B | %16,8 |

İlk modül ziyaretinde ek istek olabilir. App 500 kB altında. Açılışta gerekmeyen 940,03 kB ExcelJS nedeniyle Vite uyarısı sürüyor. Eşik değiştirilmedi.

## Açılış karşılaştırması

[138](performans-138.md) ile aynı betik, yerel derleme, Chromium 158, 1280 × 800, yeni bağlam, dış ağ kapalı, sentetik API yanıtı başına 50 ms. Yönetici, öğretmen ve öğrenci sırasıyla altı tur. İlk tur ısınma, diğer beş turun medyanı. İlk görünüm ilgili menü metninin DOM'a eklenmesi, son yanıt son API başlıklarının gelmesidir.

| Panel | İlk görünüm ms · 138 → 139-A | Yeni aralık ms | Son yanıt ms · 138 → 139-A |
| --- | --- | --- | --- |
| Yönetici | 241 → 181 | 169–376 | 317 → 259 |
| Öğretmen | 301 → 263 | 252–396 | 371 → 335 |
| Öğrenci | 357 → 348 | 329–440 | 431 → 421 |

18 açılışta 72 API isteği, açılış başına dört ve aynı kapsamda sıfır tekrar. Aralıklar önceki ölçümlerle örtüşüyor. Özellikle öğrencide 9 ms fark tek başına kalıcı hızlanma kanıtı değildir. Gerçek ağ süresi ölçülmedi.

## Kabul

- 16 dosyada 129 hedefli test, TypeScript, Vite ve sunucu derlemesi geçti.
- Yerel Chromium ve sentetik API ile ortaokul ve lisede üç panel, 375 × 812, 768 × 1024 ve 1440 × 900 ekranlarda sınandı. 18 senaryoda 36 ana ve alt görünüm açıldı. Yönetici öğrenci yönetimine, öğretmen öğrenci listesine, öğrenci bekleyen ödevlere ulaştı.
- Sekiz modülün derlenmiş bileşenleri tarayıcıda yüklendi. Öğrenci listesi isteği geciktirildi ve kesildi. Yükleme mesajı, hata görünümü ve yeniden yükleyince başarılı açılış doğrulandı. Sekiz ekranın tüm iş akışları ve uzak kullanıcı oturumu sınanmadı.
- Veritabanına ve canlıya erişilmedi. 139-A, 139'un alt görevidir. 140 ayrıca tamamlandı. Sırada 141 var.
