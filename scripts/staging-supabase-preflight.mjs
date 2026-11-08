import {pathToFileURL} from 'node:url';

export const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
export const STAGING_SUPABASE_PROJECT_REF = 'fzzjcwphfrzzrxdqkyvr';
export const STAGING_SUPABASE_URL = 'https://fzzjcwphfrzzrxdqkyvr.supabase.co';

const REST_ROOT = `${STAGING_SUPABASE_URL}/rest/v1/`;

export function validatePreflightConfiguration(environment) {
  if (
    environment.VERCEL_PROJECT_ID !== STAGING_VERCEL_PROJECT_ID
    || environment.SUPABASE_URL !== STAGING_SUPABASE_URL
    || environment.EXPECTED_SUPABASE_PROJECT_REF !== STAGING_SUPABASE_PROJECT_REF
    || !environment.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return false;
  }

  return true;
}

export function buildAuthorizationHeaders(serviceKey) {
  const headers = {apikey: serviceKey};

  if (serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  } else if (!serviceKey.startsWith('sb_secret_')) {
    return null;
  }

  return headers;
}

export async function runStagingPreflight(
  environment = process.env,
  request = globalThis.fetch,
) {
  if (!validatePreflightConfiguration(environment)) {
    return 'FAIL';
  }

  const headers = buildAuthorizationHeaders(environment.SUPABASE_SERVICE_ROLE_KEY);
  if (!headers) {
    return 'FAIL';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await request(REST_ROOT, {
      method: 'GET',
      headers,
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.redirected || response.status >= 300 && response.status < 400) {
      return 'FAIL';
    }
    if (response.status === 401 || response.status === 403) {
      return 'FAIL';
    }
    if (response.status >= 200 && response.status < 300) {
      return 'PASS';
    }
    return 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  } finally {
    clearTimeout(timeout);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runStagingPreflight();
  process.stdout.write(`${result}\n`);
}
