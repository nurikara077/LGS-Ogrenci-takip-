# 065 · Taşınabilir kurtarma provası

22 Aralık 2026 · [056 yedeği](yedek-056.md) · Yalnızca yerel çalışma

## Kapsam ve sonuç

Özgün yedeğin 31 bütünlük kontrolü geçti. Windows DPAPI yalnızca ilk dönüştürmede kullanıldı. [Dönüştürücü](../database/recovery/pack.cjs) özgün içeriği bellekte açtı ve bağımsız, rastgele 32 baytlık anahtarla [AES-256-GCM biçiminde](../database/recovery/format.cjs) şifreledi. Özgün dosyalar korundu. ZIP ve anahtar ayrı klasörlerde, depo dışında. Yeni yedekler bu işlemden otomatik geçmez.

ZIP yeni bir dizine açıldı. Kullanıcı profili ve uygulama dizinleri boş bir konuma yönlendirildi. Node dosya okuma izinleri açılan paket ve ayrı anahtarla sınırlandı. Proje, özgün yedek, eski anahtar ve hazırlık klasörüne erişim reddedildi. Yazma izni verilmedi. Bu kontrol aynı bilgisayarda yapıldı. Başka fiziksel cihaz veya yeni bir Windows hesabı denenmedi.

- [Kurtarma](../database/recovery/restore.cjs) paket içindeki Node 22.22.0 ve ayrı Node 24.22.1 ile PGlite 0.3.15 üzerinde geçti. Windows başlatıcısı da geçti.
- 51 tablodaki 5.648 satırın tablo özetleri eşleşti. 187 işlev ve 48 politika yeniden oluşturuldu. 91.316 baytlık tek PDF için sınav bağlantısı, SHA-256 ve ETag eşleşti.
- Yanlış anahtar gerçek pakette reddedildi. [Yedi biçim testi](../database/recovery/check-format.cjs) geçti. Sentetik verilerle dışa aktarma ve mevcut hedefe yazmayı reddetme doğrulandı. Gerçek veriler açık dosyalara çıkarılmadı.

## Kurtarma ve kalan risk

1. ZIP ve anahtarı ayrı, güvenli harici ortamlara kopyala. Aynı fiziksel diskteki yerel klasörler cihaz kaybına karşı yeterli değil. Anahtar kaybolursa bu paket açılamaz.
2. ZIP özetini ayrı tutulan ZIP-SHA256.txt ile karşılaştır. Eşleşiyorsa Windows x64 üzerinde ZIP'i tamamen aç ve anahtarı Dogrula.cmd üzerine sürükle. İki PASS satırını ve yukarıdaki sayıları doğrula.
3. Gerekiyorsa paketteki KURTARMA.md yönergesiyle yalnızca yalıtılmış şifreli diskte yeni bir klasöre dışa aktar. Başarısız çıktıyı kullanma. Özgün 056 yedeğini koru.

Bu paket 056 anındaki uygulama verilerini kapsar. Sonraki kayıtlar ve yönetilen Supabase hizmetinin tamamı kapsam dışıdır. Uzak bağlantı, SQL geçişi veya yayın yapılmadı. Harici kopyaların doğrulanması ve 056 son kabulü bekliyor.
