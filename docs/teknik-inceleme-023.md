# 023 · Dal, kod ve bağımlılık incelemesi

21 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/9a2375687c65ac68804ddcb102362c86a11a7b10)

## Karar özeti

- 73 çalışma dalının 26’sı ilk temizlik incelemesine uygun. Kalan 47 dalı şimdilik koru. Açık PR, tarihsel kurtarma ve farklı commit geçmişi gerekçeleri aşağıda.
- Beş kaynak dosyasının uygulamadan veya testlerden çağrıldığı gösterilemedi. İki önizleme ve yedi test destek dosyasını bu gruba katma.
- Üç doğrudan paket kaldırma adayı. Vite iki yerde tanımlı. Önce her değişikliği ayrı doğrula.
- Dal, dosya veya paket silinmedi. Kod, yapılandırma, kilit dosyası ve veritabanı değiştirilmedi. Canlı sisteme erişilmedi.

## Dosyalar ve kod

634 izlenen dosyanın 456 JS/TS kaynağında TypeScript ile import, re-export, dinamik import ve require bağlantıları tarandı. Başlangıç noktaları src/main.tsx, server.ts ve api altında dokuz HTTP girişidir. Testler, araçlar ve yapılandırmalar ikinci turda eklendi. Yerel modül çözümlemesinde açık bağlantı kalmadı. esbuild ile diske yazmadan yapılan bağımsız paketleme taraması 233 girdi buldu. Yalnız türler için kullanılan dosyalar paket dışında kalabildiğinden tek başına bu sonuca göre karar verilmedi.

| Aday | Risk | Kanıt ve öneri |
| --- | --- | --- |
| [QuickSwitchModal](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/e12b19eb563fc13105e2fc3993019a2aaa8cc8f2/src/components/common/QuickSwitchModal.tsx) | Düşük–orta | Giriş bağlantısı yok. resource-header-sticky testi Navbar içinde bulunmamasını denetliyor. Geçiş ve oturum açma akışlarını sınamadan bağlı yardımcıları kaldırma. |
| [StudentOverdueTasksView](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/e12b19eb563fc13105e2fc3993019a2aaa8cc8f2/src/components/student/StudentOverdueTasksView.tsx) | Orta | Uygulama bağlantısı yok. Kurtarma betiğinde ve kaynak karşılaştırmasında adı var. Öğrenci geciken ödevler ekranıyla eşdeğerliği doğrula. |
| [ClassAnalytics](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/e12b19eb563fc13105e2fc3993019a2aaa8cc8f2/src/components/teacher/ClassAnalytics.tsx) | Orta | Paket dışında. Tarihsel kurtarma listesinde yer alıyor. Öğretmen sınıf raporları ve önceki ekranın özelliklerini karşılaştır. |
| [supabaseUsersRepository](../api/_lib/supabaseUsersRepository.ts) | Yüksek | readShadowUsers için çağrı bulunamadı. Harici tanılama veya geçiş kullanımı olup olmadığını ayrıca denetle. |
| [educationDatabaseClient](../api/_lib/educationDatabaseClient.ts) | Yüksek | Dış çağrı bulunamadı. Yetkilendirme ve kurtarma kapsamı nedeniyle [kaynak karşılaştırması](birlestirme-durumu.md) ile birlikte koru. |

**Korunacaklar.** student-dashboard-preview.html ve vite.student-preview.config.ts, src/dev altındaki studentDashboardPreview.tsx ve studentDashboardPreviewContext.ts dosyalarını kullanıyor. Uygulama girişlerinden erişilmeyen ancak testlerle bağlantılı yedi dosya aşağıda.

- `src/data/mockData.ts` ve `src/migrations/import-fen-8-resources.ts`
- `src/utils/` altında `bookProgress.ts`, `cryptoUtils.ts`, `preAuthQuickMenu.ts`, `quickMenu.ts`, `studentHomeworkPageSummary.ts`

132 SQL dosyasının yaşam döngüsü uygulama importlarından çıkarılamaz. Geçişler, geri dönüşler, SQL testleri, kurtarma araçları, anonim Excel örnekleri ve index.html tarafından çağrılan okul logosu korunmalı.

**Kod içi adaylar.** Projedeki varsayılan denetime ek olarak `tsc --noEmit --noUnusedLocals --noUnusedParameters` çalıştırıldı. 88 tanı üretildi (86 TS6133, bir TS6196, bir TS6198). Bunlar otomatik silme listesi değildir.

- Düşük riskli başlangıç noktaları AdminTeachersView içindeki Phone, Building2 ve ChevronRight içe aktarımları ile AdminExamResultsView içindeki ExamExcelColumnOption türü.
- AdminSchoolWorkspace içindeki DirectoryTable ve examResultsRepository içindeki verifyExcelPreviewToken ile ensureQuestionCountsResolvable işlevleri için çağrı bulunamadı. Aktif decodeAndVerifyExcelPreviewToken doğrulamasını ve soru sınırı testlerini koru.
- supabaseStudyRecordsRepository içindeki authorizedTask değerinin okunmaması, ona değer atayan yetki kontrolünün kaldırılabileceğini göstermez. Yan etkiler ve erişim testleri ayrıca değerlendirilmeli.

## Doğrudan bağımlılıklar

[Manifest](../package.json) ve [kilit dosyası](../package-lock.json) karşılaştırıldı. Üç adayın kaynakta doğrudan kullanımı ve kilit dosyasında başka paket tarafından bildirilen bağımlılık, isteğe bağlı bağımlılık veya eş bağımlılık ilişkisi bulunmadı.

| Paket | Kilit sürümü | Risk ve öneri |
| --- | --- | --- |
| motion | 12.43.0 | Düşük. CSS içindeki reduced-motion medya sorgusu bu paketi gerektirmiyor. Arayüz ve önizleme kontrolleriyle başla. |
| autoprefixer | 10.6.0 | Düşük–orta. İzlenen PostCSS ayarı yok. Tailwind Vite eklentisi kullanılıyor. CSS çıktısını ve mobil tarayıcıları karşılaştır. |
| @google/genai | 2.22.0 | Orta. Kaynak çağrısı bulunmadı. README ve metadata.json Gemini kullanımına işaret ediyor. Harici geliştirme ortamı gereksinimini netleştir. Ortam ayarlarını değiştirme. |
| vite | 6.4.5 | Hem dependencies hem devDependencies içinde aynı aralıkla tanımlı. server.ts ve derleme kullanıyor. Tek tanıma indirmeden önce sunucunun çalışma zamanı gereksinimini doğrula. |

react-is, Recharts eş bağımlılığı. tesseract.js-core ve @tesseract.js-data/tur [Vite yapılandırmasından](../vite.config.ts) OCR varlığı olarak yükleniyor. pdfjs-dist işçisi [Vercel ayarında](../vercel.json), tailwindcss CSS içinde, dotenv sunucuda kullanılıyor. Bunları koru.

## GitHub dalları

main ve staging hariç tüm dal uçları staging ile karşılaştırıldı. Tarih, son commit’in tarihidir. Dalın son kullanıldığı zamanı göstermez. Fark, staging geçmişinde yer almayan commit sayısıdır. Eşdeğer sütunu git cherry ile bulunan eşdeğer yama sayısını birleştirme dışı commit sayısına oranlar. Yama karşılaştırması birleştirme sırasında çözülen çatışmaları kapsamaz. PR sütununda A açık, B birleştirilmiş, K birleştirilmeden kapatılmış anlamına gelir. Yıldız, PR başının güncel dal ucundan farklı olduğunu gösterir.

### 26 dal · ilk inceleme

Son commit ve birleştirme kaydı staging geçmişinde. Bu dallar açık PR hedefi veya kaynağı olarak görünmüyor. Silme öncesi otomasyon, sürüm ve geri dönüş bağlantılarını denetle.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `codex/admin-student-password-reset` | 2026-11-06 | `a3b3df1add` | 0 | — | 79B |
| `codex/exam-import-manual-corrections-20261122` | 2026-11-23 | `9e97131a6f` | 0 | — | 94B |
| `codex/exam-session-results` | 2026-11-30 | `e07019fb6b` | 0 | — | 100B |
| `codex/fix-account-password-reset` | 2026-11-07 | `b4a43d2f5d` | 0 | — | 80B |
| `codex/health-endpoint-47` | 2026-10-20 | `a31e5a8202` | 0 | — | 48B |
| `codex/partial-class-homework` | 2026-11-15 | `7046e611e9` | 0 | — | 84B |
| `codex/private-student-book-visibility` | 2026-10-15 | `a1024e01cb` | 0 | — | 26B |
| `codex/remember-student-login` | 2026-10-30 | `61070fe442` | 0 | — | 61B |
| `codex/remove-teacher-dashboard-icons` | 2026-11-05 | `4d51d6042e` | 0 | — | 75B |
| `codex/secure-logout-credentials` | 2026-11-05 | `0d8e5e2637` | 0 | — | 76B |
| `codex/student-homework-matrix` | 2026-10-14 | `9e064f6d58` | 0 | — | 25B, 24B\*, 23B\*, 22B\*, 21B\*, 20B\*, 19B\*, 18B\*, 17B\*, 16B\*, 15B\*, 14B\*, 13B\*, 12B\*, 11B\*, 10B\*, 9B\*, 8B\*, 7B\*, 6B\*, 5B\*, 4B\*, 3B\*, 2B\* |
| `codex/student-resource-sidebar-main` | 2026-10-19 | `2a0bc37d0f` | 0 | — | 43B, 41B\*, 40B\*, 39B\*, 38B\*, 37B\*, 36B\* |
| `copilot/exam-results-status-fix` | 2026-11-24 | `b39be60888` | 0 | — | 95B |
| `feat/exam-metadata-edit-auth` | 2026-11-30 | `42cb6c7571` | 0 | — | 99B |
| `feat/student-exam-net-summary` | 2026-11-30 | `4cd062cd02` | 0 | — | 101B |
| `feature/deneme-sonuclari` | 2026-11-21 | `5e34fa289b` | 0 | — | 86B |
| `feature/exam-import-excel-flexible` | 2026-11-22 | `710231bb4f` | 0 | — | 92B |
| `feature/exam-import-excel-mapping-ui` | 2026-11-22 | `88ceac72eb` | 0 | — | 93B |
| `feature/pdf-preview-readonly` | 2026-11-22 | `b994d8c8be` | 0 | — | 89B |
| `feature/tarhan360-dashboard-desktop-fix` | 2026-10-19 | `2007e103cd` | 0 | — | 45B |
| `feature/tarhan360-student-dashboard` | 2026-10-19 | `cdacb437a2` | 0 | — | 44B |
| `feature/tarhan360-today-tasks-completed-20261019` | 2026-10-21 | `973818b1b7` | 0 | — | 46B |
| `fix/exam-social-inkilap-catalog-staging` | 2026-11-29 | `5d33094f56` | 0 | — | 98B |
| `fix/okulistik-hbs-pdf-parse` | 2026-11-22 | `88e2a37947` | 0 | — | 87B |
| `perf/class-homework-history-check` | 2026-10-30 | `3b198fcd01` | 0 | — | 62B |
| `test/fix-t08-t14-page-locks` | 2026-11-27 | `59de167fb6` | 0 | — | 97B |

### 5 dal · açık PR kaynağı

PR sonuçlanana kadar koru. #103 kaynağının commit’i staging geçmişinde olsa da PR açık.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `feat/teacher-direct-approval` | 2026-12-19 | `80ea740369` | 0 | — | 103A |
| `feature/exam-import-foundation` | 2026-11-22 | `b3a8c78d19` | 1 | 0 / 1 | 91A |
| `fix/exam-upload-xlsx-validation` | 2026-11-22 | `dabb7ab96f` | 1 | 0 / 1 | 88A |
| `fix/okulistik-puan-ana-ders-pdf` | 2026-11-22 | `d75a17f157` | 1 | 0 / 1 | 90A |
| `security/auth-first-login-hardening-20261101` | 2026-11-03 | `89f05b615b` | 6 | 0 / 5 | 73A |

### 2 dal · özel amaçla koru

feat/tarhan360-school-level-foundation açık #103 için hedef dal. integration/reconcile-tarhan360 [kaynak karşılaştırmasında](birlestirme-durumu.md) referans alınıyor.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `feat/tarhan360-school-level-foundation` | 2026-12-19 | `418462476a` | 0 | — | 102B |
| `integration/reconcile-tarhan360` | 2026-12-19 | `131d6e60dc` | 0 | — | — |

### 32 dal · birleştirme kaydı var, özgün geçmiş farklı

Her dalın son commit’i birleştirilmiş PR başıyla eşleşiyor ve o PR’ın birleştirme commit’i staging geçmişinde. 25 dalın tüm normal commit’leri için eşdeğer yama bulundu. Diğer 7 dalda PR değişikliklerini bütün olarak karşılaştır. Özellikle yayın, yetki ve kimlik doğrulama dallarının geri dönüş işlevini denetle.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `ci/release-validation-20261111` | 2026-11-11 | `88539cd6fe` | 2 | 0 / 2 | 82B |
| `codex/combined-dashboard-20261025` | 2026-10-26 | `b62013ac48` | 3 | 0 / 3 | 54B |
| `codex/consistent-portal-notices` | 2026-10-16 | `030b7f0fd4` | 1 | 1 / 1 | 30B |
| `codex/fix-homework-history` | 2026-10-30 | `b691d30f32` | 1 | 1 / 1 | 60B |
| `codex/private-student-homework-scope` | 2026-10-16 | `2bceb82574` | 1 | 1 / 1 | 29B, 28B\*, 27B\* |
| `codex/resource-sidebar-groups` | 2026-10-17 | `89d3222dcb` | 1 | 1 / 1 | 33B |
| `codex/sticky-resource-search` | 2026-10-17 | `e9ce1d7a72` | 1 | 1 / 1 | 31B |
| `codex/sticky-resource-search-all-roles` | 2026-10-17 | `4abb9e63b2` | 1 | 1 / 1 | 32B |
| `codex/student-homework-progress-bar-20261024` | 2026-10-24 | `fcc3b08ede` | 1 | 1 / 1 | 53B |
| `feat/teacher-task-approval-toggle-20261029` | 2026-10-30 | `4e36ac3a9b` | 2 | 0 / 2 | 59B |
| `feature/arena-student-panel-20261103` | 2026-11-04 | `e2c49acb86` | 1 | 1 / 1 | 74B |
| `feature/maintenance-status-diagnostic` | 2026-10-28 | `ccecdba1ba` | 1 | 1 / 1 | 57B |
| `feature/student-class-membership-pr-20261114` | 2026-11-15 | `9a168357a0` | 5 | 0 / 5 | 83B |
| `feature/t06-teacher-task-auth` | 2026-10-22 | `26bc1933ce` | 1 | 1 / 1 | 51B |
| `feature/task-creation-maintenance-gate` | 2026-10-28 | `42e00e9e7a` | 1 | 1 / 1 | 56B |
| `fix/class-batch-resource-authorization` | 2026-10-31 | `1c1463cd8c` | 1 | 1 / 1 | 64B |
| `fix/class-page-lock-visual-regression` | 2026-10-31 | `25ac2636c1` | 1 | 1 / 1 | 65B |
| `fix/homework-history-validation` | 2026-11-06 | `e729757c3f` | 1 | 1 / 1 | 77B |
| `fix/private-student-cross-subject-access-20261106` | 2026-11-06 | `d35573ada9` | 1 | 1 / 1 | 78B |
| `fix/student-dashboard-ux-20261021` | 2026-10-21 | `f7e94a59f1` | 1 | 1 / 1 | 50B |
| `fix/student-weekly-allocation-progress` | 2026-10-21 | `a5966bdb39` | 1 | 1 / 1 | 49B |
| `fix/task-page-history-readonly-20261101` | 2026-11-01 | `4de1fe8007` | 1 | 1 / 1 | 69B |
| `fix/task-page-lock-504-20261101` | 2026-11-01 | `047f023d69` | 1 | 1 / 1 | 70B |
| `fix/teacher-homework-review-20261029` | 2026-10-29 | `02f413e8a2` | 1 | 1 / 1 | 58B |
| `fix/teacher-homework-verification-sync-20261031` | 2026-11-01 | `8d97e379c4` | 1 | 1 / 1 | 66B |
| `fix/teacher-overdue-count-consistency-main-20261101` | 2026-11-05 | `b7658a4f91` | 1 | 1 / 1 | 72B |
| `fix/teacher-pending-counter-race-20261101` | 2026-11-01 | `2b559c9668` | 1 | 1 / 1 | 71B |
| `perf/teacher-task-scope-batch-20261101` | 2026-11-01 | `22ad68b0cb` | 1 | 1 / 1 | 67B |
| `release/teacher-given-assignments-20261119` | 2026-11-19 | `dde8e4e0ca` | 1 | 1 / 1 | 85B |
| `security/remove-demo-admin-bypass-20261108` | 2026-11-13 | `13845afb0e` | 9 | 0 / 8 | 81B |
| `work/atomic-class-assignment-main-integration` | 2026-10-28 | `3b89755737` | 3 | 0 / 2 | 55B |
| `work/t20-teacher-integration` | 2026-10-27 | `406677b890` | 7 | 0 / 6 | 52B |

### 2 dal · yalnız yama eşdeğerliği

Normal commit’lerde eşdeğer yama var. Son dal sürümü için birebir eşleşen birleştirilmiş PR yok. Önce farkları doğrula.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `codex/remove-search-unify-resource-groups` | 2026-10-17 | `adc04e9413` | 2 | 2 / 2 | 35K, 34B\* |
| `perf/teacher-task-scope-main-20261101` | 2026-11-01 | `610e6535ed` | 1 | 1 / 1 | 68K |

### 6 dal · özgün değişiklik riski

Yama karşılığı veya PR birleştirme kanıtı eksik. Aşağıdaki dalları inceleme bitene kadar koru.

| Dal | Son tarih | Commit | Fark | Eşdeğer / normal | PR |
| --- | --- | --- | ---: | ---: | --- |
| `arena/21fb5122-lgs-ogrenci-takip` | 2026-10-30 | `6674bb050e` | 1 | 0 / 1 | 63K |
| `cline/bpqb5dvf` | 2026-10-18 | `392f20d269` | 6 | 0 / 6 | 42K |
| `codex/startup-data-loading` | 2026-10-11 | `f749afa923` | 3 | 0 / 3 | 1K |
| `copilot/exam-import-auto-mapping` | 2026-11-29 | `574b217dd8` | 1 | 0 / 1 | 96B\* |
| `fix/login-logout-session-security` | 2026-12-01 | `e7a550c566` | 2 | 0 / 2 | — |
| `security/staging-supabase-failclosed-20261108` | 2026-11-09 | `f3b3357705` | 3 | 1 / 3 | — |

### Öncelikli inceleme notları

- fix/login-logout-session-security ve security/staging-supabase-failclosed-20261108 dallarında oturum ve test ortamı erişim kodları var. Yetki testleri ve değişiklik karşılaştırması yapılmadan kaldırılmamalı.
- copilot/exam-import-auto-mapping dalı #96 sonrası farklı bir uçta. Fark sınav Excel uçtan uca testiyle ilgili. Güncel test kapsamıyla karşılaştır.
- arena/21fb5122-lgs-ogrenci-takip, cline/bpqb5dvf ve codex/startup-data-loading için kapatılmış PR’lar birleştirme kanıtı sağlamıyor. Öğrenci arayüzü, önizleme varlıkları ve başlangıç veri yüklemesini incele.

## Önerilen sıra

1. Olası bir temizlik öncesi dal uçlarını, açık PR kaynak ve hedeflerini, koruma kurallarını ve yayın bağlantılarını yeniden kontrol et. 26 adayın tam SHA değerlerini geri dönüş için sakla. Bu rapor silme onayı içermez.
2. Kod temizliğinde önce kullanılmayan basit içe aktarımları ayrı değerlendir. Ardından paketleri tek tek incele. Her aday için izole kurulum, tür kontrolü, testler, derleme ve ilgili tarayıcı senaryoları gerekir.
3. Kurtarma, kimlik doğrulama, veri aktarımı ve SQL dosyalarını en son ele al. Harici çağrılar ve operasyonel kullanım yalnızca statik analizle dışlanamaz. Bu görevde paket kaldırma provası yapılmadı.
