# 131 · Öğretmen paneli kabulü

27 Aralık 2026 · [Staging 89ea4b7](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/89ea4b761472791832898d5a5a4016acd2a1794f) · İşlev kontrolleri testte tamamlandı

## Ekranlar

- Yerel Chrome’da Öğrencilerim, Ödevleri Düzenle, Ödev Ver, Aktif ödevler, Kontrol bekleyen, Geciken ödevler, Tüm ödevlerim, Kaynaklarım, Haftalık Plan, Raporlar ve Deneme Sonuçları açıldı. Ana ekrana dönüş kontrol edildi.
- Ortaokuldan liseye geçişte önceki öğrenci kalktı. Öğrenci arama, boş liste, bireysel çalışma raporu ve günlük, haftalık, aylık dönem seçimleri doğrulandı.
- Sınıf, ders, kitap ve konu seçildiğinde bir test ve 12 soru gösterildi. Kontrol bekleyen örnek ödev ve onay seçeneği görüldü. Yazma işlemleri yalnız yalıtılmış SQL senaryolarında sınandı.
- Atamasız hesap, boş ödev, kitap, plan ve sınav listeleri kontrol edildi. Panel bağlantı hatasından sonra Tekrar dene çalıştı. Ödev, kaynak, hafta, rapor ve sınav istekleri hata verdiğinde Yenile ile geri dönüldü. Hatalı ödev yenilemesinde eski satır gizlendi ve başarılı yanıtta geri geldi.
- Seçili kademe için HTTP 403 sonrasında eski öğrenci görünmedi. Tekrar deneme atamasız duruma döndü. İlk benzetimde seçili kademeye boş kademe yanıtı verilince doğrulama hatası görüldü. Erişim reddi ayrıca 403 ile doğrulandı.

## Testler ve açık test bakımı

25 dosyada 154 hedefli test geçti. Test şeması salt okunur alındı. 50 tablo, 216 işlev ve 73 politikalı boş kopyada 14 özgün SQL senaryosundan 13’ü geçti. Etkin sınıf ve bireysel atamalar, pasif öğrenci, iptal edilen erişim, kurum ayrımı, seçili öğrencilere ödev, tekrar engeli, plan dağılımı, çalışma ve sınav raporları kapsandı. Sentetik işlemler geri alındı.

[management-scope.sql](../tests/sql/teacher-school-access/management-scope.sql) 76. satırda teslim öncesi doğrudan onayın reddini beklediği için başarısız oldu. [121](odev-yonetimi-121.md) ile aynı uyumsuzluk. Özgün testi değiştirmeden bellekte 074 ve 111 kurallarına göre doğrudan onay, eski durumla tekrarın reddi, geri alma, öğrenci portalından test teslimi, normal onay ve kısmi silme uygunluğu sınandı. İki kademe de geçti. Özgün test başarılı sayılmadı. Görev 143 öncesi bu testin beklentileri ve lise kademe bağlamı güncellenmeli.

## Devam noktası

Sabit test adresinde 89ea4b7 ve yalnız belgeleri değiştiren ara kayıt 55d63d5 READY doğrulandı. Uzak hesap oturumu, tüm test paketi ve derleme yapılmadı. Uygulama kodu ve uzak veriler değişmedi. Canlıya erişilmedi. Yeni sohbette güncel staging dalından AGENTS.md, TASKS.md ve PROJECT_STATUS.md okunmalı. Sırada 132 var. 115 açık.
