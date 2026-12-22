# 050 · Veritabanı izinleri ve yayın öncesi inceleme

22 Aralık 2026 · [12688f8](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/12688f842d1a63ce411af9eda3172956b6a69ddb) temelinde yalnızca depo ve bellek içi PGlite 0.6.3 kullanıldı. Uzak ortamlara erişilmedi. **Öğretmen ödevi izinleri doğrulanana kadar yayın beklemeli.**

**053 güncellemesi · 22 Aralık 2026** · Aşağıdaki tarihsel bulgu [kurulum üreticisinde giderildi](../CHANGELOG.md). Test projesindeki altı imza doğru. Canlıdaki durum bilinmiyor.

## Öğretmen ödevleri

[API](../api/_lib/teacherHomeworkPreview.ts) özet, oluşturma ve onay işlemlerini service_role üzerinden çağırıyor. Dış işlevler çağıranın yetkileriyle çalıştığı için iç işlevlere de erişim gerekiyor.

[Kurulum üreticisi](../database/release/portal.py) özel şemadaki yürütme izinlerini kaldırdıktan sonra kaynak dosyalardan seçtiği izinleri yeniden veriyor. Seçim kalıbı TO service_role önünde boşluk bekliyor. [Ödev izin komutunda](../docs/staging-migrations/teacher_portal_homework_preview.sql) bu ifade yeni satırda başlıyor. Bu nedenle üç özel işlevin izinleri üretilen pakette eksik. 049 mevcut izinleri korumayı kontrol etti. Başlangıçtaki eksiklik altı geçişten önceki kurulumdan geliyor.

| Yerel kontrol | Sonuç |
| --- | --- |
| Dıştaki 43 portal işlevi | Sunucu rolünün yürütme izni mevcut |
| Öğretmen ödev özeti, oluşturma ve onay | Üç dış işlev de iç çağrıda 42501 ile durdu |
| Özgün izin komutu yalnızca geçici işlemde geri verildiğinde | Sentetik ödev oluşturuldu, özette görüldü ve tamamlanmış örnek onaylandı |
| İstemci rolleri | Denenen düzeltme anon veya authenticated rolüne yürütme izni eklemedi |
| İşlem geri alındığında | Katalog raporu başlangıçla aynı |

**050 sonunda önerilen işlem** · İzinleri satır sonlarından bağımsız seçen bir düzeltmeyi ayrı değişiklik olarak sınamak ve üretilen pakette üç iç çağrının izinlerini doğrulamak. Hedefteki gerçek izinler ayrıca doğrulanmalı. Eski kurulum paketini yeniden çalıştırma veya tüm özel şemaya toplu izin verme. Bu incelemede üretici ve kalıcı izinler değiştirilmedi.

## Diğer bulgular

- [049 kurulumu](gecis-provasi-049.md) ve altı geçişin kullanıldığı sentetik şemada 50 tablo ile 43 dış ve 105 iç portal işlevi incelendi. İki istemci rolünde sorgunun taradığı tablo, sütun ve portal yürütme izinlerine rastlanmadı.
- Yerel şemada sekiz public ve üç education_private tablosunda RLS kapalıydı. RLS açık 15 tabloda politika yoktu. Sabit arama yolu bulunmayan stamp işlevi prova yardımcısıydı. Bunlar eksik tanımlar da içeren yerel kurulumun sonuçlarıdır. Hedefte aynı durumu kanıtlamaz. Genel izin veya politika eklenmedi.
- [Eski kayıtlardaki](../KNOWN_ISSUES.md) 19 tablo, üç işlevin arama yolu ve rls_auto_enable uyarıları açık. Yerel portalda rls_auto_enable yoktu. Bağımsız sentetik örnekte PUBLIC yürütme izni kaldırıldıktan sonra ensure_rls bağlantısı korundu. Gerçek tetikleyicinin davranışı sınanmadı.
- [PostgreSQL RLS kuralları](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) nedeniyle TRUNCATE ve REFERENCES izinleri ayrıca incelendi. [Sütun izinleri](https://www.postgresql.org/docs/current/functions-info.html) dahil dolaylı haklar kontrol edildi.

## Tekrar kullanım

[Salt okunur sorgu](../database/reconcile/permissions-050.sql) yalnız katalog bilgisi döndürür. Uzak hedefte kullanım için ayrı erişim izni gerekir. Önce coverage altında üç rolü ve beklenen nesne kapsamını doğrula. Eksik rol, yetki hatası veya boş kapsam başarı sayılmaz. homework_service için altı satırın tamamı ok olmalı. client_table, client_execute, public_rls_auto_execute, no_fixed_path ve rls_off satırlarını tek tek değerlendir. Sabit arama yolunun içeriği, politika koşulları ve tüm iç çağrıların doğruluğu sorgunun kapsamı dışındadır.

[Bağımsız deneme](../database/reconcile/check-050.mjs) yalnız bellekte eksik roller, miras alınan TRUNCATE, TRIGGER, sütun düzeyinde REFERENCES ve PUBLIC işlev izni ile olay tetikleyicisi bağlantısını sınar. Öğretmen işlemleri ayrıca yukarıdaki yerel portalda denendi. Denetim sorgusu değiştiğinde depo kökünden çalıştırılabilir.

```sh
cd database/reconcile
tmpdir=$(mktemp -d)
npm install --prefix "$tmpdir" --no-audit --no-fund --ignore-scripts @electric-sql/pglite@0.6.3
cp check-050.mjs "$tmpdir/"
node "$tmpdir/check-050.mjs"
```
