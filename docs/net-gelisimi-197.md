# 197 · Net gelişimi ve ders grafikleri

## Sonuç

Öğrenci, öğretmen ve okul raporlarının kullandığı ExamProgress bileşeni artık ilk güne ve önceki geçerli güne göre değişimi ayrı gösterir. Grafik menüsünden toplam net ortalaması veya tek ders seçilebilir. Özet kartları toplamı, ders tablosu son iki geçerli günün ders bazlı farkını gösterir.

## Sentetik LGS örneği

Matematik ve Fen Bilimleri derslerinde yirmişer soru içeren sonuçlar karşılaştırıldı. Bunlar iki dersin toplamıdır. Tam LGS sınavı puanı hesaplanmadı.

| Aralık 2026 | Matematik | Fen Bilimleri | Toplam net | İşlem |
|---|---:|---:|---:|---|
| 1 | 6 | 6 | 12 | İlk tarih |
| 15 | 9 | 7 | 16 | 8 + 8 ve 10 + 6 sonuçlarının günlük ortalaması |
| 24 | 0 | — | — | Yalnızca matematik içeren ayrı grup |
| 26 | 21 doğru | 4 | — | Matematikte 20 soru sınırı aşıldı, kayıt dışlandı |
| 28 | 10 | 5 | 15 | Son geçerli tarih |

28 Aralık için ilk güne göre fark **+3**, 15 Aralık’a göre fark **−1**. Matematik **+1**, Fen Bilimleri **−2**. Tek tarihli matematik grubunda sıfır net korunur ve farklar çizgiyle gösterilir.

## Karşılaştırma kuralları

- Aynı öğrencinin aynı sınav türü, ders kümesi ve soru sayılarına sahip kayıtları birlikte değerlendirilir. Eksik ders sıfıra çevrilmez.
- Sınavların saat bilgisi olmadığı için aynı günün sonuçları tek noktada ortalanır. Karşılaştırma, seçili grupta listelenen önceki geçerli tarihle yapılır.
- Fark, yuvarlanmamış ortalamalardan hesaplanır. Örneğin −2/3 netten −1/3 nete değişim +0,33 olur.
- Grup değiştiğinde grafik toplam net görünümüne döner. Grafik verileri tablosu seçili dersle birlikte güncellenir.

## Yerel doğrulama

- src/utils/schoolExamAnalytics.ts ve src/components/common/ExamProgress.tsx güncellendi. Testler src/tests/exam-progress-197.test.ts dosyasında.
- 13 dosyada 83 test, TypeScript ve Vite üretim derlemesi geçti.
- Chromium üzerinde ortak bileşen derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde sınandı. Ders seçimi, grafik noktaları, tablo değerleri, grup değişimi ve taşma kontrol edildi.
- Tam panellerde oturum açılmadı. Gerçek öğrenci verisi, canlı sistem ve veritabanı kullanılmadı.

[Görev listesi](../TASKS.md) · [196. görev](sinav-eslestirme-196.md)
