import {clearSession, issueSession, sessionUserId} from './_lib/session.js';
import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {hashPbkdf2Password, verifyPbkdf2Password} from './_lib/authCrypto.js';
import {
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  findMustChangePasswordByUserId,
  listMustChangePasswordByUserIds,
  listAuthUsersByOrganization,
  SupabaseAuthRepositoryError,
  updateForcedChangeAuthCredentialByUserId,
  updateAuthCredentialByUserId,
} from './_lib/supabaseAuthRepository.js';
import {normalizeSupabaseRole} from './_lib/supabaseRole.js';
import {
  createSupabaseStudent,
  readQuickMenuStudentDirectory,
  StudentCreationRequestError,
} from './_lib/supabaseStudentsRepository.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';
import {readActiveQuickMenuTeacherUserIds} from './_lib/supabaseTeachersRepository.js';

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
  parentPhone?: unknown;
  organizationId?: unknown;
  institutionId?: unknown;
  kurumId?: unknown;
  classId?: unknown;
  studentNumber?: unknown;
  notes?: unknown;
  isIndependent?: unknown;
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({success: false, error: 'Yalnızca POST istekleri desteklenir.'});
  }

  const body = parseBody(req);
  if (!body) {
    return res.status(400).json({success: false, error: 'İstek gövdesi geçerli JSON değil.'});
  }
  if (body.action === 'quick-menu-directory') {
    res.setHeader?.('Cache-Control', 'no-store');
    try {
      const organizationId = TEACHER_ORGANIZATION_ID;
      const organizationUsers = (await listAuthUsersByOrganization(organizationId))
        .filter((user) => user.organizationId === organizationId
          && user.isActive === true
          && Boolean(user.email?.trim()));
      const teacherUserIds = await readActiveQuickMenuTeacherUserIds(organizationId);
      const teachers = organizationUsers.filter((user) =>
        user.role === 'TEACHER' && teacherUserIds.has(user.id),
      );
      const studentAccounts = organizationUsers.filter((user) => user.role === 'STUDENT');
      const studentDirectory = await readQuickMenuStudentDirectory(
        organizationId,
        new Set(studentAccounts.map((user) => user.id)),
      );
      const eligibleStudentIds = new Set(studentDirectory.studentProfiles.map((profile) => profile.userId));
      const students = studentAccounts.filter((user) => eligibleStudentIds.has(user.id));
      const directoryUsers = [...teachers, ...students];
      const firstLoginByUserId = await listMustChangePasswordByUserIds(
        directoryUsers.map((user) => user.id),
      );
      const toQuickMenuUser = (user: typeof directoryUsers[number]) => ({
        id: user.id,
        email: user.email!,
        fullName: user.displayName,
        role: user.role,
        isActive: true,
        mustChangePassword: firstLoginByUserId.get(user.id) === true,
      });
      return res.status(200).json({
        success: true,
        data: {
          teachers: teachers.map(toQuickMenuUser),
          students: students.map(toQuickMenuUser),
          studentProfiles: studentDirectory.studentProfiles,
          classes: studentDirectory.classes,
        },
      });
    } catch {
      console.error('PREAUTH_QUICK_MENU_DIRECTORY_READ_FAILED');
      return res.status(503).json({success: false, error: 'Giriş kullanıcı listesi şu anda alınamıyor.'});
    }
  }
  if (body.action === 'logout') {
    clearSession(res);
    return res.status(200).json({success: true});
  }
  if (!process.env.AUTH_SESSION_SECRET || !res.setHeader) {
    return res.status(503).json({success: false, error: 'Session configuration required.'});
  }
  const action = body.action === 'create-user'
    || body.action === 'create-student'
    || body.action === 'change-password'
    || body.action === 'restore-session'
    ? body.action
    : 'login';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  const adminEmail = configuredEmail || 'nuri.kara@tarhankoleji.k12.tr';

  if (action === 'restore-session') {
    const userId = sessionUserId(req);
    if (!userId) return res.status(401).json({success: false, error: 'Oturum süresi dolmuş.'});
    try {
      const user = await findAuthUserById(userId);
      if (!user || user.isActive !== true) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      const normalizedRole = normalizeSupabaseRole(user.role);
      if (!user.organizationId?.trim() || !normalizedRole) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      const mustChangePassword = await findMustChangePasswordByUserId(user.id);
      if (mustChangePassword === null) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      // Restoring must not reissue an old cookie after a concurrent login/logout.
      return res.status(200).json({success: true, user: safeUser({
        id: user.id,
        email: user.email,
        fullName: user.displayName,
        role: normalizedRole.userRole,
        organizationId: user.organizationId,
        isActive: user.isActive,
        mustChangePassword,
      })});
    } catch {
      return res.status(503).json({success: false, error: 'Oturum doğrulanamadı.'});
    }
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
    if (action === 'create-student') {
      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      try {
        const created = await createSupabaseStudent(actorId, {
          fullName: typeof body.fullName === 'string' ? body.fullName : '',
          email: typeof body.email === 'string' ? body.email : undefined,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          parentPhone: typeof body.parentPhone === 'string' ? body.parentPhone : undefined,
          classId: typeof body.classId === 'string' ? body.classId : undefined,
          studentNumber: typeof body.studentNumber === 'string' ? body.studentNumber : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
          isIndependent: body.isIndependent === true,
        });
        return res.status(200).json({
          success: true,
          user: created.user,
          studentProfile: created.studentProfile,
          relation: created.relation,
          created: true,
        });
      } catch (error) {
        if (error instanceof StudentCreationRequestError) {
          return res.status(error.statusCode).json({success: false, error: error.message});
        }
        if (error instanceof SupabaseActorAuthenticationError) {
          return res.status(401).json({success: false, error: 'Authenticated user is not valid.'});
        }
        throw error;
      }
    }

    if (action === 'login') {
      const user = await findAuthUserByEmail(email);
      const normalizedRole = user ? normalizeSupabaseRole(user.role) : undefined;
      if (
        !user
        || user.isActive !== true
        || !user.organizationId?.trim()
        || !normalizedRole
      ) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      const credential = await findAuthCredentialByUserId(user.id);
      if (!credential || credential.userId !== user.id || !password) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      const passwordMatches = verifyPbkdf2Password(password, credential.passwordHash);
      const configuredAdminPasswordMatches = normalizedRole.actorRole === 'ADMIN'
        && email === adminEmail
        && Boolean(configuredHash)
        && verifyPbkdf2Password(password, configuredHash!);
      if (!passwordMatches && !configuredAdminPasswordMatches) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      return loginSuccess(res, safeUser({
        id: user.id,
        email: user.email ?? email,
        fullName: user.displayName,
        role: normalizedRole.userRole,
        organizationId: user.organizationId,
        isActive: user.isActive,
        mustChangePassword: credential.mustChangePassword,
      }));
    }

    if (action === 'create-user') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const role = body.role === 'STUDENT' || body.role === 'TEACHER' ? body.role : '';
      if (!fullName || !role) return res.status(400).json({success: false, error: 'Kullanıcı adı ve rolü zorunludur.'});

      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      const actor = await findAuthUserById(actorId);
      const normalizedActorRole = actor ? normalizeSupabaseRole(actor.role) : undefined;
      if (!actor || actor.isActive !== true || !normalizedActorRole
        || (normalizedActorRole.actorRole !== 'ADMIN' && normalizedActorRole.actorRole !== 'TEACHER')) {
        return res.status(403).json({success: false, error: 'User creation is restricted to administrators.'});
      }
      // A teacher may only ever provision their own PRIVATE_TUTOR student account, never another teacher/admin account.
      if (normalizedActorRole.actorRole === 'TEACHER' && role !== 'STUDENT') {
        return res.status(403).json({success: false, error: 'Öğretmen yalnızca kendi özel öğrencisi için hesap oluşturabilir.'});
      }
      if (!actor.organizationId?.trim()) {
        return res.status(403).json({success: false, error: 'Organization access denied.'});
      }
      const actorOrganizationId = canonicalOrganizationId(actor.organizationId);
      const requestedOrganizations = [body.organizationId, body.institutionId, body.kurumId]
        .filter((value) => value != null && String(value).trim() !== '')
        .map(canonicalOrganizationId);
      if (new Set(requestedOrganizations).size > 1
        || (requestedOrganizations.length > 0 && requestedOrganizations[0] !== actorOrganizationId)) {
        return res.status(403).json({success: false, error: 'Organization access denied.'});
      }
      if (role === 'TEACHER' && actorOrganizationId !== TEACHER_ORGANIZATION_ID) {
        return res.status(400).json({success: false, error: 'Öğretmen yalnızca kurum-1 organizasyonunda oluşturulabilir.'});
      }
      const requestedUserId = typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : `user-${Date.now()}`;
      const canonicalEmail = `${createEmailBase(fullName) || 'kullanici'}@tarhankoleji.k12.tr`;
      const teacherCreationKey = `${TEACHER_ORGANIZATION_ID}:${canonicalEmail}`;
      if (role === 'TEACHER' && teacherCreationLocks.has(teacherCreationKey)) {
        return res.status(409).json({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
      }
      if (role === 'TEACHER') teacherCreationLocks.add(teacherCreationKey);

      try {
        const existingByEmail = role === 'TEACHER' ? await findAuthUserByEmail(canonicalEmail) : null;
        if (existingByEmail) {
          if (existingByEmail.role === 'TEACHER'
            && existingByEmail.organizationId === actorOrganizationId
            && existingByEmail.isActive) {
            const existingCredential = await findAuthCredentialByUserId(existingByEmail.id);
            return res.status(200).json({
              success: true,
              user: safeUser({
                id: existingByEmail.id,
                email: existingByEmail.email,
                fullName: existingByEmail.displayName,
                role: existingByEmail.role,
                organizationId: existingByEmail.organizationId,
                isActive: existingByEmail.isActive,
                mustChangePassword: existingCredential?.mustChangePassword ?? false,
              }),
              created: false,
              recovery: true,
            });
          }
          return res.status(409).json({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
        }

        const existingById = await findAuthUserById(requestedUserId);
        if (existingById) {
          return res.status(409).json({success: false, error: 'Bu kullanıcı kimliği zaten kullanılıyor.'});
        }

        let email = canonicalEmail;
        if (role === 'STUDENT') {
          const tenantUsers = await listAuthUsersByOrganization(actorOrganizationId);
          const knownUsers = tenantUsers.map((user) => ({email: user.email ?? ''}));
          email = uniqueEmail(fullName, knownUsers);
          while (await findAuthUserByEmail(email)) {
            knownUsers.push({email});
            email = uniqueEmail(fullName, knownUsers);
          }
        }

        const createdUser = await createAuthUserWithCredential({
          id: requestedUserId,
          organizationId: actorOrganizationId,
          email,
          displayName: fullName,
          role,
        }, hashPbkdf2Password('12345'), true);
        return res.status(200).json({
          success: true,
          user: safeUser({
            id: createdUser.id,
            email: createdUser.email,
            fullName: createdUser.displayName,
            role: createdUser.role,
            phone: body.phone,
            organizationId: createdUser.organizationId,
            createdAt: new Date().toISOString(),
            isActive: createdUser.isActive,
            mustChangePassword: true,
          }),
          created: true,
        });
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

    const user = await findAuthUserById(passwordActorId);
    if (!user) {
      return res.status(404).json({success: false, error: 'Kullanıcı bulunamadı.'});
    }
    if (typeof body.email === 'string' && normalizeEmail(body.email) !== normalizeEmail(user.email ?? '')) {
      return res.status(403).json({success: false, error: 'Account access denied.'});
    }
    const credential = await findAuthCredentialByUserId(passwordActorId);
    if (!credential || credential.userId !== user.id) {
      return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
    }

    const currentPassword = typeof body.currentPassword === 'string' && body.currentPassword
      ? body.currentPassword
      : (typeof body.password === 'string' && body.password
        ? body.password
        : '');

    if (
      user.isActive !== true
      || (!credential.mustChangePassword
        && (!currentPassword || !verifyPbkdf2Password(currentPassword, credential.passwordHash)))
    ) {
      return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
    }

    const newPasswordHash = hashPbkdf2Password(newPassword);
    const updatedCredential = credential.mustChangePassword
      ? await updateForcedChangeAuthCredentialByUserId(user.id, newPasswordHash)
      : await updateAuthCredentialByUserId(user.id, {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      });
    if (
      !updatedCredential
      || updatedCredential.userId !== user.id
      || updatedCredential.mustChangePassword
    ) {
      if (credential.mustChangePassword && !updatedCredential) {
        return res.status(409).json({success: false, error: 'Password change is no longer available.'});
      }
      throw new SupabaseAuthRepositoryError();
    }
    const normalizedRole = normalizeSupabaseRole(user.role);
    return res.status(200).json({success: true, user: safeUser({
      id: user.id,
      email: user.email,
      fullName: user.displayName,
      role: normalizedRole?.userRole ?? user.role,
      organizationId: user.organizationId,
      isActive: user.isActive,
      mustChangePassword: updatedCredential.mustChangePassword,
    })});
  } catch (error) {
    if (action === 'login' || action === 'change-password' || error instanceof SupabaseAuthRepositoryError) {
      return res.status(503).json({success: false, error: 'Kimlik doğrulama servisi kullanılamıyor.'});
    }
    return res.status(503).json({
      success: false,
      error: error instanceof Error ? error.message : 'Kimlik doğrulama servisi kullanılamıyor.',
    });
  }
}
