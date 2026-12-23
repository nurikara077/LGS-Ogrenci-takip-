import {isTeacherPortalPreviewEnabled} from './_lib/teacherPortalPreview.js';
import {clearSession, issueSession, selectSessionEducationLevel, sessionEducationLevel} from './_lib/session.js';
import {verifiedPortalSessionUserId,issuePortalSession,revokePortalSession,changePortalSessionPassword} from './_lib/portalSession.js';
import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {issueInitialCredential, hashPbkdf2Password, verifyPbkdf2Password} from './_lib/authCrypto.js';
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
import {requireSupabaseActor, SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';
import {isEducationLevelSelectionEnabled, listEducationLevelAccess} from './_lib/educationLevelAccess.js';
import {isEducationLevel, resolveEducationLevelSelection} from '../src/utils/educationLevel.js';
import {readActiveQuickMenuTeacherUserIds} from './_lib/supabaseTeachersRepository.js';
import {isExamResultsFeatureEnabled} from './_lib/examResultsFeatureFlag.js';
import {getSupabaseServerClient} from './_lib/supabase.js';

type VercelRequest = {method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader?: (name: string, value: string) => void;
};

type AuthBody = {
  action?: unknown;
  educationLevel?: unknown;
  levels?: unknown;
  expectedLevels?: unknown;
  search?: unknown;
  after?: unknown;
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

const TURKISH_CHARACTER_MAP: Record<string, string> = {
  ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o',
  ş: 's', Ş: 's', ü: 'u', Ü: 'u',
};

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

async function loginSuccess(res: VercelResponse, user: SafeUser, rememberMe = false, passwordHash: string) {
  const sid=await issuePortalSession(user.id,passwordHash,rememberMe);
  await issueSession(res, user, rememberMe, sid);
  return res.status(200).json({success: true, user, examResultsEnabled: isExamResultsFeatureEnabled(), ...(user.role === 'TEACHER' && isTeacherPortalPreviewEnabled() ? {teacherSchoolPortalPreview:true} : {}), ...(user.role === 'STUDENT' && isTeacherPortalPreviewEnabled() ? {studentSchoolPortalPreview:true} : {}), ...(user.role === 'INSTITUTE_ADMIN' && isTeacherPortalPreviewEnabled() ? {adminSchoolPortalPreview:true} : {})});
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
      const [tenantUsers, teacherUserIds] = await Promise.all([
        listAuthUsersByOrganization(organizationId),
        readActiveQuickMenuTeacherUserIds(organizationId),
      ]);
      const organizationUsers = tenantUsers.filter((user) => user.organizationId === organizationId
          && user.isActive === true
          && Boolean(user.email?.trim()));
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
    res.setHeader?.('Cache-Control', 'no-store');
    try {
      await revokePortalSession(req);
      await clearSession(req, res);
    } catch {
      await clearSession({}, res);
      return res.status(503).json({success:false,error:'Oturum sunucuda kapatılamadı.'});
    }
    return res.status(200).json({success: true});
  }
  if (body.action === 'education-access-list' || body.action === 'education-access-save') {
    res.setHeader?.('Cache-Control', 'no-store');
    if (!isEducationLevelSelectionEnabled()) {
      return res.status(404).json({success: false, error: 'Kademe yetki yönetimi bu ortamda kapalı.'});
    }
    const userId = await requireCompletedPasswordChange(req, res);
    if (!userId) return;
    try {
      const actor = await requireSupabaseActor(userId);
      if (actor.role !== 'ADMIN') {
        return res.status(403).json({success: false, error: 'Kademe yetkilerini kurum yöneticisi düzenleyebilir.'});
      }
      const scope = {p_org: actor.organizationId, p_actor: actor.id};
      const supabase = getSupabaseServerClient();
      if (body.action === 'education-access-list') {
        const search = typeof body.search === 'string' ? body.search.trim().slice(0, 120) : '';
        const after = typeof body.after === 'string' && body.after.length <= 256 ? body.after : null;
        const {data, error} = await supabase.rpc('education_list_access_accounts', {...scope, p_search: search, p_after: after});
        if (error?.code === '42501') {
          return res.status(403).json({success: false, error: 'Bu kurumun kademe yetkilerini yönetemezsiniz.'});
        }
        if (error || !data) throw new Error('Account access list failed.');
        return res.status(200).json({success: true, data});
      }

      const contentType = req.headers?.['content-type'];
      if (typeof contentType !== 'string' || contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        return res.status(415).json({success: false, error: 'İstek JSON biçiminde olmalıdır.'});
      }
      const {id, levels, expectedLevels} = body;
      if (typeof id !== 'string' || !id.trim() || id.length > 256
        || !Array.isArray(levels) || levels.length > 2 || !levels.every(isEducationLevel)
        || !Array.isArray(expectedLevels) || expectedLevels.length > 2 || !expectedLevels.every(isEducationLevel)) {
        return res.status(400).json({success: false, error: 'Hesap ve kademe bilgilerini kontrol edin.'});
      }
      if (id === actor.id && !levels.length) {
        return res.status(400).json({success: false, error: 'Kendi hesabınızda en az bir kademe yetkisi bırakın.'});
      }
      const {data, error} = await supabase.rpc('education_set_account_access', {
        ...scope, p_target: id, p_levels: levels, p_expected: expectedLevels,
      });
      if (error?.code === '40001') {
        return res.status(409).json({success: false, error: 'Bu hesabın yetkileri değişmiş. Güncel listeyi açıp tekrar deneyin.'});
      }
      if (error?.code === 'P0002') {
        return res.status(404).json({success: false, error: 'Kurumunuzda bu hesap bulunamadı.'});
      }
      if (error?.code === '42501') {
        return res.status(403).json({success: false, error: 'Bu kurumun kademe yetkilerini yönetemezsiniz.'});
      }
      if (error || !data) throw new Error('Account access update failed.');
      return res.status(200).json({success: true, data});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      return res.status(503).json({success: false, error: 'Kademe yetkileri şu anda yönetilemiyor.'});
    }
  }
  if (body.action === 'education-level-status' || body.action === 'education-level-select') {
    res.setHeader?.('Cache-Control', 'no-store');
    if (!isEducationLevelSelectionEnabled()) {
      return res.status(404).json({success: false, error: 'Kademe seçimi bu ortamda kapalı.'});
    }
    const userId = await requireCompletedPasswordChange(req, res);
    if (!userId) return;
    try {
      const actor = await requireSupabaseActor(userId);
      const levels = await listEducationLevelAccess(actor);
      if (body.action === 'education-level-select') {
        if (!isEducationLevel(body.educationLevel)) {
          return res.status(400).json({success: false, error: 'Geçerli bir kademe seçin.'});
        }
        if (!levels.includes(body.educationLevel)) {
          return res.status(403).json({success: false, error: 'Bu kademeye erişim yetkiniz yok.'});
        }
        if (!selectSessionEducationLevel(req, res, body.educationLevel)) {
          return res.status(401).json({success: false, error: 'Oturum süresi dolmuş.'});
        }
        return res.status(200).json({success: true, data: {levels, activeLevel: body.educationLevel}});
      }
      const selection = resolveEducationLevelSelection(levels, sessionEducationLevel(req));
      return res.status(200).json({success: true, data: selection});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
      }
      return res.status(503).json({success: false, error: 'Kademe yetkileri doğrulanamadı.'});
    }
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
    try {
      const userId = await verifiedPortalSessionUserId(req);
      if (!userId) return res.status(401).json({success: false, error: 'Oturum süresi dolmuş.'});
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
      return res.status(200).json({success: true, examResultsEnabled: isExamResultsFeatureEnabled(), ...(normalizedRole.actorRole === 'TEACHER' && isTeacherPortalPreviewEnabled() ? {teacherSchoolPortalPreview:true} : {}), ...(normalizedRole.actorRole === 'STUDENT' && isTeacherPortalPreviewEnabled() ? {studentSchoolPortalPreview:true} : {}), ...(normalizedRole.actorRole === 'ADMIN' && isTeacherPortalPreviewEnabled() ? {adminSchoolPortalPreview:true} : {}), user: safeUser({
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

  try {
    if (action === 'create-student') {
      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      if (!await requireMiddleSchoolPortalAccess(req, res, actorId)) return;
      try {
        if (isTeacherPortalPreviewEnabled()) {
          return res.status(403).json({success:false,error:'Öğrenci oluşturma kademe önizlemesinde henüz desteklenmiyor.'});
        }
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
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({
          success: true,
          user: created.user,
          initialPassword: created.initialPassword,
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
        && configuredHash !== undefined
        && configuredHash.length > 0
        && verifyPbkdf2Password(password, configuredHash);
      if (!passwordMatches && !configuredAdminPasswordMatches) {
        return res.status(401).json({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
      }
      return await loginSuccess(res, safeUser({
        id: user.id,
        email: user.email ?? email,
        fullName: user.displayName,
        role: normalizedRole.userRole,
        organizationId: user.organizationId,
        isActive: user.isActive,
        mustChangePassword: credential.mustChangePassword,
      }), body.rememberMe === true, credential.passwordHash);
    }

    if (action === 'create-user') {
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const role = body.role === 'STUDENT' || body.role === 'TEACHER' ? body.role : '';
      if (!fullName || !role) return res.status(400).json({success: false, error: 'Kullanıcı adı ve rolü zorunludur.'});

      const actorId = await requireCompletedPasswordChange(req, res);
      if (!actorId) return;
      if (!await requireMiddleSchoolPortalAccess(req, res, actorId)) return;
      const actor = await findAuthUserById(actorId);
      const normalizedActorRole = actor ? normalizeSupabaseRole(actor.role) : undefined;
      if (!actor || actor.isActive !== true || !normalizedActorRole
        || (normalizedActorRole.actorRole !== 'ADMIN' && normalizedActorRole.actorRole !== 'TEACHER')) {
        return res.status(403).json({success: false, error: 'User creation is restricted to administrators.'});
      }
      if (isTeacherPortalPreviewEnabled()) {
        return res.status(403).json({success:false,error:'Hesap oluşturma kademe önizlemesinde henüz desteklenmiyor.'});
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

        const {initialPassword, passwordHash} = issueInitialCredential();
        const createdUser = await createAuthUserWithCredential({
          id: requestedUserId,
          organizationId: actorOrganizationId,
          email,
          displayName: fullName,
          role,
        }, passwordHash, true);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({
          initialPassword,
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
    const passwordActorId = await verifiedPortalSessionUserId(req);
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
      || !currentPassword
      || !verifyPbkdf2Password(currentPassword, credential.passwordHash)
    ) {
      return res.status(401).json({success: false, error: 'Mevcut şifre geçersiz.'});
    }
    if (newPassword === '12345'
      || verifyPbkdf2Password(newPassword, credential.passwordHash)) {
      return res.status(400).json({
        success: false,
        error: 'Yeni şifre başlangıç şifresi veya mevcut şifre ile aynı olamaz.',
      });
    }

    const newPasswordHash = hashPbkdf2Password(newPassword);
    const updatedCredential = isTeacherPortalPreviewEnabled()
      ? (await changePortalSessionPassword(req,credential.passwordHash,newPasswordHash)?{userId:user.id,mustChangePassword:false}:null)
      : credential.mustChangePassword
      ? await updateForcedChangeAuthCredentialByUserId(user.id, newPasswordHash, credential.passwordHash)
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


