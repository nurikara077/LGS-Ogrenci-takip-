# 198 · Sınıf, şube ve kurum sınav sıralamaları

## Hesaplama

- Seçili deneme, aynı sınav türü, ders kümesi, soru sayıları, tarih ve başlığa sahip sonuçlardan oluşur. Her öğrenci için tek geçerli kayıt aranır. Birden fazla geçerli sonucu olan öğrencinin çakışan kayıtları seçili denemenin sırasından ve ortalamasından birlikte çıkarılır.
- Payda katılımcı sayısıdır. Katılmayan öğrenciye sonuç oluşturulmaz. Geçerli sıfır ve negatif netler korunur. Katılımcı yoksa ortalama boş kalır.
- Şube güncel sınıf kimliğine, sınıf düzeyi kayıtlı gradeLevel alanına dayanır. Bireysel öğrenciler yetkili genel gruba girer, sınıf veya şube sırası almaz. Katılan şubelerin düzeyi eksikse düzey hesapları gösterilmez.
- Kurum kapsamı yöneticinin seçtiği kademeyle sınırlıdır. Öğretmen yalnızca yetkili grubunu görür. Filtreli sonuçlarda sıralamalar bu kapsamla sınırlıdır. Mevcut tarih aralığı raporları kayıt başına hesaplanmaya devam eder.
- Aynı netler aynı sırayı alır. Belge puanı sıralaması ayrı tutulur. Seçili deneme özeti ve yeni net sırası sütunları Excel raporu tanımında da bulunur.

## Tarayıcı örneği

| Kapsam | Katılan | Ortalama net |
|---|---:|---:|
| Seçili kademe | 5 / 6 | 9,6 |
| 7. sınıf | 1 | 16 |
| 8. sınıf | 4 | 8 |
| 7-A | 1 | 16 |
| 8-A | 2 / 3 | 6 |
| 8-B | 2 | 10 |

Netler 16, 12, 12, 8 ve 0 olduğunda sıralar 1, 2, 2, 4 ve 5 oldu. 8-A grubunda 12 ve 0 netin ortalaması 6 çıktı. Katılmayan üçüncü öğrenci paydaya girmedi.

## Doğrulama ve sınırlar

- 16 dosyada 150 otomatik test, TypeScript ve Vite üretim derlemesi geçti. Excel önizleme testi ilk koşuda 5 saniyeyi aştığından son koşuda test süresi 40 saniyeye çıkarıldı.
- tests/sql/exam-sitting-198.cjs ayrı bir sentetik örnekte yönetici için 4/5 öğrenci ve 9 net, öğretmen için 2/3 öğrenci ve 6 net doğruladı. Yetkisiz şube 42501 ile reddedildi. Aktif öğrenci ve yetki sağlayıcıları sentetiktir.
- Chromium üzerinde SchoolExamReport öğretmen ve yönetici görünümleri sentetik API ile doğrulandı. Excel dosyası ayrıca açılmadı.
- [SQL değişikliği](../supabase/migrations/20261231130000_exam_grade_scope.sql) gerçek veritabanına uygulanmadı. Yalnızca PGlite üzerinde çalıştırıldı. Canlı sistem kullanılmadı.
