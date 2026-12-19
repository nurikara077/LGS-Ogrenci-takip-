import {isEducationLevel, type EducationLevel} from '../../src/utils/educationLevel.js';
import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {
  createAuthSession,
  isAuthSessionActive,
  revokeAuthSession,
} from './supabaseAuthSessionsRepository.js';
type VercelRequest = {headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {setHeader?: (name: string, value: string) => void};
type SafeUser = {id: string};
type SessionPayload = {id: string; sid: string; exp: number; portal: boolean};
const SESSION_COOKIE = 'ogrenci_takip_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
const REMEMBERED_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SECURE_COOKIE_ATTRIBUTE = process.env.NODE_ENV === 'production' ? '; Secure' : '';
const inMemorySessions = new Map<string, {userId: string; expiresAt: number; revoked: boolean}>();

function usesInMemorySessionStore(): boolean {
  return process.env.VERCEL !== '1'
    && (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test');
}

function readSession(req: VercelRequest, allowExpired = false): SessionPayload | undefined {
  const secret = process.env.AUTH_SESSION_SECRET;
  const cookie = req.headers?.cookie;
  const header = Array.isArray(cookie) ? cookie.join(';') : cookie;
  const token = header?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!secret || !token) return undefined;
  const parts = token.split('.');
  if (parts.length !== 2) return undefined;
  const [payload, signature] = parts;
  if (!payload || !signature || !/^[A-Za-z0-9_-]+$/.test(signature)) return undefined;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return undefined;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      id?: unknown;
      sid?: unknown;
      portal?: unknown;
      exp?: unknown;
    };
    if (
      typeof session.id !== 'string'
      || typeof session.sid !== 'string'
      || typeof session.exp !== 'number'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(session.sid)
      || (!allowExpired && session.exp <= Date.now() / 1000)
    ) {
      return undefined;
    }
    return {id: session.id, sid: session.sid, exp: session.exp, portal: session.portal === true};
  } catch {
    return undefined;
  }
}

export async function clearSession(req: VercelRequest, res: VercelResponse): Promise<void> {
  const session = readSession(req, true);
  if (session && !session.portal) {
    if (usesInMemorySessionStore()) {
      inMemorySessions.delete(session.sid);
    } else {
      await revokeAuthSession(session.sid, session.id);
    }
  }
  res.setHeader?.('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=0`);
}

export async function issueSession(res: VercelResponse, user: SafeUser, rememberMe = false, scopedSessionId?: string): Promise<void> {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || !res.setHeader) throw new Error('Session configuration required.');
  const rememberDuration = rememberMe === true;
  const maxAge = rememberDuration ? REMEMBERED_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
  const expiresAt = Math.floor(Date.now() / 1000) + maxAge;
  const sessionId = scopedSessionId ?? randomUUID();
  const payload = Buffer.from(JSON.stringify({id: user.id, sid: sessionId, exp: expiresAt, portal: Boolean(scopedSessionId)})).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!scopedSessionId) {
    if (usesInMemorySessionStore()) {
      inMemorySessions.set(sessionId, {userId: user.id, expiresAt, revoked: false});
    } else {
      await createAuthSession({
        sessionId,
        userId: user.id,
        expiresAt: new Date(expiresAt * 1000).toISOString(),
      });
    }
  }
  const persistence = rememberDuration ? `; Max-Age=${maxAge}` : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${payload}.${signature}; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax${persistence}`);
}

export async function sessionUserId(req: VercelRequest): Promise<string | undefined> {
  const session = readSession(req);
  if (!session || session.portal) return undefined;
  if (usesInMemorySessionStore()) {
    const saved = inMemorySessions.get(session.sid);
    return saved
      && !saved.revoked
      && saved.userId === session.id
      && saved.expiresAt === session.exp
      ? session.id
      : undefined;
  }
  return await isAuthSessionActive(session.sid, session.id) ? session.id : undefined;
}

export function signedSessionPayload(req: VercelRequest) {
  const session = readSession(req);
  return session?.portal ? session : undefined;
}

const EDUCATION_LEVEL_COOKIE = 'ogrenci_takip_level';
export function sessionEducationLevel(req: VercelRequest): EducationLevel | undefined {
  const session = readSignedSession(req);
  const selection = readCookie(req, EDUCATION_LEVEL_COOKIE);
  if (!session || !selection) return undefined;
  const [level, signature, ...rest] = selection.split('.');
  if (!isEducationLevel(level) || rest.length) return undefined;
  const expected = signEducationLevel(session.token, level);
  return matchesSignature(signature, expected) ? level : undefined;
}

export function selectSessionEducationLevel(req: VercelRequest, res: VercelResponse, level: EducationLevel): boolean {
  const session = readSignedSession(req);
  if (!session) return false;
  if (!res.setHeader) throw new Error('Session configuration required.');
  // Updating only the selection cookie cannot restore a logged-out session.
  const maxAge = Math.max(0, session.exp - Math.floor(Date.now() / 1000));
  const value = `${level}.${signEducationLevel(session.token, level)}`;
  res.setHeader('Set-Cookie', `${EDUCATION_LEVEL_COOKIE}=${value}; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=${maxAge}`);
  return true;
}

function signEducationLevel(token: string, level: EducationLevel): string {
  return createHmac('sha256', process.env.AUTH_SESSION_SECRET!)
    .update(`education-level:${token}:${level}`).digest('base64url');
}

function matchesSignature(signature: string | undefined, expected: string): boolean {
  return Boolean(signature && /^[A-Za-z0-9_-]+$/.test(signature) && signature.length === expected.length
    && timingSafeEqual(Buffer.from(signature), Buffer.from(expected)));
}

function readCookie(req: VercelRequest, name: string): string | undefined {
  const cookie = req.headers?.cookie;
  const header = Array.isArray(cookie) ? cookie.join(';') : cookie;
  return header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

function readSignedSession(req: VercelRequest) {
  const session = readSession(req);
  const token = readCookie(req, SESSION_COOKIE);
  return session && token ? {...session, token} : undefined;
}
