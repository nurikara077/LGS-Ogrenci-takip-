# 098 · Dört SQL geçişinin birlikte provası

24 Aralık 2026 · Staging 9fc4047 · **İleri geçiş ve ters SQL geçti. Eski sürümde onay işlemlerini yeniden açma kararı bekliyor.**

> Güncelleme · [099](geri-donus-korumasi-099.md) ile riskli dönüş engellendi. Aşağıdaki sonuçlar 098 sürümüne aittir.

## Ortam

[Hedefli denetim](../database/release/check-098.mjs), [portal denetleyicisi](../database/release/portal-check.mjs) üzerinden Node 24 ve PGlite 0.6.4 ile çalıştırıldı. Depo kökünden `cd database/release` ve `node portal-check.mjs --check-098` kullanılır. Betik yalnızca memory:// veritabanı kabul eder. Yeni test verisi sentetiktir. Uzak SQL, canlı erişimi, gerçek hesap ve yeni yedek yok.

Temel portal kurulumuna 028, 034, 035, 036, 066 ve 067 dosyaları eklendi. [097](cift-sema-097.md) düzenindeki iki kapsam işlevi farklı hizmet izinleriyle kuruldu. Mevcut çağrı education_private şemasında kaldı. 089 kapsamındaki üç tabloda RLS başlangıçta açıktı. Bu örnek hedefin güncel yedeği değildir. Önceki tekil test paketleri tekrarlanmadı.

## Aynı veritabanında ileri ve geri

| Aşama | Gözlem |
| --- | --- |
| Başlangıç | Bir öğrenci, öğretmen ve yönetici, sınıf ve kitap bağlantısı, mevcut oturum ve bekleyen ödev hazırlandı. |
| 074 → 080 → 081 → 082 | 074 üreticisi ve sonraki üç dosya ayrı işlemlerle kalıcılaştırıldı. 50 test tablosunun kayıt özetleri, sahipleri, izinleri ve RLS durumu korundu. Beş yeni işlevde hizmet izni ve istemci reddi geçti. İki kapsam yardımcısı korundu. |
| Birlikte kullanım | Öğrencinin parolası ve oturumu yenilendi. Eski oturum reddedildi. Öğrenci kendi ödevini onaylayamadı. Öğretmen mevcut ödevi doğrudan onayladı ve bir geçmiş çalışma ekledi. Haftalık ve genel onay sayıları 2 oldu. Kitap araması aynı sonucu verdi ve temel öğrenci özetiyle tutarlılık korundu. |
| 082 → 081 → 080 → 074 | Önce her çağrı noktası, ardından varsa iç işlevi RESTRICT ile kaldırıldı. 074 aynı şemaya göre üretilen down çıktısıyla geri çevrildi. İlk 151 işlevin kimlikleri, tanımları, sahipleri, ayarları ve izinleri eşleşti. Tablolar ve politikalar başlangıçla eşleşti. |
| Geri dönüş sonrası | Ters işlemden hemen önceki 50 tablo içeriğiyle eşleşme sağlandı. İki yeni onay işareti ve parola değişikliği korundu. Eski oturum reddedildi, yenisi geçerli kaldı. Özgün öğrenci özeti iki ödevi gösterdi. |

İlk çalıştırmada denetim betiğinin sayım sorgusunda sözdizimi hatası görüldü. Sorgu düzeltildi ve birleşik prova temiz bellek ortamında tamamlandı. Geçiş dosyaları değiştirilmedi.

## Açık bulgu · Eski sürümde doğrudan onayı geri alma

Ters SQL tamamlandıktan sonra ayrı bir işlemde öğretmen, 074 ile doğrudan onayladığı soru hedefli ödevin onayını eski yöntemle kaldırdı. Eski işlev PENDING döndürdü. DIRECT_074 işareti silindi, is_completed doğru kaldı. Önceki durum bilgisi kayboldu. Tanı işlemi ROLLBACK ile geri alındı ve kayıt özetleri tekrar eşleşti. Bu bulgu, ters SQL çalıştırıldığı anda oluşan bir kayıt kaybı değildir.

**Durdurma koşulu** · Test çıktısındaki HOLD uyarısı geçerliyken 074 kararları bulunan bir ortamda eski yazma yolunu yeniden açma. [Eski onay işlevi](staging-migrations/rollback-074.sql) önceki durumu geri getirmiyor. Yeni yazmaları durdur, doğrudan kararları ve geçmiş çalışmaları ayır. Güvenli çözüm doğrulanana kadar 074 geri dönüşünü beklet. Kayıt silme veya toplu durum değiştirme yapma.

**099 önerisi** · DIRECT_074 kayıtlarını koruyacak geri dönüş denetimi ekle. Karar varken güvensiz dönüşün engellendiğini ve karar bulunmayan durumda olağan dönüşün çalıştığını yalıtılmış ortamda göster. [093 planı](sql-gecis-plani-093.md), [095 yayın kararı](yayin-karari-095.md) ve [092 ertelemesi](cevrimdisi-kontrol-092.md) geçerlidir.
