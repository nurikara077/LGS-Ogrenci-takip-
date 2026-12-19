import {createPrivateKey, sign} from 'node:crypto';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import type {EducationLevel} from '../../src/utils/educationLevel.js';
import type {SupabaseActor} from './supabaseActor.js';
import {validateStagingSupabaseConfiguration} from './supabase.js';

const TOKEN_LIFETIME_SECONDS = 60;

export function mintEducationDatabaseToken(input: {
  actor: Pick<SupabaseActor, 'id' | 'organizationId'>;
  level: EducationLevel;
  issuer: string;
  signingJwk: string;
  nowSeconds: number;
}): string {
  const jwk = JSON.parse(input.signingJwk) as {
    kty?: string; crv?: string; kid?: string; d?: string; x?: string; y?: string;
  };
  if (jwk?.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.kid !== 'string'
    || !jwk.kid.trim() || !jwk.d || !jwk.x || !jwk.y) {
    throw new Error('Education database signing key is invalid.');
  }
  const key = createPrivateKey({key: jwk, format: 'jwk'});
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({alg: 'ES256', typ: 'JWT', kid: jwk.kid});
  const claims = encode({
    iss: input.issuer,
    role: 'lgs_education_runtime',
    iat: input.nowSeconds,
    exp: input.nowSeconds + TOKEN_LIFETIME_SECONDS,
    lgs_user_id: input.actor.id,
    lgs_organization_id: input.actor.organizationId,
    lgs_education_level: input.level,
  });
  const unsigned = header + '.' + claims;
  return unsigned + '.' + sign('sha256', Buffer.from(unsigned), {
    key, dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
}

export function createEducationDatabaseClient(actor: SupabaseActor, level: EducationLevel): SupabaseClient {
  validateStagingSupabaseConfiguration();
  const url = process.env.SUPABASE_URL?.trim();
  const publicKey = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim();
  const signingJwk = process.env.EDUCATION_LEVEL_SIGNING_JWK;
  if (!url || !publicKey || !signingJwk) throw new Error('Education database configuration is incomplete.');
  const issuer = new URL('/auth/v1', url).toString();
  const token = mintEducationDatabaseToken({
    actor, level, issuer, signingJwk, nowSeconds: Math.floor(Date.now() / 1000),
  });
  return createClient(url, publicKey, {
    accessToken: async () => token,
    global: {fetch: (input, init) => fetch(input, {...init, cache: 'no-store'})},
  });
}
