# Supabase SQL kaynak arşivi

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — Bu envanter tek bir sürümdeki eksik tanımları kapsar. Tam yedek veya güncel kurulum paketi olarak kullanmayın. [Proje durumu](../../PROJECT_STATUS.md) · [Veritabanı kaydı](../../DATABASE_CHANGES.md) · [Yayın prosedürü](../../DEPLOYMENT.md)


746e1015ea4495eb32d0c0ab9cacfde976d0e5e3 sürümünde test fikstürleri dışındaki SQL dosyalarında CREATE tanımı bulunmayan tablo ve fonksiyon adları esas alındı. Aynı adı taşıyan farklı imzalar ve mevcut tanımların sürüm farkları kapsam dışında. İki klasör birbirinden bağımsızdır.

| Klasör | Tablo | public fonksiyonu | education_private fonksiyonu | Kısıt | Bağımsız indeks | Tetikleyici | Politika |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| production | 17 | 28 | 0 | 104 | 26 | 12 | 0 |
| staging | 20 | 29 | 15 | 163 | 26 | 14 | 36 |

Tabloların sütunları, varsayılan değerleri ve satır güvenliği ayarları tables.sql içinde. İlgili kısıtlar, bağımsız indeksler, tetikleyiciler ve politikalar ayrı dosyalarda. Fonksiyonlar şemaya göre ayrıldı. Katalog çıktılarıyla karşılaştırmada satır sonları LF olarak standartlaştırıldı. Uygulama satırları ve kullanıcı parolaları sorgulanmadı.

## Kullanım sınırları

Bu dosyalar karşılaştırma ve ileride hazırlanacak geçişler için referanstır. Her dosya ROLLBACK ile biter. Canlı veya test ortamında çalıştırmayın. Bağımlılık sırası, roller, sahiplik, GRANT ve REVOKE komutları, eklentiler ve diğer şema nesneleri ayrıca doğrulanmalıdır. Özellikle SECURITY DEFINER fonksiyonlarını izinler belirlenmeden kurmayın.

Dosyalar PostgreSQL ayrıştırıcısından geçirildi. Boş veritabanında kurulum ve işlev testleri bu arşiv çalışmasının dışında tutuldu.
