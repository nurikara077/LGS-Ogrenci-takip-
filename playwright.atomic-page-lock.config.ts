import path from 'node:path';
import {defineConfig} from '@playwright/test';

if (!process.env.VITE_DATA_STORE_PROVIDER) {
  process.env.VITE_DATA_STORE_PROVIDER = 'SUPABASE';
}

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.LOCALAPPDATA) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.env.LOCALAPPDATA, 'ms-playwright-t08');
}

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4194';
const serverPort = new URL(baseURL).port || '4194';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/t08-synthetic-ui.pw.ts',
  grep: /T14 sentetik sayfa kilitleri/,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  outputDir: 'test-results-atomic-page-lock',
  use: {
    baseURL,
    browserName: 'chromium',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node dist/server.cjs',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: serverPort,
      VITE_DATA_STORE_PROVIDER: 'SUPABASE',
    },
  },
});
