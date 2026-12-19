import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {isEducationLevel, type EducationLevel} from '../../src/utils/educationLevel.js';
type VercelRequest = {headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {setHeader?: (name: string, value: string) => void};
type SafeUser = {id: string};
type SignedSession = {id: string; exp: number; token: string};
const SESSION_COOKIE = 'ogrenci_takip_session';
const EDUCATION_LEVEL_COOKIE = 'ogrenci_takip_level';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
const REMEMBERED_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SECURE_COOKIE_ATTRIBUTE = process.env.NODE_ENV === 'production' ? '; Secure' : '';
export function clearSession(res: VercelResponse): void {
  res.setHeader?.('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=0`);
}
export function issueSession(res: VercelResponse, user: SafeUser, rememberMe = false): void {
  const maxAge = rememberMe === true ? REMEMBERED_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || !res.setHeader) throw new Error('Session configuration required.');
  const session = {id: user.id, exp: Math.floor(Date.now() / 1000) + maxAge, nonce: randomUUID()};
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${payload}.${signature}; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=${maxAge}`);
}
export function sessionUserId(req: VercelRequest): string | undefined {
  return readSignedSession(req)?.id;
}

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

function readSignedSession(req: VercelRequest): SignedSession | undefined {
  const secret = process.env.AUTH_SESSION_SECRET;
  const token = readCookie(req, SESSION_COOKIE);
  if (!secret || !token) return undefined;
  const parts = token.split('.');
  if (parts.length !== 2) return undefined;
  const [payload, signature] = parts;
  if (!payload) return undefined;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!matchesSignature(signature, expected)) return undefined;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {id?: unknown; exp?: unknown};
    if (typeof session.id !== 'string' || typeof session.exp !== 'number' || !Number.isFinite(session.exp)
      || session.exp <= Date.now() / 1000) return undefined;
    return {id: session.id, exp: session.exp, token};
  } catch { return undefined; }
}
