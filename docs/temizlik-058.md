# 058 · Dal, PR ve temizlik incelemesi

> 23 Aralık 2026 güncellemesi · [İlk 26 dal silindi](dal-temizligi-058.md). Aşağıdaki bilgiler işlem öncesi durumu gösterir.

23 Aralık 2026 · İnceleme tamamlandı. Temizlik onay bekliyor. [73 dalın tam listesi ve commit kimlikleri](dal-uclari-058.md)

## Karar özeti

Yalnızca ilk 26 dalı ayrı bir onay listesine alın. Diğer 47 dalı, beş açık PR’ı ve tüm dosyaları koruyun. Bu incelemede yalnızca staging belgeleri değişti. Canlıya, test sitesine ve veritabanlarına bağlanılmadı.

Rapor öncesi GitHub karşılaştırmasında main `6ba0bcc` staging `e118f69` geçmişinde. Staging 13 commit ileride. 10’u belge, üçü uygulama değişikliği. 073 parola güvenliği (`e87baf8`), 074 öğretmen onayı (`d46cba1`) ve 075 PDF düzeltmesi (`1b78129`) main’e aktarılmamış. Yayın kararı verilirse özellikle `supabase/migrations/20261223081055_teacher_direct_prior_work.sql` ile [074 geri dönüşünü](staging-migrations/rollback-074.sql) birlikte inceleyin. Dağıtım durumu Git geçmişinden çıkarılmadı.

## GitHub envanteri

75 dal, 102 PR geçmişi, beş açık PR, PR dışında sıfır açık GitHub issue. 73 çalışma dalının adları ve uç kimliklerinin ilk 10 hanesi [023](teknik-inceleme-023.md) ile eşleşti. 29 uç staging geçmişinde. Kalan 44 dalda staging geçmişi dışında toplam 83 farklı commit var. Aynı iş farklı commit’lerle taşınmış olabilir.

| Sayı | Kanıt ve öneri |
| ---: | --- |
| 26 | Tam geçmiş staging’de. Dal ucu birleşmiş PR kaynağıyla eşleşiyor ve birleşme staging geçmişinde. Açık PR bağı yok. İlk adaylar. |
| 5 | Açık PR kaynakları. Yalnız #103 ucu staging geçmişinde. |
| 2 | #103 hedefi `feat/tarhan360-school-level-foundation` ile karşılaştırma ve geri dönüş için `integration/reconcile-tarhan360` korunsun. |
| 32 | Farklı geçmiş, aynı uçla birleşmiş PR ve staging’de birleşme kaydı. 25 dalda tekil yamalar eşleşti. Diğer yedi PR’da (#52, #54, #55, #59, #81, #82, #83) ortak atadan kaynak ucuna toplu Git farkı, birleşme commit’inin ilk ebeveynine göre farkıyla eşleşti. Bu kontrol güncel davranış garantisi vermez. |
| 2 | `codex/remove-search-unify-resource-groups` ve `perf/teacher-task-scope-main-20261101` için git cherry yama eşdeğerliği gösterdi. Ayrı geçmiş korunsun. |
| 6 | [068](dal-incelemesi-068.md) kapsamındaki özgün iş riski aşağıda. |

GitHub dal listesinde 75 dalın tamamı protected=false göründü. Depodaki iş akışları, betikler, yayın ve paket yapılandırmalarında çalışma dallarına doğrudan adla bağımlılık bulunmadı. Harici otomasyonlar ve ekip kuralları doğrulanmadı. Silme öncesi bunları, güncel uçları, yeni PR’ları ve bağımsız geri dönüş kopyasını yeniden kontrol edin. SHA listesi tek başına yedek sağlamaz.

## Açık PR’lar

[069 incelemesi](pr-incelemesi-069.md) sonrasında güncel durum. İlk dört satır main hedefli ve GitHub birleştirilebilirlik kontrolü olumsuz. Hiçbir PR kapatılmadı veya birleştirilmedi.

| PR | Güncel değerlendirme |
| --- | --- |
| #73 taslak | Açık kalsın. [073](parola-duzeltme-073.md) eski sıfırlama yollarını kapattı ve ilk giriş kontrolünü güçlendirdi. Eski hesap oluşturma yollarında sabit başlangıç parolası sürüyor (`api/auth.ts` 359, 444, 522 ve `api/_lib/supabaseStudentsRepository.ts` 263). Etkin okul portalı modunda bu yollar kapalı. Eski mod yeniden açılmadan giderilmeli. Canlıda erişim denenmedi. 070 genel SQL örneği ayrıca incelenmeli. |
| #88 | Excel uzantılı PDF algılama karşılanıyor. Onayla kapatma adayı. |
| #90 | Okulistik Puan ve Ana Ders PDF ayrıştırması ve sınırlar karşılanıyor. Onayla kapatma adayı. |
| #91 | Eksik ad ve tarih, önizleme ve düzeltilen bilgilerin kaydı 072 ve 075 kapsamında karşılanıyor. Onayla kapatma adayı. |
| #103 taslak | Hedefi temel kademe dalı. Birleştirilebilir görünüyor. Kaynak staging geçmişinde. [074](ogretmen-onayi-074.md) doğrudan onay ve geçmiş çalışma kapsamını karşılıyor. Hedef dal ve kabul kararı verilene dek koruyun. |

## Altı dalda kalan farklar

- `arena/21fb5122-lgs-ogrenci-takip` · Haftalık ve genel ilerleme sunumları için ürün kararı gerekiyor.
- `cline/bpqb5dvf` · Tek sütunlu mobil düzen, yedi önizleme dosyası ve test arşivi ayrı değerlendirilmeli.
- `codex/startup-data-loading` · Öğrenci kaynaklarında ders filtresi ve kitap adı/yayınevi araması yok. Eski arama bilinçli kaldırıldığı için geri getirme kararı gerekli.
- `copilot/exam-import-auto-mapping` · İsteğe bağlı PR96_TEST_XLSX_PATH test girdisi eksik. Ürün işlevi kaybı saptanmadı.
- `fix/login-logout-session-security` ve `security/staging-supabase-failclosed-20261108` · Çıkış ile staging ön denetiminin güncel karşılıkları var. Güvenlik geçmişini koruyun.

## Kod, dosyalar ve paketler

679 izlenen dosyada 468 JS/TS dosyası incelendi. Sunucu, istemci ve dokuz API girişinden TypeScript çözümlemesi ve bellekte esbuild taraması 232 dosyaya ulaştı. Çözülemeyen yerel modül yok. Test ve araçlar da tarandığında aşağıdaki beş dosyaya bağlantı bulunamadı. Dinamik veya harici kullanım ayrıca kontrol edilmeli.

| Dosya | Risk ve sonraki kontrol |
| --- | --- |
| `src/components/common/QuickSwitchModal.tsx` | Düşük-orta. Hızlı geçiş ve gezinme. |
| `src/components/student/StudentOverdueTasksView.tsx` | Orta. Geciken ödev görünümü. |
| `src/components/teacher/ClassAnalytics.tsx` | Orta. Sınıf analizi ve eski görünüm. |
| `api/_lib/educationDatabaseClient.ts`, `api/_lib/supabaseUsersRepository.ts` | Yüksek. Tanılama ve kurtarma kullanımı doğrulanana kadar koruyun. |

Test veya destek bağlantılı sekiz dosyayı koruyun. Bunlar 403 döndüren supabaseTeacherPasswordReset, mockData, import-fen-8-resources, bookProgress, cryptoUtils, preAuthQuickMenu, quickMenu ve studentHomeworkPageSummary. 139 SQL dosyası, geliştirme önizlemeleri, iki Excel örneği, iki WebP logo ve tarayıcı testinde kullanılan PNG de korunsun. İzlenen geçici yedek dosyası veya src/api kaynaklarında TODO/FIXME işareti bulunmadı.

28 farklı doğrudan bağımlılık içinde **motion 12.43.0**, **autoprefixer 10.6.0** ve **@google/genai 2.22.0** için doğrudan kullanım veya kilit dosyasında başka paketten bağımlılık bulunmadı. Sırasıyla animasyonları, harici PostCSS ayarlarını ve Gemini geliştirme araçlarını kontrol edin. Vite iki listede tanımlı ve server.ts tarafından kullanılıyor. Tek listede tutma kararı sunucu kurulumuna bağlı. Recharts için react-is, OCR varlıkları için @tesseract.js-data/tur ve tesseract.js-core gerekli.

## Doğrulama ve kalan işler

- Sınav, kimlik doğrulama, oturum, öğretmen ve arayüz kapsamındaki 22 dosyada 247 test geçti. Başarısız test yok.
- Ek TypeScript kontrolü (`--noEmit --incremental false --noUnusedLocals --noUnusedParameters`) geçmedi. 92 TS6133, bir TS6196 ve bir TS6198 olmak üzere 94 tanı var. 023’te 88 idi. Eski parola sıfırlama korumasında altı kullanılmayan parametre var. AdminTeachersView içindeki Phone ve examResultsRepository içindeki verifyExcelPreviewToken ile ensureQuestionCountsResolvable incelenebilir. Etkin decodeAndVerifyExcelPreviewToken ve yetki kontrollerini koruyun.
- Tam test paketi, üretim derlemesi, paket çıkarma denemesi ve site kontrolleri yapılmadı. Onay sonrası değişiklikleri ayrı gruplarda staging’de temiz kurulum, test, derleme ve ilgili ekran kontrollerinden geçirin. Canlı yayın ayrıca onay gerektirir.
