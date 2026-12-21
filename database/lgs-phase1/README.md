# LGS geçiş adayı • aşama 1

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — 20 Aralık 2026 tarihinde birleşik portal geçişi uygulandı. Bu eski tek kademeli şema talimatlarını mevcut test veya canlı veritabanında yeniden çalıştırmayın. [Proje durumu](../../PROJECT_STATUS.md) · [Veritabanı kaydı](../../DATABASE_CHANGES.md) · [Yayın prosedürü](../../DEPLOYMENT.md)


Kaynak sürüm f710da5. Yalnız eski tek kademeli şema için. Otomatik dağıtıma bağlı değildir. Staging veritabanında, reconcile paketiyle birlikte veya mevcut auth_sessions üzerine çalıştırmayın.

## Yerel prova

Bu klasörde boş bir geçici kopyada çalıştırın.

```sh
npm install --no-save --package-lock=false @electric-sql/pglite@0.3.14
node test.mjs
```

Test bellekte yeni PostgreSQL açar. tests/fixture.sql sadece burada kullanılır. Sadeleştirilmiş şemada sentetik kayıtlarla kapsam ve eksik öğretmen engeli, geri alma ve yeniden uygulama, eski alanların birebir korunması, tekrar kurulum engeli, iki yönlü plan yazımı, sınav filtresi, oturum iptali, rol izinleri ve sayfa çakışmaları denenir. Gerçek RLS, eşzamanlı istekler, Excel yükleme ve tam Supabase şeması bu testin dışında.

## Geçiş öncesi

1. Gerçek şemayı yeniden karşılaştırın. Tüm kurumların ve sınıfsız öğrencilerin yalnız ortaokul olduğunu ayrıca doğrulayın. Boş veya 5–8 dışı sınıf düzeylerini, eksik öğretmenleri, tarihleri ve geçersiz bağlantıları inceleyin. Tahmini değer atamayın.
2. Geri yüklenebilir yedeği ve geri yükleme provasını doğrulayın. Üretimle aynı kısıtlar, roller ve tetikleyicilerle izole kopyada iki eşzamanlı sayfa gönderimi ve API testlerini tamamlayın. Eski mükerrer sayfalar otomatik temizlenmez. Koruma aynı ödevin aktif aralıklarına uygulanır, reddedilmiş ödevler hariç.
3. Kademe önizlemelerini kapalı tutun. 03 yalnız öğrenci ve ders eşleştirmesi ile ödev korumasına gereken alanları ekler. Lise kayıtları denetim kısıtlarıyla engellenir. İkinci aşamada bu kısıtlar ayrıca ele alınmalı.
4. Ayrı yayın onayından sonra yazıları durdurun. Yetkili bakım bağlantısında RLS nedeniyle satırların gizlenmediğinden emin olun. Kilit ve geçici plan kopyası için kapasite ayırın. Tek bağlantıda BEGIN ile başlayın. Tek kademe doğrulanmışsa SET LOCAL lgs.middle_only = 'confirmed' çalıştırın. 00–05 dosyalarını sırayla aynı işlemde hata anında durarak yürütün. 01 mevcut oturum migration dosyasının kopyasıdır, yalnız bir kez uygulanır. 02 sadece plan güncelleme zamanı tetikleyicisini işlem içinde geçici kapatır. 05 eski plan alanlarını ve yeni karşılıklarını karşılaştırır. Kontroller başarılıysa COMMIT, aksi halde ROLLBACK uygulayın.
5. PostgREST şema önbelleğini yenileyin. Oturum açma ve iptal, eski plan okuma ve yeni plan yazma, sınav eşleştirme ve kısmi sayfa gönderimini doğrulamadan trafiği açmayın.

## Geri dönüş

İşlem açıkken ROLLBACK tüm DDL ve plan değişikliklerini geri alır. Bağlantı kesilirse işlem durumunu yeniden kontrol edin. COMMIT sonrasında yazıları durdurun ve önceki uygulama sürümüne dönün. Yeni alanları, başlıkları ve iptal edilen oturumları koruyun. Eski sürüm oturum iptalini uygulamıyorsa erişimi açmadan oturumları güvenli şekilde geçersizleştirin. Şema kaynaklı hata sürüyorsa yedeği ayrı ortama geri yükleyin, geçiş sonrası yazıları uzlaştırın ve doğrulama ile ayrı onaydan sonra bağlantıyı değiştirin. Otomatik DROP yoktur.

Sınıfı doğrulanamayan öğrenciler varsa 00 geçişi durdurur. Yalnız hepsinin ortaokul kapsamında olduğu bağımsız olarak doğrulandıktan sonra aynı işlemde SET LOCAL lgs.unassigned_reviewed = 'confirmed' kullanılabilir. Öğretmen silinirse iki öğretmen alanı birlikte boşalır.
