# Tarhan360 • Eski LGS veritabanı için geçiş paketi

Kaynak sürüm 6a84de8. Paket mevcut tek kademeli veritabanı içindir. Staging veritabanına uygulanmaz. GitHub'a gönderilmesi SQL çalıştırmaz.

## Kapsam

Oturumlar, çift yönlü haftalık plan uyumluluğu, ödev sayfa koruması, sınav eşleştirmesi, 29 tabloda kademe alanı, kullanıcı ve kurum bağlantıları, aktif profil indeksleri ve kapalı YKS depolama alanı aynı işlemde kurulur. Mevcut kullanıcı şifreleri ve auth_credentials tablosu okunmaz. Eski sınav dosyaları, sonuçları ve mükerrer sayfalar silinmez. Kullanıcıya yeni yetki verilmez.

Bu sürüm mevcut LGS uygulamasını koruyarak şemayı hazırlar. Lise erişimini açmaz. Staging'e özgü portal fonksiyonlarını veya ayrıcalıklı rolleri topluca kurmaz. Öğretmen ve öğrenci seçimi kodda Vercel preview ile sınırlıdır. İki kademeli yayından önce kademe kısıtları, kademe bazlı yabancı anahtarlar, eski tekil indeksler, yetki geçişi ve portal fonksiyonları birlikte ele alınmalıdır. Staging için yazılmış student_profile_scope ve high_school_page_progress yamaları belirli fonksiyon sürümlerine bağımlıdır. Eski LGS veritabanında doğrudan çalıştırılamaz.

## Uygulama sırası

1. preflight.sql yalnızca sayıları ve şema durumunu döndürür. Mevcut nesne, bozuk bağlantı, 5–8 dışı veya belirsiz sınıf ve mükerrer aktif profil varsa durun. Önceki kontrolde sınıfsız 4 öğrenci ve kesişen 15 sayfa çifti vardı. Güncel sayıları yeniden değerlendirin. Sınıfsızların kademesi bağımsız doğrulanmadan onay ayarı vermeyin. Sayfa çakışmalarını otomatik temizlemeyin.
2. Yetkili bakım oturumunda hedef proje ve geri yüklenebilir yedeği doğrulayın. Geri yüklemeyi ayrı bir ortamda deneyin. Eski uygulama sürümünü saklayın. Yazıları durdurun. Kilitler okumaları da bekletebilir. Geçici tablo, indeks ve işlem günlüğü için alan ayırın.
3. Önce izole kopyada rehearsal.sql kullanın. Bu dosya DDL çalıştırır ve ROLLBACK ile biter. Salt okunur kontrol için yalnız preflight.sql uygundur. Prova ve kalıcı geçişi ayrı, yeni bağlantılarda psql -X -v ON_ERROR_STOP=1 ile çalıştırın. Komutları tek tek bölmeyin. Hedef sadece ortaokul ise aynı bağlantıda SET lgs.middle_only='confirmed' kullanılır. Sınıfsızlar varsa yalnız doğrulamadan sonra SET lgs.unassigned_reviewed='confirmed' gerekir.
4. Kalıcı değişiklik için ayrıca açık yayın onayı ve başarılı geri yükleme provası gerekir. Yalnız bu durumda aynı oturumda lgs.release_approved ve lgs.restore_verified ayarları confirmed yapılır ve release.sql bir kez çalıştırılır. Bu ayarlar operatör beyanıdır. Kendiliğinden yedek almaz veya yetki kontrolü yerine geçmez. Diğer klasörlerdeki SQL dosyalarını ayrıca çalıştırmayın.
5. 31 tablo için eski alanlardan hesaplanan SHA-256 özetleri tekrar sayılarıyla birlikte iki yönde karşılaştırılır. Haftalık planların eski alanları ayrıca doğrudan karşılaştırılır. Yalnız tablo adları ve sayılar döner. Başarı için son COMMIT sonucunu doğrulayın. Oturum, plan ve eski sınav erişimi doğrulanana kadar yazıları açmayın.

## Geri dönüş

Hata halinde ROLLBACK uygulayın ve bağlantıyı kapatın. COMMIT yanıtı kaybolduysa tekrar çalıştırmadan önce preflight.sql ile durumu doğrulayın. COMMIT sonrası uygulama hatasında yazıları durdurup önceki uygulama sürümüne dönün. Yeni oturum iptallerini koruyun. Şema kurtarma gerekiyorsa yedeği ayrı ortama yükleyip sonradan yapılan yazıları uzlaştırın. Kontrol ve onay sonrası bağlantıyı değiştirin. Eski verileri kaybetme riski nedeniyle otomatik tablo silme yoktur.

## Yeniden üretim

Bu klasörde Python 3.9+, Node.js ve @electric-sql/pglite 0.3.14 ile çalışır.

```sh
python3 build.py > rehearsal.sql
python3 build.py --apply-script > release.sql
node check.mjs
```

Üretici ağ bağlantısı açmaz. Test dosyaların kaynaklarla aynı olduğunu doğrular. Bellekteki sadeleştirilmiş tablolar gerçek Supabase rollerinin, tetikleyicilerinin ve tüm bağımlılıkların provası yerine geçmez.
