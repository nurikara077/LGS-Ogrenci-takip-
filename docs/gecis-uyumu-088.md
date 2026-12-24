# 088 · Öğretmen onayı için 074 geçiş uyumu

24 Aralık 2026 · [Staging 6b49fe1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6b49fe10aee09bb22acba5c19914ddfab3cad00a) tabanında hazırlandı. [086](son-kabul-086.md) sırasında görülen yerel kurulum farkı iki şemada yalıtılmış olarak doğrulandı. Uzak SQL çalıştırılmadı.

## Uygulama yolu

[074](ogretmen-onayi-074.md) staging'de zaten uygulanmış durumda. Tekrar uygulamayın. [Geçiş kaynağı](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql) ve [geri dönüş kaynağı](staging-migrations/rollback-074.sql) public şemasına yazılmıştır. [Birleşik kurulum](../database/release/portal.py) aynı işlevi education_private şemasına taşır. Geçmiş dosyalar değişmedi. Özel şemada ham dosyaları doğrudan çalıştırmak uyumsuzluğu yeniden üretir.

074 henüz uygulanmamış bir kurulum için [üretici](../database/release/homework074.py) kullanılmalı. Hedefe erişim izni varsa önce aşağıdaki salt okunur sorguyla iki imzadan hangisinin var olduğunu belirleyin. İkisi de yoksa durun. İkisi birlikte varsa [097 çift şema denetimini](cift-sema-097.md) ve mevcut onay işlevinin kullandığı şemayı esas alın.

```sql
SELECT to_regprocedure('public.test_homework_teacher_scope(text,text,text,text,text)') AS public_scope,
       to_regprocedure('education_private.test_homework_teacher_scope(text,text,text,text,text)') AS private_scope;
```

Depo kökünden birleşik kurulumun özel şeması için prova dosyalarını üretin. Yalnızca public imzası bulunan hedefte iki komutta da şema olarak public seçin.

```sh
python3 -B database/release/homework074.py up --schema education_private > 074-up.sql
python3 -B database/release/homework074.py down --schema education_private > 074-down.sql
```

Üretici bağlantı kurmaz. Çıktı tek işlemdir ve varsayılan olarak ROLLBACK ile biter. Kalıcı çıktı için ayrı yayın onayından ve hedefe eşdeğer kopyada provadan sonra ilgili komuta --apply-script eklenir. Betikler SQL istemcisinde hata halinde duracak biçimde yürütülmelidir. Üretici geçiş geçmişine kayıt eklemez. [Yayın prosedürüne](../DEPLOYMENT.md) göre uygulanan sürümü kaydedin. Aynı geçişi ikinci kez yürütmeyin.

Ön kontrol beş metin parametresi alıp tek boolean döndüren işlevi, mevcut onay işlevinin hangi şemayı kullandığını ve değiştirilecek üç imzayı kontrol eder. Geçişte iki, geri dönüşte bir kapsam çağrısı beklenir. Yeni ortak işlev, istemci izni veya kalıcı arama yolu eklenmez. Geri dönüş öncesinde yeni işlemleri durdurun, DIRECT_074 işaretli onayları ve geçmiş çalışma kayıtlarını inceleyin. İşlevlerin geri alınması bu kayıtları geri almaz.

## Doğrulama

[Portal kontrolü](../database/release/portal-check.mjs) içinde [074 denetimi](../database/release/check-074.mjs) için Node 24 ve PGlite 0.6.4 kullanıldı. database/release dizininde PGlite erişilebilirken `node portal-check.mjs --check-074` çalıştırılır.

- Birleşik kurulum ve aynı bellek veritabanında oluşturulan public düzeninde varsayılan prova, ileri geçiş ve geri dönüş geçti. Üç işlevin kimlikleri, sahipleri, izinleri, güvenlik modu ve işlev ayarları korundu.
- Yanlış hedef, bulunmayan işlev ve iki şemada aynı imza reddedildi. Test ödevi kapsamı öğretmen için kabul, öğrenci için ret verdi. Doğrudan onay ve geri alma, geçmiş çalışma ve tekrar isteği geçti.
- Geri dönüş sonrasında teslim edilmemiş ödeve doğrudan onay engellendi. Öğrenci reddi ve normal teslim onayı iki düzende de geçti. Altı hizmet imzası kontrol edildi.
- Uygulama paketi değişmedi. Tarayıcı ve tam testler tekrarlanmadı. Gerçek hedefin güncel yedeğiyle geçiş provası, ayrı onay ve 089 kapsamında RLS farkı bekliyor.
