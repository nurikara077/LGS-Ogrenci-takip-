# 058 · İlk 26 dalın temizliği

23 Aralık 2026 · Tamamlandı · [Ön inceleme](temizlik-058.md) · [Silme öncesi envanter](dal-uclari-058.md)

Kullanıcı yalnızca ilk 26 adaydan güvenli bulunanların silinmesine izin verdi. 26 dalın tamamı koşulları sağladı ve GitHub’dan kaldırıldı. Dal sayısı 75’ten 49’a indi. Kalan 47 çalışma dalı ve beş açık PR korundu.

## Son kontroller

- Her dalın tam commit kimliği önceki envanterle ve birleşmiş PR’ın kaynak ucuyla eşleşti. Tüm uçlar hem staging bce3870 hem main 6ba0bcc geçmişinde. İlgili PR birleşme commit’leri de staging geçmişinde.
- GitHub’da adaylar korumasızdı. Hiçbiri varsayılan dal veya açık PR kaynağı ya da hedefi değildi. Depodaki otomasyon ve yapılandırmalarda adayların adlarına doğrudan bağımlılık bulunmadı. Harici ekip otomasyonları ayrıca sınanmadı.
- Git bundle doğrulaması ve bağımsız çıplak depoya geri yükleme geçti. Git fsck hata vermedi. 26 ucun tamamına geri yüklenen geçmişten erişildi.
- Silme provası tam 26 dal seçti. İşlem öncesinde GitHub dal uçları, koruma bilgisi ve açık PR’lar yeniden kontrol edildi. Tek atomik Git gönderiminde her dal için beklenen tam kimlik şartı kullanıldı.
- Silmeden hemen sonra 49 dalın tüm uçları başlangıçla eşleşti. #73, #88, #90, #91 ve #103 açık kaldı. Kaynak dal, kaynak commit ve hedef dalları değişmedi. Sonrasında yalnızca staging belgeleri güncellendi.
- Kod, bağımlılıklar, uygulama ayarları ve veritabanı değiştirilmedi. Uygulama testleri ve derleme çalıştırılmadı. Canlıya bağlanılmadı.

## Geri dönüş

Çalışma alanında depo dışında `work/tarhan-058-bce3870/` klasöründe staging.bundle, inventory.json ve bağımsız restore.git bulunuyor. Bu yerel kopya GitHub’a yüklenmedi. Aynı bilgisayardaki kopya cihaz kaybına karşı koruma sağlamaz.

Bundle SHA-256 `cd8768a7d20562e378a08de7f8f78402046aa2d205c3acd838d190f830204645`

Geri dönüş gerekirse aşağıdaki tam kimliği ve özgün dal adını kullanın. Adın yeniden kullanılmadığını doğrulayın ve mevcut bir dalın üzerine yazmayın. Yedekte staging geçmişi yer alır. Silinen adların eşlemesi aşağıda ve inventory.json içinde saklanır.

## Silinen dallar

| Dal | Tam commit kimliği | Birleşmiş PR |
| --- | --- | --- |
| `codex/admin-student-password-reset` | `a3b3df1addf0b18ed07356cce712cf8f744cf054` | [#79](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/79) |
| `codex/exam-import-manual-corrections-20261122` | `9e97131a6f90e7e68f613539a96682f3d2ca3e6a` | [#94](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/94) |
| `codex/exam-session-results` | `e07019fb6b6790676a80a396580015d865e20f0d` | [#100](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/100) |
| `codex/fix-account-password-reset` | `b4a43d2f5d22b3ba8499761e015c3d96b12f19e6` | [#80](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/80) |
| `codex/health-endpoint-47` | `a31e5a82027cd892e248d3ae75f909acf0e709cf` | [#48](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/48) |
| `codex/partial-class-homework` | `7046e611e92af01c6b619acbb5dc13246e94343e` | [#84](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/84) |
| `codex/private-student-book-visibility` | `a1024e01cb6d9c3c6c60df0fd2c1c58484e7c33b` | [#26](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/26) |
| `codex/remember-student-login` | `61070fe4426ce5331f0878a5059a50fbedbda0ca` | [#61](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/61) |
| `codex/remove-teacher-dashboard-icons` | `4d51d6042e91b0ff02de72bdea03da4c8c819389` | [#75](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/75) |
| `codex/secure-logout-credentials` | `0d8e5e2637d385dd7ced3673b8f7f3dad5d45ab3` | [#76](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/76) |
| `codex/student-homework-matrix` | `9e064f6d5863748d82b2d5e9e927e0b1ea77a156` | [#25](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/25) |
| `codex/student-resource-sidebar-main` | `2a0bc37d0fd2bca820f9f53204560b3f8ccccfaf` | [#43](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/43) |
| `copilot/exam-results-status-fix` | `b39be608886b413b474b042b135b385f7c43a487` | [#95](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/95) |
| `feat/exam-metadata-edit-auth` | `42cb6c7571abcffb0e61e6f6a6e939fb77cda2ca` | [#99](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/99) |
| `feat/student-exam-net-summary` | `4cd062cd027b2d114d82773748d30c16090bff98` | [#101](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/101) |
| `feature/deneme-sonuclari` | `5e34fa289b7638a15fc6c53ee0e7d77958afde08` | [#86](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/86) |
| `feature/exam-import-excel-flexible` | `710231bb4fe4f0679a983c0b2afa846926506377` | [#92](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/92) |
| `feature/exam-import-excel-mapping-ui` | `88ceac72ebf99e94018fa86256005026da5d8105` | [#93](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/93) |
| `feature/pdf-preview-readonly` | `b994d8c8bec8a889c08722e75bd77b9be702845d` | [#89](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/89) |
| `feature/tarhan360-dashboard-desktop-fix` | `2007e103cd53b391eb594cbd655cdcc000e8099a` | [#45](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/45) |
| `feature/tarhan360-student-dashboard` | `cdacb437a262fb4a68c50fb936543bdea0ef8983` | [#44](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/44) |
| `feature/tarhan360-today-tasks-completed-20261019` | `973818b1b7337741dc385259c7b28151f3a48ad0` | [#46](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/46) |
| `fix/exam-social-inkilap-catalog-staging` | `5d33094f56b09bd86986df9b44276d0a5d67b7bb` | [#98](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/98) |
| `fix/okulistik-hbs-pdf-parse` | `88e2a37947ad2a44422f4e7d4c30316c5949946a` | [#87](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/87) |
| `perf/class-homework-history-check` | `3b198fcd01c70fb062104282b0fc8ba2e41ec396` | [#62](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/62) |
| `test/fix-t08-t14-page-locks` | `59de167fb6c82861491bc9456f6ddbb013959c98` | [#97](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/97) |
