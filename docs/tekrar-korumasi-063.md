# 063 · Ortak sınav ve YKS tekrar koruması

22 Aralık 2026 · [Başlangıç sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/7d897db2ac3ebf857c706f66b446a0d03101596c) · Yalnızca [056](yedek-056.md) yedeğinden oluşturulan bellek içi PGlite kopyaları ve sentetik sınavlar kullanıldı. Canlıya ve uzak test veritabanına bağlanılmadı.

## Şema seçimi

056 şemasında ortak sınav yükleme işlevi özeti ekleme sırasında hesaplar. content_fingerprint zorunludur ve kurumla birlikte benzersizdir. [048](sema-kontrolu-048.md) bu yapıda ONKOSUL_INCELE vermeye devam eder. [063 modülü](../database/reconcile/guard-063.mjs) yalnızca üç bilinen farkı kabul eder. Sütunları, zorunluluğu, geçerli benzersiz indeksi, iki kayıt işlevinin gövdesini ve ek tetikleyici bulunmadığını ayrıca denetler. Eksik, kısmi veya önceden uygulanmış kurulumda durur.

Modül otomatik geçiş dizininin dışındadır. İncelenen [043](../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql) dosyasının içerik özetini denetleyip yalnızca YKS bölümünü kullanır. Ortak sınav tablosunu, geçmiş değerleri, izinleri ve mevcut kayıt yolunu değiştirmez. 043 ve 063 birlikte uygulanmaz. Önceki 043 geri dönüş betiği bu yapı için kullanılmaz.

## Yerel prova

[Kontrol modülü](../database/reconcile/check-063.mjs) yalnızca açıkça memory:// ile oluşturulan geçici PGlite örneği kabul eder. 056 yerel geri yükleme yardımcısında, uygulama ve izin yüklemesi tamamlandıktan sonra aynı örnek ve satır özeti doğrulayıcısıyla çağrılır. Modül tek başına çalıştırıldığında veritabanı açmaz. Tekrar için ayrı kopyada şu çağrıyı kullanın.

```js
const {rehearse} = await import('./database/reconcile/check-063.mjs');
await rehearse(db, verify);
```

- 028 → 034 → 035 → 036 → 063 uygulandı. 063 kaldırıldı ve diğer dört değişiklik ters sırada geri alındı. Kurulum ve geri dönüşlerde 51 tablo ve 5.648 satır SHA-256 ile doğrulandı. İşlevler, sahiplikler ve izinler başlangıçla eşleşti.
- 063 ayrıca tek başına kuruldu ve geri çevrildi. Eksik benzersiz indeks, boş değer kabul eden sütun, kısmi kurulum ve ikinci uygulama reddedildi.
- Ayrı işlemlerde ortak sınavın iki kayıt işlevi kullanıldı. Aynı içerik farklı başlık ve dosya kimliğiyle reddedildi. Farklı puan dağılımı kabul edildi. Yeni kurum ve kullanıcılar yalnızca geçici kopyada oluşturuldu.
- YDT geçmiş makbuzu boş özetle korundu. Yeniden adlandırılan eski ve yeni yüklemeler engellendi. Aynı istek kimliğinin tekrarı ek kayıt üretmedi. TYT ve AYT ders sırası değişse de mükerrer içerik reddedildi. Değişen sonuçlar kabul edildi. Altı makbuzun biri tarihsel, beşi yeni. Beş yeni özetin tamamı yeniden hesaplanarak doğrulandı.
- Beş dosyada 85 Vitest kontrolü geçti. Kapsam sınav deposu, öğretmen sınavları, YKS dosya aktarımı, ders dağılımı ve okul sınav analizidir.

## Geri dönüş ve sınırlar

Kurulum ve geri dönüş ayrı işlemlerde çalıştırılmalıdır. Yeni özet yokken geri dönüş geçti. Yeni özet varken sütun kaybını önlemek için geri dönüş reddedildi. Bu durumda [051](kurtarma-051.md) kapsamındaki koruma ve geri yükleme adımları ayrıca planlanmalıdır. Otomatik veri silme yolu yoktur.

056 yedeğinde gerçek YKS satırı yoktu. Mükerrerlik denemeleri sentetiktir. Eşzamanlı bağımsız sunucu bağlantıları, canlı servis rolleri ve uzak kullanıcı oturumları sınanmadı. 057 öncesinde hedefin değişmediği yeniden doğrulanmalı. Öğretmen yetkileri, istemci izinleri ve bağımsız kurtarma 056 kapsamında açıktır. Bu çalışma yayın onayı içermez.
