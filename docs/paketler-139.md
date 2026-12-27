# 139 · Paket boyutları ve derleme uyarıları

27 Aralık 2026 · [5c22047](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/5c2204787ae29fc525e2343de01247d313ed32f8) staging Vercel günlükleri ve yerel Supabase sağlayıcılı npm run build incelendi. Sabit test adresindeki [7909bad](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/7909bad576c5cfdc21f59e5d39b9519a3d46db92) READY. Aradaki fark yalnızca 133 belgeleri. Uygulama, ayarlar, veritabanı ve canlı değişmedi.

## Ölçüm

Vite 6.4.5 ve sunucu derlemesi başarılı. Chromium 1280 × 800, yeni bağlam, yerel derleme ve 50 ms sentetik API gecikmesiyle yönetici, öğretmen ve öğrenci açıldı. Üçü de aynı dört JS/CSS dosyasını istedi. Boyutlar ondalık kB, gzip değerleri tahmini. HTML, API ve 51,25 kB WebP logo hariç.

| Dosya | Küçültülmüş kB | Gzip kB | Yükleme |
| --- | ---: | ---: | --- |
| Giriş JS | 226,42 | 70,66 | Açılış |
| App JS | 659,09 | 171,11 | Açılış |
| İki CSS | 102,45 | 18,58 | Açılış |
| Toplam | 987,96 | 260,34 | Açılış |
| ExcelJS | 940,03 | 271,24 | Excel işlemleri |
| PDF.js | 365,12 | 107,61 | PDF işlemleri |
| PDF worker | 1.375,84 | — | PDF işleme |
| Grafik paketi | 349,16 | 103,62 | İlgili grafikler |
| Türkçe OCR motoru, dil ve worker | 6.206,63 | — | Tarama |

[025](performans-025.md) yerel açılış toplamı 1.871.496 bayt, [046](performans-046.md) 976.634 bayt, bugün 987.960 bayt. 046'ya göre 11.326 bayt (%1,16) artış, 025'e göre %47,2 azalma. 046 gzip tahmini 256.276 bayttı. İkincil paketler üç açılışta da istenmedi. Worker ve OCR varlıkları Vite JS paket uyarısından ayrı izlenmeli.

## Öncelikler ve etkileri

1. **Ortak App paketini küçült.** Vite 500 kB uyarısı App ve ExcelJS için geçerli. [App.tsx](../src/App.tsx) içinde TaskModal, StudentList, StudentTodayTasksView, StudentTasksView, StudentWeeklyProgram, StudentResourcesView, HighSchoolHomeworkView ve ExamResultsPanel bileşenleri yalnızca yerel deneme derlemesinde React.lazy ile ayrıldı. App 659,09 → 485,42 kB. Açılış JS/CSS 987.960 → 814.290 bayt (%17,6), gzip 260.343 → 216.635 bayt (%16,8). Üç rolün menüleri açıldı, her biri dört API çağrısı yaptı. İlk modül ziyaretinde ek istek oluşur. Uygulamadan önce yükleniyor görünümü, ağ hatası, tekrar deneme ve sekiz ekranın işlevleri sınanmalı. Bu ölçüm hız artışı garantisi vermez.
2. **Kurulum uyarılarını incele.** Vercel npm günlüklerinde esbuild 0.25.12, esbuild 0.28.2 ve tesseract.js 6.0.1 kurulum betikleri allowScripts kapsamında değil. Betik gereksinimlerini ayrı doğrula, toplu izin verme. Vercel cache-dir ve yerel http-proxy tanınmayan npm ortam seçenekleri. Kaynağını belirleyip temiz kurulum ve derleme provası yap. Beklenen yarar sonraki npm sürümlerinde kurulum tutarlılığıdır. Tarayıcı paketi küçülmez.
3. **Excel yükünü ilgili ekranda ölç.** ExcelJS zaten ihtiyaç anında yükleniyor. Okuma ve dışa aktarma süresini örnek dosyalarda ölç. Daha küçük alternatif denenecekse biçimler, Türkçe karakterler ve hücre türlerini karşılaştır. İlk açılış kazancı beklenmiyor. Denemede ExcelJS uyarısı devam etti.
4. **Tarama maliyetini ayrı izle.** PDF, OCR ve grafiklerin geç yüklenmesini koru. [YKS taramasında](../src/utils/yksScan.ts) tekrarlı işlemde motor ve dil indirmelerini ölç. Önbellek ve sürüm yenilemesini incele. Öğrenci belgelerini saklama. Vite eşik değerini artırmak indirilen boyutu azaltmaz.

Deneme kodu yayımlanmadı. Tüm modüller için işlev testi, gerçek ağ aktarımı ve yük testi yapılmadı. Sırada 140 var.

## Bağımsız tekrar ölçümü · 27 Aralık 2026

[Staging d69fe73](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d69fe737f73c0b414720db0c9d90e31d239c6b82) sabit test adresinde READY. 7909bad ile arasındaki fark yalnızca belgeler. Node 20.11.0 ve Vite 6.4.5 ile iki ayrı yerel çıktı klasöründe Vite build ve manifest üretimi başarılı. esbuild sunucu çıktısı 641.654 bayt, kaynak haritası ayrıca 1.267.579 bayt. Sunucu derlemesinde uyarı yok. Proje dışı çıktı dizininin boşaltılmayacağı bildirimi yerel ölçüm düzenine ait.

1. Manifestte index.html ile [main.tsx](../src/main.tsx) tarafından hemen çağrılan App girişinin statik bağımlılıklarını ve CSS dosyalarını birer kez say. HTML ve görselleri hariç tut. Dosya başına gzip boyutlarını topla.
2. Sağlayıcıyı ayrıca belirtmeden 992.707 bayt, gzip 261.748 bayt ölçüldü. Yalnızca derleme sürecinde VITE_DATA_STORE_PROVIDER=supabase seçilince 987.960 bayt, gzip 260.343 bayt ölçüldü. 4.747 bayt fark App dosyasında. Karşılaştırmalarda ikinci ayarı kullan. Veritabanı bağlantısı gerekmedi.
3. Vercel test günlüklerinde index-B-Gr8t98.js, App-cYTFDTWD.js ve exceljs.min-BXI1SH5n.js yerel ikinci derlemeyle eşleşti. 500 kB, cache-dir ve üç kurulum betiği uyarıları yeniden görüldü. OCR klasörü lisans dahil 6.207.100 bayt. Bu tekrarda tarayıcı, temiz kurulum ve tam test paketi çalıştırılmadı. Canlıya erişilmedi.
