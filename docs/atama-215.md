# 215 · Öğretmen ödevinde kayıp yanıt ve tekrar deneme

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

Önceden sınıf formunun hata düğmesi kitap seçimini temizliyordu. Artık seçenekleri yenileme ve sonucu belirsiz gönderimi tekrarlama ayrı işlemlerdir. [Ortak gönderim denetimi](../src/components/teacher/useAssignmentDelivery.tsx) kaynaklı ve kitapsız bireysel ödev, sınıf ve paket atamasında çalışır. Geçmiş çalışma ekleme akışı kapsam dışıdır.

- İlk tıklamada gönderim kilitlenir. Yanıt kaybolursa, sonuç doğrulanamazsa veya 15 saniye dolarsa kendiliğinden yeni istek gönderilmez. Öğretmen alıcıları ve pakette beklenen toplamı görür. Aynı gönderimi tekrar dene düğmesi doğrulanmış ilk içeriği ve işlem kimliğini kullanır.
- Öğretmen yetkisi ve hedef kapsamı sunucuda tekrar kontrol edilir. HTTP 400, 401, 403 ve 409 durumlarında başarı gösterilmez. Yeni denemede önceki başarı bildirimi temizlenir.
- Sınıf konu seçiminde sunucu öğrenci bazında kapsam sağlıyorsa seçili testlerin hangilerinin kimde eksik olduğu gösterilir. Yalnız sayı varsa öğrenci adı tahmin edilmez. Konu atamasında yeni kayıt açılmayan öğrenci sayısı ayrıca belirtilir. Yanıtın gelmemesi, listelenen öğrencilerin kesinlikle ödev almadığı anlamına gelmez.
- Tekrar ekranı geçicidir. Kapatma, sayfa yenileme veya kademe değişiminden sonra yeni atama oluşturmadan ödev listesini kontrol edin. Kalıcı tarayıcı depolaması eklenmedi.

## Yerel doğrulama

[Tarayıcı testleri](../src/tests/scope-transitions-133.browser.test.ts) iki hedefli turda 7 + 1 geçti. Sentetik sunucu ilk kayıttan sonra yanıtı kesti. İlk gönderimde ve tekrarda çift tıklama yalnız birer istek üretti. Dört kayıt yerine üç bildiren paket yanıtı kabul edilmedi. Zaman aşımından sonra HTTP 403 denemesi başarı göstermedi. İki öğrencide eksik testler sırasıyla 3 ve 2, 3 olarak doğrulandı. Ödev, paket, API ve branş kontrollerinde 51/51 geçti. Toplam 59 hedefli test. Tam paket, fiziksel cihaz ve gerçek hesap sınanmadı.

| Senaryo | Alıcı | Kişi başına | Tekrar sonrası toplam |
| --- | ---: | ---: | ---: |
| Sınıf soru hedefi | 2 | 1 | 2 |
| Bireysel sayfa hedefi | 1 | 1 | 1 |
| Sınıf paketi | 2 | 2 | 4 |
| Kitapsız bireysel ödev | 1 | 1 | 1 |

[Bellek içi SQL testi](../tests/sql/assignment-retry-215.cjs) ilk üç satırı kapsıyor. Proje kökünde @electric-sql/pglite ile node tests/sql/assignment-retry-215.cjs çalıştırılır. advanced_school_homework.sql içindeki iki yazma işlevi, sentetik şema ve yetki yardımcılarıyla çalıştı. İki öğrenciye 4 ve 3 ödev, toplam 7 bildirim, 1 paket ve 4 paket parçası kaydedildi. Tekrarlar sayıları değiştirmedi. Aynı kimlikle farklı içerik ve eksik sınıf listesi reddedildi. İkinci parça geçersiz olduğunda ilk parça da geri alındı. Kitapsız bireysel ödev yalnız tarayıcı tablosuna dahildir.

TypeScript kontrolü ve üretim derlemesi geçti. 500 kB üzeri paket uyarısı sürüyor. Uzak veri ve şema değişmedi. Sıradaki görev 216 · Açık ekranda yetki değişimi.
