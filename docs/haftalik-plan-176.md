# 176 · Haftalık Programını Aç

30 Aralık 2026 · Yerel doğrulama

Öğretmen, Öğrencilerim listesindeki satırdan veya öğrenci detayından haftalık planı açabilir. Kısayol güncel kademe listesini yeniden alır ve öğrenciyi kimliğiyle seçer. Öğrenci listeden çıkarılmışsa uyarı gösterir ve başka bir öğrenci için plan istemez. Genel Haftalık Plan girişinde ilk öğrenciyle açılma davranışı korunur.

Üst menüdeki Geri ve plandaki Öğrencilerime dön seçenekleri doğrudan filtreli listeye döner. Kaydırma konumu liste yüklendikten sonra geri alınır. Kademe değişimi önceki seçimi ve konumu temizler. Sayfa yenilemeleri arasında kalıcı veri tutulmaz.

## Kontroller

- 55 sentetik öğrenci arasında “Öğrenci 40” seçildi. İlk hafta ve sonraki hafta isteklerinde doğru öğrenci kimliği kontrol edildi.
- Listeye dönüşte sınıf araması ve dikey kaydırma değeri karşılaştırıldı. Yetki kaldırıldığında haftalık istek gönderilmedi. Genel plan girişi ilk öğrenciyle açıldı.
- 13 dosyadaki 126 hedefli test, yerel derleme ve tip kontrolü geçti. Tüm proje testleri çalıştırılmadı.
- Gerçek öğrenci verisi kullanılmadı. API istekleri yerel tarayıcı testinde karşılandı. Veritabanı değişikliği, canlı erişim ve yayın yapılmadı.

## Derlenmiş CSS ile kaydırma ölçümü

| Genişlik | Kademe ve giriş | Önce (px) | Dönüş (px) |
| --- | --- | ---: | ---: |
| 320 | Lise · detay | 6515 | 6515 |
| 390 | Lise · detay | 5138 | 5138 |
| 768 | Ortaokul · liste | 2278 | 2278 |
| 1440 | Ortaokul · liste | 2288 | 2288 |

Ölçümde haftalık plan yanıtları boş görev listesiyle oluşturuldu. Sentetik tarayıcı ortamında okul logosu yüklenmedi.

Sıradaki 177. görev haftalık soru hedefi ve gerçekleşen sayının öğrenci görünümüyle karşılaştırılmasıdır.
