# 157 · Tarhan360 yerel başlangıç ölçümleri

29 Aralık 2026 · staging · 4b7f2bc5624d0d2244dbe18c43f78d7bfe87e1ab

**Son koşularda tüm uygulama testleri geçti.** Öğretmen panelinin mobil ve tablet açılışlarında yerleşim kayması tekrarladı. Bu kayıt 158 öncesindeki durumu gösterir. Yayın onayı verilmedi.

## Otomatik kontroller

Git arşivinden oluşturulan geçici kopyada mevcut bağımlılıklar ve sentetik veriler kullanıldı. Gerçek hizmet anahtarları kullanılmadı.

| Kontrol | Sonuç |
|---|---|
| TypeScript · tsc --noEmit | Geçti |
| Vitest 5.0.3 · run --maxWorkers=3 | 201 dosya, 1.945/1.945 geçti, 114,13 sn |
| Playwright · LOCAL_STORAGE | 19 geçti, 5 koşullu atlama |
| Playwright · SUPABASE arayüz seçeneği | T14, hesap sıfırlama ve ilk giriş grubunda 9 geçti. Beş atlama kapsandı. Dört ortak test çıkarıldığında toplam 24/24 farklı senaryo geçti. Yerel sunucu ve taklit API kullanıldı. |
| Kurtarma · node --test check-format.cjs check-146.cjs | 46/46 geçti, geçici PGlite 0.3.15 |
| Vite 6.4.5 ve esbuild · LOCAL_STORAGE | Geçti. App 478,08 kB, gzip 125,89 kB |
| Vite ve esbuild · SUPABASE | Geçti. App 486,76 kB, gzip 127,92 kB |

## Açılış performansı

Chromium 156.0.8078.4, yerel SUPABASE ön yüz derlemesi, sentetik oturumlar ve yerel yanıtlar. Her hücre için üç ayrı tarayıcı bağlamında ölçüm alındı. Ekranlar 1440×900, 768×1024 ve 390×844 piksel. İlk turda sabit test saatiyle FCP alınamadığı için tablonun tamamı gerçek saatle tekrarlanan ikinci tura aittir.

FCP ilk içerik çizimi, LCP gözlem süresindeki en büyük içerik çizimidir. Hazır süresi, role göre “Haftalık ilerleme”, “Öğrencilerim” veya “Sınıflar” metninin görünmesinden sonraki ilk kareye kadardır. Ardından 850 ms daha gözlem yapıldı. CLS sütunu bu kısa aralıktaki kullanıcı girdisinden bağımsız kaymaların toplamıdır. Son sütun dışında üç ölçümün ortancası verildi.

| Panel | Genişlik px | FCP ms | LCP ms | Hazır ms | CLS | En yüksek CLS |
|---|---:|---:|---:|---:|---:|---:|
| Öğrenci | 1440 | 152 | 152 | 496 | 0 | 0 |
| Öğretmen | 1440 | 76 | 232 | 285 | 0.013 | 0.013 |
| Kurum yöneticisi | 1440 | 108 | 296 | 288 | 0.0024 | 0.0024 |
| Öğrenci | 768 | 104 | 104 | 389 | 0 | 0 |
| Öğretmen | 768 | 116 | 116 | 300 | 0.1079 | 0.1079 |
| Kurum yöneticisi | 768 | 88 | 252 | 253 | 0 | 0 |
| Öğrenci | 390 | 76 | 324 | 316 | 0.0007 | 0.0007 |
| Öğretmen | 390 | 104 | 104 | 266 | 0.8337 | 0.8337 |
| Kurum yöneticisi | 390 | 100 | 148 | 209 | 0 | 0 |

27 açılışta yakalanmamış JavaScript hatası, konsol hatası veya uyarısı, HTTP 4xx/5xx, başarısız istek, harici istek ve sayfa düzeyinde yatay taşma görülmedi. Sonuçlar üç ana panelin açılışına özgüdür. Gerçek cihaz, ağ, sunucu gecikmesi ve tüm alt sayfalar ölçülmedi.

## Önceden var olan bulgular ve tekrarlar

- Öğretmen panelinde mobil CLS 0,8337, tablet 0,1079 ve masaüstü 0,013. Sonraki karşılaştırmada aynı boyutlarda açılış sırasında hangi öğelerin yer değiştirdiği incelenmeli. Kök neden kesinleşmedi.
- [146 test kaydında](aday-testleri-146.md) da görülen ExcelJS paket uyarısı sürüyor. Paket 940,03 kB, gzip 271,24 kB. Vite sınırı 500 kB. İki derleme de tamamlandı.
- Eşzamanlı iş yükünde ilk Vitest turunda Excel sınıfsız önizleme 5 sn, ikinci turda öğrenci kitap arama 30 sn sınırını aştı. İki tur da 1.944/1.945 ile bitti. Excel dosyası tek başına 58/58 geçti. Ayrı çalıştırılan son tam turda ikisi de geçti. Süre sınırları değiştirilmedi. Yükle ilişki olası, neden kesinleşmedi.
- İlk korumalı çalıştırmada esbuild erişimi engellendi. Node 22.22.0 ile Playwright modül yüklemede durdu. Yerel Node 24.22.1 ile tarayıcı testleri ve son Vitest turu geçti. Uygulama koduna müdahale edilmedi.
- 146 kapsamındaki ayrı portal SQL, geçiş ve PostgreSQL kilit provaları bu turda tekrarlanmadı. Canlı sistem, uzak veritabanı ve gerçek hesaplar kullanılmadı. 151 açık. Sırada 158 var.

[209 · Yalıtılmış karşılaştırma](yalitilmis-kontrol-209.md)
