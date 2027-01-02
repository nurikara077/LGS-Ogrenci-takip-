# 232 · Klavye ve büyük yazı

Yönetici bildirimleri, öğrenci ve öğretmen okul bildirimleri, öğrenci çalışma kaydı, test ödevi teslimi ve öğretmen ödev ataması için [Chromium kontrolü](../src/tests/modal-keyboard-232.browser.test.ts) eklendi.

- Ortak klavye işlevi açılışta odağı pencereye alır. Tab ve Shift+Tab sınırda döner. Escape kapatır ve bağlı açma düğmesine odak geri gelir. Kayıt sürerken Escape kapatmaz.
- Okul bildirimlerinin ayrıntıdan listeye dönüş davranışı korunur. Genel bildirim satırları düğme olarak klavyeden kullanılabilir.
- Büyük yazıda düğmeler satıra sığacak şekilde sarılır. Uzun içerikte dikey kaydırma sağlanır.

## Doğrulama kapsamı

320 × 640 ve 768 × 900 CSS pikselde kök yazı boyutu %200 (32 px) olarak ayarlanır. Altı pencere için iki genişlikte toplam 12 senaryo vardır. Gerçek bileşenler ve derlenmiş uygulama stilleri sentetik bağlamla açılır. Klavyeyle ana düğmeye ulaşma, ekranda görünürlük, odak döngüsü ve Escape sonrası açma düğmesine dönüş kontrol edilir.

Bu bir bileşen provasıdır. Gerçek hesap, veri gönderimi, fiziksel cihaz, ekran okuyucu ve tam sayfa yakınlaştırması kapsam dışındadır. Sabit piksel değerleri kök yazı ayarıyla büyümez.

## Sonuç

[Chromium kontrolünde](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53268143750) 12/12 senaryo ve 2.130 test geçti. Bu çalışmanın tip denetiminde bulunan öğe türü hatası için odak listesinde HTMLElement türü açıkça belirtildi.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
