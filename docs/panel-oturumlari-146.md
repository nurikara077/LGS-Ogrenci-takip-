# 146 · Staging oturumlarıyla panel kabulü

28 Aralık 2026 · [Staging 0c60971](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/0c60971029096226cb64885d305395178eb14512) · [Test adresi](https://lgs-ogrenci-takip-staging.vercel.app) bu sürümde READY doğrulandı. [Yerel otomatik kontroller](aday-testleri-146.md) ayrı değerlendirildi.

## Gerçek oturumlarda gözlenenler

- Öğretmen hesabında ortaokul öğrenci araması ve ödev yönetim listesi açıldı. Lise seçilince önceki liste kapandı. Lise öğrenci araması ve ödev yönetimi açıldı. Ödev ver formu sınıf seçilmeden görüntülendi. Hiçbir kayıt gönderilmedi.
- Yönetici hesabında iki kademede öğrenci, sınıf ve öğretmen listeleri açıldı. Öğrenciler ekranında ortaokuldan liseye geçince sınıf filtresi yenilendi. Öğrenci sayıları sırasıyla 9 ve 1, öğretmen hesabı sayıları 1 ve 1 olarak görüntülendi.
- Her iki oturumda çıkıştan sonra giriş ekranı görüntülendi.

## Sınıf sayısındaki fark

Yönetici ana sayfası 8 sınıf gösterdi. Listelerde 3 ortaokul ve 4 lise sınıfı vardı. Staging üzerinde salt okunur toplu sorgu bu yedi aktif sınıfa ek olarak bir pasif lise sınıfı olduğunu doğruladı. [Ana sayfa](../src/components/admin/InstituteDashboard.tsx) sınıfları kuruma göre sayıyor. Sayılar arasındaki fark pasif sınıfla açıklanıyor. Kartta toplam ve aktif sayılarının ayrıştırılması önerilir. Bu turda uygulama değiştirilmedi.

## Kapsam

Öğrenci girişine geçilirken çalışma ortamı çevrimdışı oldu. Öğrenci oturumu açıldığı doğrulanmadı. Öğrenci paneli, Ödevlerim, Bekleyen filtresi, kaynaklar ve çıkış kontrolü bekliyor. Bu durum uygulama hatası olarak sayılmadı.

Kayıt ekleme, düzenleme, silme, parola sıfırlama veya bildirim okuma işlemi yapılmadı. Normal giriş ve çıkış oturum işlemleridir. Tüm veritabanının öncesi ve sonrası karşılaştırılmadı. Canlıya erişilmedi. 115 ve 146 açık, 147 başlatılmadı.
