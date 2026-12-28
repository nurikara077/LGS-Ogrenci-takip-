# 146 · Fen Bilimleri · Basınç Test 37

28 Aralık 2026 · Yalnız staging. [İlk turdaki](tarayici-durum-146.md) genel hata yeniden üretildi.

## Neden ve karar

Dört soruluk Test 37 yayımlanmış ve altı öğrenci için katalogda açıktı. Sınıf ataması etkin, kitap derse uygun. Öğretmenin ana branşı farklı. Tüm sınıf ve altı ayrı öğrenci için geri alınan yedi çağrıda teacher_assignment_create aynı 42501 branş hatasını verdi. Arayüz tüm bu hataları genel mesajla gösteriyordu.

Yönetici sınıf ataması ve test oluşturma kurallarındaki ana branş şartı korundu. Ana branşı farklı öğretmen bu testi veremez. Bu işlem için uygun sınıf ve ders ataması bulunan Fen Bilimleri öğretmeni gerekir. Profil ve atama değiştirilmedi.

## Değişiklik

Seçenekler yüklenirken oturumdaki öğretmenin etkin profilleri kurum ve kademeyle sınırlı tek sorguda kontrol edilir. İstemciye her seçenek için yalnız uygunluk bilgisi eklenir. Uyumsuz derste test seçimi ve gönderimi engellenir. Paket formunda katalog testi devre dışı kalır. Diğer ödev türlerinin kendi kuralları geçerlidir. Form açıkken branş değişirse kayıt işlevinden gelen özgül hata güvenli bir açıklamaya çevrilir. Diğer erişim hataları bu sınıfa girmez.

## Kanıt

- Staging verisinde ortaokulda üç uygun ve bir uyumsuz, lisede bir uygun ve bir uyumsuz hedef bulundu. Provalar geri alındı. Dokuz tablonun birleşik içerik özeti önceki kontrolle aynı. SQL geçişi, izin değişikliği ve canlı erişimi yok.
- Yalıtılmış modelde Fen Bilimleri branşlı sentetik öğretmenle Basınç Test 37 için iki kademede oluşturma ve tekrar denetimi geçti.
- 16 dosyada 106 test geçti. Yerel Chrome, sentetik verilerle iki kademede form ve paket uyarılarını, ders geçişini ve sayfa seçimini doğruladı. TypeScript ve derleme başarılı, 500 kB paket uyarısı sürüyor.

## 28 Aralık 2026 · Gerçek öğretmen oturumunda kabul

[Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app/) · [3c0fb98](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/3c0fb98c914e03b648bfd1fb26886435a8d8df5c) READY.

| Kontrol | Ortaokul 8A | Lise 9-A |
| --- | --- | --- |
| Ana branş dışı ders | Fen Bilimleri | Türk Dili ve Edebiyatı |
| Test ödevi | Uyarı var, kitap seçimi yok, gönderim kapalı | Uyarı var, kitap seçimi yok, gönderim kapalı |
| Matematikte kısmen verilmiş konu | Çarpanlar ve Katlar / Üslü İfadeler, 26 test ve 206 soru | Sayılar, 30 test ve 426 soru |
| Paket | Katalog testleri yalnız Matematikte açık | Katalog testleri yalnız Matematikte açık |

Her iki kademede Matematik seçiminden branş dışı derse geçildiğinde kitap ve konu seçimleri kalktı. Paket formunda diğer beş tür seçilebilirdi. Lisede katalog testlerinden branş dışı derse geçişte sayfa aralığına dönüldü. Kademe değişiminde eski form kalmadı.

Ortaokulda ilk kutu etkileşiminin ardından Test 2 ve Test 3 birlikte seçimsiz göründü. Test 2 tek başına tekrar seçildiğinde toplam 24 test ve 186 sorudan 25 test ve 197 soruya çıktı. İlk etkileşimin nedeni belirlenmedi. Form yeniden açılıp doğrudan Test 2 kutusuyla iki kez tekrarlandığında yalnız Test 2 değişti. Her turda 26 test ve 206 soru, 25 test ve 195 soruya indi ve geri döndü.

Gönderim yapılmadı. Panel başlangıçtaki ortaokul görünümüne döndü. Test veritabanında dokuz tablonun birleşik içerik özeti önceki ölçümle aynı. Kod, izin ve şema değişmedi. Canlıya erişilmedi. Branş kabulü tamamlandı. 146 genel yayın koşulları nedeniyle açık.
