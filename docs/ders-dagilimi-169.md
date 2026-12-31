# 169 · Ders dağılımı

29 Aralık 2026 tarihinde başlayan yerel kontrol · staging · 4b7f2bc üzerindeki çalışma ağacı

Performansım ekranında StudentSubjectBreakdown, 167 görevindeki okul yılı kayıtlarını kullanır. Ders adıyla gruplanan her satır açılarak tarih, kaynak, soru, dakika, varsa sayfa aralığı ve sonuç görülebilir. Ders adı olmayan çalışmalar ayrı bir grupta tutulur.

## Hesap ve karşılaştırma

Soru ve süre toplamları kayıtlardaki questions ve minutes alanlarından gelir. Katalog testlerinde çözülen soru sayısı doğru ve yanlış toplamıdır. Başarı oranının paydası boşları da kapsar. Yalnızca doğru, yanlış ve boş sayıları doğrulanabilen ve doğru ile yanlış toplamı kayıtlı soru sayısına eşit olan sonuçlar hesaba katılır. Sonuçsuz kayıtlar süre ve soru toplamlarını korur. Hiç ölçüm yoksa yüzde gösterilmez. Ödev testlerinin sonuçları ayrıca eklenmez.

| Sentetik ders | Kayıt | Soru | Dakika | Başarı |
|---|---:|---:|---:|---|
| Matematik | 3 | 35 | 35 | 24/30 · %80 |
| Türkçe | 1 | 16 | 15 | Veri yok |
| Fen Bilimleri | 1 | 12 | 10 | 9/15 · %60 |
| Toplam | 5 | 63 | 60 | 33/45 |

Matematikte 5 soruluk çalışma sonuç bildirmedi. Fen Bilimlerinde 3 boş soru vardı. Dersler son 300 çalışma sınırına tabidir. Okul yılı eksikse uyarı gösterilir.

## Yerel doğrulama

- 14 dosyada 86 ilgili test geçti. student-subjects-169.test.ts eşit olmayan test uzunlukları, sıfır doğru, tutarsız sonuç, adsız ders ve kayıt toplamlarını kapsar. scope-transitions-133.browser.test.ts ile açılır ayrıntılar ve okul yılı sınırı kontrol edildi.
- TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 ile iki kademede 320, 390, 768 ve 1440 px genişliklerde dolu ve boş 16 görünüm denendi. Açılır satırlar, okul yılı toplamı ve başarı oranları doğrulandı. Çalışmalarım ve Sınavlar erişimi korundu.
- Yerel sentetik veriler kullanıldı. Canlı sistem ve kalıcı veritabanına bağlanılmadı. Sırada 170 var.
