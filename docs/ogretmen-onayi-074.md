# 074 · Öğretmen onayı ve geçmiş çalışma

23 Aralık 2026 · [Uygulama sürümü d46cba1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d46cba1c4a3a81123cd8996dca44a3d228169b7d) · Yalnızca staging

## Öğretmen akışı

Ödevleri Yönet ekranında henüz teslim edilmemiş uygun bir ödevde **Doğrudan onayla** seçilir. **Onayı geri al** önceki çalışma durumunu geri getirir. Öğrencinin teslim ettiği ödevde normal onay ve geri alma korunur. Öğretmen kararı öğrencinin yerine soru çözümü, test ilerlemesi veya teslim zamanı oluşturmaz.

**Geçmiş çalışma ekle** ile öğrenci, ders ve tarih seçilir. Kitapsız çalışmada açıklama gerekir. Atanmış bir kitap seçilirse izinli ilk ve son sayfa girilir. Bugünden ileri tarih kabul edilmez. **Onaylı kaydet** tek işlemde onay kaydı ve denetim izi oluşturur. Yeni ödev bildirimi gönderilmez. Geri alma çalışmayı planlanmış duruma getirir.

## Doğrulama

- Altı dosyada 66 hedefli test ve TypeScript kontrolü geçti. İlk denemede tamamlandı durumu ile teslim edilmedi bilgisini birlikte taşıyan tutarsız örnek yakalandı. İstemci, doğrudan onayı uygun bekleyen durumlarla sınırlayacak şekilde düzeltildi.
- Geçici PGlite veritabanında ortaokul ve lise için doğrudan onay, geri alma, test ödevi, normal teslim, yetkisiz öğrenci, eski durumla tekrar, kitaplı ve kitapsız geçmiş çalışma, yinelenen istek, ileri tarih ve sayfa sınırı kontrolleri geçti. Prova yerel şemanın özel öğretmen kapsamı işlevini kullandı. İşlem geri alındı, geçici ödev sayısı sıfırlandı. Geri dönüş SQL’i ayrıca sınandı.
- [Veritabanı kaydı](../DATABASE_CHANGES.md) · Test projesinde üç işlev değişti. 47 ödevin içerik özeti ve altı tablonun sayıları eşleşti. Mevcut atamalarla yapılan salt okunur kontrolde görünen 39 ortaokul ödevinin 19’u doğrudan onaya uygundu. Lise için mevcut listeden sonuç dönmedi. İki kademe sentetik verilerle sınandı.
- [Test adresi](https://lgs-ogrenci-takip-staging.vercel.app) · Dağıtım dpl_CoDNhVu9dCbTVuk36jWhsyQH4w6A READY, iki sağlık uç noktası HTTP 200. Chrome’da ortaokul masaüstü ve lise telefon genişliğinde doğrudan onay, geri alma, açıklamalı çalışma ve kitaplı sayfa girişi geçti. Gerçek arayüzde sentetik kullanıcı ve API yanıtları kullanıldı. Gönderilen işlem yönü, ödev kimliği, çalışma tarihi ve kaynak bilgisi kontrol edildi.
- Mevcut hesaplarla uzak veritabanına ödev yazılmadı. Tam otomatik test paketi ve canlı deneme yapılmadı. Canlı yayın ayrıca onay gerektirir.
