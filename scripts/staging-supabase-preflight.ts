import {pathToFileURL} from 'node:url';
import {validateStagingSupabaseConfiguration} from '../api/_lib/supabase.js';

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const STAGING_SUPABASE_URL = 'https://fzzjcwphfrzzrxdqkyvr.supabase.co';
const STAGING_SUPABASE_REST_ROOT = `${STAGING_SUPABASE_URL}/rest/v1/`;

export type StagingPreflightStatus = 'PASS' | 'FAIL' | 'BLOCKED';

export async function runStagingSupabasePreflight(
  environment: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = globalThis.fetch,
): Promise<StagingPreflightStatus> {
  if (
    environment.VERCEL !== '1'
    || environment.VERCEL_PROJECT_ID?.trim() !== STAGING_VERCEL_PROJECT_ID
    || environment.VERCEL_ENV?.trim() !== 'preview'
    || environment.VERCEL_TARGET_ENV?.trim() !== 'preview'
  ) {
    return 'BLOCKED';
  }

  try {
    validateStagingSupabaseConfiguration(environment);
  } catch {
    return 'BLOCKED';
  }

  const serviceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    return 'BLOCKED';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await request(STAGING_SUPABASE_REST_ROOT, {
      method: 'GET',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal,
    });

    await response.body?.cancel();

    if (response.status >= 200 && response.status < 300) {
      return 'PASS';
    }
    if (response.status === 401 || response.status === 403) {
      return 'FAIL';
    }
    return 'BLOCKED';
  } catch {
    return 'BLOCKED';
  } finally {
    clearTimeout(timeout);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runStagingSupabasePreflight();
  process.stdout.write(`${result}\n`);
  if (result !== 'PASS') {
    process.exitCode = 1;
  }
}
