# 056 · Canlı yedeği ve yalıtılmış geri yükleme

22 Aralık 2026 · [Staging da64e1d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/da64e1d5135479d28d5703d83a228f9a8e4d17cc) · **056 tamamlandı. Yayın onayı yok.**

## 22 Aralık 2026 · Son kabul geçti

[9b70e87](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/9b70e87bb74d8b0f1fe562c27d2832633ee19be7) sürümündeki dosyalar kullanıldı. Son kabulde canlıya ve uzak teste bağlanılmadı. Aşağıdaki ilk prova, yedek alındığı andaki durumu anlatır.

- Özgün yedeğin 31 dosyası ve [065 ZIP dosyası](kurtarma-065.md) SHA-256 kontrolünden geçti. Paket yeni klasöre açıldı. Bellek içi PGlite çalışırken özgün yedek, DPAPI ve çalışma deposuna erişim engellendi. Tek PDF'nin sınav bağlantısı, 91.316 baytlık boyutu, ETag ve SHA-256 değeri doğrulandı.
- 51 tablo, 5.648 satır, 187 işlev ve 48 politika geri yüklendi. 028 → 034 → 035 → 036 önce tek işlemde geri alındı. Ayrı işlemlerde tekrar uygulandı. 043 ön kontrolü beklenen ONKOSUL_INCELE sonucunu verdi. Doğrudan 043 uygulanmadı. [063 uyarlaması](tekrar-korumasi-063.md) ve ardından [064 izinleri](izin-provasi-064.md) sınandı.
- 6 öğretmen imzası, 23 çağrı, 152 iznin kaldırılması, istemci retleri ve 4 sınav imzası geçti. Yönetilen olay tetikleyicisi yerelde taklit edildi. 064 açık işlemde geri alındı. Ardından 063, 036, 035, 034, 028 ters sırada geri çevrildi. Tablo içerikleri ve özetleri, işlev tanımları, sahipler ve izinler başlangıçla eşleşti.
- Ayrı senaryoda izin düzeltmesi etkinken ortak sınav ve TYT, AYT, YDT denemeleri geçti. Beş yeni makbuz özeti doğrulandı. Yeni özetler varken kayıplı geri dönüş reddedildi. Gerçek YKS satırı bulunmadığından [051](kurtarma-051.md) ayrıca sentetik 50 tabloda tekrarlandı. İki özet kurtarıldı ve iki tarihsel boş değer korundu. Teste özgü 007 ve 043 yalnızca bu sentetik senaryoda kullanıldı.

Kullanıcı harici kopya almadan devam edilmesini onayladı. Dosyalar aynı fiziksel diskte olduğundan cihaz kaybı riski sürüyor. 056 kapsamı mevcut uygulama yedeğinin yerel provasıdır. 057 öncesi hedef ve yedek güncelliğini yeniden doğrula. Değişiklik varsa yedeği yenile. Kalıcı 064 için geri dönüş planını ayrıca hazırla. Yeni yazımlar ve özetler güvenceye alınmadan ters işlem yapma. Yayın onayı verilmedi.

## İlk prova


## Yedek ve doğrulama

- Canlıya yalnızca okuma amaçlı erişildi. Tek sorgudan şifreli alınan 39 public, 9 education_private, 1 geçiş geçmişi ve 2 Storage tablosunda 5.648 satır var. Sonraki canlı okumalarda birleşik SHA-256 aynı kaldı. Auth kullanıcı sayısı sıfır. Yedek uygulama kapsamındadır. Yönetilen hizmet ayarlarını ve tüm sistem şemalarını içermez.
- İlk yerel provada bir görünümde iki sütun izni eksikti. Görünümler, şema izinleri, varsayılan işlev izinleri ve ek kısıtlar dahil edilerek yeniden denendi. Son kopyada 521 sütun, 187 işlev, 275 kısıt, 55 bağımsız indeks, 24 tetikleyici, 48 politika, 1.192 erişim girdisi ve 11 sütun izni işlendi. Atlanan tanım ve işlev gövdesi farkı sıfır.
- Tek PDF 91.316 bayt. CLI yeniden indirmeye izin vermedi. 041 yedeğindeki nesnenin sürümü ve Storage nesne tablosu özeti güncel canlı değerlerle aynı. Şifreli kopya yeni yedeğe dahil edildi. Bellekte açılarak yol, sınav bağlantısı, boyut, PDF işaretleri, ETag ile MD5 ve saklanan dosya SHA-256 değeri doğrulandı. İçe aktarma tablosundaki pdf_sha256 ham dosyayla eşleşmiyor. [Kayıt kodu](../api/_lib/examResultsRepository.ts) bu alana standartlaştırılmış sonuç özetini gönderiyor. Bu alan dosya doğrulamasında kullanılmadı.
- Depo dışındaki son yedek yeniden açıldı. 31 dosyanın SHA-256 kontrolü geçti. Anahtar ve PDF aynı Windows kullanıcı profiline bağlı. Bağımsız cihaz veya profil kurtarması doğrulanmadı. GitHub’a veriler, anahtarlar veya yedek dosyaları eklenmedi.

## Geçişler ve geri dönüş

- Hedefte 028, 034, 035, 036 ve 043 için ilgili beş sürüm numarası geçiş geçmişinde yok. Yerel PGlite üzerinde 028 → 034 → 035 → 036 önce tek işlemde geri alındı, sonra ayrı işlemlerde uygulanıp 036 → 035 → 034 → 028 sırasıyla geri çevrildi. Önceki işlev tanımları, sahipleri ve izinleri eşleşti. Her aşamada 51 tablonun satır sayıları ve içerik özetleri korundu.
- Ayrı yerel turda teste özel 007 dahil beş değişiklik de geri çevrildi. 20 öğrenci, 53 kitap, 112 haftalık görünüm, 23 konu sorgusu, dört sınav imzası ve sentetik konu ataması geçti. 007 canlı yayın paketine eklenmedi.
- Canlıda YKS sonucu ve makbuzu yok. [051](kurtarma-051.md) ayrı sentetik ortamda yeniden geçti. İki yeni özet kurtarıldı, iki tarihsel boş değer korundu. 50 tablo kontrol edildi. 043 geri alınacaksa önce tüm yeni özetler kurum ve istek anahtarıyla şifreli saklanmalı. Yeniden uygulama sonrasında hesaplanan özetlerle karşılaştırılmadan geri yazılmamalı.

## İlk provadaki bulgular

1. [048 kontrolü](sema-kontrolu-048.md) canlıda ve geri yüklenen kopyada ONKOSUL_INCELE verdi. Farklar columns_imports, common_unique, deferred_seal. Canlıda 14/14 ortak sınav içeriği özeti dolu, sütun zorunlu, benzersizlik kurum ve içerik bazında. Testteki ertelenmiş common_exam_seal yok. Yerel kopyada mevcut işlevle açıkça hesaplanan özetle ayrı işlemlerde aynı içerik reddedildi ve değişen sonuç kabul edildi. Bu kontrol tam portal yükleme akışını kapsamaz. 043 ve önceki test kurulum betiği hedef kopyaya uygulanmadı. Hedefin mevcut kuralını koruyan uyarlama ve YKS kısmının ayrı doğrulanması gerekiyor.
2. [050 incelemesi](../database/reconcile/permissions-050.sql) canlıda öğretmen ödevleri için üç dış imzayı doğruladı. Üç iç işlevde service_role şema kullanımı var, EXECUTE yok. 19 tabloda iki istemci rolü için TRUNCATE, TRIGGER ve REFERENCES izinleri sürüyor. Üç sabitlenmemiş arama yolu, üç özel tabloda kapalı RLS ve rls_auto_enable üzerinde PUBLIC ve istemci çalıştırma izinleri görüldü. Olay tetikleyicisi bağlı. İzinleri ve etkilerini yalıtılmış ortamda doğrulamadan yayına geçilmemeli.
3. Bağımsız anahtar erişimini doğrula. Yayına kadar kayıtlar değişirse yedeği yenile. İlk uyumsuzlukta yayını durdur. İşlem tamamlandıysa yeni yazımları koruyup onaylanmış ters adımları uygula ve sayıları, özetleri, dosya bağlantılarını yeniden karşılaştır. Bu prova canlı geri yükleme yetkisi vermez.
