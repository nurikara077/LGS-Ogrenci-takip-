# 075 · PDF sınav adı ve tarih düzeltmeleri

23 Aralık 2026 · [Staging uygulaması 1b78129](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1b78129fc1d28db3a5391c7a000fdf4b2476f322)

## Davranış

[072 incelemesinde](sinav-yukleme-072.md) bulunan 409 hatasının nedeni, yöneticinin değiştirdiği değerlerin önizlemede kullanılması ve kayıt sırasında dosyadan okunan eski değerlere dönülmesiydi. [Kayıt işlevi](../api/_lib/examResultsRepository.ts) artık imzalı PDF önizlemesindeki kullanıcı girişlerini öncelikli olarak işler ve önizlemeyle karşılaştırır. Alanlar boşsa dosyada bulunan bilgiler kullanılır. Önizlemesiz eski işlemlerin davranışı korunur.

Yönetici adı veya tarihi değiştirdikten sonra **PDF’yi önizle** ile yeniden kontrol eder ve **Kontrol et ve kaydet** ile işlemi başlatır. Yeniden önizlenmeyen değişiklikler ve farklı PDF içeriği reddedilir.

## Kanıt

[Düzenli test paketine](../api/_lib/examResultsRepository.test.ts) yedi senaryo eklendi. Düzeltme öncesinde üç geçerli değişiklik 409 ile reddedildi. İki eski önizleme denemesi ise kayıt yordamına kadar ilerledi. Düzeltme sonrasında yedi dosyada 122 test ve TypeScript denetimi geçti.

| Durum | Sunucu işlevinin yalıtılmış test sonucu |
| --- | --- |
| Yalnız ad, yalnız tarih, ikisi birlikte | Her senaryoda yeni değerlerle tek kayıt çağrısı |
| Otomatik okunan değerler değişmedi | Tek kayıt çağrısı |
| Son önizlemeden sonra ad veya tarih değişti | İki durumda da 409, kayıt çağrısı yok |
| Önizlenen dosya değişti | 409, kayıt çağrısı yok |

[Test sitesi](https://lgs-ogrenci-takip-staging.vercel.app) dağıtımı dpl_HMaaLRPP7HSmXD5nCDBXcfePcjp4 READY. İki sağlık isteği HTTP 200 döndü. Chrome’da Excel ve PDF eksik bilgi kontrolleri ile üç PDF düzeltme senaryosu geçti. İki alanın birlikte değiştiği denemede ilk 8 saniyelik bekleme süresi aşıldı. Aynı senaryo daha uzun bekleme sınırıyla ayrı çalıştırıldığında geçti.

Dağıtılmış arayüzde sentetik dosyalar ve API yanıtları kullanıldı. Son önizleme ve kayıt isteklerinin alanları, önizleme kimliği ve dosya özeti karşılaştırıldı. Sunucu işlevi yerel testlerde denendi. Gerçek Storage yüklemesi veya uzak veritabanına sınav yazımı yapılmadı. Tam test paketi çalıştırılmadı. Canlı değişmedi.

## Devam

075 tamamlandı. [072 son kabulü](sinav-yukleme-072.md) geçti. 058 temizlik değerlendirmesi açık. #91 kapatılmadı. Silme, birleştirme ve canlı yayın işlemleri için ayrı onay gerekiyor.
