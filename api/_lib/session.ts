import {createHmac, timingSafeEqual} from 'node:crypto';
type VercelRequest = {headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {setHeader?: (name: string, value: string) => void};
type SafeUser = {id: string};
const SESSION_COOKIE = 'ogrenci_takip_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
const REMEMBERED_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SECURE_COOKIE_ATTRIBUTE = process.env.NODE_ENV === 'production' ? '; Secure' : '';
export function clearSession(res: VercelResponse): void {
  res.setHeader?.('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=0`);
}
export function issueSession(
  res: VercelResponse,
  user: SafeUser,
  credentialHashOrRememberMe?: string | boolean,
  rememberMe = false,
): void {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || !res.setHeader) throw new Error('Session configuration required.');
  const credentialHash = typeof credentialHashOrRememberMe === 'string' ? credentialHashOrRememberMe : undefined;
  const shouldRemember = (typeof credentialHashOrRememberMe === 'boolean' ? credentialHashOrRememberMe : rememberMe) === true;
  const maxAge = shouldRemember
    ? REMEMBERED_SESSION_MAX_AGE_SECONDS
    : SESSION_MAX_AGE_SECONDS;
  const payload = Buffer.from(JSON.stringify({
    id: user.id,
    exp: Math.floor(Date.now() / 1000) + maxAge,
    rememberMe: shouldRemember,
    ...(credentialHash ? {credentialVersion: credentialVersion(credentialHash, secret)} : {}),
  })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${payload}.${signature}; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=${maxAge}`);
}
function credentialVersion(passwordHash: string, secret: string): string {
  return createHmac('sha256', secret).update(`credential:${passwordHash}`).digest('base64url');
}
function readSession(req: VercelRequest): {
  id: string;
  exp: number;
  rememberMe: boolean;
  credentialVersion?: string;
} | undefined {
  const secret = process.env.AUTH_SESSION_SECRET;
  const cookie = req.headers?.cookie;
  const header = Array.isArray(cookie) ? cookie.join(';') : cookie;
  const token = header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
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
      exp?: unknown;
      rememberMe?: unknown;
      credentialVersion?: unknown;
    };
    if (typeof session.id !== 'string' || typeof session.exp !== 'number' || session.exp <= Date.now() / 1000) {
      return undefined;
    }
    return {
      id: session.id,
      exp: session.exp,
      rememberMe: session.rememberMe === true,
      ...(typeof session.credentialVersion === 'string' ? {credentialVersion: session.credentialVersion} : {}),
    };
  } catch { return undefined; }
}
export function sessionUserId(req: VercelRequest): string | undefined {
  return readSession(req)?.id;
}
export function sessionRememberMe(req: VercelRequest): boolean {
  return readSession(req)?.rememberMe === true;
}
export function sessionMatchesCredential(req: VercelRequest, passwordHash: string): boolean {
  const secret = process.env.AUTH_SESSION_SECRET;
  const session = readSession(req);
  if (!secret || !session?.credentialVersion) return false;
  const expected = credentialVersion(passwordHash, secret);
  return session.credentialVersion.length === expected.length
    && timingSafeEqual(Buffer.from(session.credentialVersion), Buffer.from(expected));
}
