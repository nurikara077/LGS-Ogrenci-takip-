# 175 · Kaynak Ata

30 Aralık 2026 · Yerel doğrulama

[154. görevdeki yetki karşılaştırmasına](eslestirme-154.md) göre kalıcı öğrenci kaynak ataması yöneticiye aittir. Öğretmen yetkileri genişletilmedi.

## Yönetici

Öğrenciler → öğrenci seçimi → Kaynak Ata → kaynak seçimi → Kaynağı ata → Onayla ve kaydet

- Öğrencinin kademesiyle kaynak listesi yeniden istenir. Arşivdeki kitaplar ve sınıf düzeyi bilinen öğrencide farklı sınıfa ait kitaplar elenir.
- Kaynağın ayrıntısı aynı kademe ve kitap kimliğiyle doğrulanır. Hedefler içinde türü STUDENT olan kayıt seçilen öğrenci kimliğiyle eşleşmelidir. Aynı isim tek başına yeterli değildir.
- Kaynak zaten öğrenciye atanmışsa yeni işlem açılmaz. Kaydedilmemiş öğrenci düzenlemeleri varsa önce kayıt istenir.
- Mevcut ASSIGN_RESOURCE işlemi, sürüm kontrolü ve onay ekranı kullanılır. Kısayol hedef değiştirme, kayıt kaldırma veya yeni kitap oluşturma yetkisi vermez.

## Öğretmen

Öğrencilerim → Öğrenci detayı → Kaynak Ata → ders ve kitap seçimi → Ödevi ver

- Güncel öğrenci listesi ve ödev seçenekleri tekrar sorgulanır. Öğrenci veya kademe doğrulanamazsa kitap seçimi açılmaz. Atama sırasında iletişim bilgileri gösterilmez.
- Sınıf üzerinden ödev verirken alıcı kümesi seçili öğrenciyle sınırlıdır. Bireysel hedefte aynı kimlik aranır. Sayfa ve test ödevleri mevcut kitap ve ders yetkilerine bağlıdır.
- Yeni kitap eklenmesi gerekiyorsa yönetici akışı kullanılır. Rapor ve sınav kısayolları korunur.

## Testler ve sınırlar

- Yönetici senaryosunda sınıf filtresi, hedef uyuşmazlığı, aynı kaynağın tekrar atanması, öğrenci ve kademe değişimi, onay öncesinde yazma yapılmaması ve lise öğrencisine giden istek denetlendi.
- Öğretmen senaryosunda 390 piksel genişlikte yanlış öğrenci ve kademe yanıtları reddedildi. İki alıcılı sınıfta sayfa ödevi isteği yalnızca seçili öğrenciye gitti. Kademe değişince form kapandı.
- Kayıt istekleri yerel tarayıcı testinde yakalandı. Gerçek veritabanına yazma ve kayıt sonrası kalıcılık sınanmadı. Canlı erişim veya yayın yapılmadı.
- 112 hedefli test, yerel derleme ve tip kontrolü geçti. Tüm test paketi çalıştırılmadı.

Sıradaki 176. görev haftalık program kısayolu ve liste konumunun korunmasıdır.
