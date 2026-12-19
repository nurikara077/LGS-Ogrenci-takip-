import {afterEach, describe, expect, it, vi} from 'vitest';

const {createClientMock} = vi.hoisted(() => ({
  createClientMock: vi.fn(() => ({from: vi.fn()})),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

import {SupabaseConfigurationError, getSupabaseServerClient, validateStagingSupabaseConfiguration} from './supabase.js';

const STAGING_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const PRODUCTION_PROJECT_ID = 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k';
const STAGING_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_REF = 'hvejtiqncpupcmuudfgj';

const validStagingEnvironment = () => ({
  VERCEL: '1',
  VERCEL_PROJECT_ID: STAGING_PROJECT_ID,
  VERCEL_ENV: 'preview',
  VERCEL_TARGET_ENV: 'preview',
  SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  EXPECTED_SUPABASE_PROJECT_REF: STAGING_REF,
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_valid_test_key',
});
const validStagingProductionEnvironment = () => ({
  ...validStagingEnvironment(),
  VERCEL_ENV: 'production',
  VERCEL_TARGET_ENV: 'production',
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('staging Supabase fail-closed guard', () => {
  it('accepts the approved staging preview configuration', () => {
    expect(() => validateStagingSupabaseConfiguration(validStagingEnvironment())).not.toThrow();
  });

  it('accepts the approved Staging project Production deployment target', () => {
    expect(() => validateStagingSupabaseConfiguration(validStagingProductionEnvironment())).not.toThrow();
  });

  it('rejects the wrong Vercel project ID before client creation', () => {
    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      VERCEL_PROJECT_ID: PRODUCTION_PROJECT_ID,
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_PROJECT_ID'}));
  });

  it('rejects a production Supabase project ref', () => {
    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      EXPECTED_SUPABASE_PROJECT_REF: PRODUCTION_REF,
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_REF'}));
  });

  it('rejects a wrong or malformed Supabase URL', () => {
    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      SUPABASE_URL: 'https://example.supabase.co',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_URL'}));

    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co`,
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_URL'}));
  });

  it('rejects missing or placeholder values for expected ref, URL, and service role key', () => {
    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      EXPECTED_SUPABASE_PROJECT_REF: '',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_REF'}));

    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      EXPECTED_SUPABASE_PROJECT_REF: '[SENSITIVE]',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_REF'}));

    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      SUPABASE_URL: '[SENSITIVE]',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SUPABASE_URL'}));

    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      SUPABASE_SERVICE_ROLE_KEY: '[SENSITIVE]',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SERVICE_KEY_MISSING'}));

    expect(() => validateStagingSupabaseConfiguration({
      ...validStagingEnvironment(),
      SUPABASE_SERVICE_ROLE_KEY: '',
    })).toThrowError(expect.objectContaining({reason: 'BLOCKED_SERVICE_KEY_MISSING'}));
  });

  it('blocks client creation when the guard is triggered', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrow(SupabaseConfigurationError);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('allows the Staging project Production target only with the staging Supabase configuration', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    vi.resetModules();
    const {getSupabaseServerClient: getFreshSupabaseServerClient} = await import('./supabase.js');

    expect(() => getFreshSupabaseServerClient()).not.toThrow();
    expect(createClientMock).toHaveBeenCalledWith(
      `https://${STAGING_REF}.supabase.co`,
      'sb_secret_valid_test_key',
      expect.any(Object),
    );
  });

  it('rejects a Production-project Preview even when its Supabase variables point to Production', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_PROJECT_ID'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('fails closed for a Vercel Preview runtime with no project identity', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_PROJECT_ID'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', ''],
    ['unknown', 'custom'],
  ])('fails closed for a Vercel runtime with a %s environment identity', (_case, environment) => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', environment);
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_production_unit_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_VERCEL_CONTEXT'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('preserves the prior Vercel development configuration behavior', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'development');
    vi.stubEnv('VERCEL_TARGET_ENV', 'development');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_development_unit_test_key');

    const {getSupabaseServerClient: getClient} = await import('./supabase.js');
    expect(() => getClient()).not.toThrow();
    expect(createClientMock).toHaveBeenCalledOnce();
  });

  it.each([
    ['development', 'preview'],
    ['development', 'production'],
    ['preview', 'development'],
    ['production', 'preview'],
  ])('blocks conflicting Vercel environment identities (%s / %s)', (vercelEnvironment, targetEnvironment) => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv(
      'VERCEL_PROJECT_ID',
      vercelEnvironment === 'preview' ? STAGING_PROJECT_ID : PRODUCTION_PROJECT_ID,
    );
    vi.stubEnv('VERCEL_ENV', vercelEnvironment);
    vi.stubEnv('VERCEL_TARGET_ENV', targetEnvironment);
    vi.stubEnv(
      'SUPABASE_URL',
      `https://${vercelEnvironment === 'preview' ? STAGING_REF : PRODUCTION_REF}.supabase.co`,
    );
    vi.stubEnv(
      'EXPECTED_SUPABASE_PROJECT_REF',
      vercelEnvironment === 'preview' ? STAGING_REF : PRODUCTION_REF,
    );
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_mock_environment_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_VERCEL_CONTEXT'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('allows the previous development behavior when the target environment is omitted', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'development');
    vi.stubEnv('VERCEL_TARGET_ENV', '');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_development_unit_test_key');

    const {getSupabaseServerClient: getClient} = await import('./supabase.js');
    expect(() => getClient()).not.toThrow();
    expect(createClientMock).toHaveBeenCalledOnce();
  });

  it('rejects a Preview runtime without an explicit Preview target', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', '');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_PREVIEW_TARGET'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('rejects an incorrect Supabase ref in the staging Preview runtime', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_SUPABASE_REF'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('keeps the previous Production fail-closed behavior for staging configuration', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_PROJECT_ID'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('rejects mismatched Staging target metadata', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).toThrowError(
      expect.objectContaining({reason: 'BLOCKED_VERCEL_CONTEXT'}),
    );
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('creates the client only for the approved staging preview configuration', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_valid_test_key');

    expect(() => getSupabaseServerClient()).not.toThrow();
    expect(createClientMock).toHaveBeenCalledTimes(1);
  });

  it('preserves normal production configuration without invoking the staging guard', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', '');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', PRODUCTION_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_production_unit_test_key');

    const {getSupabaseServerClient: getClient} = await import('./supabase.js');
    expect(() => getClient()).not.toThrow();
    expect(createClientMock).toHaveBeenCalledTimes(1);
  });
});
