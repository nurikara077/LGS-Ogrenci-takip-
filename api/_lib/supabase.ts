import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const STAGING_SUPABASE_PROJECT_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_SUPABASE_PROJECT_REF = 'hvejtiqncpupcmuudfgj';
const SENSITIVE_PLACEHOLDER = /^\[SENSITIVE\]$/i;

export class SupabaseConfigurationError extends Error {
  constructor() {
    super('Supabase server configuration is incomplete.');
    this.name = 'SupabaseConfigurationError';
  }
}

function stagingConfigurationIsRequested(environment: NodeJS.ProcessEnv): boolean {
  const projectId = environment.VERCEL_PROJECT_ID?.trim();
  const url = environment.SUPABASE_URL?.trim().toLowerCase();
  const expectedProjectRef = environment.EXPECTED_SUPABASE_PROJECT_REF?.trim();
  const isPreviewWithoutProjectIdentity =
    environment.VERCEL === '1'
    && environment.VERCEL_ENV?.trim() === 'preview'
    && !projectId;

  return projectId === STAGING_VERCEL_PROJECT_ID
    || isPreviewWithoutProjectIdentity
    || expectedProjectRef === STAGING_SUPABASE_PROJECT_REF
    || url?.includes(STAGING_SUPABASE_PROJECT_REF) === true;
}

export function validateStagingSupabaseConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
): void {
  const projectId = environment.VERCEL_PROJECT_ID?.trim();
  const expectedProjectRef = environment.EXPECTED_SUPABASE_PROJECT_REF?.trim();
  const serviceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const isVercelRuntime = environment.VERCEL === '1';

  if (
    (projectId && projectId !== STAGING_VERCEL_PROJECT_ID)
    || (isVercelRuntime && projectId !== STAGING_VERCEL_PROJECT_ID)
    || (isVercelRuntime && environment.VERCEL_ENV?.trim() !== 'preview')
    || (environment.VERCEL_TARGET_ENV?.trim() && environment.VERCEL_TARGET_ENV.trim() !== 'preview')
    || !expectedProjectRef
    || SENSITIVE_PLACEHOLDER.test(expectedProjectRef)
    || expectedProjectRef === PRODUCTION_SUPABASE_PROJECT_REF
    || expectedProjectRef !== STAGING_SUPABASE_PROJECT_REF
    || !serviceRoleKey
    || SENSITIVE_PLACEHOLDER.test(serviceRoleKey)
  ) {
    throw new SupabaseConfigurationError();
  }

  const configuredUrl = environment.SUPABASE_URL?.trim();
  if (!configuredUrl || SENSITIVE_PLACEHOLDER.test(configuredUrl)) {
    throw new SupabaseConfigurationError();
  }

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new SupabaseConfigurationError();
  }

  if (
    url.protocol !== 'https:'
    || url.hostname !== `${STAGING_SUPABASE_PROJECT_REF}.supabase.co`
    || url.username
    || url.password
    || url.port
    || url.pathname !== '/'
    || url.search
    || url.hash
  ) {
    throw new SupabaseConfigurationError();
  }

  const urlProjectRef = url.hostname.slice(0, -'.supabase.co'.length);
  if (
    urlProjectRef === PRODUCTION_SUPABASE_PROJECT_REF
    || urlProjectRef !== STAGING_SUPABASE_PROJECT_REF
    || urlProjectRef !== expectedProjectRef
  ) {
    throw new SupabaseConfigurationError();
  }
}

export function getSupabaseServerClient(): SupabaseClient {
  const validateStaging = stagingConfigurationIsRequested(process.env);
  if (validateStaging) {
    validateStagingSupabaseConfiguration();
  }

  if (client) return client;

  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new SupabaseConfigurationError();
  }

  client = createClient(url, serviceRoleKey, {
    global: {fetch: (input, init) => fetch(input, {...init, cache: 'no-store'})},
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}
