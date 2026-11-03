<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e0acac7c-672b-4a70-a161-10da2f0c4342

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Data Provider

SupabaseDataStore is the default provider in every environment. Set
`VITE_DATA_STORE_PROVIDER=LOCAL_STORAGE` only for explicit offline/demo use;
`SUPABASE` is the production value. Existing remote configurations continue
to select Supabase. The data route `/api/data` reads and writes
Supabase only; retired actions return HTTP 410 in every environment.

The Apps Script transport, workbook code, credential preflight and assertion
signing helpers have been removed. No spreadsheet URL, token or signing key
is required. New Supabase-only cache keys ensure snapshots from the old provider are not reused.
Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and
`AUTH_SESSION_SECRET` on the server. No database migration is needed for
this cleanup. After deployment, verify login and the student, teacher and
administrator workflows before removing obsolete hosting configuration.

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

The protected admin identity is Nuri Kara. Configure `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH` only as server-side environment variables (for example
in Vercel), never with a `VITE_` prefix. Generate the PBKDF2 hash outside the
repository and do not store the plaintext password in source
code, README, or `.env.example`. The frontend authenticates through `/api/auth`;
it does not verify or persist the password itself.

### Paylaşılan başlangıç parolasından güvenli geçiş

`12345` parolası yalnızca 60 günlük geçiş penceresinde kabul edilir. Güvenli
sürümün Production'a alınacağı UTC zamanı `LEGACY_SHARED_PASSWORD_TRANSITION_START_AT`
sunucu ortam değişkenine ISO 8601 biçiminde (ör. `YYYY-MM-DDTHH:mm:ss.sssZ`)
ayarlayın. Sunucu bu başlangıçtan 60 gün sonra parolayı reddeder. Değişken
eksik, geçersiz veya gelecekteyse `12345` ile giriş fail-closed olarak reddedilir;
diğer parolalarla giriş ve admin parola sıfırlama akışı etkilenmez. Bu değeri
Vercel Production ortamında dağıtım planına göre ayarlayın; sabit geçmiş tarih
kullanmayın ve gerçek Production dağıtımı yapılmadan önce doğrulayın.

Geçiş sırasında `12345` ile başarılı giriş yapan kullanıcı hemen parola
değiştirmek zorundadır; parola değişene kadar korumalı API'lere erişemez. Yeni
parola mevcut paroladan farklı olmalıdır. Süre sonunda ortak parola ile yeni
girişler reddedilir; hesaplar silinmez veya devre dışı bırakılmaz. Henüz geçiş
yapmamış aktif öğrenci/öğretmen hesaplarını kurum yöneticisi, aynı kurum sınırları
içinde benzersiz geçici parola oluşturan parola sıfırlama akışıyla kurtarabilir.
Bu akış kesim tarihinden sonra da çalışır.

Yönetici paneli, sunucu tarafında doğrulanmış ortak başlangıç parolası kullanan
aktif öğrenci ve öğretmen hesaplarının yalnızca sayısını gösterir; kullanıcı
kimliği, parola veya hash döndürmez. Bu sayıyı geçiş boyunca izleyin; Production
dağıtımından önce etkilenen hesap sahiplerine tarih ve kurtarma yolunu bildirin.
Geçici parolaları günlüklerde veya ortak kanallarda yayımlamayın; kullanıcıya
güvenli biçimde iletin. Yeni kimlik bilgisine bağlı oturum çerezleri nedeniyle
mevcut oturumlar sürüm sonrasında yeniden giriş gerektirecektir.

`202611030001_auth_credential_uniqueness.sql`, eşzamanlı parola sıfırlama
isteklerinde her kullanıcı için tek kimlik bilgisi satırı olmasını sağlar.
Migration, `auth_credentials` tablosunun beklenen tablo türünde olmasını,
`user_id` kolonunun mevcut ve NOT NULL olmasını, NULL/yinelenen kayıt
bulunmamasını doğrular. `user_id` zaten aynı sütunu tek başına kapsayan geçerli
unique btree indeksiyle (örneğin `PRIMARY KEY (user_id)`) korunuyorsa ikinci,
gereksiz indeks oluşturmaz. Aynı isimdeki indeks varsa hedef tabloyu, tek anahtar
kolonunu, `user_id` oluşunu, btree ve unique/valid durumunu doğrular; farklı
bir nesne veya indeks şekli bulursa hata verir. Bu kontroller geçmeden migration
indeksi oluşturmaz.
Migration Production'da bu değişiklik kapsamında çalıştırılmamıştır. Önce
Production veritabanında yetkili, salt-okunur bir bağlantı ile `public` şeması,
tablo/kolonlar, mevcut `user_id` unique constraint/index, RLS/grant durumu ve
bağlı migration sürümlerini doğrulayın. Aşağıdaki sorgular yalnızca özet sayı
döndürür; parola ve hash değerlerini seçmeyin:

```sql
SELECT to_regclass('public.auth_credentials') AS auth_credentials_table;

SELECT
  count(*) AS credential_rows,
  count(*) FILTER (WHERE user_id IS NULL) AS null_user_ids,
  count(*) FILTER (WHERE user_id IS NOT NULL) AS non_null_user_ids
FROM public.auth_credentials;

SELECT count(*) AS duplicate_user_ids
FROM (
  SELECT user_id
  FROM public.auth_credentials
  WHERE user_id IS NOT NULL
  GROUP BY user_id
  HAVING count(*) > 1
) AS duplicates;

SELECT count(*) AS orphan_credential_rows
FROM public.auth_credentials AS credentials
LEFT JOIN public.users AS users ON users.id = credentials.user_id
WHERE users.id IS NULL;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'auth_credentials';
```

Tablo/kolon beklenenden farklıysa, `user_id` nullable/NULL ise, yinelenen
kayıt varsa, yetim kimlik bilgisi varsa veya unique index/constraint tanımı belirsizse
**durun**. Yinelenen veya yetim kayıtları otomatik silmeyin/birleştirmeyin;
salt-okunur bulguları veri sorumlusu ve güvenlik sahibiyle inceleyip ayrı bir
veri uzlaştırma planını onaylatın. RLS ve erişim yetkilerinin uygulamanın
sunucu-tarafı auth repository erişimiyle uyumlu olduğunu doğrulayın.

Güvenli uygulama sırası: (1) onaylı yedekleme/PITR ve geri yükleme yolunu teyit
edin; (2) migration'ı yalnızca izole Preview/test veritabanında deneyin; (3)
Production ön kontrolleri temiz ve değişiklik penceresi onaylıysa, migration'ı
bir kez uygulayın ve `user_id` için tek sütunlu unique btree korumasının
bulunduğunu (mevcut primary key dahil) salt-okunur katalog sorgusuyla doğrulayın;
(4) uygulama ortam değişkenlerini
doğrulayın ve güvenli sürümü yayınlayın; (5) sentetik hesapla reset, oturum
iptali ve ilk giriş/parola değişikliği akışlarını doğrulayın. Hata olursa yeni
hesap/parola yazmayın ve tekrar çalıştırmadan önce migration durumunu ve
indeksi inceleyin; indeks mevcutsa sırf geri alma amacıyla düşürmeyin, DBA
onayıyla ileri düzeltme/restore planı izleyin. Bu sıra yalnızca plandır; bu
çalışmada Production sorgusu, migration veya deployment yapılmaz.

## GitHub Copilot

Open this repository in VS Code and install the recommended extensions when
prompted. Sign in to GitHub and ensure your account has access to GitHub
Copilot. Repository-specific guidance is in
[`.github/copilot-instructions.md`](.github/copilot-instructions.md).
