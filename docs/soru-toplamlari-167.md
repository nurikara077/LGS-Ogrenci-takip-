# 167 · Dönemlere göre soru toplamları

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Hesaplama

StudentSchoolPortal, Performansım kartı, Çalışmalarım ve StudentPerformancePanel için aynı studentStudyPeriods hesabını kullanır. Okulun bildirdiği gün dahil edilir. Cihaz saati kullanılmaz. İleri tarihli kayıtlar dışarıda kalır.

| Dönem | Başlangıç | 29 Aralık 2026 sentetik örneği |
|---|---|---:|
| Gün | Okulun bugünkü tarihi | 32 |
| Hafta | İçinde bulunulan haftanın pazartesisi | 77 |
| Ay | Takvim ayının ilk günü | 93 |
| Eğitim yılı | En son 1 Eylül | 141 |

Dönemler birbiriyle örtüşür. Bir kayıt ait olduğu her döneme bir kez girer. Günlük, haftalık ve aylık sonuçlar birbiriyle toplanmaz. Ödev hedefleri ve test sonuçları çalışma kayıtlarına tekrar eklenmez.

Mevcut veri doğrulayıcı mükerrer kimlikleri reddeder. Hesaplama da kayıt kimliğini bir kez işler. Aynı tarihte aynı sayıda soru içeren farklı kimlikli çalışmalar korunur. Tek tek soru kimlikleri aktarılmadığından farklı kayıtlardaki aynı soruyu ayırmak mümkün değildir.

Geçmiş en yeni 300 kayıtla sınırlı. Son satır bir dönem başlangıcına denk geliyorsa o günün diğer kayıtları eksik olabilir. Ekrandaki uyarı yalnızca kesilebilecek dönemleri listeler.

## Doğrulama

- student-study-periods-167.test.ts ile 31 Ağustos–1 Eylül, 31 Aralık–1 Ocak, pazar–pazartesi, 29 Şubat–1 Mart, gelecek kayıt, boş geçmiş, aynı kimlik ve kesilen hafta doğrulandı.
- Örneğin 1 Eylül 2026 tarihinde 4 soru, 31 Ağustos pazartesi günü 7 soru vardı. Hafta 11, ay ve eğitim yılı 4 çıktı.
- 12 dosyada 78 ilgili test, Vite ön yüz derlemesi ve TypeScript geçti. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 ile iki kademede 320, 390, 768 ve 1440 px genişliklerde dolu ve boş 16 görünüm kontrol edildi. Ekrandaki dört toplam beklenen değerlerle eşleşti. Çalışmalarım ve Sınavlar erişimi korundu.
- Yerel sentetik veri kullanıldı. Canlı sisteme veya kalıcı veritabanına bağlanılmadı. Sırada 168 var.
