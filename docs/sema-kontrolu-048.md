# 048 · 043 öncesi şema kontrolü

22 Aralık 2026 · [047 bulgusu](yayin-oncesi-047.md) için [salt okunur sorgu](../database/reconcile/preflight-043.sql) hazırlandı. Yalnızca bellekte çalıştırıldı. Canlı uyumu bilinmiyor.

## Kullanım ve sonuçlar

PostgreSQL 15 ve üzeri için tek SELECT. Ayrı erişim izni verilen hedefte, geçişlerden bağımsız bir salt okunur oturumda çalıştırılabilir. Sorgu kataloglardan nesne tanımlarını karşılaştırır. Uygulama tablolarındaki satırları okumaz, yordam çağırarak kayıt oluşturmaz. Sonuçta işlev gövdesi, öğrenci bilgisi veya ortam değeri bulunmaz.

| sonuc | Karar |
| --- | --- |
| YAPISAL_ESLESME | Denetlenen ön koşullar bilinen tanımlarla eşleşiyor. Hedefle eşdeğer yalıtılmış kopyada uygulama ve geri dönüş provası yapılabilir. |
| ONKOSUL_INCELE | Dur. incelenecek listesindeki farkları karşılaştır. Eşdeğer başka bir uygulama veya farklı biçimlendirilmiş işlev de inceleme gerektirebilir. |
| KISMI_VEYA_CAKISAN_043_DUR | Dur. mevcut_043 listesindeki nesnelerin geçmişini ve geçiş kaydını karşılaştır. Otomatik silme veya yeniden uygulama yapma. |
| 043_NESNELERI_VAR_TEKRARLAMA | Yedi nesne adı da mevcut. 043'ü yeniden uygulama. Bu sonuç kurulu sürümün doğru çalıştığını kanıtlamaz. |

Sorgu hata verirse veya tek sonuç satırı dönmezse uyumluluk doğrulanmamıştır. Nesne çakışması sonucu önceliklidir. Her durumda incelenecek listesini de kontrol et.

## Denetim kapsamı

- columns_imports, columns_items, columns_results ve columns_receipts ortak sınav, satır, YKS sonuç ve makbuz alanlarını denetler. Beklenen tablo ve türler ile özet sütununun başlangıç koşulları kontrol edilir.
- fingerprint hesaplama işlevini ve extensions.digest(text,text) bağımlılığını denetler. deferred_seal etkin, her eklenen satır için işlem sonuna ertelenen tetikleyiciyi arar. [Test sürümü](../database/staging-applied/20261219200510_staging_fingerprint_future_exam_imports_only.sql) ile [alternatif prova tanımı](../database/reconcile/common.sql) desteklenir. İşlev gövdesi özetleri yalnızca bilinen kaynak sürümlerini karşılaştırır.
- common_unique geçerli, benzersiz kurum + kademe + içerik indeksini arar. Koşulsuz indeks ve yalnız dolu özetleri kapsayan indeks kabul edilir.
- yks_request_keys iki benzersiz istek anahtarını, yks_writer sonuçlardan sonra makbuzu oluşturan bilinen iç işlevi ve dış çağrı işlevini denetler.
- mevcut_043, [043 değişikliğindeki](../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql) bir sütun, bir indeks, üç işlev ve iki tetikleyici adını kontrol eder.

Sorgu mevcut verinin tutarlılığını, etkili rol izinlerini, eşzamanlı kayıt davranışını, yedeği veya geri dönüşü doğrulamaz. Yapısal eşleşme yayın onayı sağlamaz.

## Yerel kanıt

[PGlite testi](../database/reconcile/check-048.mjs) ile 15 senaryo geçti. Boş şema, eksik özetleme, iki uyumlu tanım, devre dışı veya erken çalışan tetikleyici, değiştirilmiş işlev gövdesi, yanlış indeks kapsamı veya koşulu, yanlış sütun türü, eksik YKS yazıcısı, eksik pgcrypto, eksik istek anahtarı ve kısmi veya tam 043 nesne kümesi sınandı. Her sorgu BEGIN READ ONLY içinde çalıştı. Ayrıca portal prova şemasına yerel olarak test özetleme tanımları eklenince YAPISAL_ESLESME alındı.

Yalnız test veya sorgu değişirse depo kökünden yeniden çalıştırma örneği

```sh
cd database/reconcile
tmpdir=$(mktemp -d)
npm install --prefix "$tmpdir" --no-audit --no-fund --ignore-scripts @electric-sql/pglite@0.6.3
cp check-048.mjs "$tmpdir/"
node "$tmpdir/check-048.mjs"
```

Test yardımcı dosyası yalnız geçici bellek veritabanları kurar. İçindeki şema değişiklikleri ve örnek geçişler hedefte çalıştırılacak sorgunun parçası değildir.
