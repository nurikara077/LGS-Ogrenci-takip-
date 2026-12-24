# 058 · Altı dalın son karşılaştırması

24 Aralık 2026 · [Staging 9a8e2fa](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/9a8e2fa6208d5fbdd9e521d294f4c74b49f7899f) · Altı GitHub ucu [068 envanteri](dal-incelemesi-068.md) ile aynı. Hiçbir dal silinmedi veya birleştirilmedi. Yalnızca staging hafızası güncellendi.

## Karar bekleyen dört dal

1. **Codex · Öğrenci kaynakları.** [Eski arama](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/f749afa923301240fb319830bf7deff2ae4f8252/src/utils/studentResourceFilters.ts) Türkçe metinle başlık ve yayınevini dersle birlikte süzüyor. [Eski ekran](../src/components/student/StudentResourcesView.tsx) ders filtresini ve yayınevini koruyor. [Okul portalında](../src/components/student/StudentSchoolPortal.tsx) kitap listesinde iki filtre de yok. [Kitap verisi](../src/utils/studentSchoolPortal.ts) ayrı bir yayınevi alanı taşımıyor. [SQL](staging-migrations/student_school_portal.sql) ve istemci 300 kaynakla sınırlı. Arama geri istenirse önce tüm yetkili kaynakları kapsaması, yayınevi verisi ve kademe değişiminde temizlenmesi ele alınmalı. [Sayfa özeti](../src/utils/studentMatrixSummary.ts) ve [kaynak adı](../src/utils/resourceDisplay.ts) için güncel karşılıklar var. Dal adının ima ettiği bağımsız açılış hızlandırması bulunmadı.
2. **Arena · İlerleme.** [Dal](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/6674bb050ef44d3aa945aa6f9cd359852c83266c/src/components/student/StudentDashboard.tsx) haftanın tekil görevlerinde onay oranını, haftalık görev yoksa genel oranı gösteriyor. [Staging](../src/components/student/StudentDashboard.tsx) onaylı sayıyı ve haftalık ödev adedini ayırıyor. Portalda aynı otomatik geçiş yok. Öneri, haftalık ve genel ilerlemeyi ayrı etiketlemek. Onay bekleyenleri tamamlanmış saymamak ve geliştirme ortamına özel giriş değişikliklerini taşımamak gerekir.
3. **Cline · Ana ekran.** Telefon için tek sütun ve masaüstünde dikey ortalama aynı biçimde aktarılmamış. [Ortak stiller](../src/index.css) 768 piksel altında iki, üstünde ve eşikte üç sütun kullanıyor. [Yedi önizleme](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/392f20d269acb5898024e3875bcf277c7914550c/preview) ve özgün kart testi staging ağacında birebir yok. [Uyumluluk testi](../src/tests/home-tile-grid-compat.test.tsx) mevcut. Arşiv kararı ve 375, 768, 1440 pikselde görsel seçim bekliyor.
4. **Copilot · Excel.** Tek fark PR96_TEST_XLSX_PATH ile isteğe bağlı test dosyası seçimi. [Güncel test](../e2e/admin-exam-results-import.pw.ts) sabit sentetik dosya ve dönüştürülmüş kopya kullanıyor. Aktarılmamış otomatik eşleştirme kodu yok. Alternatif test girdisi gerekmiyorsa mevcut düzen korunabilir.

## Güvenlik dalları

- **Fix** · Oturum deposu ve geçiş korunuyor. [Çıkış](../api/auth.ts), [sunucu doğrulaması](../api/_lib/portalSession.ts) ve [080](oturum-yenileme-080.md) mevcut. 068’de aynı görünen 14 yoldan üçü artık farklı. Bunlar auth-supabase, first-login-api-guard ve sheets-api testleri. İncelenen iptal davranışında açık iş bulunmadı.
- **Security** · Eski bağımsız npm ön kontrol komutu ve mjs dosyası taşınmamış. [TypeScript kontrolü](../scripts/staging-supabase-preflight.ts) [staging derlemesinde](../scripts/staging-preview-build.ts) çağrılıyor. [Yanlış hedef ve eksik ayar testleri](../api/_lib/supabase.fail-closed.test.ts) geçti. Öğrenci önizleme yapılandırması aynı. Eski dosyaları geri getirme gereği görülmedi.

## Kanıt ve sınırlar

| Dal ve uç | Ortak atadan sonraki commit | Aynı / farklı / aynı yolda yok |
| --- | ---: | ---: |
| [arena/21fb5122-lgs-ogrenci-takip · 6674bb05](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6674bb050ef44d3aa945aa6f9cd359852c83266c) | 1 | 0 / 5 / 0 |
| [cline/bpqb5dvf · 392f20d2](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/392f20d269acb5898024e3875bcf277c7914550c) | 6 | 0 / 5 / 8 |
| [codex/startup-data-loading · f749afa9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f749afa923301240fb319830bf7deff2ae4f8252) | 3 | 0 / 19 / 4 |
| [copilot/exam-import-auto-mapping · 574b217d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/574b217dd8977c679164dee8edb39091c5c11c6d) | 1 | 0 / 1 / 0 |
| [fix/login-logout-session-security · e7a550c5](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e7a550c566f22acd4d689c9f7adec0abce90a469) | 2 | 11 / 9 / 0 |
| [security/staging-supabase-failclosed-20261108 · f3b33577](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f3b3357705d395772176de40da1f62571c077d40) | 3 | 5 / 6 / 2 |

Dal bazında toplam 75 yol karşılaştırması yapıldı. 16 aynı, 45 farklı, 14 aynı yolda yok. Son grubun Git nesneleri staging ağacında başka adla da bulunmadı. Git cherry 16 committen yalnız e2c49ac için eşdeğer yama buldu. Kodun farklı olması tek başına özellik kaybını göstermez.

Yalıtılmış Vitest çalıştırmalarında 18 dosyada 193, dört ek dosyada 34 test geçti. Öğrenci ekranı, kaynak ve sayfa özeti, kart düzeni, oturum, hedef denetimi ve önizleme derleme betiği kapsandı. Tam paket, gerçek derleme, görsel tarayıcı karşılaştırması ve fiziksel Excel yüklemesi yapılmadı. Canlıya ve uzak veritabanlarına bağlanılmadı. Bu rapor silme onayı vermez.
