# 046 · Açılış performansı

21 Aralık 2026 · Yalnızca staging. [025 ölçümü](performans-025.md) ile aynı Chrome boyutu (1280 × 800), yeni tarayıcı bağlamı, küçük sentetik listeler, 50 ms API beklemesi, yönetici → öğretmen → öğrenci sırası. İlk tur ısınma. Sonraki beş turun medyanı. Derleme ve otomatik testlerle eşzamanlı tanılama turu karşılaştırmaya dahil edilmedi. İlk görünüm menü metninin DOM’a eklenmesi, son yanıt gezinmeden son API yanıt başlıklarına kadar geçen süre. Gerçek oturum ve ağ gecikmesi ölçülmedi.

| Panel | İlk görünüm (ms) 025 → 046 | Son yanıt (ms) 025 → 046 | API sayısı |
| --- | ---: | ---: | ---: |
| Yönetici | 441 → 345 | 523 → 437 | 5 → 4 |
| Öğretmen | 533 → 499 | 603 → 572 | 4 → 4 |
| Öğrenci | 594 → 508 | 654 → 576 | 4 → 4 |

046 ilk görünüm aralıkları sırasıyla 332–362, 451–745 ve 490–561 ms. Öğretmen ölçümlerinde değişkenlik yüksek. Bu küçük örnek her oturumun hızlanacağını garanti etmez.

## Açılışta yüklenen dosyalar

- Orijinal PNG saklandı. Başlangıç HTML’i ve panel logoları 384 × 384 WebP kullanıyor. 1.272.709 → 51.248 bayt (%96 azalma). Chrome üç rolde de görseli çözdü.
- Yerel üretim derlemesinde ilk JS ve CSS toplamı 1.871.496 → 976.634 bayt (%47,8 azalma), gzip tahmini 487.365 → 256.276 bayt. Logo, HTML ve API hariç. Gzip gerçek aktarım ölçümü değildir.
- Sınav grafikleri, yönetim ekranları ve diğer ikincil modüller ihtiyaç anında yükleniyor. İlk ziyaret ek istek gerektirebilir. Modül yüklenemezse yeniden yükleme seçeneği var.
- İki ayrı alıcı önizlemesi yerine tek kademe yetkisi isteği kullanılıyor. Alıcı kontrolü ve gönderim doğrulaması korunuyor. İzin verilmeyen kademe gösterilmiyor.

## Test veritabanı

025 ile aynı salt okunur sorgular, sekiz senaryo, her birinde ilk çağrıdan sonraki beşin medyanı. Sonuçların metin uzunlukları 025 ile aynı. İşlemler ROLLBACK ile kapandı. Sorgu kodu ve şema değişmedi. Küçük süre farkları performans kazanımı olarak yorumlanmamalı.

| Sorgu | 025 ms | 046 ms |
| --- | ---: | ---: |
| Yönetici kademe yetkisi | 0,126 | 0,125 |
| Öğretmen alıcı önizlemesi, ortaokul | 3,881 | 3,883 |
| Öğretmen alıcı önizlemesi, lise | 3,875 | 4,060 |
| Yönetici sınıf dizini | 2,353 | 2,339 |
| Öğretmen öğrenci listesi | 1,699 | 1,709 |
| Öğretmen ödevleri | 22,915 | 23,269 |
| Öğrenci özeti, ortaokul | 31,468 | 30,200 |
| Öğrenci özeti, lise | 15,087 | 14,616 |

## Test yayını

Vercel staging 14daaa5 READY. Sabit adreste yeni logo yolu ve derleme günlüğüyle eşleşen giriş JS dosyası doğrulandı. Ana sayfa ve iki sağlık kontrolü HTTP 200. Vercel derlemesinde ilk iki JavaScript ve iki CSS toplamı 1.866,72 → 971,93 kB, gzip tahmini 485,94 → 254,85 kB.

## Doğrulama

Yönetici, öğretmen ve öğrenci için 18 açılış. Ayrıca sınav ekranlarına geçiş ayrı kontrol edildi. 9 dosyada 48 otomatik test geçti. Yeni Chrome testi tek kademe, çift kademe, erişim yokluğu, isteğe bağlı alıcı önizlemesi ve hedef değiştiğinde onayın kaldırılmasını kapsıyor. Gerçek duyuru gönderilmedi. Canlıya erişilmedi.
