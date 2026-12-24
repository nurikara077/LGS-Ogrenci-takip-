# 072 · Excel ve PDF sonuç girişi

23 Aralık 2026 · **Son kabul geçti.** [075 düzeltmesi](pdf-kayit-075.md) sonrasında 072 tamamlandı.

## Son kabul

[Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) · staging 2bad1d6 · Vercel dpl_DtdGH5qQ9ts24MzJ6mWs3EHEg6v2. 1b78129 ile 2bad1d6 arasındaki fark yalnızca belgelerdi. İki sağlık uç noktası da HTTP 200 döndü.

- Chrome’da ortaokul sonuç girişinde Excel ve PDF için iki alanın da boş olması, yalnızca adın eksik veya boşluk olması ve yalnızca tarihin eksik olması sınandı. Önizleme açıldı, uyarılar gösterildi ve kayıt düğmesi pasif kaldı.
- Excel bilgileri tamamlandığında önizleme yeniden doğrulandı. PDF dosyası veya alanları değişince eski önizleme kaldırıldı. PDF’den algılanmış yalnız ad, yalnız tarih ve ikisi birlikte değiştirildiğinde yeni önizleme ile kayıt isteğindeki bilgiler eşleşti. Açık onay öncesi yükleme veya kayıt isteği çıkmadı.
- Yedi dosyada 122 hedefli test ile TypeScript kontrolü geçti. Geçici test kopyasında dokuz ek senaryo geçti. İki biçimde de eksik bilgiler, boşluk ve geçersiz tarih sunucuda 400 ile reddedildi. Kayıt yordamı çağrılmadı. Algılanmayan PDF alanları tamamlanınca yordam doğru bilgilerle bir kez çağrıldı.
- Dağıtılmış arayüzde sentetik dosyalar ve API yanıtları, yalıtılmış sunucu testlerinde taklit veri deposu kullanıldı. Gerçek hesapla kalıcı içe aktarma, uzak dosya yükleme, tam test paketi veya canlı kontrolü yapılmadı. Uygulama ve mevcut kayıtlar değişmedi. #91 hakkında kapatma kararı verilmedi.

## İlk inceleme · 075 öncesi

İlk kabulde otomatik algılanan ad veya tarih değiştirildiğinde kayıt reddedildi. Aşağıdaki bulgular ilk sürüme aittir.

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
