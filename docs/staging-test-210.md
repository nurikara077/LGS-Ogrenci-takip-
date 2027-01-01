# 210 · Staging aktarımı ve altı kabul senaryosu

> [210 · Yönetici kademe geçişi](yonetici-kademe-210.md) · 3b336ea · Eski kademe istekleri giderildi. Staging kontrolü ve iki işçili tam test turu 2064/2064 geçti.

> [210 · Yayın hazırlığı](yayin-hazirligi-210.md) · 1 Ocak 2027 · Yayını bekletin. SQL geçmişi, kurtarma ve kullanıcı kararları açık. 211 başlamadı.

> [210 · Eksik TYT tekrar testi](gercek-oturum-210.md) · 202e603 · Eksik TYT panel hatası staging’de kapandı. 36 test ve gerçek öğrenci oturumuyla tekrar doğrulandı.

> [210 · Gerçek oturumlar](gercek-oturum-210.md) · 1 Ocak 2027 · Staging tarayıcı kontrolleri 6/6 geçti. Geçici erişimler kapatıldı. Kullanıcı kararı 0/6, yayın onayı yok.

### İlk tur · Ek kontroller öncesi

- K1 · Liseden ortaokula geçildi. Bugün 0 (boş gün mesajı), geciken 1, öğretmen onaylı 11. Kartlar doğru filtreleri açtı, liste sayıları eşleşti. Geciken başlığı onaylılarda yoktu. LGS net grafiği ve ders tablosu açıldı.
- K2 · 28 Aralık–3 Ocak planında 1 görev ve 0 onay, kaynaklarda 2 kitap (0/484 sayfa) görüldü. Liste 2 kitap gösterdi. TYT, AYT ve YDT ayrı seçildi. Her biri boş sonuç gösterdi. Dolu sonuçta net ve belge puanı ayrımı bu profilde sınanamadı.
- K3 · Gerçek öğretmen oturumunda 320×568 boyutunda öğrenciler (9), kaynaklar (5/5), haftalık plan, raporlar ve sınavlar açıldı. Yükleme sonrası beşinde de scrollY 0 px, yatay taşma yok. Geri dönüşler çalıştı.
- K4 · Lise 9-A Matematik, 1 aktif alıcı. Serbest → Sayfa → Serbest geçişinde açıklama korundu. Ortaokula geçince LGS analizi açıldı. Yeni formda 8A/8B seçenekleri vardı, sınıf seçilmemişti, lise taslağı görünmedi. Ödev gönderilmedi.
- K5 · İki kademeli kurum yöneticisiyle ortaokulda 3 sınıf, 9 öğrenci, 13 kaynak görüldü. 8A ad düzenlemesinden 8B detayına geçildi (2 öğrenci, 1 branş öğretmeni, 6 kaynak). Listeye dönünce düzenleme kapandı. Veri Yönetimi → Kaynaklar → Geri çalıştı. Raporlarda 8B ve 9-A seçilebildi. Yalnız ortaokul yetkisiyle lise izolasyonu ve önceki onayın temizliği bekliyor.
- K6 · Lisede 4 sınıf, 1 öğrenci, 8 kaynak. Panel toplamı 7 sınıf ve 10 öğrenciyle eşleşti. Aynı öğretmen iki listede yer aldı, kurum toplamında bir kez sayıldı. İki kademeli yönetici sıfırlama düğmesini gördü, işlem başlatılmadı. 03.10.2026–01.01.2027 için TYT, AYT ve YDT analizlerinde 1 yetkili öğrenci, karşılaştırılabilir kayıt yok, sıfır ortalama gösterilmedi. Yalnız lise yetkisiyle düğmenin gizlendiği ayrıca sınanmalı.

> [K3 tekrar testi](k3-staging-210.md) · 502fdf9 staging · Teknik kontrol 6/6, kullanıcı onayı 0/6. Öğretmen ana panelinden açılış sorunu giderildi. Aşağıdaki bulgular önceki ölçüme aittir.

1 Ocak 2027 · [Test adresi](https://lgs-ogrenci-takip-staging.vercel.app) · [Aktarım öncesi rapor](staging-kabul-210.md)

**Teknik sonuç** · Altı senaryo çalıştırıldı. Beşinde denenen adımlar geçti. K3’te başlangıç konumu sorunu tekrarlandı. Gerçek kullanıcı kararı 0/6. Canlı yayın onayı yok.

## Dağıtım ve kapsam

- Yalnız staging dalı 4b7f2bc sürümünden [2b03ceb](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2b03ceb21ad8c174a7757df9ecae24ea17c026fe) uygulama sürümüne ilerledi. 107 kaynak, test ve SQL dosyası. Vercel staging adresinde dpl_563spxXKK9UDShVVZAxRduUST5sU READY doğrulandı. Sonraki belge kaydı uygulama içeriğini değiştirmez.
- Supabase hedefi yalnız lgs-takip-staging projesi. CLI bu projenin varsayılan dalını production olarak etiketler. Canlı uygulama ve canlı veritabanına erişilmedi.
- 20261230094500 ile 20261231140000 arasındaki 19 dosya sıralı şekilde iki kez ROLLBACK ile denendi. 10 mevcut işlevin önceki tanımları depo dışında yerel olarak kaydedildi. Dosyalar tek işlemde uygulandı. Toplu db push yapılmadı ve Supabase geçiş geçmişine ayrıca satır eklenmedi. Bu 19 dosyayı yeniden yürütmeden önce şema ile geçmişi uzlaştırın.
- Önce ve sonra 13 kullanıcı, 11 öğrenci profili, 51 görev, 26 çalışma ve 20 sınav sonucu vardı. Sayı eşitliği içeriklerin tamamının eşitliğini ispatlamaz. İletişim izinleri ve ret arşivi tabloları ile ret tetikleyicisi doğrulandı. Seçilen altı işlev için anonim ve authenticated rollerine doğrudan yürütme izni açılmadı.

## Kanıt yöntemi

Vercel koruması değiştirilmeden staging adresinden yetkili bağlantıyla alınan 64 JS/CSS dosyası yerel derlemeyle bayt düzeyinde eşleşti. Chromium’da dağıtılan HTML, JS ve CSS kullanıldı. Tarayıcıdaki oturumlar ve API yanıtları sentetikti. Ekranlarda 29 Aralık sabit test tarihi kullanıldı. Test ortamındaki gerçek veritabanı işlevleri ayrı bir salt okunur işlemde sunucu rolüyle denendi. Oturum açmış kullanıcıyla uçtan uca kabul yapılmadı.

| Kod | Rol ve kademe | Sonuç | Gözlem |
|---|---|---|---|
|K1|Öğrenci · Ortaokul|Teknik kontrol geçti|Bugün 0, geciken 1, öğretmen onaylı 1. Üç sayaç listeyle eşleşti. Onaylı görev gecikmiş listede görünmedi. LGS sonuçları açıldı.|
|K2|Öğrenci · Lise|Teknik kontrol geçti|Plan ve kaynaklar açıldı. Sonuç yokken sıfır gösterilmedi. TYT 86, AYT 51,5 ve YDT 54,25 net. Örnek belge puanı 412,34567 ayrı gösterildi.|
|K3|Öğretmen · Ortaokul|Açık bulgu|320 px genişlikte öğrenciler 201, kaynaklar 733, plan 202 ve raporlar 274 px aşağıdan açıldı. Geri dönüş çalıştı. Yetki dışı kademeye ait öğrenci gözlenmedi.|
|K4|Öğretmen · Lise|Teknik kontrol geçti|Yetkili sınıf ve dersle serbest ödev taslağı girildi. Ortaokula geçilince taslak alanı kapandı ve LGS analizi açıldı. Ödev gönderilmedi. Yetkisiz alıcı denetimi önceki 191 ve 209 testleriyle destekleniyor.|
|K5|Yönetici · Ortaokul|Teknik kontrol geçti|Tek kademe örneğinde şube, öğrenci, rapor ve veri yönetimi açıldı. Şube detayından dönüşte eski düzenleme temizlendi. Kaynaklar kısayolundan dönüş çalıştı. Önceki onayın temizliği için 203 testi ek kanıt.|
|K6|Yönetici · Lise|Teknik kontrol geçti|İki profilli öğretmen bir kez sayıldı. Öğretmen şifresi sıfırlama düğmesi tek kademede yok, iki kademede var. Katılımcısız sınav raporu açıldı. Parola değiştirilmedi.|

İlk denemede şube metni seçicisi ve taslak giriş adımı düzeltildi. İki kademe örneğindeki sıra ve sınav türü yanıtları test verisinde düzeltildi. Tekrarlarda uygulama kodu değiştirilmedi. K3’teki kaydırma değerleri bu koşuya aittir ve [207](gorsel-gezinme-207.md) ile aynı sorunu gösterir.

## Staging sunucu kontrolleri

- İki kademede öğrenci ilerlemesi ve haftalık plan, öğretmen öğrenci listesi ve haftalık rapor, yönetici sınıf ve öğretmen dizinleri doğru kademeyi döndürdü. 12/12 okuma başarılı.
- İki kademede öğrenci kimliği eşleşmesi, kaynak kapsamı, öğretmen listesi izolasyonu, sınıf detayı ve sınav analizi kontrolleri geçti. Yanlış kademede istenen yedi aktif şubenin yedisi reddedildi. Staging API’sinde oturumsuz yönetici erişim isteği HTTP 401 döndürdü.
- Mevcut etkin test yöneticisi iki kademeye yetkili. Tek kademe örnekleri sentetik arayüzde sınandı. Test hesabı izinleri değiştirilmedi. Yeni ödev, sınav veya parola kaydedilmedi.

## Açık kararlar

K3 başlangıç konumu ve [206 mobil bulguları](mobil-kontrol-206.md) açık. Test ortamında yetkili katılımcıların gerçek oturumlarıyla gözlem ve kararları ayrıca kaydedilmeli. [209](yalitilmis-kontrol-209.md) performans ve LIMITED kurtarma sınırı ile 151 harici kopya takibi sürüyor. 211 başlatılmadı.

Gerekirse test dağıtımını durdurup önceki staging uygulaması 4b7f2bc ile SQL uyumluluğunu kontrol edin. Önceki işlev tanımlarını bağımlılık sırasıyla yalnız staging’de geri alma provasında sınayın. Yeni izin ve karar arşivi kayıtlarını silmeyin. Uygulama geri dönüşü veritabanını otomatik geri almaz.
