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

The default provider is `LocalStorageDataStore`. To use the Google Sheets integration, set
`VITE_DATA_STORE_PROVIDER=GOOGLE_SHEETS` and define `GOOGLE_SHEETS_API_TOKEN` and
`GOOGLE_SHEETS_API_URL` in Vercel. The token is injected only by the `/api/sheets` serverless
function and is never included in the browser bundle.

## Admin Authentication

The protected admin identity is Nuri Kara. Configure `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH` only as server-side environment variables (for example
in Vercel), never with a `VITE_` prefix. Generate the PBKDF2 hash outside the
repository and do not store the plaintext password in Google Sheets, source
code, README, or `.env.example`. The frontend authenticates through `/api/auth`;
it does not verify or persist the password itself.
