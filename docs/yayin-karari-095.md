# 095 · Canlıya geçiş karar listesi

24 Aralık 2026 · **Karar: Yayını beklet.** Staging’de 086 bulguları kapandı. Güncel kurtarma, hedef SQL uyumu ve yönetici erişiminin uygulamalı doğrulaması açık. Bu sürüm için yayın onayı verilmedi. 095 değerlendirmesi tamamlandı, 058 yayın kabulü açık.

> Tarihsel karar. 096–102 sonrasında [güncel yayın kararı ve açık koşullar](yayin-karari-103.md) geçerlidir.

## İncelenen sürüm

GitHub [staging 2a817ec](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2a817ecd152b14e64b52f5d36ab804488a861eac) ile [sabit test adresinin](https://lgs-ogrenci-takip-staging.vercel.app) READY dağıtımı dpl_BAZwQ77cKt2xcuQ12vqJFSmPmTAV eşleşti. 089 sonrasındaki 13 dosya farkının tamamı belgeydi. Uygulama ve paketler 085 sürümü adf25d0 ile aynı. Sonraki belge kaydı dal kimliğini değiştirir.

[Son yayın raporundaki](yayin-066-067.md) b2dd083 yalnızca tarihsel karşılaştırma noktasıdır. Bugünkü canlı sürüm, main, gerçek hesaplar ve veritabanları sorgulanmadı. Sağlık, tarayıcı, derleme ve SQL testleri tekrarlanmadı.

## Tamamlanan işler

| Kapsam | Kanıt ve sınır |
| --- | --- |
| Hesap güvenliği | [073](parola-duzeltme-073.md), [076](hesap-olusturma-076.md), [078](hesap-dizini-078.md), [058](parola-teslimi-058.md), [079](eski-parola-079.md) ve [080](oturum-yenileme-080.md) ile ilk giriş, hesap oluşturma, giriş öncesi dizin, tek gösterimli teslim, eski ortak parola reddi ve oturum yenileme testte doğrulandı. |
| Öğretmen ve öğrenci işlemleri | [074](ogretmen-onayi-074.md) öğretmen onayı ve geçmiş çalışma, [075](pdf-kayit-075.md) PDF kaydı, [081](ogrenci-kaynak-arama-081.md) kaynak araması ve [082](ogrenci-ilerleme-082.md) haftalık ve genel ilerleme testte tamamlandı. |
| Arayüz ve temizlik | [083](ogrenci-kartlari-083.md) dokuz görünüm, [084](arsiv-excel-084.md) arşiv ve Excel kararı, [085](temizlik-085.md) kod ve paket temizliği tamamlandı. İki sunucu yardımcısı korundu. |
| Kabul | [086](son-kabul-086.md) kapsamında 1.897 Vitest ve 12 panel kontrolü geçti. 19 tarayıcı senaryosuna [087](parola-testleri-087.md) ile düzeltilen üç senaryo eklendi. 22 senaryonun başarılı sonuçları iki koşudan geliyor. |
| Veritabanı | [088](gecis-uyumu-088.md) ile 074 iki şemada ileri ve geri sınandı. [089](rls-089.md) sonrasında taranan 50 staging tablosunda RLS etkin, 43 yanıt eşleşti. Üç boş tablonun dolu veri denemesi yalıtılmıştı. [090](yayin-kabul-090.md) üç bulguyu bu kapsamda kapattı. |

## Yayın öncesi açık kontroller

| Sıra | Durum ve risk | Kararı değiştirecek kanıt |
| --- | --- | --- |
| 1 · Kurtarma | **Kritik.** [091](kurtarma-hazirligi-091.md) ve [092](cevrimdisi-kontrol-092.md) kayıtlarına göre ZIP ve anahtarın ayrı saklandığı kullanıcı tarafından teyit edildi. Tarihsel ZIP doğrulaması ertelendi. 066–067 öncesi kopya daha sonraki değişiklikleri kapsamaz. Geri dönüşte yeni kayıtlar kaybedilebilir. | Yeni yedek almadan devam kararı korundu. Yayın öncesi güncel veritabanı ve Storage kapsamı, bağımsız kopya, ayrı erişilebilir anahtar ve yalıtılmış geri yükleme sonuçları doğrulanmalı. Eski ZIP’in başarılı kontrolü tek başına yeterli olmaz. |
| 2 · Hedef ve SQL | **Kritik.** [093](sql-gecis-plani-093.md) planı hazır. Hedefte eksik geçiş sayısı bilinmiyor. Toplu uygulama mevcut işlevlerle çakışabilir. Eksik çağrılar parola, arama veya ilerlemeyi bozabilir. | Ayrı erişim onayından sonra hedefi, sürümü, 057 ve 066–067 birleşik geçmişini, gerçek tanımları ve izinleri karşılaştır. Yalnız eksikleri 074 → 080 → 081 → 082 → koşullu 089 sırasıyla güncel yalıtılmış kopyada ileri ve geri dene. 074 için tek doğru şemayı seç. Eşdeğer RLS varsa 089’u atla. Kayıt özetleri ve erişim eşleşmeli. |
| 3 · Yönetici ve kullanıcı desteği | **Yüksek.** [094](yonetici-erisim-094.md) planı ve duyuru taslağı hazır. Gerçek yetkiler ve etkilenen hesap sayısı bilinmiyor. Eski ortak parola yöneticide de reddedilir. | Yetkili yönetici kişisel parolayla yeni oturumda iki kademeye ve hesap işlemlerine erişebilmeli. Özel teslim kanalı, destek sorumlusu ve erişim sorunu halinde başvuru yolu belirlenmeli. Toplu sıfırlama yapma. Yeni sürüme ait sayacı yayın öncesi koşul sayma. |
| 4 · Yayın yetkisi | **Bekliyor.** main güncellemesi otomatik dağıtımı başlatabilir. | Kesin aday sürüm, gerekli SQL listesi, önceki çalışan dağıtım, yazma aralığı ve geri dönüş sorumlusu kaydedildikten sonra bu kapsam için açık yayın onayı al. Salt okunur erişim onayı yayın yetkisi vermez. |

## Karar ve izleme

- **Bugün** staging ile devam et. 092 ertelenmiş kalsın. Yeni yedek, canlı sorgusu, main değişikliği, gerçek parola işlemi veya kullanıcı duyurusu yapılmadı.
- **Yayın sırasında** yalnızca onaylanan farkı uygula. İzin, kayıt, dosya bağlantısı veya gerekli işlev doğrulaması başarısızsa ilerlemeyi durdur. [093](sql-gecis-plani-093.md) geri dönüş sırasını izle. Yeni yazmaları koru. RLS’yi kapatma ve iptal edilen oturumları yeniden açma.
- **Yayın sonrasında** [yayın prosedürüne](../DEPLOYMENT.md) göre sürüm ve alan adı, sağlık, üç rol, iki kademe, oturumlar, değişen işlevler ve veri bütünlüğü doğrulanmalı. Kurum sayacı ile gerçek yeniden giriş teyidini ayrı izle. Ayrı yayın raporu ver.
- **Ayrı bakım** [058 ek taramasındaki](kod-taramasi-058.md) 94 kullanılmayan sembol tanısı 085 sonrasında yeniden sayılmadı. Standart TypeScript ve derleme geçti. Paket boyutu uyarısı sürüyor. Bunlar tek başına yayını durdurma gerekçesi olarak sınıflandırılmadı.

**Sonraki karar** · 096 için öneri, yalnızca ayrıca izin verilirse hedef sürümü ve beş SQL adayının gerekliliğini salt okunur incelemek. İzin yokken canlı erişimi başlatma. Bu inceleme kurtarma kanıtının yerini tutmaz.
