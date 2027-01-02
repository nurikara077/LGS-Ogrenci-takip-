# 229 · LGS aktarımı ve tekrar okuma

[Test dosyası](../src/tests/lgs-import-229.test.ts) her biçim için ayrı bir bellek içi SQLite veritabanı açar. Node 24 üzerinde `npx vitest run src/tests/lgs-import-229.test.ts` ile çalışır.

| Sentetik dosya | İlk doğru / yanlış | Düzeltme, kayıt ve tekrar okuma için beklenen | İkinci aktarım sonrası beklenen sonuç sayısı |
|---|---|---|---|
| PDF, matematik | 5 / 1 | 6 / 1 | 1 |
| XLSX, altı ders | 30 / 6 | 31 / 6 | 1 |

Test dosya baytlarından başlar. Öğrenci eşleşmesini, kayıt öncesi deponun boş olduğunu, düzeltme gerekçesini, imzalı önizlemeyi, kayıt özetini ve öğrenci ekranının kullandığı okuma işlevini denetler. Aynı içerik için yeni önizleme oluşturulur. Kurum ve içerik özeti üzerindeki benzersiz kısıt ikinci yazmayı engeller. Uygulamanın 409 hatası döndürmesi ve ilk kaydın değişmemesi beklenir.

Gerçek ayrıştırıcılar ve sunucu depo işlevleri kullanılır. Kimlik, dizin ve nesne depolama sentetiktir. SQLite bağdaştırıcısı kayıt RPC'sinin test karşılığıdır. PostgreSQL işlevleri, uzak erişim yetkileri ve tarayıcı bu kontrolün dışındadır.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
