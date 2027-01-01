# 219 · Bugünkü görevler ve haftalık plan

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

## Hata ve düzeltme

Pazar açık bırakılan planda pazartesi Yenile seçildiğinde başlık 4 Ocak tarihini gösterdi. Plan ise 28 Aralık–3 Ocak haftasında kaldı. İlk Chromium denemesinde 4–10 Ocak aralığı bulunamadı.

[Öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) artık güncel haftayı her yeni okul tarihiyle birlikte hesaplıyor. Önceki veya Sonraki ile seçilen farklı bir hafta yenilemede korunuyor. Güncel haftaya dönünce seçim yeniden okul tarihini izliyor. Menüden veya ana sayfa kartından plana girildiğinde güncel hafta açılıyor.

[159](bugunku-gorevler-159.md) ile aynı şekilde okul tarihi sunucudan alınır. Açık ekranda yeni gün Yenile ile gelir. Gece yarısında otomatik yenileme eklenmedi. [163](haftalik-program-163.md) kapsamındaki haftalık tekil görev sayımı ve sayfa dağıtımı korundu.

## İstanbul saatine göre sınır testleri

[Chromium senaryoları](../src/tests/scope-transitions-133.browser.test.ts) ortaokul ve lise için aynı sentetik görevleri kullandı. UTC zamanlarından Europe/Istanbul ile okul tarihi üretildi. Ana sayaç ve günlük liste, haftalık plandaki ilgili günün çalışma satırlarıyla karşılaştırıldı.

| İstanbul zamanı | Günlük görev | Günlük sayfalar | Haftalık tekil görev |
| --- | --- | --- | --- |
| 31 Aralık 2026 Perşembe 23.59.59 | 1 | 1–5 | 3 |
| 1 Ocak 2027 Cuma 00.00.00 | 1 | 6–10 | 3 |
| 3 Ocak 2027 Pazar 23.59.59 | 1 | 11–16 | 3 |
| 4 Ocak 2027 Pazartesi 00.00.00 | 2 | 17–22 | 2 |
| 5 Ocak 2027 Salı | 0 | Yalnızca teslim ve kontrol | 2 |

Pazartesi önceki haftadan kalan kontrol ayrı göründü. Salı günkü teslim ile kontrol aynı ödeve ait tek hatırlatma satırında yer aldı. İkisi de çalışma toplamına eklenmedi.

SQL ve uzak öğrenci kayıtları değişmedi. Sırada 220 kapsamında uzun ödev geçmişinde hata sonrası yeniden deneme var.
