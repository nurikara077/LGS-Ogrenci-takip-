# 221 · Son iki sınavın ders bazında karşılaştırılması

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

[Öğrenci portalında](../src/components/student/StudentSchoolPortal.tsx) Sınavlar ekranı artık sınav adlarını, tarihlerini, ders netlerini ve farkları birlikte gösteriyor. Farklı tarihlerde kaç derste artış, düşüş veya değişmeyen net olduğu özetleniyor. [197 ile eklenen günlük ortalamalar](net-gelisimi-197.md) ve grafik korundu. Öğretmen ve yönetici ekranları günlük görünümü kullanmaya devam ediyor.

## Seçim ve hesaplama

- [Mevcut gruplama](../src/utils/schoolExamAnalytics.ts) sınav türünü, dersleri ve her dersin soru sayısını eşleştirir. Yalnızca öğrenciye gösterilen sonuçlar kullanılır. Liste en son 200 kayıtla sınırlıdır.
- [Karşılaştırma tablosu](../src/components/common/ExamProgress.tsx) önce iki sonucu bulunan gruplar arasından son sınav tarihi en yeni olanı açar. Öğrenci diğer grupları seçebilir. Eksik ders sıfır kabul edilmez. Tek sınavda fark sütunu gösterilmez.
- Aynı gün saat bilgisi bulunmadığı için liste sırası korunur. İlk kayıt B, ikinci kayıt A olarak gösterilir. B eksi A hesaplanır. Bu durumda kronolojik artış veya düşüş yorumu yapılmaz.
- Fark yuvarlanmamış netler üzerinden hesaplanır. Günlük ortalamanın farklı olabildiği durumlarda ders ortalamaları ayrıca açılabilir.

## Sentetik örnekler

| Ders veya durum | Önceki net | Son net | Fark |
| --- | ---: | ---: | ---: |
| LGS Matematik | 8 | 10 | +2 |
| LGS Fen Bilimleri | 6 | 4 | −2 |
| İki sıfır net | 0 | 0 | 0 |
| LGS Matematik, iki yanlıştan bir yanlışa | −0,67 | −0,33 | +0,33 |
| YDT Yabancı Dil | 0 | 4 | +4 |

[Altı yeni hesap ve görünüm testi](../src/tests/student-exam-comparison-221.test.tsx) dahil sekiz dosyada 57 test geçti. [Öğrenci ekranı Chromium testi](../src/tests/scope-transitions-133.browser.test.ts) YDT, AYT ve sonuçsuz TYT arasında geçişi doğruladı. Derlenmiş stillerle 320, 390, 768 ve 1440 pikselde tablo ve sayfa taşması görülmedi.

Gerçek öğrenci hesabı, SQL veya canlı sistem kullanılmadı. Sırada 222 var.
