# Tarhan360

Ortaokul (5–8) ve lise (9–12) öğrencilerinin ödev, çalışma ve sınav takibi için yönetici, öğretmen ve öğrenci panelleri.

- [Proje durumu](PROJECT_STATUS.md) son doğrulanan sürümleri ve erişim kurallarını gösterir.
- [Görev listesi](TASKS.md), [bilinen sorunlar](KNOWN_ISSUES.md) ve [değişiklik geçmişi](CHANGELOG.md) kabul sonuçlarını ve açık işleri içerir.
- [Çalışma kuralları](AGENTS.md), [yayın prosedürü](DEPLOYMENT.md) ve [veritabanı kaydı](DATABASE_CHANGES.md) ortam seçimi ve geçişler için başvuru kaynaklarıdır.

## Yerel geliştirme

Node.js ve npm ile depo kökünde `npm ci`, ardından `npm run dev` çalıştırın. [Sunucu](server.ts) varsayılan olarak 3000 numaralı bağlantı noktasını kullanır. Varsayılan veri sağlayıcısı Supabase'dir. Giriş ve veri işlemleri için sunucuda yalnızca test ortamı yapılandırmasını kullanın. Gizli değerleri depoya eklemeyin.

## Data Provider

SupabaseDataStore is the default provider in every environment. Set
`VITE_DATA_STORE_PROVIDER=LOCAL_STORAGE` only for explicit offline/demo use;
`SUPABASE` is the production value. Existing remote configurations continue
to select Supabase. The data route `/api/data` reads and writes
Supabase only; retired actions return HTTP 410 in every environment.

### Staging Preview Supabase preflight

The staging Vercel project can use `npm run build:staging-preview` as its
Build Command override. The command runs the read-only preflight only when
Vercel identifies the exact staging project and the `preview` target; missing
or unexpected identity/environment values block the build. The staging
Preview runtime is restricted to that project and the staging Supabase ref.
Other Vercel Preview deployments, including Previews in the Production
project, fail closed before creating a Supabase client. Production runtime
retains the existing staging-configuration guard; it does not add a new
Production project identity requirement. The [runtime guard](api/_lib/supabase.ts) also accepts the staging project's
`production` target when the environment and target match and the staging
Supabase configuration passes validation. This does not switch the test site
to that target. The [test deployment](DEPLOYMENT.md) uses the staging branch
on Preview with its own portal setting. The
Production Vercel project's build command must remain unchanged. Vercel
runtimes with missing or unsupported `VERCEL_ENV` values fail closed.
Conflicting standard `VERCEL_ENV` and `VERCEL_TARGET_ENV` values also fail
closed; development may omit its target, while Preview requires an explicit
Preview target.

Enable access to Vercel System Environment Variables and assign the Supabase
variables to the staging Preview environment. The preflight makes one GET to
the fixed staging REST root, does not read its response body, and prints only
a status. A successful response proves the credential was accepted by that
staging endpoint; it does not prove service-role privileges. No Vercel project
settings are changed by this repository command.

The Apps Script transport, workbook code, credential preflight and assertion
signing helpers have been removed. No spreadsheet URL, token or signing key
is required. New Supabase-only cache keys ensure snapshots from the old provider are not reused.
Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and
`AUTH_SESSION_SECRET` on the server. No database migration is needed for
this cleanup. After deployment, verify login and the student, teacher and
administrator workflows before removing obsolete hosting configuration.

### Deneme sınavı sonuçları

[Staging kabulünde](CHANGELOG.md) LGS oturum ve toplam netleri üç panelde doğrulandı (017). YKS raporunda beş belge puanı kontrol edildi (018). Sınıf ve kurum raporlarında net ve belge puanı ayrı sıralanır. Eşit sonuçlar aynı sırayı alır (020). Tekrar yükleme denetiminin kapsamı [043 geçişinde](DATABASE_CHANGES.md) kayıtlıdır.

#### İlk PDF ve Excel aktarımının tarihsel kapsamı

Aşağıdaki açıklama ilk aktarım sürümüne aittir. Güncel raporlamayı ve tüm geçişleri kapsamaz.

Deneme sonuçları özelliği **sunucu taraflı özellik bayrağı** ile yönetilir. Production ortamında `EXAM_RESULTS_PRODUCTION_ENABLED` açıkça `true`/`1` yapılmadıkça özellik varsayılan olarak kapalıdır; bu durumda yönetici/öğretmen/öğrenci arayüzünde deneme sonuçları kartı, sekmesi ve paneli gösterilmez ve API işlemleri yetkilendirilmez. Staging Preview ortamında mevcut deneme sonuçları akışı çalışmaya devam eder. İstemci, gizli ortam değişkeni değerini okumaz; yalnızca kimlik doğrulamalı, salt okunur bir özellik-durumu kontrolüyle arayüz görünürlüğünü belirler.

Kurum yöneticileri (özellik açıkken) `admin-exam-results` ekranından metin katmanı içeren PDF’leri
ve OKULİSTİK HBS biçimindeki `.xlsx` dosyalarını (en fazla 20 MB) yükleyebilir.
Excel dosyası tarayıcıda ayrıştırılır; kaydetmeden önce öğrenci numarası,
ad-soyad, sınıf, altı dersin doğru/yanlış sayıları ve sunucu tarafındaki öğrenci
eşleşmeleri önizlenir. Yönetici onayından sonra Excel ve PDF aynı import ve
sonuç tablolarına yazılır; Excel dosyasının kendisi Storage’a yüklenmez. Sistem,
kurum öğrencilerini numara ve benzersiz tam adla eşleştirir; eşleşmeyen satırlar
yönetici onayı için bekletilir. Yalnızca doğru/yanlış sayıları saklanır; net,
puan ve genel ortalama kullanılmaz.
Öğretmenler yalnızca yetkili oldukları öğrencinin profilindeki Deneme Sonuçları
sekmesinden, öğrenciler ise Performansım ekranında yalnızca kendi sonuçlarını
görür. Aynı deneme içeriği ve aynı öğrenci/deneme/tarih yeniden kaydedilemez. PDF
dosyaları özel Supabase Storage alanında tutulur. Production’da erişim, doğru
Vercel Production projesi/env yapılandırması ve `EXAM_RESULTS_PRODUCTION_ENABLED`
bayrağı ile kontrollüdür; yanlış Supabase/ortam yapılandırmalarında sunucu tarafı
fail-closed davranır. Özellik için
`202611190001_student_exam_results.sql` ve aktif okul numarası tekilliği için
`202611200001_active_student_number_unique.sql` geçişleri gerekir. Görüntü
tabanlı/taranmış PDF’ler OCR yapılmadan reddedilir; öğrenci verisi harici bir
OCR servisine gönderilmez.

### Temporary task-creation maintenance

Set the server-side Vercel environment variable `TASK_CREATION_MAINTENANCE` to
`true` to make `/api/data` return HTTP 503 with
`TASK_CREATION_MAINTENANCE` for both `task-create` and
`task-create-class-batch`. The API checks the flag after authentication and
before either task-writing repository is called. Task reads and updates,
student study-record submissions, teacher verification and reports are not
blocked by this flag.

An unset or `false` value preserves normal task creation. Vercel environment
variable changes do not alter an already-created deployment: deploy this
maintenance code with the value set to `true` before the database migration.
After the migration and its checks succeed, set the value to `false` and create
another Production deployment to resume task creation. Verify the active
deployment and the flag behavior at each step; do not rely on a UI-only switch.

### Class task resource authorization

The `202610310001_class_resource_batch_authorization.sql` migration updates the
atomic class-task RPC so a teacher with an active class-and-subject relation can
use a resource actively assigned to that class. Direct teacher-resource
assignments remain valid. The RPC continues to validate the teacher, class,
subject, resource, and request idempotency before writing tasks.

## Admin Authentication

Configure `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH` only as server-side environment variables (for example
in Vercel), never with a `VITE_` prefix. Generate the PBKDF2 hash outside the
repository and do not store the plaintext password in source
code, README, or `.env.example`. The frontend authenticates through `/api/auth`;
it does not verify or persist the password itself. Development mode has no
hardcoded administrator login: it requires the same active Supabase account
and stored credential verification as production.

## GitHub Copilot

Open this repository in VS Code and install the recommended extensions when
prompted. Sign in to GitHub and ensure your account has access to GitHub
Copilot. Repository-specific guidance is in
[`.github/copilot-instructions.md`](.github/copilot-instructions.md).
