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

## Admin Authentication

The protected admin identity is Nuri Kara. Configure `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH` only as server-side environment variables (for example
in Vercel), never with a `VITE_` prefix. Generate the PBKDF2 hash outside the
repository and do not store the plaintext password in source
code, README, or `.env.example`. The frontend authenticates through `/api/auth`;
it does not verify or persist the password itself.

## GitHub Copilot

Open this repository in VS Code and install the recommended extensions when
prompted. Sign in to GitHub and ensure your account has access to GitHub
Copilot. Repository-specific guidance is in
[`.github/copilot-instructions.md`](.github/copilot-instructions.md).
