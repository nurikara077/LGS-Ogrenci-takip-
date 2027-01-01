# 210 · Yalnız statik dosyalar geciktiğinde mobil öğrenci açılışı

1 Ocak 2027 · Karşılaştırma sürümü 899093a. [Önceki tur](ogrenci-mobil-acilis-210.md) ile aynı hedef kare kullanıldı. Oturum ve diğer API yanıtlarına yapay gecikme eklenmedi.

## Dosya değişiklikleri

Öğretmen ana ekranı ve ödev sayaçları ilk pakette kaldı. [Ödev istekleri](../src/utils/teacherHomeworkRequest.ts) arayüzden ayrıldı. [Öğretmen alt ekranları](../src/components/teacher/TeacherSchoolPortalPreview.tsx) ilk kullanımda indiriliyor. Öğretmenin bu ekranlara ilk geçişinde ek istek gerekebilir. [Vite](../vite.config.ts) iki stil dosyasını birleştiriyor. Öğrenci açılışında JS ve CSS isteği dört yerine üç. Giriş, oturum ve yetki kuralları değişmedi.

| İlk açılış | Önce | Sonra |
| --- | ---: | ---: |
| App modülü | 576,80 kB | 457,53 kB |
| Tüm başlangıç JS ve CSS dosyaları | 921,01 kB | 801,59 kB |
| Aynı dosyalar gzip ile | 245,81 kB | 215,84 kB |

## Karşılaştırma

Yerel üretim derlemeleri, Chromium 156, sentetik öğrenci. Her deneme yeni tarayıcı bağlamında. Süre, gezinme başlangıcından “Haftalık ilerleme” metninin göründüğü kareden sonraki ilk kareye kadar ölçüldü. Aşağıdaki değerler ortanca milisaniyedir.

**Sabit gecikme.** HTML dahil her statik yanıta 80 ms eklendi. Sürüm sırası dönüşümlü, ikinci tur ters sırayla başladı. Genişlik ve sürüm başına iki turda toplam 20 açılış, genel toplam 120.

| Genişlik | Panel hazır | İlk içerik | En büyük içerik |
| --- | ---: | ---: | ---: |
| 320 | 562 → 574,5 | 276 → 274 | 572 → 586 |
| 390 | 562,5 → 546 | 272 → 272 | 574 → 558 |
| 430 | 581 → 574 | 276 → 282 | 594 → 588 |
| Tüm ölçümler | 566 → 559 | 274 → 280 | 578 → 574 |

320 px sonucunda 12,5 ms gerileme var. Aynı genişlikte ikinci tur tek başına 499,5 → 495 ms çıktı. Küçük farklar ve değişken sistem yükü nedeniyle tüm telefonlarda tutarlı bir hızlanma çıkarımı yapılamaz.

**Dosya boyutuna bağlı aktarım denemesi.** Statik yanıt başına 80 ms üzerine dosya boyutu / 500 bayt/ms eklendi. HTML, JS ve CSS için gzip boyutu kullanıldı. Her dosya bağımsız modellendi, paylaşılan hat veya gerçek telefon ölçümü değildir. Her genişlik ve sürümde altı açılış, toplam 36.

| Genişlik | Panel hazır | Kazanç |
| --- | ---: | ---: |
| 320 | 758 → 701 | 57 ms |
| 390 | 761,5 → 695 | 66,5 ms |
| 430 | 772,5 → 699 | 73,5 ms |

## Kontroller

- 156 öğrenci denemesinde HTTP, konsol veya sayfa hatası ve yatay taşma gözlenmedi. Oturum doğrulanmadan veri sorgusu başlamadı.
- 390 px öğretmen ana ekranında 80 ms sabit gecikmeyle 10 eşleştirilmiş denemede ortanca hazır olma süresi 517,5 → 451,5 ms. Kaynaklarım, Haftalık Plan, Raporlar ve Ödev Ver ilk girişte ilgili modülleri yükledi. Geri ile menüye dönüldü.
- [Başlangıç dosyası kontrolü](../scripts/check-startup-assets.mjs) App ön yüklemesini, birleşik stilleri ve ayrı öğretmen modüllerini denetliyor. App betiği engellenip yeniden denendiğinde öğrenci paneli açıldı. Süresi dolmuş oturum ve sekme değişimi kontrol edildi.
- Vite, TypeScript ve başlangıç dosyası kontrolü geçti. 15 dosyadaki 115 test ile ayrıca seçilen 9 kademe ve gezinme testi geçti. Tam paket çalıştırılmadı. ExcelJS büyük paket uyarısı sürüyor. Sırada fiziksel telefonda özellikle 320 px ilk çizimi ve öğretmen alt ekranlarına ilk girişi kontrol etmek var.

## 210 · 320 px tekrar ölçümü · 1 Ocak 2027

Aynı sentetik öğrenciyle, statik yanıt başına 80 ms bekleme ve gecikmesiz API koşulunda 899093a, 5f9fb6d ve tek kademede ara çizimi kaldıran yerel deneme karşılaştırıldı. Her sürüm için 18 açılışlık iki tur yapıldı. Altı olası sıralama dengelendi, ikinci turda sıra ters çevrildi. 108 açılışın sürüm başına 36 ölçümünden elde edilen ortancalar aşağıdadır.

| Sürüm | Panel hazır (ms) | Haftalık veri hazır (ms) |
| --- | ---: | ---: |
| 899093a | 567,5 | 481,5 |
| 5f9fb6d | 533 | 448 |
| Yerel deneme | 559,5 | 461,5 |

Önceki 12,5 ms gerileme tekrarlanmadı. Aynı koşulda mevcut sürüm önceki sürümden 34,5 ms daha erken hazır oldu. Deneme ise mevcut sürümden 26,5 ms daha geç hazır olduğu için uygulamaya alınmadı. Bu sonuç fiziksel cihazda hızlanma garantisi vermez. Tek kademe ve yenileme istek sayısını denetleyen tarayıcı testi eklendi. Sırada fiziksel cihaz kontrolü var.

## 1 Ocak 2027 · Cihaz testi ertelendi

Kullanıcı fiziksel telefon ve tablet kontrolünü erteledi. Yerel staging 4b03cda üzerinde öğrenci paneli, haftalık program, öğretmen görünümü ve kademe geçişlerini kapsayan 8 dosyada 93/93 test geçti. Bu tur yeni performans ölçümü veya kullanıcı kabulü sayılmaz.
