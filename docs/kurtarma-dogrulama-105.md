# 105 · Mevcut kurtarma aracında çoklu PDF ve sınav bağlantıları

24 Aralık 2026 · [Başlangıç sürümü d8f7ce9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d8f7ce907bfdceff5f2ef470b535394e36b9eda3) · Staging dalındaki [restore.cjs](../database/recovery/restore.cjs) güncellendi. Ayrı araç oluşturulmadı. [104](kurtarma-kapsami-104.md) bulguları için sentetik kontroller geçti. Gerçek paketin tamlığı ve güncel geri yükleme açık.

## Kullanım ve sonuç sınırı

- Önceki anahtar argümanı ve isteğe bağlı --export dizini korunuyor. Tek PDF için document.pdf, çoklu PDF için storage.json sırasıyla document-1.pdf, document-2.pdf kullanılır. Nesne yolları yerel dosya adı yapılmaz. Yalnız açıkça istendiğinde yeni bir dizine şifresiz çıktı yazılır. Mevcut dizini kullanma.
- Envanter verilmediğinde araç paket içindeki nesne, dosya, sınav yolu, boyut, PDF işaretleri, SHA-256 ve ETag kontrollerini yapar. LIMITED uyarısı kaynak tamlığının doğrulanmadığını belirtir. Dosyasız aktarımın türü kanıtsızsa veya envantersiz paket boşsa işlemi durdurur.
- Daha kapsamlı denetim için aynı komutun biçimi `node restore.cjs ANAHTAR --inventory ENVANTER.json`. İsteğe bağlı --export en sona gelir. Bunlar yer tutucudur. Gerçek anahtar, envanter ve yedek depoya veya sohbete eklenmez. Araç bu listeyi üretmez. Aynı veri anına ait, güvenilirliği ve bütünlüğü bağımsız olarak doğrulanmış bir liste gerekir. Paket içeriğinden türetilen liste eksiksizlik kanıtı değildir.
- Envanter JSON nesnesinde sayısal version değeri 1 olmalı. files dizisindeki her nesne bucket, path, sayısal size (bayt) ve küçük harfli sha256 (ham dosya özeti) içerir. imports dizisindeki her kayıt id ve kanıtlanmış kind (PDF veya EXCEL) içerir. Her aktarım bir kez yer alır. Yalnız doğrulanmış boş kaynak için iki liste de boş olabilir. PASS inventory yalnızca verilen listeyle eşleşmeyi bildirir.
- Dosya eşleştirmesi exam-result-pdfs alanı ve tam nesne yoluyla yapılır. Başka depolama alanı reddedilir. Araç keyfî dosya türlerini doğrulamaz. Çok parçalı ETag ham MD5 kabul edilmez. Envanterli denetimde geçerli MD5 biçimindeki ETag ayrıca karşılaştırılır. PDF işaretleri sayfa okunabilirliğini garanti etmez.

## İlişkiler ve durma koşulları

[Uygulamanın](../api/_lib/examResultsRepository.ts) ortaokul kimlik yolu ve lise kurum/kullanıcı dizini kuralları korunur. pdf_sha256 sonuç özetidir. Dosya özeti olarak kullanılmaz. Envanterle birlikte oluşturucu hesabın kurumu, aktarım satırlarının ve sonuçların kurumu, kademesi ve aktarım kimliği kontrol edilir. Onaylı veya otomatik kaydedilmiş satır ile öğrenci sonucu bire bir eşleşmelidir. İnceleme bekleyen ve hariç tutulan satırlar için sonuç beklenmez.

Excel aktarımı PDF beklemez. Dosya yokluğundan Excel sonucu çıkarılmaz. Belirsiz tür, Excel ile çelişen dosya, eksik, yinelenen, fazladan veya bozuk içerik ve bağlantı uyuşmazlığı doğrulamayı durdurur. Hata kodu ilk saptanan sorunu belirtir. Dosya yolunu veya kişisel veriyi günlükte paylaşma.

## Kanıt ve açık işler

[Mevcut test dosyasında](../database/recovery/check-format.cjs) Node.js 24.24.0 ile yalnız 105 kapsamı çalıştı. `node --test --test-name-pattern='^105 ' database/recovery/check-format.cjs` sonucunda 18 test geçti. İki olumlu grupta tek PDF, iki kademe, Excel, boş kaynak ve dışa aktarım adları ile bayt sırası denetlendi. 16 ret örneği dosya ve kayıt tutarsızlıklarını kapsadı. Dışa aktarım bellek içi geri çağrıyla sınandı.

Gerçek ZIP ve anahtar kullanılmadı. Yeni yedek, ayrı program, uzak SQL, uygulama dağıtımı veya canlı erişimi yok. Mevcut paketlerin içine gömülü eski araç değişmedi. Şifreli farkı uygulama, tam veritabanı geri yüklemesi ve Storage hizmetine yazma bu kontrollerin dışında. [092](cevrimdisi-kontrol-092.md) ertelendi. [103 yayın kararı](yayin-karari-103.md) değişmedi.

106 önerisi, mevcut staging kodunda eski PDF ve Excel aktarım türlerini hangi kalıcı kayıtların güvenilir biçimde kanıtlayabildiğini incelemek. Kaynak türü kanıtlanamayan kayıtları otomatik sınıflandırma.
