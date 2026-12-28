# 146 · Canlı hedef ve geri dönüş kontrolü

28 Aralık 2026 · 22.20–22.25 TSİ · [Staging b1e684d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b1e684d319b87780cc4b4916ffb30bd46aa1c3d3) READY

**Yayın beklemede.** 115 kapalı. 146 açık, 147 başlamadı. Canlıda yalnız okuma yapıldı. Yeni yedek alınmadı. Canlı ve test veritabanlarına geçiş, geri dönüş veya yetki değişikliği uygulanmadı.

## Yedek sağlam ancak güncel değil

- [10.41.35 TSİ arşivi](yedek-146.md) için ZIP, veri, bağımsız envanter ve izin dosyalarının SHA-256 değerleri 4/4 eşleşti. Yerel anahtarla şifreli içerikler açıldı. Ayrı harici kopyalar için önceki kullanıcı teyidi geçerli. Harici ortamlar tekrar okunmadı.
- [114 ile karşılaştırma](kimlik-146.md) yeniden 10/10 eşleşti. LIMITED çıkış 2 korundu. Üç sınav tablosunun güncel özeti de 146 arşiviyle aynı. [115 istisnası](sinirli-kurtarma-115.md) bu kapsamda geçerli.
- Supabase CLI 3.8.0, PostgreSQL 17.6, salt okunur hesap, transaction_read_only on. 51 tablonun sıralı JSONB içerik özetleri tek SELECT ile karşılaştırıldı. 49 aynı. public.auth_sessions 30 yerine 31 satır, public.notifications 822 satırda farklı içerik. Değişikliklerin nedeni incelenmedi. Toplam 5.677 yerine 5.678 satır. Sınav ve ödev tablolarında fark görülmedi.
- Storage envanterinde tek PDF var. Canlı dosyanın 91.316 baytı ve SHA-256 değeri yedekle eşleşti. Geçici doğrulama kopyası kaldırıldı. Bu okumalar farklı anlara aittir. Eski yedeği doğrudan geri yüklemek yeni verileri kaybettirebilir.

## Şema ve yürütücü

Son geçiş 20261224211500. Yedekle aynı kapsamda 526 sütunun adı, tipi ve zorunluluğu, 202 işlevin imzası, tanımı ve sahibi, 1.050 açık izin, beş rol için 2.780 etkin izin ve 11 sütun izni eşleşti. Politika sayısı 48. Tüm politikaların metni karşılaştırılmadı.

[Beşinci adım](../database/reconcile/20261228114602_homework_dispatch.sql) dört yardımcı işlevin sahipliğini lgs_education_runtime rolüne devrediyor. Salt okunur sorgu hesabı geçiş yürütücüsü olarak kullanılmadı. Katalogda postgres süper kullanıcı değil ve hedef role geçemiyor. Hedef rolün education_private şemasında CREATE yetkisi yok. Mevcut sahibin yetkilerini kullanabilen, şemada oluşturabilen ve hedef role geçebilen normal rol sayısı sıfır. Bu nedenle dosya mevcut yetkilerle canlıda çalıştırılmamalı. Yetki artırılmadı. [Test alternatifi](test-gecis-146.md) farklı başlangıç içindir.

## Geri dönüş sınırları

[Altı geçişli prova](birlesik-gecis-146.md) aynı 146 arşivinden yalnız bellek içinde tekrarlandı. Başlangıç izinleri [yerel eşleştirmeyle](izin-provasi-146.md) kuruldu. 51 tablo, 5.677 satır, 202 işlev, 111 yabancı anahtar, iki kademe ve katalog kontrolleri geçti. İki kesinti denemesi, altı ileri ve altı ters adım ile ikinci atomik tur başlangıç durumunu korudu. Etkin izinler ve sütun izinleri eşleşti. Yerel açık izin gösteriminde yine 80 eksik ve 20 ek satır vardı. Canlı ile arşiv arasında bu fark yok. Yerel prova ayrıcalıklı isolated_bootstrap ile yürüdü.

GitHub main [e2d01d1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e2d01d166c59bc3440e764c541ddf38d30b49631) dağıtım kaydı 8842956616 ile Vercel CLI üzerinden canlı alan adı aynı hedefi gösterdi. dpl_EyXexKHUERr24GfWnvw5Nqis5Dok READY. Bu sürümün yeni şemada çalışacağı doğrulanmadı. Ters geçiş eski 42501 davranışını geri getirir. Önceki sürümü otomatik açma.

## 147 öncesi

1. Sahiplik devri gerektirmeyen en dar yetkili çözümü yalnız yalıtılmış kopyada hazırla. Gerçek yürütücü kısıtlarıyla ileri ve geri sınamaları tekrarla. Taslak ve staging alternatiflerini topluca çalıştırma.
2. [Yayın prosedürü](../DEPLOYMENT.md) kapsamında sorumluları, bakım aralığını, erişimleri ve geri dönüş sürümünü doğrula. İzinli kesimde yeni yazmaların durduğunu, bekleyen işlemlerin bittiğini ve 074 korumasını kontrol et.
3. Kesim anında yeni şifreli yedek, dosya envanteri, ayrı anahtar ve harici kopyaları doğrula. Yalıtılmış kurtarmayı, 115 kapsamını, geçişleri, izinleri ve önceki uygulama uyumunu yeniden sına. Açık yayın onayı olmadan 147'yi başlatma.
