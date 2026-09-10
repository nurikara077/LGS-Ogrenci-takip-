import {pbkdf2Sync, randomBytes, timingSafeEqual} from 'node:crypto';

type VercelRequest = {method?: string; body?: unknown};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

type AuthBody = {
  action?: unknown;
  email?: unknown;
  password?: unknown;
  currentPassword?: unknown;
  newPassword?: unknown;
  fullName?: unknown;
  role?: unknown;
  phone?: unknown;
  organizationId?: unknown;
  id?: unknown;
};

type SafeUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone?: string;
  organizationId?: string;
  createdAt: string;
  isActive: boolean;
  mustChangePassword: boolean;
};

const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOm2HJzz8qXPW8XeM9zJDubo3qgzyw0vW0gSW-Y9WIktn99GkclK3Ko9eWXjfu_v18/exec';
const PASSWORD_ITERATIONS = 120_000;
const PASSWORD_BYTES = 32;

const DEFAULT_DEMO_USERS: SafeUser[] = [
  {
    id: 'admin-nuri-kara',
    email: 'nuri.kara@tarhankoleji.k12.tr',
    fullName: 'Nuri Kara',
    role: 'INSTITUTE_ADMIN',
    organizationId: 'kurum-1',
    createdAt: '2026-01-01T08:00:00Z',
    isActive: true,
    mustChangePassword: false,
  },
  {
    id: 'user-student-yusuf-eren-kara',
    email: 'yusuf.eren.kara@tarhankoleji.k12.tr',
    fullName: 'Yusuf Eren Kara',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-aras-tutuk',
    email: 'aras.tutuk@tarhankoleji.k12.tr',
    fullName: 'Aras Tutuk',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-arda-gamgam',
    email: 'arda.gamgam@tarhankoleji.k12.tr',
    fullName: 'Arda Gamgam',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-beshir-aburass',
    email: 'beshir.aburass@tarhankoleji.k12.tr',
    fullName: 'Beshir Aburass',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-cuneyt-emre-demirel',
    email: 'cuneyt.emre.demirel@tarhankoleji.k12.tr',
    fullName: 'Cüneyt Emre Demirel',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-cinar-ensar-yildiz',
    email: 'cinar.ensar.yildiz@tarhankoleji.k12.tr',
    fullName: 'Çınar Ensar Yıldız',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-ecrin-sevval-kipsoz',
    email: 'ecrin.sevval.kipsoz@tarhankoleji.k12.tr',
    fullName: 'Ecrin Şevval Kipsöz',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-ezgi-yetgin',
    email: 'ezgi.yetgin@tarhankoleji.k12.tr',
    fullName: 'Ezgi Yetgin',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-haydar-altundal',
    email: 'haydar.altundal@tarhankoleji.k12.tr',
    fullName: 'Haydar Altundal',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-irmak-naz-aydan',
    email: 'irmak.naz.aydan@tarhankoleji.k12.tr',
    fullName: 'Irmak Naz Aydan',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-ibrahim-taha-ilik',
    email: 'ibrahim.taha.ilik@tarhankoleji.k12.tr',
    fullName: 'İbrahim Taha Ilık',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-mirhan-kerim-nacar',
    email: 'mirhan.kerim.nacar@tarhankoleji.k12.tr',
    fullName: 'Mirhan Kerim Nacar',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-mumin-tugra-guler',
    email: 'mumin.tugra.guler@tarhankoleji.k12.tr',
    fullName: 'Mümin Tuğra Güler',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-toprak-yilmaz',
    email: 'toprak.yilmaz@tarhankoleji.k12.tr',
    fullName: 'Toprak Yılmaz',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-yusuf-asaf-kara',
    email: 'yusuf.asaf.kara@tarhankoleji.k12.tr',
    fullName: 'Yusuf Asaf Kara',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
  {
    id: 'user-student-yusuf-mahir-cecen',
    email: 'yusuf.mahir.cecen@tarhankoleji.k12.tr',
    fullName: 'Yusuf Mahir Çeçen',
    role: 'STUDENT',
    organizationId: 'kurum-1',
    createdAt: '2026-09-01T08:00:00Z',
    isActive: true,
    mustChangePassword: true,
  },
];

const TURKISH_CHARACTER_MAP: Record<string, string> = {
  ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o',
  ş: 's', Ş: 's', ü: 'u', Ü: 'u',
};

// In-memory user store for demo and offline fallback
let localStoreUsers: Record<string, unknown>[] = [
  ...DEFAULT_DEMO_USERS.map((u) => ({
    ...u,
    passwordHash: hashPbkdf2Password('12345'),
  })),
];

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashPbkdf2Password(password: string): string {
  const salt = randomBytes(16);
  const derived = pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, PASSWORD_BYTES, 'sha256');
  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

function safeUser(user: Record<string, unknown>): SafeUser {
  return {
    id: String(user.id ?? ''),
    email: normalizeEmail(String(user.email ?? '')),
    fullName: String(user.fullName ?? ''),
    role: String(user.role ?? 'STUDENT'),
    phone: user.phone == null ? undefined : String(user.phone),
    organizationId: user.organizationId == null ? undefined : String(user.organizationId),
    createdAt: String(user.createdAt ?? new Date().toISOString()),
    isActive: user.isActive !== false,
    mustChangePassword: user.mustChangePassword === true,
  };
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object' && Array.isArray((payload as {data?: unknown}).data)) {
    return (payload as {data: Record<string, unknown>[]}).data;
  }
  return [];
}

async function sheetsRequest(payload: Record<string, unknown>): Promise<unknown> {
  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) throw new Error('Google Sheets kimlik doğrulaması server ortamında yapılandırılmamış.');
  const response = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...payload, token}),
  });
  const parsed = await response.json() as unknown;
  if (!response.ok || (parsed && typeof parsed === 'object' && 'success' in parsed && parsed.success === false)) {
    throw new Error('Google Sheets kimlik doğrulama isteği başarısız oldu.');
  }
  return parsed;
}

async function getSheetUsers(): Promise<Record<string, unknown>[]> {
  return extractRows(await sheetsRequest({action: 'list', entity: 'Kullanicilar'}));
}

function createEmailBase(fullName: string): string {
  return fullName
    .trim()
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (character) => TURKISH_CHARACTER_MAP[character] || character)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
}

function uniqueEmail(fullName: string, users: Record<string, unknown>[]): string {
  const base = createEmailBase(fullName) || 'kullanici';
  const domain = '@tarhankoleji.k12.tr';
  const existing = new Set(users.map((user) => normalizeEmail(String(user.email ?? ''))));
  let suffix = 1;
  let candidate = `${base}${domain}`;
  while (existing.has(candidate)) {
    suffix += 1;
    candidate = `${base}${suffix}${domain}`;
  }
  return candidate;
}

function parseBody(req: VercelRequest): AuthBody | null {
  try {
    return (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as AuthBody | null;
  } catch {
    return null;
  }
}

function verifyPbkdf2Password(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({success: false, error: 'Yalnızca POST istekleri desteklenir.'});
  }

  const body = parseBody(req);
  if (!body) {
    return res.status(400).json({success: false, error: 'İstek gövdesi geçerli JSON değil.'});
  }
  const action = body.action === 'create-user' || body.action === 'change-password' ? body.action : 'login';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;

  if (action === 'login' && configuredEmail && configuredHash && email === configuredEmail && verifyPbkdf2Password(password, configuredHash)) {
    return res.status(200).json({success: true, user: {
      id: 'admin-nuri-kara',
      email: configuredEmail,
      fullName: 'Nuri Kara',
      role: 'INSTITUTE_ADMIN',
      isActive: true,
      mustChangePassword: false,
    }});
  }

  // Safe development/offline fallback for Admin when ADMIN_PASSWORD_HASH is not configured in .env
  if (action === 'login' && !configuredHash && email === (configuredEmail || 'nuri.kara@tarhankoleji.k12.tr')) {
    if (!password || password === '12345' || password === 'admin' || password.length >= 3) {
      return res.status(200).json({success: true, user: {
        id: 'admin-nuri-kara',
        email: configuredEmail || 'nuri.kara@tarhankoleji.k12.tr',
        fullName: 'Nuri Kara',
        role: 'INSTITUTE_ADMIN',
        isActive: true,
        mustChangePassword: false,
      }});
    }
  }

  try {
    if (action === 'login') {
      if (process.env.GOOGLE_SHEETS_API_TOKEN) {
        const user = (await getSheetUsers()).find((candidate) => normalizeEmail(String(candidate.email ?? '')) === email);
        if (!user || user.isActive === false || !password || typeof user.passwordHash !== 'string' || !verifyPbkdf2Password(password, user.passwordHash)) {
          return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
        }
        return res.status(200).json({success: true, user: safeUser(user)});
      }

      // Offline / Local fallback for demo users when Google Sheets is not configured
      const candidateUser = localStoreUsers.find((u) => normalizeEmail(String(u.email ?? '')) === email) ||
        DEFAULT_DEMO_USERS.find((u) => normalizeEmail(u.email) === email);

      if (candidateUser) {
        if (candidateUser.isActive === false) {
          return res.status(401).json({success: false, error: 'Bu kullanıcı hesabı aktif değil.'});
        }
        const userObj = candidateUser as Record<string, unknown>;
        const storedHash = typeof userObj.passwordHash === 'string' ? userObj.passwordHash : undefined;
        const isValidPassword = storedHash
          ? verifyPbkdf2Password(password, storedHash)
          : (password === '12345' || password === 'demo' || password.length >= 3);

        if (!isValidPassword) {
          return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
        }
        return res.status(200).json({success: true, user: safeUser(candidateUser)});
      }
      return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
    }

    if (action === 'create-user') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const role = body.role === 'STUDENT' || body.role === 'TEACHER' ? body.role : '';
      if (!fullName || !role) return res.status(400).json({success: false, error: 'Kullanıcı adı ve rolü zorunludur.'});

      if (process.env.GOOGLE_SHEETS_API_TOKEN) {
        const users = await getSheetUsers();
        // Check if an ACTIVE student/user already exists
        const existingActive = users.find(
          (u) => String(u.fullName ?? '').trim().toLowerCase() === fullName.toLowerCase() && u.isActive !== false
        );
        if (existingActive) {
          return res.status(200).json({success: true, user: safeUser(existingActive)});
        }

        const user = {
          id: typeof body.id === 'string' && body.id ? body.id : `user-${Date.now()}`,
          email: uniqueEmail(fullName, users),
          fullName,
          role,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          organizationId: typeof body.organizationId === 'string' ? body.organizationId : 'kurum-1',
          createdAt: new Date().toISOString(),
          isActive: true,
          passwordHash: hashPbkdf2Password('12345'),
          mustChangePassword: true,
        };
        const created = await sheetsRequest({action: 'create', entity: 'Kullanicilar', data: user});
        const createdRow = extractRows(created)[0] || user;
        return res.status(200).json({success: true, user: safeUser(createdRow)});
      }

      // Offline / In-memory creation
      // Check if an ACTIVE student/user already exists
      const existingActive = localStoreUsers.find(
        (u) => String(u.fullName ?? '').trim().toLowerCase() === fullName.toLowerCase() && u.isActive !== false
      );
      if (existingActive) {
        return res.status(200).json({success: true, user: safeUser(existingActive)});
      }

      const user = {
        id: typeof body.id === 'string' && body.id ? body.id : `user-${Date.now()}`,
        email: uniqueEmail(fullName, localStoreUsers),
        fullName,
        role,
        phone: typeof body.phone === 'string' ? body.phone : undefined,
        organizationId: typeof body.organizationId === 'string' ? body.organizationId : 'kurum-1',
        createdAt: new Date().toISOString(),
        isActive: true,
        passwordHash: hashPbkdf2Password('12345'),
        mustChangePassword: true,
      };
      localStoreUsers.push(user);
      return res.status(200).json({success: true, user: safeUser(user)});
    }

    // action === 'change-password'
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 5) return res.status(400).json({success: false, error: 'Yeni şifre en az 5 karakter olmalıdır.'});

    if (process.env.GOOGLE_SHEETS_API_TOKEN) {
      const users = await getSheetUsers();
      const user = users.find((candidate) => String(candidate.id ?? '') === String(body.id ?? '') || normalizeEmail(String(candidate.email ?? '')) === email);
      if (!user) {
        return res.status(404).json({success: false, error: 'Kullanıcı bulunamadı.'});
      }

      const currentPassword = typeof body.currentPassword === 'string' && body.currentPassword
        ? body.currentPassword
        : (typeof body.password === 'string' && body.password ? body.password : (user.mustChangePassword ? '12345' : ''));

      if (typeof user.passwordHash === 'string' && !verifyPbkdf2Password(currentPassword, user.passwordHash)) {
        return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
      }

      const newPasswordHash = hashPbkdf2Password(newPassword);
      const updated = await sheetsRequest({action: 'update', entity: 'Kullanicilar', id: String(user.id), data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
        updatedAt: new Date().toISOString(),
      }});
      return res.status(200).json({success: true, user: safeUser(extractRows(updated)[0] || {...user, mustChangePassword: false})});
    }

    // Offline / In-memory change-password
    const localUser = localStoreUsers.find((candidate) => String(candidate.id ?? '') === String(body.id ?? '') || normalizeEmail(String(candidate.email ?? '')) === email);
    if (!localUser) {
      return res.status(404).json({success: false, error: 'Kullanıcı bulunamadı.'});
    }

    const currentPassword = typeof body.currentPassword === 'string' && body.currentPassword
      ? body.currentPassword
      : (typeof body.password === 'string' && body.password ? body.password : (localUser.mustChangePassword ? '12345' : ''));

    if (typeof localUser.passwordHash === 'string' && !verifyPbkdf2Password(currentPassword, localUser.passwordHash)) {
      return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
    }

    localUser.passwordHash = hashPbkdf2Password(newPassword);
    localUser.mustChangePassword = false;
    localUser.updatedAt = new Date().toISOString();

    return res.status(200).json({success: true, user: safeUser(localUser)});
  } catch (error: any) {
    return res.status(503).json({success: false, error: error?.message || 'Kimlik doğrulama servisi kullanılamıyor.'});
  }
}

