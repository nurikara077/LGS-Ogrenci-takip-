# 143 · Aynı staging sürümünde otomatik testler

27 Aralık 2026 · [0a1562d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/0a1562dd79ed958b215aeb2e42ff06a631dc1e09) · **Tarama tamamlandı. SQL kabulü açık.**

Uygulama, test beklentileri ve kilit dosyası bu sürümden alındı. Yerel çalışma alanı ve aynı Git arşivinin geçici kopyaları kullanıldı. Node 24.24.0, npm 11.21.3, Chromium 158. Mevcut kurulumda npm ls --depth=0 geçti. Yeni npm ci yapılmadı. Sunucu ve tarayıcılar yerelde çalıştı. Supabase sağlayıcısında sentetik yanıtlar kullanıldı. Uzak oturum, uzak SQL ve canlı erişimi yok.

## Otomatik test ve derleme sonuçları

| Kontrol | İlk tur | Ek doğrulama | Sonuç |
| --- | --- | --- | --- |
| npm test · Vitest | 198 dosyada 1.928 geçti, 10 atlandı | 6 dosyada 10/10 | 1.938 ayrı test geçti |
| Playwright | LOCAL_STORAGE 19 geçti, 5 atlandı | SUPABASE 9/9, dördü ortak sayfa kilidi testi | 24 ayrı senaryo geçti |
| node --test database/recovery/check-format.cjs | 25 geçti | Atlanan yok | Geçti |
| npm run lint | tsc --noEmit | Çıkış 0 | Geçti |
| npm run build · SUPABASE | Vite ve esbuild | App 485,37 kB | Geçti |
| npm run build · LOCAL_STORAGE | Vite ve esbuild | App 476,70 kB | Geçti |

İki derlemede de ExcelJS 940,03 kB ile 500 kB uyarısı verdi. npm ortamın http-proxy ayarı hakkında uyardı. [CI](../.github/workflows/ci.yml) ile aynı standart TypeScript denetimi kullanıldı. [141](temizlik-141.md) ek kullanılmayan sembol denetimi ayrı. Vercel dağıtımı veya uzak ön kontrol tetiklenmedi.

## Atlananlar

- Vitest ilk turdaki 10 test için beklenen Chrome yolunu bulamadı. Yönetici liste kurtarma, duyuru, yönetim formları, öğrenci kitap arama, panel geribildirimi ve 133 kapsam geçişlerinin beş testi geçici kopyada Chromium yolu seçilerek geçti. İlk tur beş işçi, ek tur iki işçi. Tarayıcı testlerinde 45 saniye sınırı kullanıldı.
- Playwright'ın yerel depolama turunda yönetici parola sıfırlama, iki ilk giriş ve iki T14 hata senaryosu sağlayıcı koşuluyla atlandı. Supabase derlemesinde bu beş senaryo ve diğer dört T14 senaryosu geçti. Dört ortak test iki kez sayılmadı. [086](son-kabul-086.md) dönemindeki üç eski parola testi bu sürümde geçti.
- Bu üç otomatik test grubunda son durumda atlanan veya başarısız test kalmadı. Aşağıdaki bağımsız SQL denemeleri ayrı değerlendirildi.

## Başarısız SQL testleri

**Yedi ayrı dosya.** [Öğretmen ve kademe testlerinin](../tests/sql/teacher-school-access) 31 dosyasından 25'i geçti. Altı dosya aşağıdaki noktalarda durdu. Ek olarak bir onarım testi iki kurulumda başarısız oldu. Hatalar yerel prova sonuçlarıdır. Staging üzerinde kullanıcıya yansıyan yedi kusur kanıtlamaz.

| Dosya | Gözlem ve takip |
| --- | --- |
| admin-lifecycle.sql | 56. satırda nakil geçmişi veya ilişkiler uyuşmadı. Üyelik tetikleyicisini eşleştir. |
| admin-student-management.sql | 19. satırda öğrenci, kimlik bilgisi, erişim ve üyelik için birleşik koşul geçmedi. Eksik alt koşulu yalıt. |
| automatic-access.sql | education_private.set_account_access imzası yerel şemada bulunamadı. Güncel yetki yolunu karşılaştır. |
| exam-analytics.sql | save_exam_points içinde 42501 yetki reddi. Rolü ve sınav kapsamını denetle. |
| management-scope.sql | 76. satırda teslim öncesi onayın reddi bekleniyor. [131](ogretmen-131.md) ile aynı eski beklenti. Doğrudan öğretmen onayını ve tekrar engelini ayrı sına. |
| partial-class-homework-delete.sql | public.test_homework_submit bulunamadı. [117](odev-silme-117.md) bağlamındaki eski çağrıyı ve kademe bilgisini doğrula. |
| [repair-integration.sql](../tests/sql/class-task-repair/repair-integration.sql) | Eski RPC mevcutken ve yokken sekiz satırın karşılaştırması başarısız. [Kurulum](../tests/sql/class-task-repair/README.md) assigned_date sütununu ilk görüntü alındıktan sonra kaldırıyor. Yalnız tanı kopyasında görüntüden bu alan çıkarılınca 8/8 eşleşti ve iki deneme de geçti. Özgün sonuç başarısız kaldı. |

## SQL ortamı ve sınırlar

- [Portal deneme şeması](../database/release/portal-test-setup.mjs) ve [098](../database/release/check-098.mjs) hazırlığı temel alındı. Yalıtılmış PGlite ortamında eksik varsayılanlar, benzersizlik koşulları, görev okuma izni ve [135](bildirimler-135.md) bildirim sütununun boş değer davranışı tamamlandı. Özgün test SQL dosyaları değiştirilmedi.
- **İki kurulum engeli** ayrıca kaydedildi. 20261224191237 beklenen portal tanımını, 20261225160000 grup çözümleyici tanımını bulamadı. İki işlem geri alındı. Kalan denemeler kısmi yerel şemada yürüdü. Bu iki geçişin kabulü ve 31 dosyanın güncel staging ile birebir şemada tekrarı açık. Güvenlik kontrolleri kaldırılmamalı.
- PGlite ile LGS birinci aşama, temel yayın, portal, 048, 049 ve 051, 050, 074, 098 kontrolleri geçti. 049 içindeki dört arama yolu kontrolü ve aynı hazırlıkta ayrı 043 tekrar yükleme testi geçti.
- Geçici PostgreSQL 17.12 üzerinde 100 kilit kontrolü, atomik atama, üyelik, iki yönlü çakışma, onarım eşzamanlılığı ve tarih uyumluluğu geçti. Aynı istekte bir ilk kayıt ve bir tekrar yanıtı görüldü. Çakışan ikinci işlemlerin reddi beklenen sonuçtu. Yerel sunucular durduruldu.
- Gerçek yedek gerektiren geri yükleme provaları kapsam dışı tutuldu. Uzak kayıtlara erişilmedi. Sonraki adım [144](../TASKS.md#plan-112) iki kademede panel kabulü. SQL bulgularını açık tut.
