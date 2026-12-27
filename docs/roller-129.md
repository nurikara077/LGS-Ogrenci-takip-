# 129 · Üç panelde sınav sonuçları

27 Aralık 2026 · [Staging bcf126f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/bcf126f8c5addfca0f21b0e221d15614dde2286c) · Testte tamamlandı

## Kapsam

Her kademede dört A şubesi ve bir B şubesi katılımcısı kullanıldı. Ortaokulda LGS, lisede TYT, AYT ve YDT için aynı başlık ve tarihte toplam 20 sentetik kayıt oluşturuldu. Eşleştirme öğrenci ve sonuç kimliğiyle yapıldı. Başlık, tarih, sınav türü, dersler, soru adetleri, doğru ve yanlışlar ile belge puanları karşılaştırıldı.

| Görünüm | Beklenen ve gözlenen |
| --- | --- |
| Yönetici analizi | Her sınavda 5 katılımcı, toplam 20 sonuç |
| Öğretmen analizi ve bireysel önizleme | Her sınavda yalnız yetkili A şubesinin 4 sonucu, toplam 16 eşleşme |
| Öğrenci | Her ortaokul öğrencisinde kendi LGS kaydı, her lise öğrencisinde kendine ait 3 YKS kaydı |

B şubesinin dört sonucu öğretmen analizinde görünmedi. İki kademede de öğretmen bireysel önizlemesi B şubesinin sonuçlarını döndürmedi. Mevcut SQL testleri ayrıca sınırlı yöneticinin lise raporu, öğrenciye sınıf raporu, iptal edilen öğretmen ataması ve öğretmenin puan değişikliği için erişim kontrollerini doğruladı.

## Ekran kontrolleri

Yerel Chrome’da 8 analiz görünümü ve 16 bireysel görünüm karşılaştırıldı. Yönetici ve öğretmen tablolarında öğrenci bazında toplam net ve belge puanları kontrol edildi. Her sınavda puanlı ve puansız birer örnek için öğretmen ve öğrenci tablolarında ders ve toplam doğru, yanlış, boş ve net değerleri denetlendi. İlk katılımcının örnekleri aşağıdadır.

| Sınav | Doğru | Yanlış | Boş | Net | Belge puanı |
| --- | ---: | ---: | ---: | ---: | --- |
| LGS | 64 | 17 | 9 | 58,33 | 470,00001 |
| TYT | 91 | 20 | 9 | 86 | 470,00001 |
| AYT | 111 | 23 | 26 | 105,25 | SAY 470,00001 · EA 450 · SÖZ 440 |
| YDT | 58 | 15 | 7 | 54,25 | DİL 470,00001 |

Eksik puan bireysel sonuçta boş, analizde çizgi olarak gösterildi. Netler korundu. Puan girişi ve lise sonuç düzeltmesi yalnız yönetici analizinde göründü. Öğrencide sınıf analizi seçeneği yoktu.

## Yöntem ve sınırlar

17 dosyada 120 hedefli test geçti. Test şeması salt okunur alındı. Bellekteki boş kopyada 50 tablo, 216 işlev ve 73 politika vardı. Sentetik LGS hazırlığında eksik bir alan düzeltildikten sonra tüm senaryolar geçti. İşlemler geri alındı. Kurum, sınav sonuçları ve puan tabloları boş kaldı. Tarayıcı testlerinde uygulamanın gerçek bileşenlerine yalıtılmış SQL sonuçlarından üretilen yanıtlar verildi. Sabit test adresinde bcf126f READY görüldü. Uzak kullanıcı oturumu, tam test paketi, derleme ve canlı kontrolü yapılmadı. Yalnız belgeler değişti.
