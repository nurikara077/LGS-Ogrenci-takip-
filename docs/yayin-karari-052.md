# 052 · Yayın öncesi veritabanı ve izin kararı

22 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4fc9978721238a40bdd87bf4fb71c81e3dc6bd7b)

**Değerlendirme tamamlandı. Yayın beklemeli.** Canlıya ve uzak test veritabanına erişilmedi. Aşağıdaki sayılar yerel sentetik kopyaya aittir. Önceki canlı gözlemlerinin güncelliği bilinmiyor.

## Yeniden yapılan kontroller

- Node 22.22.0 ve PGlite 0.3.15 ile [048](../database/reconcile/check-048.mjs) 15 senaryoyu geçti. [050](../database/reconcile/check-050.mjs) eksik rol, devralınan izin, sütun izni ve olay tetikleyicisi bağlantısı örneklerini doğru ayırt etti.
- [049 betiği](../database/reconcile/check-049.mjs) geçici kopyada `--verify-051` ile çalıştırıldı. Altıncı geçişten hemen sonra, ikinci örnekten önce [043 ön kontrolü](../database/reconcile/preflight-043.sql) ve [izin sorgusu](../database/reconcile/permissions-050.sql) aynı bellek içi veritabanında çalıştırıldı. Başlangıçta ve 043 öncesinde YAPISAL_ESLESME, uygulama sonrasında 043_NESNELERI_VAR_TEKRARLAMA görüldü. Ters sırada geri dönüş geçti.
- 50 tablo, üç rol ve 148 portal işlevi tarandı. 43 dış işlevde eksik sunucu yürütme izni raporlanmadı. Öğretmen özet, oluşturma ve onay işlemlerinin üç dış ve üç iç imzası için service_role şema ve çalıştırma izinleri geçti. Sorgunun taradığı tablo, sütun ve işlevlerde anon ve authenticated için erişim bulgusu çıkmadı.
- 11 tabloda satır düzeyi güvenliği (RLS) kapalı, 15 tabloda RLS açık ve politika yok. Sabit arama yolu olmayan tek işlev prova yardımcısı public.stamp(). rls_auto_enable bu kopyada yok. Bu sonuçlar hedef izinlerinin uygun olduğunu kanıtlamaz.
- [051](kurtarma-051.md) ile iki yeni özet kurtarıldı, iki eski boş değer korundu. Bozuk, eksik, yanlış kuruma ait ve yanlış özetli girişler reddedildi. Yeniden adlandırılan tekrar engellendi. 50 tablonun ortak alanlarında fark çıkmadı.

## Yayın öncesi açık kararlar

| Konu | Gerekli kanıt ve durma koşulu |
| --- | --- |
| 043 ortak sınav | [047](yayin-oncesi-047.md) özet üretimi olmadan tekrarların kabul edildiğini gösterdi. Ayrı okuma onayıyla [048 kılavuzunu](sema-kontrolu-048.md) kullan. Eksik, kısmi veya farklı nesnelerde dur. Kurulu 043’ü tekrarlama. Hedefle eşdeğer yalıtılmış kopyada iki ayrı işlemde aynı içeriğin reddini ve farklı sonucun kabulünü doğrula. |
| Geçiş geçmişi | 028, 034, 035, 036 ve 043 sürümlerini içerikle eşleştir. 028 kendi işlemini kapatır. 034, 035 öncesinde uygulanır. 036 için önceki işlev sürümleri eşleşmeli. [007](../DATABASE_CHANGES.md) teste özel. Dört sınav imzasını hedefe göre ayrı değerlendir. |
| Öğretmen ödevleri | [053](../DATABASE_CHANGES.md) kurulum üreticisini düzeltti. Mevcut kurulumlara otomatik yansımaz. Hedefte altı imza, şema kullanımı, sunucu yürütme yetkisi ve istemci erişimi doğrulanmalı. Eksikse yalnız ilgili imzalar için onaylı geçiş ve geri dönüş hazırla. Eski paketi tekrar çalıştırma. |
| İstemci ve RLS | [Önceki bulgular](../KNOWN_ISSUES.md) kapsamında 19 tabloda TRUNCATE, TRIGGER, REFERENCES, üç değişken arama yolu ve rls_auto_enable için PUBLIC ve istemci izinlerini yeniden incele. ensure_rls bağlantısını koru. RLS ve politikaları her tablonun beklenen erişimiyle karşılaştır. Yalnız sunucunun kullandığı tablolara sırf politika yok diye genel erişim verme. |
| Kurtarma | 056 kapsamında güncel veri ve Storage yedeği, anahtar erişimi ve hedefle eşdeğer geri yükleme doğrulanmalı. 043 geri dönüşü batch_digest sütununu kaldırır. Yeni makbuz özetleri önceden korunmalı. |

054 dal incelemesi ve 055 testleri canlı erişim olmadan ilerleyebilir. 057 öncesinde hedef kanıtlarını ve kalan farkları [yayın prosedürüne](../DEPLOYMENT.md) göre kaydet. Hedef incelemesi, düzeltme ve yayın için ilgili kapsamda ayrı onay gerekir.
