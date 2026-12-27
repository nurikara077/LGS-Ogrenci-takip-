# 144 · Ortaokul ve lise panel kabulü

27 Aralık 2026 · [41d18a9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/41d18a9d05eca5fd92f2d120e6ca7fc1a7693de8) ile [59f7e60](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/59f7e6068ef7a4bca33f39d59955f8142634f5bd) sabit test adresinde READY görüldü. Arada gelen [143-A](sql-143-a.md) için src, api, server.ts, Vite ayarı ve paket dosyalarında fark yok. Arayüz ilk sürümde, SQL kontrolü ikinci sürümde yapıldı.

## Kabul sınırı

Altı girişten çıkışa tarayıcı akışı ve bağımsız SQL kontrolleri geçti. Sınanan yollarda kritik bir panel hatası görülmedi. Uzak hesapla tarayıcı, gerçek API ve Supabase zinciri birlikte sınanmadı. Canlı yayın onayı verilmedi.

Supabase sağlayıcılı Vite derlemesi ayrı dizinde geçti. ExcelJS 940,03 kB uyarısı sürüyor. Chrome’da her akış yeni bağlamda, tüm istekler yerel dosyalar veya sentetik yanıtlarla karşılanarak çalıştırıldı. [133 örnekleri](../src/tests/scope-transitions-133.browser.test.ts) ve [132 sınav verileri](ogrenci-132.md) kullanıldı. Her girişte oturumsuz başlangıç, e-posta ve parola formu, rol menüsü, aşağıdaki kontroller, çıkış isteği ve yenilemede giriş formu doğrulandı. Oturumsuz geri yükleme için 401 bekleniyordu. Son turda beklenmeyen istek veya sayfa hatası yoktu.

| Panel | Ortaokul | Lise | Doğrulanan davranış |
| --- | --- | --- | --- |
| Yönetici | 8-A → lise | 11-A → ortaokul | Öğrenciler listesinden düzenleme formu açıldı. Kademe değişince yeni öğrenci göründü ve not alanı kapandı. |
| Öğretmen | 8-A | 11-A | Öğrencilerim ekranında atanmış öğrenci ve şube görüldü. Geri dönüp Ödevleri Düzenle üzerinden ilgili kademenin ödev başlığı düzenleme formunda doğrulandı. Kaydedilmedi. |
| Öğrenci | LGS 58,33 net | TYT 86 net | Profil seçildi. Bekleyen ödevin teslim formu açılıp iptal edildi. Sınav başlığı ve net görüldü. Diğer örneğin başlığı görünmedi. |

İlk tanılama turunda eksik sentetik profil alanları, öğretmenin başlangıç kademesi ve görünmeyen seçim metnini hedefleyen sınav denetimi düzeltildi. Son turda lise öğretmeni kademe seçicisini, sınav doğrulaması görünür başlığı kullandı. Yalnız geçici test düzeni değişti.

## Ek kontroller

- Altı tarayıcı test dosyasında 10 geçti, 0 başarısız, 0 atlandı. Kademe geçişleri, gecikmiş yanıt, taslaklar, yönetici listeleri ve formları, alıcı önizlemesi, panel geri bildirimi ve kitap araması kapsandı.
- [143 denetimi](../database/release/check-143.mjs) Node 20.11.0 ve PGlite 0.3.15 ile bellekte çalıştı. Windows için geçici çalıştırıcıda yerel bağımlılık ve Python yolu ayarlandı. İlk kurulumda portal işlevi karşılaştırması CRLF nedeniyle durdu. Python çıktısı LF biçimine çevrildi. Özgün SQL ve koruma koşulları değişmedi. 102, 111, altı işlev gövdesi, 111 satır sonları ve beklenmeyen gövdenin reddi geçti. 31/31 portal dosyası geçti, her deneme geri alındı. Ayrı PostgreSQL onarım provası ve tam otomatik paket yeniden çalıştırılmadı.
- [138 çoklu profil bildirim yetkisi](performans-138.md) açık. Sentetik boş bildirim yanıtı bu davranışı doğrulamaz. [143-A](sql-143-a.md) içindeki 111 geçiş geçmişi farkı ve 115 envanter takibi korunuyor. Uzak veritabanı, canlı ve main kapsam dışı. Sırada 145 var.
