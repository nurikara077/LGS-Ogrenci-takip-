# 054 · Eski dallar ve yarım kalan işler

22 Aralık 2026 · [Staging 5b4beb4](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/5b4beb48d3d588eaed9d149b7605a7ee23a3ee63). İnceleme tamamlandı. Birleştirme, PR kapatma, silme veya yayın yapılmadı. [052 yayın kararı](yayin-karari-052.md) beklemede.

## 023 envanterine göre değişim

[023 dal listesi](teknik-inceleme-023.md) bu raporun ad ve commit listesidir. GitHub’daki main ve staging dışındaki 73 dalın tamamı önceki ad ve 10 haneli commit önekleriyle eşleşti. Yeni veya kaybolan dal yok. 29 uç staging geçmişinde. Diğer 44 dalın staging dışında kalan commit sayıları değişmedi. Bu sayılar eksik özellik sayısı değildir.

| Grup | Adet | 058 için karar |
| --- | ---: | --- |
| Geçmişte bulunan ilk adaylar | 26 | Silmeden önce otomasyon ve geri dönüş kullanımını yeniden kontrol et. |
| Açık PR kaynakları | 5 | PR kararı verilene kadar koru. |
| Özel referanslar | 2 | #103 hedefi feat/tarhan360-school-level-foundation ve geçmiş karşılaştırma kaynağı integration/reconcile-tarhan360 korunmalı. |
| Birleştirme kaydı bulunan farklı geçmişler | 32 | 32 PR başı dal ucuyla eşleşti. 32 birleştirme commit’i staging geçmişinde. Geri dönüş bağımlılıklarını kontrol et. |
| Yalnız yama eşdeğerliği | 2 | codex/remove-search-unify-resource-groups ve perf/teacher-task-scope-main-20261101 için 023’teki eşdeğerlik sonucu var. Kaynak geçmişini şimdilik koru. |
| Özgün değişiklik riski | 6 | Aşağıdaki kararlar netleşene kadar koru. |

023’te tek tek yamaları eşleşmeyen #52, #54, #55, #59, #81, #82 ve #83 için PR başının ilk ebeveynle ortak atasından itibaren toplam dosya farkı, birleştirme commit’inin ilk ebeveyne göre farkıyla birebir eşleşti. Bu tarihsel aktarım kanıtıdır. Sonraki düzenlemeler davranışı değiştirmiş olabilir.

## Açık PR’lar

GitHub inceleme anında main hedefli dört PR için çakışma bildirdi. Bunlar staging ile otomatik birleştirme denemesi değildir.

| PR | Staging karşılaştırması | Öneri |
| --- | --- | --- |
| [#73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) · Taslak | 31 yolun 28’i farklı. İki test ve bir benzersizlik geçişi aynı yolda yok. [Arşivde](schema-recovery/production/constraints.sql) kullanıcı anahtarı zaten var. Eski parola geçiş politikasıyla birebir eşdeğerlik gösterilmedi. | İlk giriş, parola sıfırlama ve oturum iptali beklentilerini 055’te karşılaştır. Hedef şemayı arşivden varsayma. Eski geçişi doğrudan uygulama. |
| [#88](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/88) | PDF içeriğinin Excel olarak seçildiği durum [ayrıştırıcıda](../src/utils/okulistikExcelParser.ts) ve testinde mevcut. | Kapsanan davranış için kapatma adayı. |
| [#90](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/90) | Puan Ana Ders PDF [entegrasyon testi](../api/_lib/examResultsPdf.integration.test.ts) aynı dosya içeriğine sahip ve geçti. | Kapatma adayı. |
| [#91](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/91) | [Yönetici ekranında](../src/components/admin/AdminExamResultsView.tsx) eksik ad ve tarih uyarısı ile PDF kayıt engeli var. | Excel ve PDF için eksik alanları 055’te arayüzden doğrula. |
| [#103](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/103) · Taslak | 80ea740369 staging geçmişinde. PR başka bir geliştirme dalını hedefliyor. | Staging’e tekrar taşıma. Hedef dalın kullanımını doğrulamadan kapatma. |

## Altı dalın dosya farkları

Ortak atadan dal ucuna değişen yollar staging ile karşılaştırıldı. Aynı yolun bulunmaması tek başına işlev kaybını göstermez.

- **arena/21fb5122-lgs-ogrenci-takip** · 5 yol farklı. [Öğrenci paneli](../src/components/student/StudentDashboard.tsx) Arena menüsünü içeriyor. Tasarımla birlikte eski geliştirme ortamı giriş kodu da değişmiş. Dalı topluca taşıma.
- **cline/bpqb5dvf** · 13 yoldan 7 önizleme varlığı ve eski kart testi staging’de aynı yolda yok. [Kart uyumluluk testi](../src/tests/home-tile-grid-compat.test.tsx) geçti. Görsel arşiv gereksinimini kararlaştır.
- **codex/startup-data-loading** · 23 yoldan iki yardımcı ve iki test aynı yolda yok. [Yayınevi gösterimi](../src/utils/resourceDisplay.ts), eski ekranda ders filtresi ve matris testleri mevcut. [Yeni öğrenci portalında](../src/components/student/StudentSchoolPortal.tsx) aynı yayınevi ve başlık araması görülmedi. 023’teki aramayı kaldıran dalı da dikkate al. Aramayı geri getirme kararı açık.
- **copilot/exam-import-auto-mapping** · Tek dosya farklı. [Mevcut test](../e2e/admin-exam-results-import.pw.ts) fiziksel sentetik Excel ve değiştirilmiş XML örneğini kullanıyor. Dalın isteğe bağlı dosya yolu ayarı farklı. Uçtan uca senaryo bu incelemede çalıştırılmadı.
- **fix/login-logout-session-security** · 20 yoldan 15’i aynı, 5’i farklı. Oturum deposu ve ilk giriş testleri geçti. 055’te gerçek servis yerine yalıtılmış oturum iptali akışını da doğrula.
- **security/staging-supabase-failclosed-20261108** · 13 yoldan 5’i aynı, 6’sı farklı. İki eski yolun karşılıkları [TypeScript ön kontrolü](../scripts/staging-supabase-preflight.ts) ve [yapılandırma testinde](../api/_lib/supabase.fail-closed.test.ts) mevcut. İki test dosyası geçti.

## Test sonucu ve açık iş

12 dosyada 107 hedefli Vitest kontrolü çalıştı. 106 geçti. [Eski öğrenci paneli yönlendirme testi](../src/tests/student-dashboard-app-routing.test.tsx) 71. satırda beklenen panel yerine yükleme durumunu aldı. 046’da [App](../src/App.tsx) paneli React.lazy ile yüklemeye başladı. Test renderToStaticMarkup kullanıyor. Ağ erişimi kapalı Chrome’da sentetik eski öğrenci oturumuyla 390 ve 1280 piksel genişlikte panelin JS ve CSS dosyaları yüklendi. Üç menü kartı ve dört beklenen başlık göründü. Tam test paketi çalıştırılmadı.

059 kapsamında yüklemenin bitmesini bekleyen bir kontrol hazırla. Panel ve stil beklentilerini koru. 055 son kabulünde tüm paketi yeniden çalıştır. 054 yalnızca inceleme olduğundan burada uygulama veya test dosyası değiştirilmedi.
