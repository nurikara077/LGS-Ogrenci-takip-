# 104 · Kurtarma aracının dosya ve kayıt kapsamı

24 Aralık 2026 · [Staging 7fb10a2](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/7fb10a2ace130c01ebe943e186f4318251d35bd8) · **İnceleme tamamlandı. Tüm dosyaların kurtarılabilirliği kanıtlanamıyor.** Gerçek bir dosyanın kaybolduğuna dair bulgu yok. [103 yayın kararı](yayin-karari-103.md) beklemede.

## Araç neyi doğruluyor?

- [Paketleyici](../database/recovery/pack.cjs) kendisine verilen Storage verisini dönüştürüyor. Kaynağı tarayıp tüm nesneleri kapsadığını doğrulamıyor. [Biçim](../database/recovery/format.cjs) paket bütünlüğünü denetliyor. Baştan dışarıda bırakılan dosyaları saptamak için bağımsız kaynak envanteri gerekir.
- [Kurtarma aracı](../database/recovery/restore.cjs) tek backup.t360 okuyor. checkPDF tam bir storage.objects satırı ve bir dosya bekliyor. Paket içindeki depolama alanı adını, yolu, en az bir eşleşen sınav kaydını, boyutu, PDF başlangıç ve bitiş işaretlerini, ETag ile MD5 eşitliğini ve dosya SHA-256 değerini kontrol ediyor. PDF sayfalarının açıldığını sınamıyor. Dışa aktarım tek document.pdf üretiyor.
- Bellek içi veritabanında paket tablo listesi ile şema karşılaştırılıyor. Kısıtlar ve yabancı anahtarlar yeniden kuruluyor. Satırlar, tablo özetleri ve işlev gövdeleri denetleniyor. Bunlar paketin kendi kayıtlarına dayanıyor. Storage bağlantısı için sınav yolundan dosyaya ters yönde tamlık denetimi yok. Yönetilen Storage hizmetine dosya geri yükleme sınanmıyor.
- [092](cevrimdisi-kontrol-092.md) ertelendi. Temel paketle şifreli farkı birlikte sınamak için paket yönergesi ve fark doğrulayıcısı gerekiyor. 065 aracı tek başına bu farkı uygulamıyor. Eski paketin başarısı güncel kapsamı göstermez.

## Sekiz odaklı gözlem

Node.js 24.24.0 ile değişiklik yapılmadan yalnız checkPDF bellekte çağrıldı. Her örnek bir kez çalıştı. Gerçek PDF yerine başlangıç ve bitiş işaretli sentetik baytlar kullanıldı. Kabul, yalnızca bu işlevin döndüğü anlamına gelir. Tam geri yükleme çalıştırılmadı.

| Sentetik girdi | Sonuç | Yorum |
| --- | --- | --- |
| Tek tutarlı örnek | Kabul | Temel kontrol çalışıyor |
| Boş envanter | Ret | Gerçekten boş kaynak da geçemez |
| İki tutarlı dosya ve iki karşılık | Ret | Çoklu dosya desteği yok |
| Dosya var, sınav kaydı yok | Ret | Bağlantının bir yönü kontrol ediliyor |
| Bir dosya, iki farklı sınav yolu | Kabul | İkinci yolun kayıp PDF mi yoksa dosyasız aktarım mı olduğu belirlenmiyor |
| Paket ve nesne aynı farklı depolama alanını gösteriyor | Kabul | Beklenen uygulama alanı bağımsız doğrulanmıyor |
| Dosyanın SHA-256 değeri yanlış | Ret | İçerik uyuşmazlığı yakalanıyor |
| Nesne var, dosya listesi boş | Ret | Tek dosyanın yokluğu yakalanıyor |

## Excel ve PDF ayrımı

[Uygulama](../api/_lib/examResultsRepository.ts) exam-result-pdfs alanını kullanıyor. Ortaokulda yol kimlik.pdf biçiminde. Lisede high-school altında kurum ve oluşturan kullanıcıdan türetilen dizin de var. [Lise tetikleyicisi](schema-recovery/staging/functions-education_private.sql) bu yolu kuruyor. Sadece dosya adıyla eşleştirme yeterli olmaz.

processExamResultExcel de PDF yüklemeden pdf_path üretiyor. Her dosyasız kaydı kayıp saymak yanlış uyarıya, her birini Excel saymak gerçek kaybın gözden kaçmasına neden olur. Her iki akışta da pdf_sha256 alanına standartlaştırılmış sınav sonucu özeti aktarılıyor. [056 bulgusu](yedek-056.md) ile uyumlu. Dosyanın ham bayt özetini bununla karşılaştırma.

## 105 için önerilen kabul koşulları

1. Mevcut 065 davranışını koruyan ayrı bir çevrimdışı denetim oluştur. Aynı zamana ait bağımsız kaynak listesi, storage.objects ve paket dosyalarını depolama alanı ve tam yol üzerinden çift yönlü karşılaştır. Kaynak listesi yoksa tamlık doğrulanamadı de. Boş kaynak için ayrıca beklenen dosya olmadığını doğrula.
2. Her dosyada boyut ve güvenilir ham SHA-256 eşleşmeli. ETag biçimi uygunsa ek kontrol yap. Yinelenen, eksik, fazladan ve tanımsız türleri ayrı raporla. Diğer depolama alanlarını sessizce atlama.
3. PDF için kademe, kurum, oluşturan, aktarım kimliği ve yol uyumunu, ilgili sonuç ve aktarım satırlarının bağlarını doğrula. PDF beklenen kayıt dosyasızsa dur. Excel olduğuna bağımsız kanıt varsa PDF arama. Türü kanıtlanamayan geçmiş kayıtları incelemeye ayır. Belirsizlik varken tam kabul verme.
4. Önce iki kademe, dosyasız Excel, belirsiz kaynak, farklı alan, eksik ve fazla dosya örnekleriyle çevrimdışı sına. Yalnız toplamları ve hata türlerini kaydet. Gerçek güncel kurtarma ve dosya erişimi için [091 koşulları](kurtarma-hazirligi-091.md) ayrıca geçerli.

Yeni yedek, anahtar okuma, paket açma, dışa aktarma, uzak veritabanı erişimi veya dağıtım yapılmadı. Uygulama ve kurtarma kodu değişmedi.
