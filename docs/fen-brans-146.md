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
- Oturumlu uzak tarayıcı kontrolü yapılmadı. Gerçek ödev kaydedilmedi. Görev 146 genel yayın koşulları nedeniyle açık.
