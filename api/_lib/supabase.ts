import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const PRODUCTION_VERCEL_PROJECT_ID = 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k';
const STAGING_SUPABASE_PROJECT_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_SUPABASE_PROJECT_REF = 'hvejtiqncpupcmuudfgj';

export class SupabaseConfigurationError extends Error {
  constructor() {
    super('Supabase server configuration is incomplete.');
    this.name = 'SupabaseConfigurationError';
  }
}

/**
 * URL/ref validation prevents a staging deployment from targeting the wrong
 * project. It does not verify that a service-role key belongs to that project.
 */
export function validateSupabaseServerConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
): void {
  const isVercelRuntime = environment.VERCEL === '1';
  const projectId = environment.VERCEL_PROJECT_ID?.trim();
  const vercelEnvironment = environment.VERCEL_ENV?.trim();
  const targetEnvironment = environment.VERCEL_TARGET_ENV?.trim();
  const expectedProjectRef = environment.EXPECTED_SUPABASE_PROJECT_REF?.trim();
  const configuredUrl = environment.SUPABASE_URL?.trim();

  const stagingSignal =
    projectId === STAGING_VERCEL_PROJECT_ID
    || expectedProjectRef === STAGING_SUPABASE_PROJECT_REF
    || configuredUrl?.startsWith(`https://${STAGING_SUPABASE_PROJECT_REF}.supabase.co`) === true;

  if (projectId === PRODUCTION_VERCEL_PROJECT_ID) {
    const containsStagingIdentity =
      expectedProjectRef === STAGING_SUPABASE_PROJECT_REF
      || configuredUrl?.startsWith(`https://${STAGING_SUPABASE_PROJECT_REF}.supabase.co`) === true;
    if (containsStagingIdentity) {
      throw new SupabaseConfigurationError();
    }
    return;
  }

  if (!isVercelRuntime) {
    if (projectId && projectId !== STAGING_VERCEL_PROJECT_ID) {
      throw new SupabaseConfigurationError();
    }
    if (!stagingSignal) return;
  } else {
    if (!projectId) {
      throw new SupabaseConfigurationError();
    }

    if (
      vercelEnvironment !== undefined
      && !['production', 'preview', 'development'].includes(vercelEnvironment)
    ) {
      throw new SupabaseConfigurationError();
    }

    if (targetEnvironment && !['production', 'preview', 'development'].includes(targetEnvironment)) {
      throw new SupabaseConfigurationError();
    }
    if (
      vercelEnvironment === 'production'
      && targetEnvironment !== undefined
      && targetEnvironment !== 'production'
    ) {
      throw new SupabaseConfigurationError();
    }

    if (projectId !== STAGING_VERCEL_PROJECT_ID) {
      throw new SupabaseConfigurationError();
    }
  }
  if (isVercelRuntime && vercelEnvironment !== 'production') {
    throw new SupabaseConfigurationError();
  }
  if (!expectedProjectRef || !configuredUrl) {
    throw new SupabaseConfigurationError();
  }

  if (
    expectedProjectRef === PRODUCTION_SUPABASE_PROJECT_REF
    || expectedProjectRef !== STAGING_SUPABASE_PROJECT_REF
  ) {
    throw new SupabaseConfigurationError();
  }

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new SupabaseConfigurationError();
  }

  const stagingHostname = `${STAGING_SUPABASE_PROJECT_REF}.supabase.co`;
  if (
    url.protocol !== 'https:'
    || url.username
    || url.password
    || url.port
    || url.hostname !== stagingHostname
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
  if (client) return client;

  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new SupabaseConfigurationError();
  }
  validateSupabaseServerConfiguration();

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
