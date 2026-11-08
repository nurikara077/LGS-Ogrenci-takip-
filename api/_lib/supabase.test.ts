import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({from: vi.fn()})),
}));

import {createClient} from '@supabase/supabase-js';
import {
  SupabaseConfigurationError,
  validateSupabaseServerConfiguration,
} from './supabase.js';

const STAGING_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const PRODUCTION_PROJECT_ID = 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k';
const STAGING_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_REF = 'hvejtiqncpupcmuudfgj';

describe('staging Supabase fail-closed configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    vi.resetModules();
  });

  it('accepts a matching staging URL and expected ref', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: STAGING_PROJECT_ID,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_TARGET_ENV: 'production',
      SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
      EXPECTED_SUPABASE_PROJECT_REF: STAGING_REF,
    })).not.toThrow();
  });

  it('rejects an invalid staging URL', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: STAGING_PROJECT_ID,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      SUPABASE_URL: 'https://example.supabase.co',
      EXPECTED_SUPABASE_PROJECT_REF: STAGING_REF,
    })).toThrow(SupabaseConfigurationError);
  });

  it('rejects a missing expected project ref', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: STAGING_PROJECT_ID,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
    })).toThrow(SupabaseConfigurationError);
  });

  it('rejects a production URL without creating the Supabase client', async () => {
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient, SupabaseConfigurationError} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).toThrow(SupabaseConfigurationError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects production as the expected project ref', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: STAGING_PROJECT_ID,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
      EXPECTED_SUPABASE_PROJECT_REF: PRODUCTION_REF,
    })).toThrow(SupabaseConfigurationError);
  });

  it('does not apply staging validation to another Vercel project', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: 'prj-production',
      VERCEL: '1',
      VERCEL_ENV: 'production',
      SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co`,
      EXPECTED_SUPABASE_PROJECT_REF: '',
    })).toThrow(SupabaseConfigurationError);
  });

  it('creates a client only for a matching staging configuration', async () => {
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).not.toThrow();
    expect(createClient).toHaveBeenCalledOnce();
  });

  it('blocks client creation when Vercel project id is missing', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient, SupabaseConfigurationError} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).toThrow(SupabaseConfigurationError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('blocks client creation when Vercel environment values conflict', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient, SupabaseConfigurationError} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).toThrow(SupabaseConfigurationError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('preserves production client creation for the verified production project', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', PRODUCTION_PROJECT_ID);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).not.toThrow();
    expect(createClient).toHaveBeenCalledOnce();
  });

  it('preserves local development behavior outside Vercel', () => {
    expect(() => validateSupabaseServerConfiguration({
      SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co`,
      EXPECTED_SUPABASE_PROJECT_REF: PRODUCTION_REF,
    })).not.toThrow();
  });

  it('validates staging configuration when VERCEL is missing and staging ref is defined', async () => {
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).not.toThrow();
    expect(createClient).toHaveBeenCalledOnce();
  });

  it('rejects production URL when VERCEL is missing but staging ref is defined', async () => {
    vi.stubEnv('SUPABASE_URL', `https://${PRODUCTION_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-test-service-role-key');

    const {getSupabaseServerClient, SupabaseConfigurationError} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).toThrow(SupabaseConfigurationError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects production project id combined with staging ref', () => {
    expect(() => validateSupabaseServerConfiguration({
      VERCEL_PROJECT_ID: PRODUCTION_PROJECT_ID,
      EXPECTED_SUPABASE_PROJECT_REF: STAGING_REF,
      SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
    })).toThrow(SupabaseConfigurationError);
  });

  it('passes an sb_secret key to the SDK unchanged without a network request', async () => {
    vi.stubEnv('VERCEL_PROJECT_ID', STAGING_PROJECT_ID);
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('SUPABASE_URL', `https://${STAGING_REF}.supabase.co`);
    vi.stubEnv('EXPECTED_SUPABASE_PROJECT_REF', STAGING_REF);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_fake_unit_test_key');

    const {getSupabaseServerClient} = await import('./supabase.js');
    expect(() => getSupabaseServerClient()).not.toThrow();
    expect(createClient).toHaveBeenCalledWith(
      `https://${STAGING_REF}.supabase.co`,
      'sb_secret_fake_unit_test_key',
      expect.any(Object),
    );
  });
});
