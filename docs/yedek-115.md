# 115 · 114 yedeğinin yalıtılmış geri yükleme provası

27 Aralık 2026 · [123 incelemesi](aktarim-kaniti-123.md) · Üç Excel düzeltme etiketi ve bir PDF bağlantısı bulundu. On aktarım belirsiz. 105 sıkı denetimi geçmedi. 115 açık.

26 Aralık 2026 · Staging tabanı 5792e65 · **Geri yükleme başarılı, kaynak türü kabulü açık.** Yalnız [114 paketinin](yedek-114.md) 18.08.41 UTC anı sınandı. Uzak veritabanı, Storage ve Vercel kullanılmadı. Yedek ve anahtar değişmedi.

## Yöntem ve kanıtlar

Paket ve bağımsız envanter dosyalarının SHA-256 değerleri 114 raporuyla eşleşti. İkisi de ayrı anahtarla bellekte açıldı. [105](kurtarma-dogrulama-105.md) denetimi UNKNOWN_KIND ile durduğu için [kurtarma aracının](../database/recovery/restore.cjs) veritabanı yordamı ayrı çağrıldı. Kaynak türleri ve araç değiştirilmedi. İki bağımsız PGlite 0.3.15 bellek oturumunda geri yükleme geçti. İkinci oturumda kataloglar ve bağımsız kaynak özetleri ayrıca karşılaştırıldı. Oturumlar kapatıldı. Şifresiz dışa aktarım yapılmadı.

| Kontrol | Sonuç |
| --- | --- |
| Satırlar | 51 tablonun 5.675 satırı. Sıralı JSONB içerikleri paketle, tablo sayıları ve SHA-256 özetleri bağımsız envanterle eşleşti. |
| İlişkiler | 277 kısıt kuruldu. 111 yabancı anahtarın 110 tanesi baştan doğrulanmıştı. Kalanı aşağıdaki ek denetimden geçti. |
| İşlevler | 202 imzanın tamamı bulundu. Gövde özetleri ve sahipler eşleşti. İşlevlerin tamamının iş davranışı sınanmadı. |
| Diğer nesneler | Katalogda 48 uygulama politikası, 25 tetikleyici ve 2 görünüm sayıldı. Rol bazlı davranış kabulü 116 kapsamında. |
| Sınav verisi | 14 aktarım, 230 aktarım satırı ve 230 sonuç. Geri yüklenen tablolarda hesap, kurum, kademe, öğrenci ve sonuç ilişkileri geçti. |
| PDF | 91.316 baytlık tek nesne tam yol üzerinden bir aktarımla eşleşti. Boyut, SHA-256 ve ETag doğrulandı. Poppler tek sayfayı bellekte görüntüye dönüştürdü. Sayfa boş değildi. Yönetilen Storage hizmetine yükleme yapılmadı. |

Yedek tanımında study_records.test_homework_study_subject_fk için NOT VALID vardı. Yalnız bellek içi kopyada işlem açıldı ve VALIDATE CONSTRAINT çalıştı. Doğrulanmamış kısıt sayısı sıfıra düştü. İşlem geri alındı. Bu bulgu 114 veri anında ilişki ihlali göstermiyor. Kalıcı şema değişikliği yapılmadı.

## Tam kabul koşulu

14 kaynak etiketi boş. Bir PDF bağlantısı doğrulandı. Kalan 13 aktarıma karşılık gelen dosya 114 envanterinde yok. Bu durum kayıp dosyayı veya Excel aktarımını tek başına kanıtlamaz. [123](../TASKS.md#plan-112) kapsamında bağımsız kanıt ara. Ancak kanıtlanan türlerle ayrı doğrulama envanteri oluştur ve 105 denetimini yeniden çalıştır. Kanıt yoksa türleri belirsiz bırak. Standart kurtarma akışı bu durumda veritabanı adımına geçmediğinden uçtan uca kabul verilmedi.
