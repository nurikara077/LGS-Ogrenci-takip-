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

The default provider is `LocalStorageDataStore`. For the remote Supabase-backed
application, retain `VITE_DATA_STORE_PROVIDER=GOOGLE_SHEETS`: this is a legacy
provider name, not a Google transport. `/api/sheets` serves migrated Supabase
operations; unhandled legacy operations now return HTTP 410 without forwarding.
Normal application runtime does not require `GOOGLE_SHEETS_API_TOKEN`,
`GOOGLE_SHEETS_API_URL`, or Apps Script actor assertions.

Credential migration preflight remains available outside production to authenticated
administrators and still requires its separate Sheets configuration. Production
requests to that diagnostic return HTTP 410. Legacy comparison endpoints and the
default Sheets-backed resource importer no longer work through the retired proxy;
retain them only as historical/tooling code pending an explicit tooling migration.
Do not unset the provider selector or remove deployed environment variables as part
of this code cutover.

## Admin Authentication

The protected admin identity is Nuri Kara. Configure `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH` only as server-side environment variables (for example
in Vercel), never with a `VITE_` prefix. Generate the PBKDF2 hash outside the
repository and do not store the plaintext password in Google Sheets, source
code, README, or `.env.example`. The frontend authenticates through `/api/auth`;
it does not verify or persist the password itself.
