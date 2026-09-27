import {clearSession, issueSession, sessionUserId} from './_lib/session.js';
import {pbkdf2Sync, randomBytes, timingSafeEqual} from 'node:crypto';

type VercelRequest = {method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader?: (name: string, value: string) => void;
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
  institutionId?: unknown;
  kurumId?: unknown;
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
const SHEETS_REQUEST_TIMEOUT_MS = 15_000;
const TEACHER_ORGANIZATION_ID = 'kurum-1';
const teacherCreationLocks = new Set<string>();
const LEGACY_ORGANIZATION_ALIASES: Record<string, string> = {
  'org-1': TEACHER_ORGANIZATION_ID,
};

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

function parseBoolean(value: unknown, defaultValue = false): boolean {
  if (value == null || String(value).trim() === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

function canonicalOrganizationId(value: unknown): string {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return LEGACY_ORGANIZATION_ALIASES[normalized] || normalized || TEACHER_ORGANIZATION_ID;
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
    isActive: parseBoolean(user.isActive, true),
    mustChangePassword: parseBoolean(user.mustChangePassword),
  };
}

function loginSuccess(res: VercelResponse, user: SafeUser) {
  issueSession(res, user);
  return res.status(200).json({success: true, user});
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object' && Array.isArray((payload as {data?: unknown}).data)) {
    return (payload as {data: Record<string, unknown>[]}).data;
  }
  return [];
}

function extractRecord(payload: unknown): Record<string, unknown> | undefined {
  if (payload && typeof payload === 'object') {
    const data = (payload as {data?: unknown}).data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
  }
  return extractRows(payload)[0];
}

function hasPersistedCredentials(
  user: Record<string, unknown>,
  passwordHash: string,
  mustChangePassword: boolean,
): boolean {
  return user.passwordHash === passwordHash
    && parseBoolean(user.mustChangePassword) === mustChangePassword;
}

function findActiveUsersByEmail(users: Record<string, unknown>[], email: string): Record<string, unknown>[] {
  return users.filter(
    (candidate) => normalizeEmail(String(candidate.email ?? '')) === email
      && parseBoolean(candidate.isActive, true)
  );
}

function logDuplicateActiveEmail(email: string, action: 'login' | 'change-password', count: number): void {
  console.error('DUPLICATE_ACTIVE_EMAIL', {action, email, count});
}

function sanitizeSheetsError(message: string): string {
  let sanitized = message.trim();
  const configuredSecrets = [
    process.env.GOOGLE_SHEETS_API_TOKEN,
    process.env.ACTOR_ASSERTION_SECRET,
  ].filter((value): value is string => Boolean(value));

  for (const secret of configuredSecrets) {
    sanitized = sanitized.split(secret).join('[REDACTED]');
  }

  return sanitized.replace(
    /\b(passwordHash|password|cookie|session|actorAssertion|token|secret)\b\s*[:=]\s*["']?[^,\s}"']+/gi,
    '$1=[REDACTED]',
  );
}

async function sheetsRequest(payload: Record<string, unknown>): Promise<unknown> {
  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) throw new Error('Google Sheets kimlik doğrulaması server ortamında yapılandırılmamış.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SHEETS_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...payload, authService: true, token}),
      signal: controller.signal,
    });
    const contentType = response.headers?.get('content-type') || '';
    const text = typeof response.text === 'function'
      ? await response.text()
      : JSON.stringify(await response.json());
    if (contentType && !contentType.toLowerCase().includes('json')) {
      throw new Error(`Google Sheets servisi JSON yerine ${contentType} döndürdü (HTTP ${response.status}).`);
    }
    if (!text.trim()) {
      throw new Error(`Google Sheets servisi boş yanıt döndürdü (HTTP ${response.status}).`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Google Sheets servisi JSON yerine geçersiz bir yanıt döndürdü (HTTP ${response.status}, ${contentType || 'Content-Type yok'}).`);
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error(`Google Sheets servisi geçersiz JSON veri yapısı döndürdü (HTTP ${response.status}).`);
    }
    if (!response.ok || (parsed && typeof parsed === 'object' && 'success' in parsed && parsed.success === false)) {
      const upstreamError = 'error' in parsed && typeof parsed.error === 'string'
        ? sanitizeSheetsError(parsed.error)
        : '';
      const message = upstreamError || `Google Sheets kimlik doğrulama isteği başarısız oldu (HTTP ${response.status}).`;
      console.error('GOOGLE_SHEETS_AUTH_SERVICE_ERROR', {
        status: response.status,
        error: message,
      });
      throw new Error(message);
    }
    return parsed;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Google Sheets kimlik doğrulama isteği zaman aşımına uğradı.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function findSheetUsersByEmail(email: string, requestedId?: string): Promise<Record<string, unknown>[]> {
  const payload = await sheetsRequest({
    action: 'find-user-by-email',
    entity: 'Kullanicilar',
    email,
    id: requestedId || undefined,
    isActive: true,
  });
  const data = payload && typeof payload === 'object'
    ? (payload as {data?: unknown}).data
    : undefined;
  if (Array.isArray(data)) return data.filter(
    (row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object' && !Array.isArray(row),
  );
  if (!data || typeof data !== 'object') return [];
  const matches = (data as {matches?: unknown}).matches;
  return Array.isArray(matches) ? matches.filter(
    (row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object' && !Array.isArray(row),
  ) : [];
}

async function getSheetUsers(): Promise<Record<string, unknown>[]> {
  return extractRows(await sheetsRequest({action: 'list', entity: 'Kullanicilar'}));
}

async function findTeacherDuplicate(email: string, requestedId: string): Promise<{
  duplicateEmail: boolean;
  duplicateId: boolean;
  existingUser?: Record<string, unknown>;
}> {
  const payload = await sheetsRequest({
    action: 'find-user-by-email',
    entity: 'Kullanicilar',
    email,
    role: 'TEACHER',
    organizationId: TEACHER_ORGANIZATION_ID,
    isActive: true,
    id: requestedId || undefined,
  });
  const data = payload && typeof payload === 'object'
    ? (payload as {data?: unknown}).data
    : undefined;
  const result = data && typeof data === 'object'
    ? data as {duplicateEmail?: unknown; duplicateId?: unknown; existingUser?: unknown}
    : {};
  return {
    duplicateEmail: result.duplicateEmail === true,
    duplicateId: result.duplicateId === true,
    existingUser: result.existingUser && typeof result.existingUser === 'object'
      ? result.existingUser as Record<string, unknown>
      : undefined,
  };
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function verifyPersistedCredentials(
  userId: string,
  passwordHash: string,
  mustChangePassword: boolean,
  attempts = 3,
): Promise<Record<string, unknown> | undefined> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let user: Record<string, unknown> | undefined;
    try {
      user = extractRecord(await sheetsRequest({action: 'get', entity: 'Kullanicilar', id: userId}));
    } catch (error) {
      if (attempt === attempts - 1) throw error;
    }
    if (user && hasPersistedCredentials(user, passwordHash, mustChangePassword)) return user;
    if (attempt < attempts - 1) await wait(150);
  }
  return undefined;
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
  if (body.action === 'logout') {
    clearSession(res);
    return res.status(200).json({success: true});
  }
  if (!process.env.AUTH_SESSION_SECRET || !res.setHeader) {
    return res.status(503).json({success: false, error: 'Session configuration required.'});
  }
  const action = body.action === 'create-user' || body.action === 'change-password' || body.action === 'restore-session' ? body.action : 'login';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  const adminEmail = configuredEmail || 'nuri.kara@tarhankoleji.k12.tr';

  if (action === 'restore-session') {
    const userId = sessionUserId(req);
    if (!userId) return res.status(401).json({success: false, error: 'Oturum süresi dolmuş.'});
    try {
      const user = process.env.GOOGLE_SHEETS_API_TOKEN
        ? extractRecord(await sheetsRequest({action: 'get', entity: 'Kullanicilar', id: userId}))
        : localStoreUsers.find((candidate) => String(candidate.id ?? '') === userId);
      if (user && !parseBoolean(user.isActive, true)) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      if (!user) return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      // Restoring must not reissue an old cookie after a concurrent login/logout.
      return res.status(200).json({success: true, user: safeUser(user)});
    } catch {
      return res.status(503).json({success: false, error: 'Oturum doğrulanamadı.'});
    }
  }

  if (action === 'login' && configuredHash && email === adminEmail && verifyPbkdf2Password(password, configuredHash)) {
    return loginSuccess(res, {
      id: 'admin-nuri-kara',
      email: adminEmail,
      fullName: 'Nuri Kara',
      role: 'INSTITUTE_ADMIN',
      createdAt: '2026-01-01T08:00:00Z',
      isActive: true,
      mustChangePassword: false,
    });
  }

  if (action === 'login'
    && email === adminEmail
    && process.env.NODE_ENV !== 'development'
    && !process.env.GOOGLE_SHEETS_API_TOKEN
    && !configuredHash) {
    return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
  }

  // Safe development/offline fallback for Admin when ADMIN_PASSWORD_HASH is not configured in .env
  if (action === 'login' && process.env.NODE_ENV !== 'production' && !process.env.GOOGLE_SHEETS_API_TOKEN && !configuredHash && email === adminEmail) {
    if (!password || password === '12345' || password === 'admin' || password.length >= 3) {
      return loginSuccess(res, {
        id: 'admin-nuri-kara',
        email: adminEmail,
        fullName: 'Nuri Kara',
        role: 'INSTITUTE_ADMIN',
        createdAt: '2026-01-01T08:00:00Z',
        isActive: true,
        mustChangePassword: false,
      });
    }
  }

  try {
    if (action === 'login') {
      if (process.env.GOOGLE_SHEETS_API_TOKEN) {
        const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
        const activeUsers = findActiveUsersByEmail(await findSheetUsersByEmail(email, requestedId), email);
        if (!requestedId && activeUsers.length > 1) {
          logDuplicateActiveEmail(email, 'login', activeUsers.length);
          return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
        }
        const user = requestedId
          ? activeUsers.find((candidate) => String(candidate.id ?? '') === requestedId)
          : activeUsers[0];
        if (!user || !password || typeof user.passwordHash !== 'string' || !verifyPbkdf2Password(password, user.passwordHash)) {
          return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
        }
        return loginSuccess(res, safeUser(user));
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
        return loginSuccess(res, safeUser(candidateUser));
      }
      return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
    }

    if (action === 'create-user') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const role = body.role === 'STUDENT' || body.role === 'TEACHER' ? body.role : '';
      if (!fullName || !role) return res.status(400).json({success: false, error: 'Kullanıcı adı ve rolü zorunludur.'});

      const actorId = sessionUserId(req);
      if (!actorId) return res.status(401).json({success: false, error: 'Authenticated session required.'});
      const actorUsers = process.env.GOOGLE_SHEETS_API_TOKEN
        ? [extractRecord(await sheetsRequest({action: 'get', entity: 'Kullanicilar', id: actorId}))].filter(
          (row): row is Record<string, unknown> => Boolean(row),
        )
        : localStoreUsers;
      const actor = actorUsers.find((row) => String(row.id) === actorId && parseBoolean(row.isActive, true));
      if (!actor || (actor.role !== 'INSTITUTE_ADMIN' && actor.role !== 'TEACHER')) {
        return res.status(403).json({success: false, error: 'User creation is restricted to administrators.'});
      }
      // A teacher may only ever provision their own PRIVATE_TUTOR student account, never another teacher/admin account.
      if (actor.role === 'TEACHER' && role !== 'STUDENT') {
        return res.status(403).json({success: false, error: 'Öğretmen yalnızca kendi özel öğrencisi için hesap oluşturabilir.'});
      }
      const actorOrganizations = [actor.organizationId, actor.institutionId, actor.kurumId]
        .filter((value) => value != null && String(value).trim() !== '')
        .map(canonicalOrganizationId);
      const actorOrganizationId = canonicalOrganizationId(actorOrganizations[0]);
      const requestedOrganizations = [body.organizationId, body.institutionId, body.kurumId]
        .filter((value) => value != null && String(value).trim() !== '')
        .map(canonicalOrganizationId);
      if (new Set(actorOrganizations).size > 1
        || new Set(requestedOrganizations).size > 1
        || (requestedOrganizations.length > 0 && requestedOrganizations[0] !== actorOrganizationId)) {
        return res.status(403).json({success: false, error: 'Organization access denied.'});
      }
      body.organizationId = actorOrganizationId;
      if (role === 'STUDENT' && body.id && actorUsers.some((row) => String(row.id) === String(body.id))) {
        return res.status(409).json({success: false, error: 'Bu kullanıcı kimliği zaten kullanılıyor.'});
      }
      const requestedOrganizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() : '';
      const canonicalEmail = `${createEmailBase(fullName) || 'kullanici'}@tarhankoleji.k12.tr`;
      if (role === 'TEACHER' && requestedOrganizationId !== TEACHER_ORGANIZATION_ID) {
        return res.status(400).json({success: false, error: 'Öğretmen yalnızca kurum-1 organizasyonunda oluşturulabilir.'});
      }
      const teacherCreationKey = `${TEACHER_ORGANIZATION_ID}:${canonicalEmail}`;
      if (role === 'TEACHER' && teacherCreationLocks.has(teacherCreationKey)) {
        return res.status(409).json({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
      }
      if (role === 'TEACHER') teacherCreationLocks.add(teacherCreationKey);

      try {
        if (process.env.GOOGLE_SHEETS_API_TOKEN) {
          const requestedUserId = typeof body.id === 'string' && body.id ? body.id : `user-${Date.now()}`;
          const duplicate = role === 'TEACHER'
            ? await findTeacherDuplicate(canonicalEmail, requestedUserId)
            : undefined;
          if (duplicate?.duplicateEmail) {
            const existingUser = duplicate.existingUser;
            if (existingUser && String(existingUser.role ?? '') === 'TEACHER'
              && String(existingUser.organizationId ?? '') === TEACHER_ORGANIZATION_ID
              && parseBoolean(existingUser.isActive, true)) {
              return res.status(200).json({
                success: true,
                user: safeUser(existingUser),
                created: false,
                recovery: true,
              });
            }
            return res.status(409).json({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
          }
          if (duplicate?.duplicateId) {
            return res.status(409).json({success: false, error: 'Bu kullanıcı kimliği zaten kullanılıyor.'});
          }
          const users = role === 'TEACHER' ? [] : await getSheetUsers();
          const passwordHash = hashPbkdf2Password('12345');
          const user = {
            id: requestedUserId,
            email: role === 'TEACHER' ? canonicalEmail : uniqueEmail(fullName, users),
            fullName,
            role,
            phone: typeof body.phone === 'string' ? body.phone : undefined,
            organizationId: role === 'TEACHER' ? TEACHER_ORGANIZATION_ID : (requestedOrganizationId || TEACHER_ORGANIZATION_ID),
            createdAt: new Date().toISOString(),
            isActive: true,
            passwordHash,
            mustChangePassword: true,
          };
          let createdUserId = user.id;
          let userCreatedByRequest = false;
          try {
            const created = await sheetsRequest({action: 'create', entity: 'Kullanicilar', data: user});
            userCreatedByRequest = true;
            const createdRow = extractRecord(created) || extractRows(created)[0] || user;
            createdUserId = String(createdRow.id ?? user.id);

            const persistedUser = hasPersistedCredentials(createdRow, user.passwordHash, true)
              ? createdRow
              : await verifyPersistedCredentials(createdUserId, user.passwordHash, true);
            if (!persistedUser) {
              throw new Error('Kullanicilar tablosunda passwordHash ve mustChangePassword alanları kalıcı olarak saklanamadı.');
            }

            return res.status(200).json({success: true, user: safeUser(persistedUser), created: true});
          } catch (error) {
            if (userCreatedByRequest) {
              try {
                await sheetsRequest({action: 'delete', entity: 'Kullanicilar', id: createdUserId});
              } catch {
                // Preserve the original persistence error if rollback also fails.
              }
            }
            throw error;
          }
        }

        // Offline / In-memory creation
        const existingActive = localStoreUsers.find(
          (u) => parseBoolean(u.isActive, true)
            && String(u.role ?? '') === role
            && (role !== 'TEACHER' || String(u.organizationId ?? '') === TEACHER_ORGANIZATION_ID)
            && normalizeEmail(String(u.email ?? '')) === canonicalEmail
        );
        if (existingActive) {
          if (role === 'TEACHER') {
            return res.status(200).json({success: true, user: safeUser(existingActive), created: false, recovery: true});
          }
          return res.status(200).json({success: true, user: safeUser(existingActive), created: false});
        }

        const user = {
          id: typeof body.id === 'string' && body.id ? body.id : `user-${Date.now()}`,
          email: role === 'TEACHER' ? canonicalEmail : uniqueEmail(fullName, localStoreUsers),
          fullName,
          role,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          organizationId: role === 'TEACHER' ? TEACHER_ORGANIZATION_ID : (requestedOrganizationId || TEACHER_ORGANIZATION_ID),
          createdAt: new Date().toISOString(),
          isActive: true,
          passwordHash: hashPbkdf2Password('12345'),
          mustChangePassword: true,
        };
        localStoreUsers.push(user);
        return res.status(200).json({success: true, user: safeUser(user), created: true});
      } finally {
        if (role === 'TEACHER') teacherCreationLocks.delete(teacherCreationKey);
      }
    }

    // Password changes are bound to the existing authenticated session.
    const passwordActorId = sessionUserId(req);
    if (!passwordActorId) return res.status(401).json({success: false, error: 'Authenticated session required.'});
    if (body.id && body.id !== passwordActorId) return res.status(403).json({success: false, error: 'Account access denied.'});
    body.id = passwordActorId;
    // action === 'change-password'
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 5) return res.status(400).json({success: false, error: 'Yeni şifre en az 5 karakter olmalıdır.'});

    if (process.env.GOOGLE_SHEETS_API_TOKEN) {
      const users = await getSheetUsers();
      const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
      let user: Record<string, unknown> | undefined;
      if (requestedId) {
        user = users.find((candidate) => String(candidate.id ?? '') === requestedId);
      } else {
        const activeUsers = findActiveUsersByEmail(users, email);
        if (activeUsers.length > 1) {
          logDuplicateActiveEmail(email, 'change-password', activeUsers.length);
          return res.status(409).json({success: false, error: 'Şifre değişikliği şu anda tamamlanamıyor.'});
        }
        user = activeUsers[0];
      }
      if (!user) {
        return res.status(404).json({success: false, error: 'Kullanıcı bulunamadı.'});
      }

      const currentPassword = typeof body.currentPassword === 'string' && body.currentPassword
        ? body.currentPassword
        : (typeof body.password === 'string' && body.password ? body.password : (parseBoolean(user.mustChangePassword) ? '12345' : ''));

      if (!parseBoolean(user.isActive, true) || typeof user.passwordHash !== 'string' || !currentPassword || !verifyPbkdf2Password(currentPassword, user.passwordHash)) {
        return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
      }

      const newPasswordHash = hashPbkdf2Password(newPassword);
      await sheetsRequest({action: 'update', entity: 'Kullanicilar', id: String(user.id), data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
        updatedAt: new Date().toISOString(),
      }});
      const persistedUser = await verifyPersistedCredentials(String(user.id), newPasswordHash, false);
      if (!persistedUser) {
        throw new Error('Yeni şifre Google Sheets kullanıcı kaydına kalıcı olarak yazılamadı.');
      }
      return res.status(200).json({success: true, user: safeUser(persistedUser)});
    }

    // Offline / In-memory change-password
    const localUser = localStoreUsers.find((candidate) => String(candidate.id ?? '') === passwordActorId);
    if (!localUser) {
      return res.status(404).json({success: false, error: 'Kullanıcı bulunamadı.'});
    }

    const currentPassword = typeof body.currentPassword === 'string' && body.currentPassword
      ? body.currentPassword
      : (typeof body.password === 'string' && body.password ? body.password : '');

    if (!parseBoolean(localUser.isActive, true) || typeof localUser.passwordHash !== 'string' || !currentPassword || !verifyPbkdf2Password(currentPassword, localUser.passwordHash)) {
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
