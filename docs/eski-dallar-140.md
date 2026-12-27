# 140 · Eski dalların aktarım ve silme riski

27 Aralık 2026 · [Staging f18f5b3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f18f5b3b2a3f6dcd47c1c008d7bc065d95e161f7) · 47 çalışma dalının tamamı [058 uçlarıyla](dal-uclari-058.md) eşleşti. GitHub dal listesi ve PR kayıtlarında bu dalları kaynak veya hedef olarak kullanan açık PR bulunmadı. Açık #108 ayrı. Hiçbir eski dal, PR veya canlı kaynak değiştirilmedi.

## Karar

- **34 düşük riskli aday.** 32 dalın tam uç kimliği birleşmiş PR kaydıyla eşleşiyor ve birleşme commit’i staging geçmişinde. 30 dalda ortak atadan itibaren değişen yollar birleşme anında birebir aynı. #49 ve #65’te başka değişikliklerle birlikte yer alan farklı dosyalarda da dalın eklediği dolu satırlar mevcut. İki ek dalda tüm yamalar eşdeğer. Bu kanıt işlevlerin sonraki sürümlerde hiç değişmediğini göstermez.
- **İki özel referansı koru.** Okul temeli (#102 ve eski #103 hedefi) ile integration/reconcile-tarhan360 geçmişte mevcut. [058](temizlik-058.md) karşılaştırma ve geri dönüş amacıyla saklıyor.
- **Beş kapalı PR kaynağını ayrı değerlendir.** [#103, #88, #90 ve #91](pr-son-kontrol-058.md) birleştirilmeden kapandı. #103 ucu staging geçmişinde. #88 ve #90 eklemeleri güncel dosyalarda mevcut. #91’in 32 satırı birebir taşınmadı. [Yönetici ekranı](../src/components/admin/AdminExamResultsView.tsx) ad, tarih ve önizleme tutarlılığını farklı uyguluyor. [124 kabulü](sinav-yukleme-124.md) korunmalı. [#73](pr-73-kapanis-058.md) için 60 günlük eski parola geçişi bilinçli olarak alınmadı. Özgün geçmiş ve tasarım kararları nedeniyle bu grubu otomatik silme listesine ekleme.
- **Altı özgün dalı koru.** Aşağıdaki farklarda zorunlu bir ürün işlevinin eksik kaldığına dair yeni kanıt yok. Eski kodu topluca birleştirme.

## Birebir aktarılmayanlar

1. **Cline · Yüksek risk.** Tek sütunlu telefon tasarımı, dikey ortalama, eski kart testi ve yedi önizleme birebir alınmadı. [083](ogrenci-kartlari-083.md) ve [084](arsiv-excel-084.md) kararları geçerli. Kaynak ağaç 1b781e6dfb3c4ac27c81e1007a81ae3d34c19974 ve [yedi SHA-256](onizleme-084.sha256) eşleşti (2.700.943 bayt). Belgelenen ZIP bu çalışma kopyasının .git/archives dizininde bulunmadı. Kaynak doğrulaması bağımsız yedek sağlamaz. Ad bilgisi içeren dosyaları yayımlama. Silme öncesi erişimi kısıtlı bağımsız yedek ve geri okuma doğrulaması gerekli.
2. **Codex · Kaynak arama.** [081](ogrenci-kaynak-arama-081.md) ile [kitap, yayınevi ve ders filtresi](../src/components/student/StudentBookSearch.tsx) mevcut. Eski yardımcıları ve [085](temizlik-085.md) ile kaldırılan ekranı geri getirme.
3. **Arena · İlerleme.** Boş haftada genel orana geçiş alınmadı. [Güncel ekran](../src/components/student/StudentProgress.tsx) iki dönemi [082](ogrenci-ilerleme-082.md) uyarınca ayırıyor.
4. **Copilot · Excel.** Dalın tek farkı PR96_TEST_XLSX_PATH. [Test](../e2e/admin-exam-results-import.pw.ts) sabit 7.609 baytlık sentetik dosyayı bekliyor. 084 gereği yeni biçim ayrı örnekle sınanmalı.
5. **Fix · Oturum.** Eski uygulama ve test dosyaları birebir aynı değil. [080](oturum-yenileme-080.md) ve [önceki karşılaştırma](alti-dal-son-kontrol-058.md) geçerli. Eski oturum kodunu geri taşıma.
6. **Security · Derleme.** Ayrı mjs komutu yerine [staging derlemesi](../scripts/staging-preview-build.ts) TypeScript ön kontrolünü çağırıyor.

## Dal kanıtları

GitHub uçları iki kez karşılaştırıldı. da19c20 sonrasında yalnız App.tsx değişti. f18f5b3 üzerinde yama sayıları ve etkilenen yollar yeniden kontrol edildi. Fark, staging geçmişine girmeyen commit sayısıdır. + ve − Git cherry sonuçlarıdır. + birebir eşdeğeri bulunmayan, − eşdeğeri bulunan yamaları sayar. Birleştirme commit’leri bu sayılara girmeyebilir. Yollar sütunu dalın değiştirdiği yollar içinde bugün farklı olanların oranını verir. Silme kararı için tek başına yeterli değildir.

| Dal | Uç | Fark | + / − | Yollar | Kanıt |
| --- | --- | ---: | ---: | ---: | --- |
| arena/21fb5122-lgs-ogrenci-takip | [6674bb050](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6674bb050ef44d3aa945aa6f9cd359852c83266c) | 1 | 1 / 0 | 5 / 5 | Özgün risk |
| ci/release-validation-20261111 | [88539cd6f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/88539cd6fec0c8a45004de96263716ade718e02a) | 2 | 2 / 0 | 2 / 3 | #82 birleşti |
| cline/bpqb5dvf | [392f20d26](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/392f20d269acb5898024e3875bcf277c7914550c) | 6 | 6 / 0 | 13 / 13 | Özgün risk |
| codex/combined-dashboard-20261025 | [b62013ac4](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b62013ac48254f18c071f4a4a616d2683897408c) | 3 | 3 / 0 | 18 / 21 | #54 birleşti |
| codex/consistent-portal-notices | [030b7f0fd](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/030b7f0fd42b946154971c60cfda65462c15acc1) | 1 | 0 / 1 | 7 / 12 | #30 birleşti |
| codex/fix-homework-history | [b691d30f3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b691d30f32d6f41c3a4b2f4eaa120c7aa88daab2) | 1 | 0 / 1 | 2 / 2 | #60 birleşti |
| codex/private-student-homework-scope | [2bceb8257](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2bceb825743d9c2a86d7bd99271fc5251bdcc70d) | 1 | 0 / 1 | 4 / 7 | #29 birleşti |
| codex/remove-search-unify-resource-groups | [adc04e941](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/adc04e94130b9b56f65e2bd2ec16df2bbd989f1f) | 2 | 0 / 2 | 4 / 4 | Eşdeğer yama |
| codex/resource-sidebar-groups | [89d3222dc](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/89d3222dcb5f2a8ebe838479ed518d7c286d62ca) | 1 | 0 / 1 | 3 / 3 | #33 birleşti |
| codex/startup-data-loading | [f749afa92](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f749afa923301240fb319830bf7deff2ae4f8252) | 3 | 3 / 0 | 23 / 23 | Özgün risk |
| codex/sticky-resource-search | [e9ce1d7a7](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e9ce1d7a72cc4329c98708c29829b5316f66e47f) | 1 | 0 / 1 | 3 / 3 | #31 birleşti |
| codex/sticky-resource-search-all-roles | [4abb9e63b](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4abb9e63b29d042783fac430f15a7c3658c74891) | 1 | 0 / 1 | 3 / 3 | #32 birleşti |
| codex/student-homework-progress-bar-20261024 | [fcc3b08ed](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/fcc3b08edeb68def8720a49644e2fbe8f49c4614) | 1 | 0 / 1 | 5 / 7 | #53 birleşti |
| copilot/exam-import-auto-mapping | [574b217dd](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/574b217dd8977c679164dee8edb39091c5c11c6d) | 1 | 1 / 0 | 1 / 1 | Özgün risk |
| feat/tarhan360-school-level-foundation | [418462476](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/418462476aa899d0ba48f9d10bc62ef53e2c9398) | 0 | 0 / 0 | Ata | Özel referans |
| feat/teacher-direct-approval | [80ea74036](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/80ea740369b0d2dd8eb4d87ab59fe1138ebe4be6) | 0 | 0 / 0 | Ata | #103 kapandı |
| feat/teacher-task-approval-toggle-20261029 | [4e36ac3a9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4e36ac3a9b669446fa662a7d67ac44040453b761) | 2 | 2 / 0 | 15 / 15 | #59 birleşti |
| feature/arena-student-panel-20261103 | [e2c49acb8](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e2c49acb862388720b836e876e543e839ac014b4) | 1 | 0 / 1 | 3 / 8 | #74 birleşti |
| feature/exam-import-foundation | [b3a8c78d1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b3a8c78d194850d364ab604d34892b795e2d6fd0) | 1 | 1 / 0 | 1 / 1 | #91 kapandı |
| feature/maintenance-status-diagnostic | [ccecdba1b](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/ccecdba1bad8c53afebe220a3ada4938ce1b5351) | 1 | 0 / 1 | 1 / 2 | #57 birleşti |
| feature/student-class-membership-pr-20261114 | [9a168357a](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/9a168357a0d12ff20694a336c55947cab27f0dae) | 5 | 5 / 0 | 29 / 52 | #83 birleşti |
| feature/t06-teacher-task-auth | [26bc1933c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/26bc1933ce5d21ce9818b05d640235da5736ecb1) | 1 | 0 / 1 | 2 / 2 | #51 birleşti |
| feature/task-creation-maintenance-gate | [42e00e9e7](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/42e00e9e7a30821c23954f224b8f1760c3661fa4) | 1 | 0 / 1 | 3 / 3 | #56 birleşti |
| fix/class-batch-resource-authorization | [1c1463cd8](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1c1463cd8c4f55e9e56ac16cc54f5235e3269f05) | 1 | 0 / 1 | 4 / 5 | #64 birleşti |
| fix/class-page-lock-visual-regression | [25ac2636c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/25ac2636c171898de9423d22e3ef17cf18b7797a) | 1 | 0 / 1 | 4 / 4 | #65 birleşti |
| fix/exam-upload-xlsx-validation | [dabb7ab96](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/dabb7ab96ffa692c825d93200bfc74dd7aeb8079) | 1 | 1 / 0 | 2 / 2 | #88 kapandı |
| fix/homework-history-validation | [e729757c3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e729757c3f304126f6e5242341d163524c4247b3) | 1 | 0 / 1 | 3 / 4 | #77 birleşti |
| fix/login-logout-session-security | [e7a550c56](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e7a550c566f22acd4d689c9f7adec0abce90a469) | 2 | 2 / 0 | 9 / 20 | Özgün risk |
| fix/okulistik-puan-ana-ders-pdf | [d75a17f15](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d75a17f15743742fa4bc9f30441cc2d3feb56bae) | 1 | 1 / 0 | 1 / 2 | #90 kapandı |
| fix/private-student-cross-subject-access-20261106 | [d35573ada](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d35573ada96de2fb7fa4a7f8d4bb1248419db80a) | 1 | 0 / 1 | 2 / 3 | #78 birleşti |
| fix/student-dashboard-ux-20261021 | [f7e94a59f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f7e94a59f11f3158cc418be0fefb32df55cb448a) | 1 | 0 / 1 | 3 / 3 | #50 birleşti |
| fix/student-weekly-allocation-progress | [a5966bdb3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/a5966bdb397f1db9acc91fe813232269fe2b1b67) | 1 | 0 / 1 | 2 / 2 | #49 birleşti |
| fix/task-page-history-readonly-20261101 | [4de1fe800](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/4de1fe8007f3dd602e0999b9d2a52d1b6c582dfa) | 1 | 0 / 1 | 3 / 4 | #69 birleşti |
| fix/task-page-lock-504-20261101 | [047f023d6](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/047f023d694702eac4a804e7cf65be5c852785a0) | 1 | 0 / 1 | 3 / 3 | #70 birleşti |
| fix/teacher-homework-review-20261029 | [02f413e8a](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/02f413e8a26221747c8f9b4d7344bee1dfd122a2) | 1 | 0 / 1 | 8 / 8 | #58 birleşti |
| fix/teacher-homework-verification-sync-20261031 | [8d97e379c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8d97e379c49687b148e7148f854a424f395472e9) | 1 | 0 / 1 | 7 / 12 | #66 birleşti |
| fix/teacher-overdue-count-consistency-main-20261101 | [b7658a4f9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b7658a4f91ab140c4e25b4830729329e0cbc9917) | 1 | 0 / 1 | 3 / 4 | #72 birleşti |
| fix/teacher-pending-counter-race-20261101 | [2b559c966](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2b559c96688abcc8c749fefaf0ae5d4e4739da26) | 1 | 0 / 1 | 1 / 3 | #71 birleşti |
| integration/reconcile-tarhan360 | [131d6e60d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/131d6e60dc75e8572c701d8135922618cfbabf23) | 0 | 0 / 0 | Ata | Özel referans |
| perf/teacher-task-scope-batch-20261101 | [22ad68b0c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/22ad68b0cbd8db148907dd6c1ef71d7d22a7ac00) | 1 | 0 / 1 | 2 / 2 | #67 birleşti |
| perf/teacher-task-scope-main-20261101 | [610e6535e](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/610e6535ed217a98c1cee0c0cdf8588b07cdb6ab) | 1 | 0 / 1 | 2 / 2 | Eşdeğer yama |
| release/teacher-given-assignments-20261119 | [dde8e4e0c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/dde8e4e0ca6e21afe0711347ef9a2739c0bc3392) | 1 | 0 / 1 | 14 / 19 | #85 birleşti |
| security/auth-first-login-hardening-20261101 | [89f05b615](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/89f05b615b94aab4d1bd379dae01c3e3df3aa806) | 6 | 5 / 0 | 30 / 31 | #73 kapandı |
| security/remove-demo-admin-bypass-20261108 | [13845afb0](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/13845afb0e9c005aa41bae6ca9b6b1dde1f54f78) | 9 | 8 / 0 | 12 / 14 | #81 birleşti |
| security/staging-supabase-failclosed-20261108 | [f3b335770](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f3b3357705d395772176de40da1f62571c077d40) | 3 | 2 / 1 | 8 / 13 | Özgün risk |
| work/atomic-class-assignment-main-integration | [3b8975573](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/3b89755737e17b8c254254ec81ae49480252831a) | 3 | 2 / 0 | 19 / 30 | #55 birleşti |
| work/t20-teacher-integration | [406677b89](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/406677b890dda9e5ed38e63e697edda834f5a065) | 7 | 6 / 0 | 15 / 23 | #52 birleşti |

Sınırlar · Denetim Git, GitHub ve kaynak incelemesiyle sınırlı. Çalışma zamanı, harici otomasyonlar ve bağımsız yedekler doğrulanmadı. Olası silme öncesinde dal uçlarını, açık PR ilişkilerini, koruma kurallarını ve dış bağımlılıkları yeniden kontrol et. Ayrı kullanıcı onayı gerekli.
