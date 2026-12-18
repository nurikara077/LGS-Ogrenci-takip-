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
export function issueSession(res: VercelResponse, user: SafeUser, rememberMe = false, scopedSessionId?: string): void {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || !res.setHeader) throw new Error('Session configuration required.');
  const maxAge = rememberMe === true ? REMEMBERED_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
  const payload = Buffer.from(JSON.stringify({id: user.id, ...(scopedSessionId?{sid:scopedSessionId}:{}), exp: Math.floor(Date.now() / 1000) + maxAge})).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${payload}.${signature}; Path=/; HttpOnly${SECURE_COOKIE_ATTRIBUTE}; SameSite=Lax; Max-Age=${maxAge}`);
}
export function signedSessionPayload(req: VercelRequest): {id:string;exp:number;sid?:string} | undefined {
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
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {id?: unknown; exp?: unknown; sid?:unknown};
    return typeof session.id === 'string' && typeof session.exp === 'number' && session.exp > Date.now() / 1000 ? {id:session.id,exp:session.exp,...(typeof session.sid==='string'&&/^[0-9a-f-]{36}$/.test(session.sid)?{sid:session.sid}:{})} : undefined;
  } catch { return undefined; }
}


export function sessionUserId(req: VercelRequest): string | undefined { return signedSessionPayload(req)?.id; }
