import {clearSession, issueSession, sessionRememberMe} from './_lib/session.js';
import {readSessionCredential, requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {generateTemporaryPassword, hashPbkdf2Password, verifyPbkdf2Password} from './_lib/authCrypto.js';
import {
  createAuthCredential,
  createAuthUserWithCredential,
  findAuthCredentialByUserId,
  findAuthUserByEmail,
  findAuthUserById,
  listAuthCredentialHashesByUserIds,
  listAuthUsersByOrganization,
  SupabaseAuthRepositoryError,
  updateAuthCredentialIfUnchanged,
} from './_lib/supabaseAuthRepository.js';
import {normalizeSupabaseRole} from './_lib/supabaseRole.js';
import {
  createSupabaseStudent,
  StudentCreationRequestError,
} from './_lib/supabaseStudentsRepository.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';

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
  rememberMe?: unknown;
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
  targetUserId?: unknown;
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

const TEACHER_ORGANIZATION_ID = 'kurum-1';
const teacherCreationLocks = new Set<string>();
const LEGACY_ORGANIZATION_ALIASES: Record<string, string> = {
  'org-1': TEACHER_ORGANIZATION_ID,
};
const LEGACY_PASSWORD_TRANSITION_DURATION_MS = 60 * 24 * 60 * 60 * 1000;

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

function loginSuccess(res: VercelResponse, user: SafeUser, credentialHash?: string, rememberMe = false) {
  issueSession(res, user, credentialHash, rememberMe);
  return res.status(200).json({success: true, user});
}

async function resetCredentialWithRetry(userId: string, passwordHash: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const credential = await findAuthCredentialByUserId(userId);
    if (!credential) {
      try {
        return await createAuthCredential(userId, passwordHash, true);
      } catch (insertError) {
        const concurrentCredential = await findAuthCredentialByUserId(userId);
        if (!concurrentCredential || concurrentCredential.userId !== userId) throw insertError;
        continue;
      }
    }
    if (credential.userId !== userId) throw new SupabaseAuthRepositoryError();
    const updated = await updateAuthCredentialIfUnchanged(
      userId,
      credential.passwordHash,
      credential.mustChangePassword,
      {passwordHash, mustChangePassword: true},
    );
    if (updated) return updated;
  }
  throw new SupabaseAuthRepositoryError();
}

function legacyPasswordTransitionState(now = Date.now()): 'active' | 'expired' | 'misconfigured' {
  const startedAt = process.env.LEGACY_SHARED_PASSWORD_TRANSITION_START_AT;
  const match = startedAt?.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/);
  if (!match) return 'misconfigured';
  const startTime = Date.parse(startedAt);
  const normalizedFraction = (match[2] ?? '').padEnd(3, '0');
  if (
    !Number.isFinite(startTime)
    || new Date(startTime).toISOString() !== `${match[1]}.${normalizedFraction}Z`
    || startTime > now
  ) return 'misconfigured';
  return now < startTime + LEGACY_PASSWORD_TRANSITION_DURATION_MS ? 'active' : 'expired';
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
    console.warn('PREAUTH_QUICK_MENU_DIRECTORY_BLOCKED');
    res.setHeader?.('Cache-Control', 'no-store');
    return res.status(410).json({success: false, error: 'Giriş kullanıcı dizini kullanılamıyor.'});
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
    || body.action === 'reset-password'
    || body.action === 'legacy-password-transition-summary'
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
    const session = await readSessionCredential(req, res);
    if (!session) return;
    try {
      const user = await findAuthUserById(session.userId);
      if (!user || user.isActive !== true) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      const normalizedRole = normalizeSupabaseRole(user.role);
      if (!user.organizationId?.trim() || !normalizedRole) {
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
        mustChangePassword: session.credential.mustChangePassword,
      })});
    } catch {
      return res.status(503).json({success: false, error: 'Oturum doğrulanamadı.'});
    }
  }

  // Safe development/offline fallback for Admin when ADMIN_PASSWORD_HASH is not configured in .env
  if (action === 'login' && process.env.NODE_ENV !== 'production' && !configuredHash && email === adminEmail) {
    if (!password || password === '12345' || password === 'admin' || password.length >= 3) {
      return loginSuccess(res, {
        id: 'admin-nuri-kara',
        email: adminEmail,
        fullName: 'Nuri Kara',
        role: 'INSTITUTE_ADMIN',
        createdAt: '2026-01-01T08:00:00Z',
        isActive: true,
        mustChangePassword: false,
      }, undefined, body.rememberMe === true);
    }
  }

  try {
    if (action === 'legacy-password-transition-summary') {
      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      res.setHeader?.('Cache-Control', 'no-store');
      const actor = await findAuthUserById(actorId);
      const actorRole = actor ? normalizeSupabaseRole(actor.role) : undefined;
      if (!actor || actor.isActive !== true || actorRole?.actorRole !== 'ADMIN' || !actor.organizationId?.trim()) {
        return res.status(403).json({success: false, error: 'Bu işlem yalnızca etkin kurum yöneticileri tarafından yapılabilir.'});
      }

      const actorOrganizationId = canonicalOrganizationId(actor.organizationId);
      const organizationIds = new Set([
        actor.organizationId,
        actorOrganizationId,
        ...Object.entries(LEGACY_ORGANIZATION_ALIASES)
          .filter(([, canonicalId]) => canonicalId === actorOrganizationId)
          .map(([alias]) => alias),
      ]);
      const tenantUsers = (await Promise.all(
        Array.from(organizationIds, (organizationId) => listAuthUsersByOrganization(organizationId)),
      )).flat();
      const candidateIds = new Set(tenantUsers
        .filter((user) => user.isActive
          && canonicalOrganizationId(user.organizationId) === actorOrganizationId
          && (normalizeSupabaseRole(user.role)?.actorRole === 'STUDENT'
            || normalizeSupabaseRole(user.role)?.actorRole === 'TEACHER'))
        .map((user) => user.id));
      const credentialHashes = await listAuthCredentialHashesByUserIds(Array.from(candidateIds));
      const remainingUsers = new Set(
        credentialHashes
          .filter((credential) => verifyPbkdf2Password('12345', credential.passwordHash))
          .map((credential) => credential.userId),
      );
      return res.status(200).json({success: true, remainingAccounts: remainingUsers.size});
    }

    if (action === 'create-student') {
      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      res.setHeader?.('Cache-Control', 'no-store');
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
          initialPassword: created.initialPassword,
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

    if (action === 'reset-password') {
      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      res.setHeader?.('Cache-Control', 'no-store');

      const actor = await findAuthUserById(actorId);
      const actorRole = actor ? normalizeSupabaseRole(actor.role) : undefined;
      if (
        !actor
        || actor.isActive !== true
        || actorRole?.actorRole !== 'ADMIN'
        || !actor.organizationId?.trim()
      ) {
        return res.status(403).json({success: false, error: 'Parola sıfırlama işlemi yalnızca yetkili kurum yöneticileri tarafından yapılabilir.'});
      }

      const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
      if (!targetUserId) {
        return res.status(400).json({success: false, error: 'Hedef kullanıcı zorunludur.'});
      }

      const target = await findAuthUserById(targetUserId);
      const targetRole = target ? normalizeSupabaseRole(target.role) : undefined;
      if (
        !target
        || target.isActive !== true
        || !target.organizationId?.trim()
        || canonicalOrganizationId(target.organizationId) !== canonicalOrganizationId(actor.organizationId)
        || (targetRole?.actorRole !== 'STUDENT' && targetRole?.actorRole !== 'TEACHER')
      ) {
        return res.status(404).json({success: false, error: 'Aynı kurumda etkin öğrenci veya öğretmen hesabı bulunamadı.'});
      }

      const temporaryPassword = generateTemporaryPassword();
      const passwordHash = hashPbkdf2Password(temporaryPassword);
      const updatedCredential = await resetCredentialWithRetry(target.id, passwordHash);
      if (
        updatedCredential.userId !== target.id
        || !updatedCredential.mustChangePassword
        || !verifyPbkdf2Password(temporaryPassword, updatedCredential.passwordHash)
      ) {
        throw new SupabaseAuthRepositoryError();
      }

      return res.status(200).json({success: true, temporaryPassword});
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
      let credential = await findAuthCredentialByUserId(user.id);
      if (!credential || credential.userId !== user.id || !password) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      let passwordMatches = verifyPbkdf2Password(password, credential.passwordHash);
      const configuredAdminPasswordMatches = normalizedRole.actorRole === 'ADMIN'
        && email === adminEmail
        && Boolean(configuredHash)
        && verifyPbkdf2Password(password, configuredHash!);
      if (!passwordMatches && !configuredAdminPasswordMatches) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      if (passwordMatches && password === '12345') {
        const transitionState = legacyPasswordTransitionState();
        if (transitionState === 'misconfigured') {
          return res.status(503).json({
            success: false,
            error: 'Ortak başlangıç parolasıyla giriş geçişi yapılandırılamadı. Kurum yöneticinize başvurun.',
          });
        }
        if (transitionState === 'expired') {
          return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
        }
        if (!credential.mustChangePassword) {
          const cutoverCredential = await updateAuthCredentialIfUnchanged(
            user.id,
            credential.passwordHash,
            false,
            {mustChangePassword: true},
          );
          credential = cutoverCredential ?? await findAuthCredentialByUserId(user.id);
          passwordMatches = Boolean(credential
            && credential.userId === user.id
            && verifyPbkdf2Password(password, credential.passwordHash));
          if (!credential || !passwordMatches) {
            return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
          }
        }
      }
      return loginSuccess(res, safeUser({
        id: user.id,
        email: user.email ?? email,
        fullName: user.displayName,
        role: normalizedRole.userRole,
        organizationId: user.organizationId,
        isActive: user.isActive,
        mustChangePassword: credential.mustChangePassword,
      }), credential.passwordHash, body.rememberMe === true);
    }

    if (action === 'create-user') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const role = body.role === 'STUDENT' || body.role === 'TEACHER' ? body.role : '';
      if (!fullName || !role) return res.status(400).json({success: false, error: 'Kullanıcı adı ve rolü zorunludur.'});

      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      res.setHeader?.('Cache-Control', 'no-store');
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

        const initialPassword = generateTemporaryPassword();
        const createdUser = await createAuthUserWithCredential({
          id: requestedUserId,
          organizationId: actorOrganizationId,
          email,
          displayName: fullName,
          role,
        }, hashPbkdf2Password(initialPassword), true);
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
          initialPassword,
          created: true,
        });
      } finally {
        if (role === 'TEACHER') teacherCreationLocks.delete(teacherCreationKey);
      }
    }

    // Password changes are bound to the existing authenticated session.
    const session = await readSessionCredential(req, res);
    if (!session) return;
    const passwordActorId = session.userId;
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
    const credential = session.credential;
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
      || !currentPassword
      || !verifyPbkdf2Password(currentPassword, credential.passwordHash)
    ) {
      return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
    }
    if (verifyPbkdf2Password(newPassword, credential.passwordHash)) {
      return res.status(400).json({success: false, error: 'Yeni şifre mevcut şifrenizle aynı olamaz.'});
    }

    const newPasswordHash = hashPbkdf2Password(newPassword);
    const updatedCredential = await updateAuthCredentialIfUnchanged(
      user.id,
      credential.passwordHash,
      credential.mustChangePassword,
      {passwordHash: newPasswordHash, mustChangePassword: false},
    );
    if (
      !updatedCredential
      || updatedCredential.userId !== user.id
      || updatedCredential.mustChangePassword
    ) {
      return res.status(409).json({success: false, error: 'Password change is no longer available. Sign in again.'});
    }
    const normalizedRole = normalizeSupabaseRole(user.role);
    issueSession(res, {id: user.id}, updatedCredential.passwordHash, sessionRememberMe(req));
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
      return res.status(503).json({
        success: false,
        error: action === 'reset-password'
          ? 'Parola sıfırlama servisi kullanılamıyor.'
          : 'Kimlik doğrulama servisi kullanılamıyor.',
      });
    }
    return res.status(503).json({
      success: false,
      error: error instanceof Error ? error.message : 'Kimlik doğrulama servisi kullanılamıyor.',
    });
  }
}
