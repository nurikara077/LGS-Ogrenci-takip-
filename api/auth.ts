import {pbkdf2Sync, timingSafeEqual} from 'node:crypto';

type VercelRequest = {method?: string; body?: unknown};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

type AuthBody = {email?: unknown; password?: unknown};

function verifyPbkdf2Password(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = Number.parseInt(parts[1], 10);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!Number.isSafeInteger(iterations) || iterations <= 0 || !/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }

  const actual = pbkdf2Sync(password, Buffer.from(saltHex, 'hex'), iterations, expectedHex.length / 2, 'sha256');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({success: false, error: 'Yalnızca POST istekleri desteklenir.'});
  }

  let body: AuthBody | null;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as AuthBody | null;
  } catch {
    return res.status(400).json({success: false, error: 'İstek gövdesi geçerli JSON değil.'});
  }
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;

  if (!configuredEmail || !configuredHash) {
    return res.status(503).json({success: false, error: 'Yönetici kimlik doğrulaması server ortamında yapılandırılmamış.'});
  }
  if (!email || !password || email !== configuredEmail || !verifyPbkdf2Password(password, configuredHash)) {
    return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
  }

  return res.status(200).json({success: true});
}
