import {pathToFileURL} from 'node:url';
import {
  SupabaseConfigurationError,
  validateStagingSupabaseConfiguration,
} from '../api/_lib/supabase.js';

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const STAGING_SUPABASE_URL = 'https://fzzjcwphfrzzrxdqkyvr.supabase.co';
const STAGING_AUTH_SESSIONS_CHECK = `${STAGING_SUPABASE_URL}/rest/v1/auth_sessions?select=session_id&limit=0`;

export type StagingPreflightStatus =
  | 'PASS'
  | 'FAIL_SERVICE_KEY_REJECTED'
  | 'FAIL_BUILD'
  | 'BLOCKED_VERCEL_CONTEXT'
  | 'BLOCKED_PROJECT_ID'
  | 'BLOCKED_PREVIEW_TARGET'
  | 'BLOCKED_SUPABASE_REF'
  | 'BLOCKED_SUPABASE_URL'
  | 'BLOCKED_SERVICE_KEY_MISSING'
  | 'BLOCKED_SUPABASE_CONFIGURATION'
  | 'BLOCKED_NETWORK'
  | 'BLOCKED_TIMEOUT'
  | 'BLOCKED_HTTP_STATUS';

export async function runStagingSupabasePreflight(
  environment: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = globalThis.fetch,
): Promise<StagingPreflightStatus> {
  if (environment.VERCEL !== '1') {
    return 'BLOCKED_VERCEL_CONTEXT';
  }
  if (environment.VERCEL_PROJECT_ID?.trim() !== STAGING_VERCEL_PROJECT_ID) {
    return 'BLOCKED_PROJECT_ID';
  }
  if (
    !['preview', 'production'].includes(environment.VERCEL_ENV?.trim() ?? '')
    || environment.VERCEL_TARGET_ENV?.trim() !== environment.VERCEL_ENV?.trim()
  ) {
    return 'BLOCKED_PREVIEW_TARGET';
  }

  try {
    validateStagingSupabaseConfiguration(environment);
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return error.reason;
    }
    return 'BLOCKED_SUPABASE_CONFIGURATION';
  }

  const serviceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    return 'BLOCKED_SERVICE_KEY_MISSING';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await request(STAGING_AUTH_SESSIONS_CHECK, {
      method: 'GET',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      await response.body?.cancel();
      return 'BLOCKED_TIMEOUT';
    }

    await response.body?.cancel();

    if (response.status >= 200 && response.status < 300) {
      return 'PASS';
    }
    if (response.status === 401 || response.status === 403) {
      return 'FAIL_SERVICE_KEY_REJECTED';
    }
    return 'BLOCKED_HTTP_STATUS';
  } catch {
    return controller.signal.aborted ? 'BLOCKED_TIMEOUT' : 'BLOCKED_NETWORK';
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
