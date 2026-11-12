import {describe, expect, it, vi} from 'vitest';
import {runStagingPreviewBuild} from './staging-preview-build.js';

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const PRODUCTION_VERCEL_PROJECT_ID = 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k';
const STAGING_SUPABASE_REF = 'fzzjcwphfrzzrxdqkyvr';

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

describe('staging Preview build integration', () => {
  it.each([
    ['missing project identity', {...stagingPreviewEnvironment(), VERCEL_PROJECT_ID: ''}],
    ['Production Vercel project', {...stagingPreviewEnvironment(), VERCEL_PROJECT_ID: PRODUCTION_VERCEL_PROJECT_ID}],
    ['missing target environment', {...stagingPreviewEnvironment(), VERCEL_TARGET_ENV: ''}],
  ])('blocks %s before preflight or build', async (_case, environment) => {
    const request = vi.fn<typeof fetch>();
    const build = vi.fn(() => 0);

    await expect(runStagingPreviewBuild(environment, request, build)).resolves.toBe('BLOCKED');
    expect(request).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
  });

  it('builds a staging Preview only after the fixed-endpoint preflight passes', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 200}));
    const build = vi.fn(() => 0);

    await expect(runStagingPreviewBuild(stagingPreviewEnvironment(), request, build)).resolves.toBe('PASS');
    expect(request).toHaveBeenCalledOnce();
    expect(build).toHaveBeenCalledOnce();
  });

  it('does not build when staging authentication is rejected', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {status: 401}));
    const build = vi.fn(() => 0);

    await expect(runStagingPreviewBuild(stagingPreviewEnvironment(), request, build)).resolves.toBe('FAIL');
    expect(build).not.toHaveBeenCalled();
  });

  it('keeps the staging project Production build on the normal build path without preflight', async () => {
    const environment = {
      ...stagingPreviewEnvironment(),
      VERCEL_ENV: 'production',
      VERCEL_TARGET_ENV: 'production',
    };
    const request = vi.fn<typeof fetch>();
    const build = vi.fn(() => 0);

    await expect(runStagingPreviewBuild(environment, request, build)).resolves.toBe('PASS');
    expect(request).not.toHaveBeenCalled();
    expect(build).toHaveBeenCalledOnce();
  });

  it('blocks unknown Vercel targets instead of falling through to a build', async () => {
    const environment = {
      ...stagingPreviewEnvironment(),
      VERCEL_TARGET_ENV: 'custom-preview',
    };
    const request = vi.fn<typeof fetch>();
    const build = vi.fn(() => 0);

    await expect(runStagingPreviewBuild(environment, request, build)).resolves.toBe('BLOCKED');
    expect(request).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
  });
});
