# 051 · YKS özetlerini geri yükleme

22 Aralık 2026 · [Başlangıç sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/bce973ac6e5e527c51ce0538fa5ca90c40705071). Yalnızca sentetik veriyle yerel prova. Canlıya ve uzak test projesine erişilmedi.

## Önceki kanıtların kapsamı

- [011 ve 041 kayıtları](../DATABASE_CHANGES.md) incelendi. 011 test yedeğinde 53 tablo ve 2.038 satır geri yüklenmişti. PDF kontrolü kullanıcı beyanına dayanıyor. Önceki çalışma konumunda veri ve şema yedeği mevcut, kaynak PDF ve şifreli PDF bu kontrolde de bulunamadı.
- 041 kaydı 51 tabloda 5.645 satırın yerel doğrulamasını ve 91.316 baytlık bir PDF kontrolünü belgeliyor. Yerel şifreli veri, şema ve dosya kopyalarının varlığı kontrol edildi. İçerikler açılmadı. Kopya Windows profiline bağlı. Güncellik, farklı cihazda kurtarma ve yönetilen hizmetlerin geri kurulması doğrulanmadı. Bu kayıt 043 sonrası yeni özetlerin yedeğini kanıtlamıyor.
- [049](gecis-provasi-049.md) altı değişikliği ve ters sırada geri dönüşü sınamıştı. [043 geri dönüşü](../database/reconcile/rollback-043-duplicate-exam-batches.sql) batch_digest sütununu kaldırıyor. Geçişi yeniden uygulamak tek başına özetleri geri getirmiyor.

## Yalıtılmış kabul

[Prova betiği](../database/reconcile/check-049.mjs) için 049 çalıştırma adımlarında son komuta `--verify-051` ekle. Windows üzerinde PYTHON ile yerel Python 3 yolu ve PYTHONUTF8=1 kullanılabilir. Denenen sürümler Node 22.22.0 ve PGlite 0.3.15. Satır sonları işlev kontrollerinden önce LF biçimine dönüştürülüyor. Uzak bağlantı ve kullanıcı verisi gerekmiyor.

1. Altı değişiklik ve geri dönüş yeniden geçti. İki eski makbuzla 043 tekrar uygulandı. Portal kayıt işleviyle iki farklı YDT yüklemesi oluşturuldu.
2. İki yeni özet, kurum, istek anahtarı, yük özeti ve satır sayısıyla geçici AES-256-GCM dosyasına yazıldı. Dosya geri okunup doğrulandı.
3. 043 geri alınarak sütun kaldırıldı. Ortak veriler eşleşti. 043 tekrar uygulandığında dört özet de boştu.
4. Bozulmuş dosya reddedildi. Eksik liste, yanlış kurum ve yanlış özet denemelerinde işlemin tamamı geri alındı. Kısmi güncelleme kalmadı.
5. Dosyadan okunan iki özet, sonuçlardan yeniden hesaplanan değerlerle eşleşince ilgili makbuzlara yazıldı. Dört makbuzun karşılaştırılan alanları eşleşti. Eski iki boş alan boş kaldı. Aynı içerik farklı başlıkla yeniden gönderildiğinde yks_batch_once benzersizlik kuralı 23505 verdi. Başarısız işlem geri alındı. 50 tablonun ortak sütunlarında satır sayıları ve içerik özetleri değişmedi.

## Yayın öncesinde

Geçici dosya silindi, anahtar yalnızca işlem belleğinde tutuldu. Bu kontrol ayrı bir cihazda veya süreçte kurtarma garantisi vermez. 056 için güncel veri ve Storage yedeği, bağımsız anahtar erişimi ve geri yükleme yeniden doğrulanmalı. 043 geri dönüşü öncesinde tüm yeni özetler de korunmalı. 043 hedef şema uyumu ve izinler açık. Bu betik gerçek veri kurtarma aracı veya canlı yayın onayı değildir.
