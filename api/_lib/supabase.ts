import {educationDatabaseRequest} from './educationDatabaseRequest.js';
import {academicRestRequest} from './middleSchoolRest.js';
import {assessmentRequest} from './assessmentRequest.js';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';
const STAGING_SUPABASE_PROJECT_REF = 'fzzjcwphfrzzrxdqkyvr';
const PRODUCTION_SUPABASE_PROJECT_REF = 'hvejtiqncpupcmuudfgj';
const SENSITIVE_PLACEHOLDER = /^\[SENSITIVE\]$/i;

export type SupabaseConfigurationBlockReason =
  | 'BLOCKED_PROJECT_ID'
  | 'BLOCKED_PREVIEW_TARGET'
  | 'BLOCKED_SUPABASE_REF'
  | 'BLOCKED_SUPABASE_URL'
  | 'BLOCKED_SERVICE_KEY_MISSING'
  | 'BLOCKED_VERCEL_CONTEXT'
  | 'BLOCKED_SUPABASE_CONFIGURATION';

export class SupabaseConfigurationError extends Error {
  constructor(readonly reason: SupabaseConfigurationBlockReason = 'BLOCKED_SUPABASE_CONFIGURATION') {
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
  const vercelEnvironment = environment.VERCEL_ENV?.trim();
  const targetEnvironment = environment.VERCEL_TARGET_ENV?.trim();

  if (
    (projectId && projectId !== STAGING_VERCEL_PROJECT_ID)
    || (isVercelRuntime && projectId !== STAGING_VERCEL_PROJECT_ID)
  ) {
    throw new SupabaseConfigurationError('BLOCKED_PROJECT_ID');
  }

  if (
    (isVercelRuntime && vercelEnvironment !== 'preview' && vercelEnvironment !== 'production')
    || (targetEnvironment && targetEnvironment !== vercelEnvironment)
  ) {
    throw new SupabaseConfigurationError('BLOCKED_PREVIEW_TARGET');
  }

  if (
    !expectedProjectRef
    || SENSITIVE_PLACEHOLDER.test(expectedProjectRef)
    || expectedProjectRef === PRODUCTION_SUPABASE_PROJECT_REF
    || expectedProjectRef !== STAGING_SUPABASE_PROJECT_REF
  ) {
    throw new SupabaseConfigurationError('BLOCKED_SUPABASE_REF');
  }

  if (!serviceRoleKey || SENSITIVE_PLACEHOLDER.test(serviceRoleKey)) {
    throw new SupabaseConfigurationError('BLOCKED_SERVICE_KEY_MISSING');
  }

  const configuredUrl = environment.SUPABASE_URL?.trim();
  if (!configuredUrl || SENSITIVE_PLACEHOLDER.test(configuredUrl)) {
    throw new SupabaseConfigurationError('BLOCKED_SUPABASE_URL');
  }

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new SupabaseConfigurationError('BLOCKED_SUPABASE_URL');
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
    throw new SupabaseConfigurationError('BLOCKED_SUPABASE_URL');
  }

  const urlProjectRef = url.hostname.slice(0, -'.supabase.co'.length);
  if (
    urlProjectRef === PRODUCTION_SUPABASE_PROJECT_REF
    || urlProjectRef !== STAGING_SUPABASE_PROJECT_REF
    || urlProjectRef !== expectedProjectRef
  ) {
    throw new SupabaseConfigurationError('BLOCKED_SUPABASE_URL');
  }
}

export function getSupabaseServerClient(): SupabaseClient {
  const vercelEnvironment = process.env.VERCEL_ENV?.trim();
  const targetEnvironment = process.env.VERCEL_TARGET_ENV?.trim();
  const knownEnvironments = ['development', 'preview', 'production'];

  if (
    process.env.VERCEL === '1'
    && vercelEnvironment !== 'preview'
    && vercelEnvironment !== 'production'
    && vercelEnvironment !== 'development'
  ) {
    throw new SupabaseConfigurationError('BLOCKED_VERCEL_CONTEXT');
  }
  if (
    process.env.VERCEL === '1'
    && targetEnvironment
    && knownEnvironments.includes(targetEnvironment)
    && targetEnvironment !== vercelEnvironment
  ) {
    throw new SupabaseConfigurationError('BLOCKED_VERCEL_CONTEXT');
  }

  const isVercelPreview =
    process.env.VERCEL === '1'
    && vercelEnvironment === 'preview';

  if (isVercelPreview) {
    if (process.env.VERCEL_PROJECT_ID?.trim() !== STAGING_VERCEL_PROJECT_ID) {
      throw new SupabaseConfigurationError('BLOCKED_PROJECT_ID');
    }
    if (process.env.VERCEL_TARGET_ENV?.trim() !== 'preview') {
      throw new SupabaseConfigurationError('BLOCKED_PREVIEW_TARGET');
    }
    validateStagingSupabaseConfiguration();
  } else if (process.env.VERCEL === '1' && vercelEnvironment === 'production'
    && process.env.VERCEL_PROJECT_ID?.trim() === STAGING_VERCEL_PROJECT_ID) {
    if (process.env.VERCEL_TARGET_ENV?.trim() !== 'production') {
      throw new SupabaseConfigurationError('BLOCKED_PREVIEW_TARGET');
    }
    validateStagingSupabaseConfiguration();
  } else if (stagingConfigurationIsRequested(process.env)) {
    validateStagingSupabaseConfiguration();
  }

  const scoped = educationDatabaseRequest();
  if (scoped && isVercelPreview) return scoped.client;
  if (client) return client;

  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new SupabaseConfigurationError();
  }

  const scopeLegacyPortal = isVercelPreview && process.env.EDUCATION_LEVEL_DIRECTORY_ENABLED === 'true';
  client = createClient(url, serviceRoleKey, {
    global: {fetch: (input, init) => {
      const level = assessmentRequest()?.level;
      const [request, options] = scopeLegacyPortal || level ? academicRestRequest(input, init, url, level) : [input, init];
      return fetch(request, {...options, cache: 'no-store'});
    }},
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

/** Independent production switch. A preview flag alone never enables production. */
export function productionSchoolPortalEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.SCHOOL_PORTAL_PRODUCTION !== '1') return false;
  const project = env.VERCEL_PROJECT_ID?.trim();
  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'production' || env.VERCEL_TARGET_ENV !== 'production'
    || !project || project !== env.SCHOOL_PORTAL_PRODUCTION_PROJECT_ID
    || stagingConfigurationIsRequested(env)
    || env.EXPECTED_SUPABASE_PROJECT_REF !== PRODUCTION_SUPABASE_PROJECT_REF
    || env.SUPABASE_URL?.trim().replace(/\/$/, '') !== 'https://' + PRODUCTION_SUPABASE_PROJECT_REF + '.supabase.co'
    || !env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    throw new SupabaseConfigurationError('BLOCKED_VERCEL_CONTEXT');
  }
  return true;
}
