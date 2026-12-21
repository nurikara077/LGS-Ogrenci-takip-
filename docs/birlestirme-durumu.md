# Tarhan360 kaynak karşılaştırması

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — Buradaki entegrasyon dalı ve pilot ayarları kaynak karşılaştırmasına aittir. Geliştirme dalı `staging`. Test adresi bu dalın Preview dağıtımını izler (024, 031). [Proje durumu](../PROJECT_STATUS.md) · [Veritabanı kaydı](../DATABASE_CHANGES.md) · [Yayın prosedürü](../DEPLOYMENT.md)


Ortak dal `integration/reconcile-tarhan360`. Bu kayıt bir yayın onayı değildir.
Canlı ve sabit test adresleri ile veritabanları değiştirilmedi.

## Canlı kaynaklar

`0b87464b9dc715d6fdd2fe218f25185488904f0d` kaydı, d69f0cf tabanı üzerinde
27 kaynak dosyasının Vercel ile birebir doğrulanmış kopyasını içerir.
Bu kayıt tüm yayının yedeği değildir. Veritabanı, oturum bilgileri ve ortam
değişkenleri dahil değildir. Dosyaları tek tek karşılaştırmak için örnek komut

    git diff 0b87464 HEAD -- api/data.ts

İlk altı dosyaya ek olarak scripts/recover-vercel.py içindeki canli listesinde
yer alan 21 dosya da kurtarıldı. Birleştirme sırasında satır sonları dışında
beş dosyada ortak dalın ilave değişiklikleri korundu.

- api/data.ts içinde kademe erişim denetimleri eski test ödevi ve katalog yollarından önce çalışır.
- api/_lib/supabaseDailyTasksRepository.ts öğretmen onayı ve geçmiş çalışma işlemlerini korur.
- TeacherTasksView.tsx öğretmenin doğrudan onay seçeneğini korur.
- AppContext.tsx kademe ve onay akışlarını korur.
- okulistikExcelParser.ts yanlış uzantılı PDF uyarısını korur.

## Yayından önce

- Normal oturumlar için auth_sessions tablosu gerekir. SQL uygulanmadı.
  İlk giriş parolası çalışması #73 ayrıca incelenmelidir.
- Limit kataloğu ve test ödevlerinin özellik bayrakları, veritabanı fonksiyonları
  ve sınıf yetkileri ayrı test ortamında doğrulanmalıdır. Kademe önizlemesinde
  eski öğretmen ve öğrenci API yolları kapalı kalır.
- Öğretmen ataması, öğrenci teslimi, onay, geri alma, geçmiş kayıtlar ve
  kademe izolasyonu gerçek kullanıcı rolleriyle sınanmalıdır.

## Sabit test yayınının karşılaştırması

Kaynak karşılaştırmasının başlangıcı `3631a6e`. Testteki 60 dosyanın içerik kimlikleri
Vercel yayınındaki kayıtlarla doğrulandı. Bu dosyalar main tabanı üzerinde
`d0dd2ed4234c43f7edf049115816de15ff36b676` kaydında özgün biçimleriyle tutuluyor.
Bu kayıt tek başına çalıştırılacak bir sürüm değildir.

Sekiz dosya başlangıçta aynıydı. 19 yeni dosya eklendi. 33 farklı dosyanın
32 tanesinde değişiklikler birleştirildi. supabaseResourceTestsRepository.ts
için ortak daldaki arşivlenmiş kaynak filtresi korundu.

### Birleştirme kararları

- Testteki kademe seçimi isteğe bağlıdır. VITE_EDUCATION_LEVEL_PILOT istemciyi,
  EDUCATION_LEVEL_SELECTION_ENABLED sunucuyu kontrol eder. Sunucuda yalnızca
  doğrulanmış test önizlemesine izin verilir. TEACHER_SCHOOL_PORTAL_PREVIEW=1
  ile iki kademe modelini aynı anda açmayın. Önceki portalın ayrı öğrenci ve
  öğretmen oturumları, okul düzeyi kontrolleri ve doğrudan ödev onayı korundu.
- Teste ait katalog ve sınav işlemleri, seçili kademe bağlamını kullanır.
  Pilot kapalıyken Limit akışı, arşiv filtresi ve bakım kilidi korunur.
- Kaynak testlerinin seçimi, eski ödevlerin testlerle eşleştirilmesi, haftalık
  plan ve raporlar, soru sayımı ve yönetici ekranları birleştirildi.
- Test veritabanında gerekli tablolar, RPC yetkileri, özellik bayrakları ve gerçek
  rollerle uçtan uca işlemler doğrulanmadan yayın kararı verilmemelidir.
  Bu çalışmada yayına alma, ayar değişikliği veya SQL çalıştırma yapılmadı.

### Dosya listesi

Son sütun satır sonları normalleştirildikten sonra özgün test kaydıyla karşılaştırmayı gösterir.

| Dosya | Başlangıç | Ortak dal |
|---|---|---|
| `api/_lib/assessmentAccess.ts` | Yeni | Testle aynı |
| `api/_lib/assessmentRequest.ts` | Yeni | Testle aynı |
| `api/_lib/assessmentRpc.ts` | Yeni | Testle aynı |
| `api/_lib/educationDatabaseClient.ts` | Yeni | Testle aynı |
| `api/_lib/educationDatabaseRequest.ts` | Yeni | Testle aynı |
| `api/_lib/educationLevelAccess.ts` | Yeni | Uyarlanmış |
| `api/_lib/examResultsRepository.ts` | Farklı | Uyarlanmış |
| `api/_lib/middleSchoolPortalAccess.ts` | Yeni | Testle aynı |
| `api/_lib/middleSchoolRest.ts` | Yeni | Testle aynı |
| `api/_lib/session.ts` | Farklı | Uyarlanmış |
| `api/_lib/supabase.ts` | Farklı | Uyarlanmış |
| `api/_lib/supabaseClassesRepository.ts` | Farklı | Testle aynı |
| `api/_lib/supabaseDailyTasksRepository.ts` | Farklı | Uyarlanmış |
| `api/_lib/supabaseLegacyTaskTestConversion.ts` | Yeni | Testle aynı |
| `api/_lib/supabaseResourceTestsRepository.ts` | Farklı | Arşiv filtresi korundu |
| `api/_lib/supabaseResourcesRepository.ts` | Farklı | Testle aynı |
| `api/_lib/supabaseStudyRecordsRepository.ts` | Farklı | Testle aynı |
| `api/_lib/supabaseTestHomeworkRepository.ts` | Farklı | Uyarlanmış |
| `api/admin-class-task-repair.ts` | Farklı | Testle aynı |
| `api/admin-student-class-memberships.ts` | Farklı | Uyarlanmış |
| `api/auth.ts` | Farklı | Uyarlanmış |
| `api/data.ts` | Farklı | Uyarlanmış |
| `api/exam-results.ts` | Farklı | Uyarlanmış |
| `api/maintenance-status.ts` | Farklı | Testle aynı |
| `api/shadow-classes.ts` | Farklı | Testle aynı |
| `src/App.tsx` | Farklı | Uyarlanmış |
| `src/components/admin/AdminEducationAccessView.tsx` | Yeni | Testle aynı |
| `src/components/admin/AdminExamResultsView.tsx` | Farklı | Uyarlanmış |
| `src/components/admin/AdminTasksView.tsx` | Farklı | Uyarlanmış |
| `src/components/admin/ClassDetailView.tsx` | Farklı | Testle aynı |
| `src/components/admin/EducationDirectoryView.tsx` | Yeni | Testle aynı |
| `src/components/admin/InstituteDashboard.tsx` | Farklı | Uyarlanmış |
| `src/components/common/EducationCatalogPilot.tsx` | Yeni | Testle aynı |
| `src/components/common/TestHomeworkPicker.tsx` | Farklı | Uyarlanmış |
| `src/components/student/StudentOverdueTasksView.tsx` | Aynı | Testle aynı |
| `src/components/student/StudentPerformanceView.tsx` | Farklı | Testle aynı |
| `src/components/student/StudentTasksView.tsx` | Aynı | Testle aynı |
| `src/components/student/StudentTodayTasksView.tsx` | Aynı | Testle aynı |
| `src/components/student/StudentWeeklyProgram.tsx` | Aynı | Testle aynı |
| `src/components/student/StudyRecordModal.tsx` | Aynı | Testle aynı |
| `src/components/student/TestHomeworkSubmissionForm.tsx` | Aynı | Testle aynı |
| `src/components/teacher/ClassAnalytics.tsx` | Farklı | Testle aynı |
| `src/components/teacher/HighSchoolHomeworkView.tsx` | Yeni | Testle aynı |
| `src/components/teacher/LegacyTaskTestConversionPanel.tsx` | Yeni | Testle aynı |
| `src/components/teacher/ResourceTestCatalogPanel.tsx` | Yeni | Testle aynı |
| `src/components/teacher/ResourcesView.tsx` | Farklı | Testle aynı |
| `src/components/teacher/StudentDetail.tsx` | Farklı | Uyarlanmış |
| `src/components/teacher/TaskModal.tsx` | Farklı | Uyarlanmış |
| `src/components/teacher/TeacherReports.tsx` | Farklı | Testle aynı |
| `src/components/teacher/TeacherTasksView.tsx` | Farklı | Uyarlanmış |
| `src/components/teacher/WeeklyPlanControls.tsx` | Yeni | Testle aynı |
| `src/components/teacher/WeeklyPlanner.tsx` | Farklı | Testle aynı |
| `src/context/AppContext.tsx` | Farklı | Uyarlanmış |
| `src/hooks/useEducationLevelPortal.ts` | Yeni | Testle aynı |
| `src/repositories/supabase/SupabaseDataStore.ts` | Farklı | Testle aynı |
| `src/repositories/supabase/TestHomeworkRepository.ts` | Farklı | Testle aynı |
| `src/types.ts` | Aynı | Testle aynı |
| `src/utils/educationLevel.ts` | Yeni | Testle aynı |
| `src/utils/taskAssignmentEditLock.ts` | Aynı | Testle aynı |
| `src/utils/testHomeworkMetrics.ts` | Yeni | Testle aynı |
