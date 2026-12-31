# 158 · Öğrenci ana sayfası

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerine çalışma ağacı değişikliği

## Uyarlama

155 görevindeki LGS O01 referansları ve mevcut StudentDashboard.css kullanıldı. StudentSchoolPortal içinde geri sayım geniş ekranda selamlamanın yanında, telefonda altında. Başlık 26–34 px, ödev kartı 20 px köşe yarıçapı ve lacivert geçişli yüzey kullanıyor. Haftalık program, kaynak ve çalışma kartları 640 px altında tek, 640–1023 px arasında iki, daha geniş ekranlarda üç sütun.

StudentProgress içinde haftalık ve genel ilerleme ayrı tutuldu. Onay, bekleyen ve geciken sayıları ile erişilebilir ilerleme değerleri aynı verilerden geliyor. Yaklaşan ödevler, yenileme, bildirimler, kademe seçimi ve üst menü korundu. Bugünkü, tamamlanan ve geciken görevler için ayrı sayaçlar 159–161, ilerleme kapsamı 162, menü özetleri 163–165 görevlerinde.

## Yerel doğrulama

- İlk uygulama turunda Vitest 201 dosyada 1.945/1.945 geçti. Son renk ve hizalama düzenlemesinden sonra ilgili 5/5 test, TypeScript ve Vite ön yüz derlemesi geçti. ExcelJS boyut uyarısı sürüyor.
- Chromium 156, yerel derleme ve sentetik yanıtlarla ortaokul ve lise için 320, 360, 390, 430, 768, 1024, 1366, 1440 ve 1920 px denendi. 18 açılışta konsol veya sayfa hatası, sayfa ve kart düzeyinde yatay taşma görülmedi.
- 390 ve 1440 px üzerinde iki kademede ödevler, haftalık plan, kaynaklar, çalışmalar, ana sayfaya dönüş, yenileme ve bildirim açma/kapatma denendi. Çift profil denemesinde ilk taklit yanıt kademe değişimini yansıtmadı. Yanıt seçime bağlandığında ortaokul/LGS, lise/YKS ve profil seçimine dönüş geçti.
- Gerçek cihaz, canlı oturum, uzak veritabanı veya yayın kullanılmadı. 157 kapsamındaki tüm uçtan uca paket yeniden çalıştırılmadı. Sırada 159 var.
