# 173 · Öğrencilerim listesinden öğrenci detayına geçiş

30 Aralık 2026 · Yerel çalışma

Öğretmen, Öğrencilerim listesindeki Öğrenci detayı düğmesiyle öğrencinin adını, kademesini, sınıfını ve varsa bireysel atamasını görebilir. Öğrencilerime dön düğmesi ve üst menüdeki geri işlemi aramayı korur.

## Yetki

Detay açılırken teacher-school-portal-preview yeniden çağrılır. Yalnızca dönen listedeki kimlikle eşleşen öğrenci gösterilir. Atama kaldırıldıysa bilgi ve kısayollar gizlenir. Kademe değişimi seçimi temizler. Mevcut odak ve 30 saniyelik yenileme kuralları detayda da geçerlidir.

## Yerel kontroller

- Sentetik ortaokul ve lise oturumunda detay, aramaya dönüş, yetki kaybı ve kademe geçişi doğrulandı.
- Listeden ve detaydan Çalışma raporu (1440 piksel) ve Sınavlar (390 piksel) açıldığında isteklerde öğrenci kimliği ve kademe kontrol edildi. Sayfada yatay taşma görülmedi. Gerçek rapor ve sınav verileri kullanılmadı.
- İlk hedefli çalıştırmada 48 test geçti. Dört ek kısayol testiyle birlikte 173 kapsamındaki beş senaryo 5 saniyelik sınırı aştı ve 20 saniyelik test sınırıyla geçti. İki çalıştırmada toplam 52 farklı test geçti. Tam paket çalıştırılmadı.
- Yerel derleme ve tip kontrolü geçti. Veritabanına ya da canlı sisteme müdahale edilmedi.

Sıradaki 174. görev okul, numara, izinli iletişim alanları ve öğrenci değişiminde veri temizliğini kapsıyor.
