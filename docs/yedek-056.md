# 056 · Canlı yedeği ve yalıtılmış geri yükleme

22 Aralık 2026 · [Staging da64e1d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/da64e1d5135479d28d5703d83a228f9a8e4d17cc) · **Kısmen tamamlandı. Yayın beklemeli.**

## Yedek ve doğrulama

- Canlıya yalnızca okuma amaçlı erişildi. Tek sorgudan şifreli alınan 39 public, 9 education_private, 1 geçiş geçmişi ve 2 Storage tablosunda 5.648 satır var. Sonraki canlı okumalarda birleşik SHA-256 aynı kaldı. Auth kullanıcı sayısı sıfır. Yedek uygulama kapsamındadır. Yönetilen hizmet ayarlarını ve tüm sistem şemalarını içermez.
- İlk yerel provada bir görünümde iki sütun izni eksikti. Görünümler, şema izinleri, varsayılan işlev izinleri ve ek kısıtlar dahil edilerek yeniden denendi. Son kopyada 521 sütun, 187 işlev, 275 kısıt, 55 bağımsız indeks, 24 tetikleyici, 48 politika, 1.192 erişim girdisi ve 11 sütun izni işlendi. Atlanan tanım ve işlev gövdesi farkı sıfır.
- Tek PDF 91.316 bayt. CLI yeniden indirmeye izin vermedi. 041 yedeğindeki nesnenin sürümü ve Storage nesne tablosu özeti güncel canlı değerlerle aynı. Şifreli kopya yeni yedeğe dahil edildi. Bellekte açılarak yol, sınav bağlantısı, boyut, PDF işaretleri, ETag ile MD5 ve saklanan dosya SHA-256 değeri doğrulandı. İçe aktarma tablosundaki pdf_sha256 ham dosyayla eşleşmiyor. [Kayıt kodu](../api/_lib/examResultsRepository.ts) bu alana standartlaştırılmış sonuç özetini gönderiyor. Bu alan dosya doğrulamasında kullanılmadı.
- Depo dışındaki son yedek yeniden açıldı. 31 dosyanın SHA-256 kontrolü geçti. Anahtar ve PDF aynı Windows kullanıcı profiline bağlı. Bağımsız cihaz veya profil kurtarması doğrulanmadı. GitHub’a veriler, anahtarlar veya yedek dosyaları eklenmedi.

## Geçişler ve geri dönüş

- Hedefte 028, 034, 035, 036 ve 043 için ilgili beş sürüm numarası geçiş geçmişinde yok. Yerel PGlite üzerinde 028 → 034 → 035 → 036 önce tek işlemde geri alındı, sonra ayrı işlemlerde uygulanıp 036 → 035 → 034 → 028 sırasıyla geri çevrildi. Önceki işlev tanımları, sahipleri ve izinleri eşleşti. Her aşamada 51 tablonun satır sayıları ve içerik özetleri korundu.
- Ayrı yerel turda teste özel 007 dahil beş değişiklik de geri çevrildi. 20 öğrenci, 53 kitap, 112 haftalık görünüm, 23 konu sorgusu, dört sınav imzası ve sentetik konu ataması geçti. 007 canlı yayın paketine eklenmedi.
- Canlıda YKS sonucu ve makbuzu yok. [051](kurtarma-051.md) ayrı sentetik ortamda yeniden geçti. İki yeni özet kurtarıldı, iki tarihsel boş değer korundu. 50 tablo kontrol edildi. 043 geri alınacaksa önce tüm yeni özetler kurum ve istek anahtarıyla şifreli saklanmalı. Yeniden uygulama sonrasında hesaplanan özetlerle karşılaştırılmadan geri yazılmamalı.

## Yayını durduran bulgular

1. [048 kontrolü](sema-kontrolu-048.md) canlıda ve geri yüklenen kopyada ONKOSUL_INCELE verdi. Farklar columns_imports, common_unique, deferred_seal. Canlıda 14/14 ortak sınav içeriği özeti dolu, sütun zorunlu, benzersizlik kurum ve içerik bazında. Testteki ertelenmiş common_exam_seal yok. Yerel kopyada mevcut işlevle açıkça hesaplanan özetle ayrı işlemlerde aynı içerik reddedildi ve değişen sonuç kabul edildi. Bu kontrol tam portal yükleme akışını kapsamaz. 043 ve önceki test kurulum betiği hedef kopyaya uygulanmadı. Hedefin mevcut kuralını koruyan uyarlama ve YKS kısmının ayrı doğrulanması gerekiyor.
2. [050 incelemesi](../database/reconcile/permissions-050.sql) canlıda öğretmen ödevleri için üç dış imzayı doğruladı. Üç iç işlevde service_role şema kullanımı var, EXECUTE yok. 19 tabloda iki istemci rolü için TRUNCATE, TRIGGER ve REFERENCES izinleri sürüyor. Üç sabitlenmemiş arama yolu, üç özel tabloda kapalı RLS ve rls_auto_enable üzerinde PUBLIC ve istemci çalıştırma izinleri görüldü. Olay tetikleyicisi bağlı. İzinleri ve etkilerini yalıtılmış ortamda doğrulamadan yayına geçilmemeli.
3. Bağımsız anahtar erişimini doğrula. Yayına kadar kayıtlar değişirse yedeği yenile. İlk uyumsuzlukta yayını durdur. İşlem tamamlandıysa yeni yazımları koruyup onaylanmış ters adımları uygula ve sayıları, özetleri, dosya bağlantılarını yeniden karşılaştır. Bu prova canlı geri yükleme yetkisi vermez.
