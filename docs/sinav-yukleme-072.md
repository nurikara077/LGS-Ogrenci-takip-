# 072 · Excel ve PDF sonuç girişi

23 Aralık 2026 · İnceleme tamamlandı. Kabul kısmi. PDF’den algılanmış bir adı veya tarihi elle değiştirme senaryosunda kayıt reddediliyor. #91 açık bırakıldı.

## Kapsam ve yöntem

[Sabit test sitesi](https://lgs-ogrenci-takip-staging.vercel.app) · staging 6d27da2 · Vercel dpl_CRXRLrZVvrdatMVFo7rjbkAFzEMg · READY. Yönetici → Deneme Sonuçları → Ortaokul → Sonuç girişi. Lise ekranı CSV/TSV kullanıyor ve bu iki dosya biçiminin kapsamı dışında.

Chrome’da dağıtılmış arayüz, tarayıcıda üretilen sentetik XLSX ve PDF dosyaları ve sentetik yönetici yanıtları kullanıldı. Önizleme, yükleme ve kayıt istekleri tarayıcıda karşılandı. Gerçek dosya deposuna veya veritabanına yazılmadı. Sunucu davranışı ayrı yerel testlerle sınandı.

| Kontrol | Excel | PDF |
| --- | --- | --- |
| Ad ve tarih boş | Önizleme ve uyarılar var, kayıt kapalı | Önizleme ve uyarılar var, kayıt kapalı |
| Yalnız tarih eksik | Kayıt kapalı | Kayıt kapalı |
| Yalnız ad eksik veya boşluk | Kayıt kapalı | Kayıt kapalı |
| Eksik alanları doldurma | Kayıttan önce yeniden doğrulama, güncel önizleme kimliğiyle tek kayıt isteği | Değişiklikte eski önizleme kaldırıldı. Tekrar önizleme ve açık onaydan sonra yükleme ve tek kayıt isteği |
| Başarılı yanıt | Form temizlendi | Form temizlendi. Dosya değişiminde eski önizleme de kaldırıldı |

Önizleme aşamasında dosya yükleme ya da kalıcı kayıt isteği görülmedi. Yedi dosyada 115 hedefli Vitest testi geçti. Kapsam dosya türleri, Excel sütun eşlemesi, ayrıştırıcılar, önizleme, kayıt ve mükerrer kayıt korumaları.

## PDF düzeltme sorunu

[Sunucu kodunda](../api/_lib/examResultsRepository.ts) previewExamResultPdf girilen bilgileri önce kullanıyor. processExamResultPdf içindeki normal PDF kaydı ise dosyadan algılanan bilgileri önce kullanıyor. Böylece imzalı önizleme ile kayıt bilgileri farklı olabiliyor.

Yalıtılmış kopyada beş ek senaryo sınandı. PDF’den ad ve tarih algılanmadığında yalnızca birinin girilmesi iki ayrı denemede 400 ile reddedildi. İkisi de doldurulduğunda doğru bilgiler tek seferlik kayıt yordamına iletildi. Otomatik algılanmış adın veya tarihin değiştirilmesi iki ayrı denemede yeniden önizlemeye rağmen 409 verdi. Bu iki test hatayı yeniden üretmek üzere yazıldı. Kayıt yordamı çağrılmadı.

**Önerilen 075** · Önizleme ve kayıtta aynı ad ve tarih seçimini kullan. Ad, tarih ve ikisinin birlikte düzeltilmesini kalıcı testlerle doğrula. Eski önizleme, değiştirilmiş dosya ve mükerrer kayıt engellerini koru.

Uygulama kodu, uzak kayıtlar ve canlı ortam değişmedi. Tam test paketi, derleme ve gerçek hesapla kalıcı yükleme yapılmadı.
