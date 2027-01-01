# 210 · Öğretmen tablet düzeni ve öğrenci mobil açılışı

> [210 · Öğrenci mobil açılışı](ogrenci-mobil-acilis-210.md) · 1 Ocak 2027 · Oturum ve dosya gecikmeli testlerde 35,5–41 ms iyileşme. 100/100 hedefli test geçti. Yalnız dosya gecikmesinde kazanç doğrulanmadı. Fiziksel telefon ölçümü açık.

> [210 · Öğretmen yükleme kartları](ogretmen-yukleme-210.md) · 1 Ocak 2027 · 320 px kart kayması 12,78 → 0 px. 14 genişlikte 42/42 konum ve 17/17 hedefli test geçti. Fiziksel cihazda büyük yazı kontrolü açık.

1 Ocak 2027 · Önceki sürüm 794f658. Yerel üretim derlemeleri, Chromium 156 ve sentetik yanıtlarla karşılaştırıldı. Uygulama yetkileri, API sözleşmeleri ve veritabanı değişmedi.

## Öğretmen

768 × 1024 ekranda okul seçimi gelince ana içerik 76 px konumundan 93 px konumuna iniyor, altbilgi görünümden çıkıyordu. Öğretmen başlığı için ayrılan 64 px alan artık 1023 px genişliğe kadar geçerli. Panel yüklenirken 1199 px genişliğe kadar ana alan en az bir küçük ekran yüksekliğini koruyor. Kural veri geldiğinde kalkıyor.

| Genişlik (px) | 640 | 768 | 820 | 912 | 1023 | 1024 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Açılış kayma puanı | 0,0014 | 0,0011 | 0,0075 | 0,0054 | 0,0011 | 0,0034 |

Gezinme turunda her genişlikte tek açılış ölçüldü. 390 px de dahil olmak üzere 7 genişlik ve iki rolde Geri 14/14, İleri 14/14. İleri sonrası panel metni eşleşti. Yatay sayfa taşması ve öğretmen başlığında düğme çakışması yoktu.

## Öğrenci

İstekleri çizim öncesine çekme denemesi tutarlı hızlanma sağlamadığı için çıkarıldı. Tüm görevler ilk yanıtta varsa haftalık kart ve bugünkü görev sayısı aynı çizimde hesaplanıyor. Önceden önce yükleme metni gösterilip ikinci kez çiziliyordu. Eksik listelerde haftalık sayfalar yine ayrı isteniyor. Öğrenci, hafta ve kademe kontrolleri korunuyor.

## Doğrulama ekranı

[Öğretmen paneli](../src/components/teacher/TeacherSchoolPortalPreview.tsx) ilk açılışta güncel kademe ve öğrenci atamalarını sunucudan beklerken “Kademe ve öğrenciler doğrulanıyor…” durum metnini gösterir. Saklanan kademe yalnızca güncel izin listesinde varsa kullanılır. İlk yanıtın kademesi farklıysa ikinci bir istek gerekebilir. Başarısızlıkta ayrı hata ve tekrar deneme düğmesi vardır. Eski öğrenci verileri gösterilmedi ve bu akış değiştirilmedi.

## Test kapsamı

Vite, başlangıç dosyası kontrolü, TypeScript ve 10 dosyada 95/95 hedefli test geçti. Kademe geçişleri, haftalık sayfalama, bugünkü görevler ve panel hataları dahil. Tam paket ve fiziksel cihazlar sınanmadı. Büyük paket uyarısı sürüyor.

İki koşulda, her sürüm ve rol için altı yeni bağlamla 48 açılış izlendi. Panel hazır olduktan sonra 450 ms daha beklendi. Öğretmen 768 px kayma puanı her iki koşulun ortancasında 0,1079 → 0,0011 oldu. Öğrenci 390 px kayması 0,0009 olarak kaldı. Sayfa, konsol, HTTP veya yatay taşma hatası gözlenmedi. Bu turda başka testler de çalıştığından zaman karşılaştırması için ayrı öğrenci turu kullanıldı.

### Ayrı öğrenci turu

390 × 844, her hücrede altı açılış, dönüşümlü sıra, ortanca ms. İlk ölçüt DOM içinde haftalık ilerleme göründüğünde haftalık programın da yükleme metninden çıkmış olduğu ilk an. İkinci ölçüt [önceki rapordaki](acilis-210.md) ilerleme metni görüldükten sonraki kare. Bu iki ölçüt farklı anları izler.

| Statik dosya gecikmesi | Haftalık veri hazır | Önceki kare ölçütü |
| --- | ---: | ---: |
| Yok | 313,5 → 243,5 | 300 → 302,5 |
| 80 ms | 435 → 382 | 425 → 450,5 |

Önceki sürümde 12/12 açılışta geçici plan yükleme metni vardı, yeni sürümde 0/12. Haftalık içerik daha erken hazır oldu. Genel kare süresinde iyileşme doğrulanmadı. Sırada gerçek cihazda ilk çizim maliyetini ve gecikmeli ağda panel hazır süresini incelemek var.
