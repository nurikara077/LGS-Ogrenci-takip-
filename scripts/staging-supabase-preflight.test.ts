import {describe, expect, it, vi} from 'vitest';
import {
  buildAuthorizationHeaders,
  runStagingPreflight,
  STAGING_SUPABASE_URL,
  STAGING_SUPABASE_PROJECT_REF,
  STAGING_VERCEL_PROJECT_ID,
} from './staging-supabase-preflight.mjs';

function stagingEnvironment(key = 'sb_secret_fake_unit_test_key') {
  return {
    VERCEL_PROJECT_ID: STAGING_VERCEL_PROJECT_ID,
    SUPABASE_URL: STAGING_SUPABASE_URL,
    EXPECTED_SUPABASE_PROJECT_REF: STAGING_SUPABASE_PROJECT_REF,
    SUPABASE_SERVICE_ROLE_KEY: key,
  };
}

describe('staging Supabase service-role preflight', () => {
  it('uses only apikey for an sb_secret key', () => {
    expect(buildAuthorizationHeaders('sb_secret_fake_unit_test_key')).toEqual({
      apikey: 'sb_secret_fake_unit_test_key',
    });
  });

  it('uses apikey and Authorization for a legacy JWT service_role key', () => {
    expect(buildAuthorizationHeaders('eyJunit-test')).toEqual({
      apikey: 'eyJunit-test',
      Authorization: 'Bearer eyJunit-test',
    });
  });

  it.each([
    ['wrong project ID', {...stagingEnvironment(), VERCEL_PROJECT_ID: 'prj_wrong'}],
    ['wrong URL', {...stagingEnvironment(), SUPABASE_URL: 'https://production.invalid'}],
    ['wrong ref', {...stagingEnvironment(), EXPECTED_SUPABASE_PROJECT_REF: 'hvejtiqncpupcmuudfgj'}],
  ])('does not request the network for %s', async (_name, environment) => {
    const request = vi.fn();

    await expect(runStagingPreflight(environment, request)).resolves.toBe('FAIL');
    expect(request).not.toHaveBeenCalled();
  });

  it('sends a staging-only HEAD request for an sb_secret key', async () => {
    const request = vi.fn().mockResolvedValue({status: 200, redirected: false});

    await expect(runStagingPreflight(stagingEnvironment(), request)).resolves.toBe('PASS');
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(
      `${STAGING_SUPABASE_URL}/rest/v1/`,
      expect.objectContaining({
        method: 'GET',
        redirect: 'manual',
        headers: {apikey: 'sb_secret_fake_unit_test_key'},
      }),
    );
  });

  it('fails closed on redirects', async () => {
    const request = vi.fn().mockResolvedValue({status: 302, redirected: true});

    await expect(runStagingPreflight(stagingEnvironment(), request)).resolves.toBe('FAIL');
  });

  it('returns FAIL for rejected credentials without exposing the response', async () => {
    const request = vi.fn().mockResolvedValue({status: 401, redirected: false});

    await expect(runStagingPreflight(stagingEnvironment(), request)).resolves.toBe('FAIL');
  });
});
