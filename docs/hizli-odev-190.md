# 190 · Hızlı ödev seçimi

30 Aralık 2026 · Yerel geliştirme

**Ödev Ver → Sınıf ve ders** seçildikten sonra formun üst kısmında **Konu ve test, Sayfa, Soru, Süre ve Serbest** seçenekleri yer alır. Özel öğrenci ve öğrenciye sabitlenmiş akışta yalnızca mevcut formun izin verdiği kitap türleri açılır. Diğer ödev seçenekleri bölümü korunur. Kitapsız bireysel ödev ve ödev paketi kendi formlarını kullanmaya devam eder.

## Taslak ve yetki

- Tür değişiminde kitap, konu, seçilen testler, sayfa sınırları, hedef, açıklama ve tarihler türe göre bellekte tutulur. Yeni bir tür ilk kez açıldığında başlangıç ve teslim tarihi mevcut formdan alınır. Önceden açılmış türe dönüldüğünde o türün değerleri geri gelir.
- Alıcı ve ders seçicisi değişince türe özel taslaklar temizlenir. Sınıf içindeki öğrenci seçimi değiştiğinde önceki konu ve test seçimi sıfırlanır. Teslim öncesinde alıcılar ve kullanılabilir testler mevcut denetimlerden geçer.
- Paket veya kitapsız bireysel ödev açıkken ana form ekrandan kaldırılır ve bekleyen seçenek istekleri durdurulur. Geri dönüldüğünde yetkili seçenekler yeniden alınır. Alternatif formdan vazgeçmek ana formdaki taslağı silmez.
- Branş dışı test kısayolu ve testlere dönüş düğmesi devre dışıdır. Uyarı ve izinli diğer türler görünür kalır. Kısayollar ödev göndermez. Eski kaydetme, tekrar deneme ve API denetimleri kullanılır.
- Taslaklar tarayıcı depolamasına veya sunucuya yazılmaz. Ana form kapatılır, sayfa yenilenir veya kademe değiştirilirse temizlenir. Ana formda başarılı kayıttan sonra yeni taslak açılır.

## Yerel doğrulama

Sentetik öğretmenle 11–25 sayfa aralığı, açıklama, 35 soru ve 20 dakika girildi. Tür değişimi, paket ve kitapsız bireysel formdan geri dönüş, ikinci sınıfa geçiş, branş engeli ve izinli soru seçeneği denetlendi. Kısayol senaryosunda ödev oluşturma isteği sayısı sıfırdı. Gerçek kurum verisi, SQL veya yayın işlemi kullanılmadı.

25 dosyada seçili 213 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde hem açık alternatif seçeneklerde hem branş uyarısı sırasında yatay taşma kontrolü geçti.
