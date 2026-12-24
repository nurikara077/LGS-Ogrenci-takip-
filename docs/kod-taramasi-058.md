# 058 · Kod, paket ve kart düzeni incelemesi

24 Aralık 2026 · [Staging 5bf3138](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/5bf3138bd59713343c0877339cedbfea0c5f5070). Son test uygulaması c104d80 ile fark yalnızca belgelerde. Kod, paket, dal veya kayıt silinmedi. Uzak ortamlara test isteği gönderilmedi.

## Bağımlılıklar

708 izlenen dosya içinde 474 JS/TS dosyasının modül başvuruları TypeScript ile tarandı. İstemci, sunucu ve dokuz API girişinden 236 dosyaya ulaşıldı. Taranan yerel kod başvuruları çözüldü. Testler ve araçlar dahil önceki beş adayın doğrudan içe aktarımı bulunmadı. Dinamik olarak üretilen yollar ve harici araçlar bu taramanın dışında.

- QuickSwitchModal yalnızca gezinme çubuğunda olmaması gerektiğini doğrulayan testte anılıyor. StudentOverdueTasksView ve ClassAnalytics için de çağıran bulunmadı. Kaldırma onaylanırsa gezinme, geciken ödevler ve sınıf analizi ayrı doğrulanmalı.
- [educationDatabaseClient](../api/_lib/educationDatabaseClient.ts) kademe için imzalı erişim belirteci ve istemci oluşturuyor. [supabaseUsersRepository](../api/_lib/supabaseUsersRepository.ts) sınırlı kullanıcı özetleri okuyor. Depoda dışarıdan bu işlevleri çağıran tanılama veya kurtarma yolu bulunmadı. Harici kullanım belirsiz olduğundan ikisini koru.
- preAuthQuickMenu açılışta kullanılıyor. İki öğrenci önizleme dosyası HTML ve Vite yapılandırmasına bağlı. Koru.
- [Paket listesi](../package.json) ve kilit dosyasında motion 12.43.0, autoprefixer 10.6.0 ve @google/genai 2.22.0 için başka paket bağımlılığı veya depoda doğrudan kullanım bulunmadı. Harici PostCSS ve geliştirme araçlarını teyit etmeden kaldırma. Vite 6.4.5 iki listede aynı aralıkta. [Sunucu](../server.ts) doğrudan içe aktarıyor. Tekilleştirme onaylanırsa dependencies kaydını koru.

## Ölçümler

- Ek TypeScript kontrolü geçmedi. tsc --noEmit --noUnusedLocals --noUnusedParameters toplam 94 tanı verdi. TS6133 sayısı 92, TS6196 ve TS6198 birer adet. Önceki dağılım aynı.
- Yerel Vite istemci derlemesi geçti. Küçültme sonrasında App 658,53 kB ve ExcelJS 940,03 kB ile 500 kB uyarısı sürdü. Tam kabul, sunucu derlemesi ve temiz kurulum tekrarlanmadı.

## 083 önerisi için ön inceleme

[Önceki rapordaki](alti-dal-son-kontrol-058.md) iki sütun bilgisi güncel yönetici menüsüne ait. [Eski dal](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/392f20d269acb5898024e3875bcf277c7914550c) üç rolde HomeTileGrid kullanıyordu. Bugün [App](../src/App.tsx) öğrenci oturumuna göre iki farklı ekran seçiyor. Derlenmiş CSS ve eski dalın CSS kurallarından çıkan sütun sayıları aşağıda. Varsayılan yazı boyutu 16 px kabul edildi.

| Menü | 375 px | 768 px | 1440 px |
| --- | --- | --- | --- |
| [Kademe öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) · Ödevlerim altındaki üç kısayol | 1 | 3 | 3 |
| [Diğer öğrenci menüsü](../src/components/student/StudentDashboard.css) | 1 | 2 | 3 |
| [Yönetici](../src/components/admin/InstituteDashboard.tsx) | 2 | 3 | 3 |
| Eski ortak kartlar | 1 | 3 | 3 |

İki öğrenci ekranında da telefon için tek sütun mevcut. Eski ortak stili taşımayı önermiyorum. Yerel Chromium çalıştırılabilir dosyası eksik olduğundan taşma, dikey hizalama ve görsel kabul açık. Eski yedi önizlemeyi dalda koru. Excel için mevcut sentetik girdiyi korumak ve alternatif dosya yolunu yalnızca ihtiyaç varsa eklemek öneriliyor. Bunlar silme veya yayın onayı vermez.
