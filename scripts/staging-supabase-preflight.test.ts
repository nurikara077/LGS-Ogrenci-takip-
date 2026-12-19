import {afterEach, describe, expect, it, vi} from 'vitest';
import {runStagingSupabasePreflight} from './staging-supabase-preflight.js';

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const PRODUCTION_VERCEL_PROJECT_ID = 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k';
const STAGING_SUPABASE_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_SUPABASE_REF = 'hvejtiqncpupcmuudfgj';

function stagingPreviewEnvironment(): NodeJS.ProcessEnv {
  return {
    VERCEL: '1',
    VERCEL_PROJECT_ID: STAGING_VERCEL_PROJECT_ID,
    VERCEL_ENV: 'preview',
    VERCEL_TARGET_ENV: 'preview',
    SUPABASE_URL: `https://${STAGING_SUPABASE_REF}.supabase.co`,
    EXPECTED_SUPABASE_PROJECT_REF: STAGING_SUPABASE_REF,
    SUPABASE_SERVICE_ROLE_KEY: 'test-only-service-role-key',
  };
}

describe('staging Supabase deployment preflight', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['missing Vercel context', {...stagingPreviewEnvironment(), VERCEL: ''}, 'BLOCKED_VERCEL_CONTEXT'],
    ['missing Vercel identity', {...stagingPreviewEnvironment(), VERCEL_PROJECT_ID: ''}, 'BLOCKED_PROJECT_ID'],
    ['wrong Vercel project', {...stagingPreviewEnvironment(), VERCEL_PROJECT_ID: PRODUCTION_VERCEL_PROJECT_ID}, 'BLOCKED_PROJECT_ID'],
    ['wrong Supabase URL', {...stagingPreviewEnvironment(), SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`}, 'BLOCKED_SUPABASE_URL'],
    ['malformed Supabase URL', {...stagingPreviewEnvironment(), SUPABASE_URL: 'not-a-url'}, 'BLOCKED_SUPABASE_URL'],
    ['missing expected ref', {...stagingPreviewEnvironment(), EXPECTED_SUPABASE_PROJECT_REF: ''}, 'BLOCKED_SUPABASE_REF'],
    ['production expected ref', {...stagingPreviewEnvironment(), EXPECTED_SUPABASE_PROJECT_REF: PRODUCTION_SUPABASE_REF}, 'BLOCKED_SUPABASE_REF'],
    ['placeholder service key', {...stagingPreviewEnvironment(), SUPABASE_SERVICE_ROLE_KEY: '[SENSITIVE]'}, 'BLOCKED_SERVICE_KEY_MISSING'],
    ['missing service key', {...stagingPreviewEnvironment(), SUPABASE_SERVICE_ROLE_KEY: ''}, 'BLOCKED_SERVICE_KEY_MISSING'],
    ['missing target environment', {...stagingPreviewEnvironment(), VERCEL_TARGET_ENV: ''}, 'BLOCKED_PREVIEW_TARGET'],
    ['mismatched Production target', {...stagingPreviewEnvironment(), VERCEL_ENV: 'production'}, 'BLOCKED_PREVIEW_TARGET'],
  ] as const)('reports %s before making a request', async (_case, environment, reason) => {
    const request = vi.fn<typeof fetch>();

    await expect(runStagingSupabasePreflight(environment, request)).resolves.toBe(reason);
    expect(request).not.toHaveBeenCalled();
  });

  it('checks the staging auth-session table with a fixed, read-only request', async () => {
    const response = new Response('schema response must not be read', {status: 200});
    const readBody = vi.spyOn(response, 'text');
    const request = vi.fn<typeof fetch>().mockResolvedValue(response);

    await expect(runStagingSupabasePreflight(stagingPreviewEnvironment(), request)).resolves.toBe('PASS');

    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(
      `https://${STAGING_SUPABASE_REF}.supabase.co/rest/v1/auth_sessions?select=session_id&limit=0`,
      expect.objectContaining({
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: {
          apikey: 'test-only-service-role-key',
          Authorization: 'Bearer test-only-service-role-key',
        },
      }),
    );
    expect(readBody).not.toHaveBeenCalled();
    expect(response.bodyUsed).toBe(true);
  });

  it('verifies the Staging database in the dedicated project Production target', async () => {
    const environment = {
      ...stagingPreviewEnvironment(),
      VERCEL_ENV: 'production',
      VERCEL_TARGET_ENV: 'production',
    };
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 200}));

    await expect(runStagingSupabasePreflight(environment, request)).resolves.toBe('PASS');
    expect(request).toHaveBeenCalledWith(
      `https://${STAGING_SUPABASE_REF}.supabase.co/rest/v1/auth_sessions?select=session_id&limit=0`,
      expect.objectContaining({method: 'GET', cache: 'no-store'}),
    );
  });

  it.each([401, 403])('reports rejected staging credentials without response details for status %s', async (status) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status}));

    await expect(runStagingSupabasePreflight(stagingPreviewEnvironment(), request)).resolves.toBe('FAIL_SERVICE_KEY_REJECTED');
  });

  it('does not follow redirects or disclose request errors', async () => {
    const redirected = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 302}));
    await expect(runStagingSupabasePreflight(stagingPreviewEnvironment(), redirected)).resolves.toBe('BLOCKED_HTTP_STATUS');

    const networkFailure = vi.fn<typeof fetch>().mockRejectedValue(new Error('sensitive transport details'));
    await expect(runStagingSupabasePreflight(stagingPreviewEnvironment(), networkFailure)).resolves.toBe('BLOCKED_NETWORK');

    const unexpectedStatus = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 500}));
    await expect(runStagingSupabasePreflight(stagingPreviewEnvironment(), unexpectedStatus)).resolves.toBe('BLOCKED_HTTP_STATUS');
  });

  it('blocks when the staging endpoint request times out', async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof fetch>();
    request.mockImplementation((_input, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), {once: true});
    }));

    const result = runStagingSupabasePreflight(stagingPreviewEnvironment(), request);
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toBe('BLOCKED_TIMEOUT');
  });
});
