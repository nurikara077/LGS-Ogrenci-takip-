# 135 · Bildirimler, duyurular ve okunma durumu

27 Aralık 2026 · [staging 6f0c61f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6f0c61f1ff7a11419e9ba276d106eb1cefda2c40) · Test kabulü tamamlandı. Uygulama kodu değişmedi.

## Ortaokul ve lise

[Genişletilmiş SQL testi](../tests/sql/teacher-school-access/notification-scope.sql) her kademede bir yönetici, bir atanmış öğretmen ve iki öğrenciyle çalıştı. İki kademedeki öğretmen hesabı ortaktı.

| Kontrol | Sonuç |
| --- | --- |
| Yönetici duyurusu | Öğretmen hedefinde 1, öğrenci hedefinde 2 alıcı. Pasif öğrencide sayı 1'e düştü. Eski önizlemeyle gönderim reddedildi. |
| Yetki | Öğretmen ve öğrenci gönderemedi. Yönetici hedef grup olarak reddedildi. Başka kurum, farklı kademe ve yetkisi kaldırılan hesaplar sınandı. |
| Tekrar | Aynı istek ikinci bildirim üretmedi. Aynı istek numarasıyla değişen içerik reddedildi. |
| Ödev | Yeni ödev ve öğretmen onayı öğrenciye, teslim ve çalışma kaydı öğretmene ulaştı. İki sorguda tek gecikme bildirimi oluştu. |
| Okunma | Tekil ve toplu işlemler yalnızca ilgili kullanıcı ve kademeyi etkiledi. İkinci tekil işlem sıfır güncelleme döndürdü. Okunma zamanı kaydedildi. Yönetici de öğrencinin bildirimini işaretleyemedi. |

## Kanıt ve sınırlar

- Staging Supabase üzerinde geçici kurum ve kullanıcılarla çalışıldı. İşlemler geri alındı. Önce ve sonra 13 kullanıcı, 47 ödev, 83 bildirim, 0 okunmuş bildirim, 0 duyuru işlem kaydı ve 31 denetim kaydı vardı. Geçici kurum kalmadı. Gerçek alıcılara gönderim yapılmadı.
- Yerel PGlite şeması kademesiz eski kayda otomatik ortaokul atadı. Staging sütunu boş bırakılabiliyor ve varsayılanı yok. Yalnızca yerel kopyada bu fark giderildiğinde eski kayıt listelenmedi. Uzak şema değişmedi.
- Beş dosyada 13 Vitest testi geçti. Tarayıcı testi yerel Chromium yolu kullanılarak çalıştırıldı. Ayrıca sentetik API yanıtlarıyla iki kademede yönetici gönderimi, hedef veya kademe değişiminde onayın kalkması, öğretmen ve öğrenci ekranlarında tekil ve toplu okuma doğrulandı. Uzak kullanıcı oturumu açılmadı.
- Sabit test adresinde 6f0c61f READY doğrulandı. Canlıya erişilmedi. Sonraki görev 136.
