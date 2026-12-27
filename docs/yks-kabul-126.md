# 126 · TYT, AYT ve YDT kabulü

27 Aralık 2026 · [Staging 8ec7910](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8ec79100d47749dc23271511d7a714cf886dfe7e) · Açık

Yönetici analizi, öğretmen sınıf analizi, öğretmen bireysel sonuçları ve öğrenci sınav ekranında aynı sentetik öğrencinin bölüm değerleri eşleşti. Tek öğrencinin analiz ortalamaları bireysel değerlerle karşılaştırıldı. Boş sayısı bölüm sınırından doğru ve yanlış çıkarılarak, net ise doğrudan yanlışın dörtte biri çıkarılarak kontrol edildi.

| Bölüm | Soru | Doğru | Yanlış | Boş | Net |
| --- | ---: | ---: | ---: | ---: | ---: |
| TYT Türkçe | 40 | 32 | 4 | 4 | 31 |
| TYT Sosyal | 20 | 15 | 3 | 2 | 14,25 |
| TYT Matematik | 40 | 30 | 8 | 2 | 28 |
| TYT Fen | 20 | 14 | 5 | 1 | 12,75 |
| TYT toplam | 120 | 91 | 20 | 9 | 86 |
| AYT Edebiyat ve Sosyal 1 | 40 | 31 | 5 | 4 | 29,75 |
| AYT Sosyal 2 | 40 | 26 | 8 | 6 | 24 |
| AYT Matematik | 40 | 30 | 6 | 4 | 28,5 |
| AYT Fen | 40 | 24 | 4 | 12 | 23 |
| AYT dört test toplamı | 160 | 111 | 23 | 26 | 105,25 |
| YDT Dil | 80 | 58 | 15 | 7 | 54,25 |

## Belge puanları

TYT 411,12345, SAY 421,23456, EA 422,34567, SÖZ 423,45678 ve DİL 431,56789 iki analizde tam olarak korundu. Bunlar sentetik belge değerleridir. AYT toplamı girilen dört testin net toplamıdır. Öğretmen bireysel önizleme ve öğrenci ilerleme yanıtlarında YKS puanları yok. Her iki ekranda da beş değer görünmedi. Kabul için bu iki okuma yolunda ve arayüzde puan görünürlüğü ele alınmalı. Puanı olmayan sonuçlar ve geçerli netler yeniden sınanmalı.

## Kapsam ve kanıt

- 15 dosyada 95 hedefli test geçti. Dokuz bölümün her birinde giriş doğrulayıcısı tümü doğru ve tümü yanlış sınırlarını kabul etti. Bir soru aşımı, negatif doğru ve kesirli yanlış reddedildi.
- Test şeması salt okunur alındı. Bellekteki boş kopyada 50 tablo, 216 işlev ve 73 politika vardı. Analiz ve sınav kapsamı SQL testleri geçti. Her sınavda ilk puan alanına 501 yazma girişimi reddedildi. Sentetik işlemler geri alındı. Kurum, YKS sonuç ve belge puanı tabloları boş kaldı.
- Yerel Chrome gerçek ekran bileşenlerini sentetik SQL yanıtlarıyla çalıştırdı. İlk denemede seçili TYT için otomasyon yeniden değişim olayı gönderince iki analiz bekledi. Varsayılan TYT açılışı ve AYT, YDT seçimleri geçti. Normal kullanımda aynı değeri yeniden seçme sorunu doğrulanmadı.
- Sabit test adresinde 8ec7910 READY görüldü. Uzak kullanıcı oturumu, tam test paketi, derleme ve canlı kontrolü yapılmadı. Yalnız belgeler değişti.
