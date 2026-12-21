# 049 · Altı SQL değişikliğinin birlikte uygulanması ve geri dönüşü

22 Aralık 2026 · [3a218ea](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/3a218ea659583a320cf728b3aee735741edda63f) temelinde [yerel prova](../database/reconcile/check-049.mjs) geçti. Canlıya ve uzak test veritabanına erişilmedi. Sonuç yalnızca denenen şemayı kapsıyor.

## Uygulama ve geri dönüş

[Portal provası](../database/release/portal-check.mjs) örnek alınarak bellekte sentetik hesaplar ve tablolar oluşturuldu. 007 için depodaki dört sınav işlevinin tanımları ve izinleri, 043 için test ortamının özetleme tetikleyicisi ve benzersiz indeksi kullanıldı. [048 sorgusu](sema-kontrolu-048.md) başlangıçta, 043 öncesinde ve tüm geri dönüşlerden sonra yapısal eşleşme verdi.

| Sıra | Uygulanan dosya | Kontrol |
| --- | --- | --- |
| 1 | [028 · Sınıfa konu ödevi](../supabase/migrations/20261220202057_teacher_class_topic_homework.sql) | Kendi işlemini kapattı. İki işlev değişti, dört yardımcı eklendi. |
| 2 | [007 · Sınav işlevleri](../database/staging-applied/20261220210650_staging_exam_search_path.sql) | Dört imzada [arama yolu ve rol denetimi](../tests/sql/staging-exam-search-path.sql) geçti. Dosya teste özel. |
| 3 | [034 · Kitap ilerlemesi](../supabase/migrations/20261221101935_teacher_book_progress.sql) | Kaynak okuma işlevinin başlangıç sürümü eşleşti. |
| 4 | [035 · Sayfa renkleri](../supabase/migrations/20261221103458_teacher_student_page_colors.sql) | Aynı işlevin 034 sonrasındaki sürümü eşleşti. |
| 5 | [036 · Haftalık plan](../supabase/migrations/20261221111536_weekly_page_schedule.sql) | Öğretmen ve öğrenci işlevlerinin iki sürüm kontrolü geçti. |
| 6 | [043 · Tekrar yükleme](../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql) | Üç işlev eklendi. Yeni YKS makbuzunun özeti yeniden hesaplamayla eşleşti. |

Her adım ayrı kaydedildi. Önceden var olan işlevlerin sahipleri ve erişim listeleri değişmedi. İlk örnek ortak sınav ve YKS verileri dahil 50 tablonun satır sayısı ve sıralı içerik özetleri geçiş öncesiyle eşleşti. Boş tablolar da bu sayıya dahil.

İkinci ortak sınav ve YKS sonucu geçişlerden sonra eklendi ve kaydedildi. Ortak sınav için sentetik başlık ve satır doğrudan eklendi. YKS için portalın kayıt işlevi çağrıldı. Geri dönüş sırası 043 → 036 → 035 → 034 → 007 → 028 oldu. [043 geri dönüş dosyası](../database/reconcile/rollback-043-duplicate-exam-batches.sql) uygulandı. Diğer adımlarda hemen önceki işlev tanımları bellekten geri kondu. Son adımda yalnızca 028'in eklediği dört yardımcı kaldırıldı.

Her geri dönüşten sonra işlev tanımları, sahipler, ayarlar ve izinler ilgili önceki durumla eşleşti. Son durumda karşılaştırılan sütunlar, indeksler, tetikleyiciler, tablo izinleri ve satır güvenliği etkinlikleri başlangıçla eşleşti. İki ortak sınav başlığı, iki aktarım satırı, iki YKS sonucu ve iki makbuz dahil 50 tablonun eski şemada bulunan alanları geri dönüş öncesiyle eşleşti.

## Yayın için açık noktalar

- **043 geri dönüşü batch_digest sütununu kaldırıyor.** Karşılaştırmada yalnızca bu yeni alan ayrı tutuldu. Yeni özet geri dönüş öncesi belleğe alındı. Kurum ve istek anahtarının geri dönüşten sonra aynı makbuza karşılık geldiği doğrulandı. Kalıcı ve şifreli bir özet yedeğinden geri yükleme denenmedi. Gerçek geri dönüşten önce yeni özetleri anahtarlarıyla birlikte korumak gerekir.
- [047 bulgusu](yayin-oncesi-047.md) açık. Hedefte özet üretilmesi, doğru indeks, 007 kapsamındaki işlevler ve izinler ayrıca doğrulanmalı. Yerel betik sadece sentetik veri kullanır. Canlı geçiş veya kurtarma betiği olarak kullanılmamalı.
- Uygulama sürümünün geri alınması, gerçek trafik altında eşzamanlı yazma, uzak yedekten kurtarma ve gerçek hesaplarla kabul bu provanın kapsamı dışındadır. Yayın için ayrıca açık onay gerekir.

## Yerel çalıştırma

Yalnız ilgili SQL veya prova değiştiğinde depo kökünden çalıştırılabilir. Node.js, Python 3 ve PGlite 0.6.3 kullanıldı. Komutlar geçici bir dizinde bağımlılık kurar. Betik bağlantı adresi almaz.

```sh
cd database/release
tmpdir=$(mktemp -d)
npm install --prefix "$tmpdir" --no-audit --no-fund --ignore-scripts @electric-sql/pglite@0.6.3
cp ../reconcile/check-049.mjs "$tmpdir/"
node "$tmpdir/check-049.mjs"
```
