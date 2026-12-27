# 146 · Yayın öncesi yedek ve geri dönüş kontrolü

27 Aralık 2026 · [Staging 1f35143](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1f35143dee548eb5210f7e5aa4c6528a92231802) sabit test adresinde READY. **146 açık. 147 başlatılmadı.** Kullanıcı 145’i atladı, hedef şemada ileri ve geri prova yapılmadı. Bu karar yayın izni vermiyor.

## Kanıtlar

- [114](yedek-114.md) veri anı 26 Aralık 2026 18.08.41 UTC. Yerel şifreli arşiv 5.756.589 bayt, envanter 7.951 bayt. İki SHA-256 da 114’teki değerlerle eşleşti. Manifest ve doğrulama aracı mevcut. Anahtar açılmadı. Ayrı harici kopyalar teyit edilmedi.
- [115](yedek-115.md) raporunda 51 tablo ve 5.675 satırın, 202 işlevin ve bir PDF’nin (91.316 bayt) yalıtılmış doğrulaması var. Bu adımda geri yükleme tekrarlanmadı. [123](aktarim-kaniti-123.md) sonrasında 14 aktarımdan 10’u hâlâ belirsiz. Tür tahmin etme. Bağımsız kaynak listesiyle [105](kurtarma-dogrulama-105.md) ve standart kurtarma kabulü gerekli.
- Canlıya erişilmedi. Yedekten sonraki yazmalar, güncel Storage envanteri ve canlı dağıtım doğrulanmadı. [113](ortam-karsilastirma-113.md) 26 Aralık’ta e2d01d1 ve dpl_EyXexKHUERr24GfWnvw5Nqis5Dok kaydetti. Bu tarihsel referans güncel geri dönüş hedefi olarak onaylanmadı.
- [143-A](sql-143-a.md) ve [144](paneller-144.md) yalıtılmış kanıtları hedef şemada geri dönüşü kapsamıyor. 111 geçmiş farkı nedeniyle geçişi otomatik tekrarlama.

## Sorumluluk ve durdurma koşulları

Yayın kararı ve bakım aralığı, teknik geçiş ve geri dönüş, yedek ve anahtar erişimi, kullanıcı desteği için bu sürüme özel sorumlu teyidi bulunamadı. Kişi ataması yapılmadı.

1. [Yayın prosedürü](../DEPLOYMENT.md) uyarınca bakım aralığını, kesin adayı, önceki çalışan dağıtımı ve uyumlu SQL kapsamını teyit et. İzinli kapsamda yayın anına uygun yedek ve geri yükleme kanıtı sağla. [094](yonetici-erisim-094.md) yönetici erişimi ve özel destek kanalını teyit et.
2. Yeni yazmaları durdur ve kilit bekleyenler dahil başlamış işlemlerin bittiğini doğrula. [100](kilit-provasi-100.md) uyarınca tek başına tablo kilidi yeterli değil. Kayıt, ilişki, yetki veya işlev farkında dur.
3. [099](geri-donus-korumasi-099.md) kapsamında toplu geri dönüşte güncel 074 denetimini aynı işlemde önce çalıştır. Eksik görünürlük, kilit hatası, P7101 veya P7099 halinde işlemi geri al, işaretleri koru ve eski yazma yolunu açma. Bağlantı kesilirse geçmişi kontrol et. Tamamlanmış şemada uygulama uyumluluğu kanıtlanmadan sürümü geri alma. Yeni kayıtları eski yedekle ezme.
4. Eksikler kapanmadan ve sürüme özel açık onay alınmadan main, SQL veya canlı yayın işlemi başlatma.
