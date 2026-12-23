import {lgsTeacherScope} from './lgsTeacherScope.js';
import type {StudentProfile, TeacherStudentRelation, User} from '../../src/types.js';
import {createUniqueUserEmail} from '../../src/utils/accountUtils.js';
import {issueInitialCredential} from './authCrypto.js';
import {
  createAuthUserWithCredential,
  findAuthUserByEmail,
  listAuthUsersByOrganization,
  SupabaseAuthRepositoryError,
  type SupabaseAuthUser,
} from './supabaseAuthRepository.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

const MAX_AUTOMATIC_EMAIL_ATTEMPTS = 5;

export type CreateSupabaseStudentInput = {
  fullName: string;
  email?: string;
  phone?: string;
  parentPhone?: string;
  classId?: string;
  studentNumber?: string;
  notes?: string;
  isIndependent: boolean;
};

export type CreatedSupabaseStudent = {
  initialPassword: string;
  user: User;
  studentProfile: StudentProfile;
  relation?: TeacherStudentRelation;
};

export class StudentCreationRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = 'StudentCreationRequestError';
  }
}

export type QuickMenuStudentDirectory = {
  studentProfiles: Array<{id: string; userId: string; classId: string; studentNumber?: string}>;
  classes: Array<{id: string; name: string}>;
};

function requiredValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new StudentCreationRequestError(`${label} is required.`, 400);
  return normalized;
}

function normalizeStudentNumber(value: string | undefined): string | null {
  const normalized = value?.trim() || null;
  if (normalized && normalized.length > 50) {
    throw new StudentCreationRequestError('Okul numarası en fazla 50 karakter olabilir.', 400);
  }
  return normalized;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === '23505');
}

export async function readQuickMenuStudentDirectory(
  organizationId: string,
  activeUserIds: ReadonlySet<string>,
): Promise<QuickMenuStudentDirectory> {
  const tenantId = requiredValue(organizationId, 'organizationId');
  const supabase = getSupabaseServerClient();
  const [studentResult, classResult] = await Promise.all([
    supabase.from('students')
      .select('id,organization_id,user_id,class_id,student_number,is_active')
      .eq('organization_id', tenantId)
      .eq('is_active', true)
      .order('id'),
    supabase.from('classes')
      .select('id,organization_id,name')
      .eq('organization_id', tenantId)
      .order('id'),
  ]);
  const {data: studentRows, error: studentsError} = studentResult;
  const {data: classRows, error: classesError} = classResult;
  if (studentsError || !Array.isArray(studentRows) || classesError || !Array.isArray(classRows)) {
    throw new SupabaseAuthRepositoryError();
  }
  const classes = classRows.flatMap((value) => {
    if (!isRecord(value) || value.organization_id !== tenantId
      || typeof value.id !== 'string' || typeof value.name !== 'string') return [];
    return [{id: value.id, name: value.name}];
  });
  const classNames = new Map(classes.map((studentClass) => [studentClass.id, studentClass.name]));
  const eligibleProfiles = studentRows.flatMap((value) => {
    if (!isRecord(value) || value.organization_id !== tenantId || value.is_active !== true
      || typeof value.id !== 'string' || typeof value.user_id !== 'string'
      || !activeUserIds.has(value.user_id) || typeof value.class_id !== 'string'
      || !classNames.has(value.class_id)
      || (value.student_number != null && typeof value.student_number !== 'string')) return [];
    return [{
      id: value.id,
      userId: value.user_id,
      classId: value.class_id,
      ...(typeof value.student_number === 'string' ? {studentNumber: value.student_number} : {}),
    }];
  });
  if (eligibleProfiles.length === 0) return {studentProfiles: [], classes: []};

  const {data: privateRelations, error: relationsError} = await supabase
    .from('teacher_student_relations')
    .select('organization_id,student_id,relation_type,is_active')
    .eq('organization_id', tenantId)
    .eq('relation_type', 'PRIVATE_TUTOR')
    .eq('is_active', true);
  if (relationsError || !Array.isArray(privateRelations)) {
    throw new SupabaseAuthRepositoryError();
  }
  const privateStudentIds = new Set<string>();
  for (const value of privateRelations) {
    if (!isRecord(value)) {
      throw new SupabaseAuthRepositoryError();
    }
    if (value.organization_id !== tenantId) continue;
    if (value.is_active !== true || value.relation_type !== 'PRIVATE_TUTOR'
      || typeof value.student_id !== 'string') throw new SupabaseAuthRepositoryError();
    privateStudentIds.add(value.student_id);
  }
  const studentProfiles = eligibleProfiles.filter((profile) => !privateStudentIds.has(profile.id));
  const includedClassIds = new Set(studentProfiles.map((profile) => profile.classId));
  return {
    studentProfiles,
    classes: classes.filter((studentClass) => includedClassIds.has(studentClass.id)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function verifyClass(organizationId: string, classId: string): Promise<string> {
  const normalizedClassId = requiredValue(classId, 'classId');
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .select('id,organization_id,is_active')
    .eq('id', normalizedClassId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) throw new SupabaseAuthRepositoryError();
  if (!isRecord(data)
    || data.id !== normalizedClassId
    || data.organization_id !== organizationId
    || data.is_active !== true) {
    throw new StudentCreationRequestError('Class was not found in the active organization.', 404);
  }
  return normalizedClassId;
}

async function verifyTeacher(actor: SupabaseActor): Promise<string> {
  const {data, error} = await lgsTeacherScope(getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,is_active'))
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new SupabaseAuthRepositoryError();
  if (!isRecord(data)
    || typeof data.id !== 'string'
    || data.organization_id !== actor.organizationId
    || data.user_id !== actor.id
    || data.is_active !== true) {
    throw new StudentCreationRequestError('Active teacher profile was not found in the organization.', 403);
  }
  return data.id;
}

async function deleteOwnedRow(
  table: string,
  filters: Array<[string, string]>,
): Promise<void> {
  let query = getSupabaseServerClient().from(table).delete();
  for (const [column, value] of filters) query = query.eq(column, value);
  const {error} = await query;
  if (error) throw new SupabaseAuthRepositoryError();
}

async function rollbackStudentCreation(
  organizationId: string,
  userId: string,
  studentId: string,
  teacherId?: string,
): Promise<void> {
  const failures: unknown[] = [];
  if (teacherId) {
    try {
      await deleteOwnedRow('teacher_student_relations', [
        ['id', `tsr-${studentId}`],
        ['organization_id', organizationId],
        ['teacher_id', teacherId],
        ['student_id', studentId],
      ]);
    } catch (error) {
      failures.push(error);
    }
  }
  try {
    await deleteOwnedRow('students', [
      ['id', studentId],
      ['organization_id', organizationId],
      ['user_id', userId],
    ]);
  } catch (error) {
    failures.push(error);
  }
  try {
    await deleteOwnedRow('auth_credentials', [['user_id', userId]]);
  } catch (error) {
    failures.push(error);
  }
  try {
    await deleteOwnedRow('users', [
      ['id', userId],
      ['organization_id', organizationId],
    ]);
  } catch (error) {
    failures.push(error);
  }
  if (failures.length > 0) throw new SupabaseAuthRepositoryError();
}

export async function createSupabaseStudent(
  sessionUserId: string,
  input: CreateSupabaseStudentInput,
): Promise<CreatedSupabaseStudent> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'ADMIN' && actor.role !== 'TEACHER') {
    throw new StudentCreationRequestError('Student creation is restricted to administrators and teachers.', 403);
  }

  const fullName = requiredValue(input.fullName, 'fullName');
  const automaticEmail = !input.email?.trim();
  const existingEmails = automaticEmail
    ? (await listAuthUsersByOrganization(actor.organizationId)).map((user) => user.email ?? '')
    : [];
  let email = automaticEmail
    ? createUniqueUserEmail(fullName, existingEmails)
    : requiredValue(input.email!, 'email').toLowerCase();
  const isIndependent = input.isIndependent === true;
  if (actor.role === 'TEACHER' && (!isIndependent || input.classId)) {
    throw new StudentCreationRequestError('Teachers may only create private students.', 403);
  }
  if (actor.role === 'ADMIN' && !isIndependent && !input.classId) {
    throw new StudentCreationRequestError('classId is required for an institutional student.', 400);
  }

  const [teacherId, classId] = await Promise.all([
    actor.role === 'TEACHER' ? verifyTeacher(actor) : Promise.resolve(undefined),
    input.classId && !isIndependent ? verifyClass(actor.organizationId, input.classId) : Promise.resolve(undefined),
  ]);

  const supabase = getSupabaseServerClient();
  const {initialPassword, passwordHash} = issueInitialCredential();
  let user: SupabaseAuthUser | undefined;
  const maxAttempts = automaticEmail ? MAX_AUTOMATIC_EMAIL_ATTEMPTS : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (await findAuthUserByEmail(email)) {
      if (!automaticEmail) {
        throw new StudentCreationRequestError('A user with this email already exists.', 409);
      }
      existingEmails.push(email);
      email = createUniqueUserEmail(fullName, existingEmails);
      continue;
    }

    const userId = `user-student-${crypto.randomUUID()}`;
    try {
      user = await createAuthUserWithCredential({
        id: userId,
        organizationId: actor.organizationId,
        email,
        displayName: fullName,
        role: 'STUDENT',
      }, passwordHash, true);
      break;
    } catch (error) {
      if (!automaticEmail || attempt === maxAttempts - 1) throw error;
      const conflictingUser = await findAuthUserByEmail(email);
      if (!conflictingUser || conflictingUser.id === userId) throw error;
      existingEmails.push(email);
      email = createUniqueUserEmail(fullName, existingEmails);
    }
  }
  if (!user) throw new SupabaseAuthRepositoryError();

  const studentId = `sp-${crypto.randomUUID()}`;
  const relationId = `tsr-${studentId}`;
  const studentNumber = normalizeStudentNumber(input.studentNumber);
  const {data: studentRow, error: studentError} = await supabase
    .from('students')
    .insert({
      id: studentId,
      organization_id: actor.organizationId,
      user_id: user.id,
      class_id: classId ?? null,
      student_number: studentNumber,
      phone: input.phone?.trim() || null,
      parent_phone: input.parentPhone?.trim() || null,
      notes: input.notes?.trim() || null,
      is_active: true,
    })
    .select('id,organization_id,user_id,class_id,student_number,parent_phone,notes,is_active')
    .single();
  if (studentError && studentNumber && isUniqueConstraintViolation(studentError)) {
    await rollbackStudentCreation(actor.organizationId, user.id, studentId);
    throw new StudentCreationRequestError('Bu okul numarası kurumunuzdaki aktif başka bir öğrenci tarafından kullanılıyor.', 409);
  }
  if (studentError || !isRecord(studentRow)
    || studentRow.id !== studentId
    || studentRow.organization_id !== actor.organizationId
    || studentRow.user_id !== user.id
    || studentRow.class_id !== (classId ?? null)
    || studentRow.student_number !== studentNumber
    || studentRow.parent_phone !== (input.parentPhone?.trim() || null)
    || studentRow.notes !== (input.notes?.trim() || null)
    || studentRow.is_active !== true
    || (studentRow.class_id !== null && typeof studentRow.class_id !== 'string')
    || (studentRow.student_number !== null && typeof studentRow.student_number !== 'string')) {
    await rollbackStudentCreation(actor.organizationId, user.id, studentId);
    throw new SupabaseAuthRepositoryError();
  }

  let relation: TeacherStudentRelation | undefined;
  if (teacherId) {
    const {data: relationRow, error: relationError} = await supabase
      .from('teacher_student_relations')
      .insert({
        id: relationId,
        organization_id: actor.organizationId,
        teacher_id: teacherId,
        student_id: studentId,
        relation_type: 'PRIVATE_TUTOR',
        is_active: true,
      })
      .select('id,organization_id,teacher_id,student_id,relation_type,is_active')
      .single();
    if (relationError || !isRecord(relationRow)
      || relationRow.id !== relationId
      || relationRow.organization_id !== actor.organizationId
      || relationRow.teacher_id !== teacherId
      || relationRow.student_id !== studentId
      || relationRow.relation_type !== 'PRIVATE_TUTOR'
      || relationRow.is_active !== true) {
      await rollbackStudentCreation(actor.organizationId, user.id, studentId, teacherId);
      throw new SupabaseAuthRepositoryError();
    }
    relation = {
      id: relationRow.id,
      organizationId: actor.organizationId,
      teacherId,
      studentId,
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    };
  }

  return {
    initialPassword,
    user: {
      id: user.id,
      email: user.email ?? email,
      fullName: user.displayName,
      role: 'STUDENT',
      phone: input.phone,
      organizationId: actor.organizationId,
      createdAt: new Date().toISOString(),
      isActive: true,
      mustChangePassword: true,
    },
    studentProfile: {
      id: studentId,
      userId: user.id,
      classId: studentRow.class_id ?? undefined,
      studentNumber: studentRow.student_number ?? undefined,
      parentPhone: studentRow.parent_phone ?? undefined,
      notes: studentRow.notes ?? undefined,
      organizationId: actor.organizationId,
    },
    relation,
  };
}

export type UpdateSupabaseStudentProfileInput = {
  classId?: string | null;
  studentNumber?: string;
  phone?: string | null;
  parentPhone?: string | null;
  notes?: string | null;
};

export async function updateSupabaseStudentProfile(
  sessionUserId: string,
  studentId: string,
  updates: UpdateSupabaseStudentProfileInput,
): Promise<{studentProfile: StudentProfile; phone: string | null}> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const normalizedStudentId = requiredValue(studentId, 'studentId');

  const {data: existing, error: lookupError} = await getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,class_id,student_number,phone,parent_phone,notes,is_active')
    .eq('id', normalizedStudentId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (lookupError) throw new SupabaseAuthRepositoryError();
  if (!isRecord(existing)
    || existing.id !== normalizedStudentId
    || existing.organization_id !== actor.organizationId
    || existing.is_active !== true) {
    throw new StudentCreationRequestError('Student was not found in the active organization.', 404);
  }

  const patch: Record<string, unknown> = {};
  if (updates.classId !== undefined) {
    patch.class_id = updates.classId === null
      ? null
      : await verifyClass(actor.organizationId, updates.classId);
  }
  if (updates.studentNumber !== undefined) {
    patch.student_number = normalizeStudentNumber(updates.studentNumber);
  }
  if (updates.phone !== undefined) patch.phone = updates.phone?.trim() || null;
  if (updates.parentPhone !== undefined) patch.parent_phone = updates.parentPhone?.trim() || null;
  if (updates.notes !== undefined) patch.notes = updates.notes?.trim() || null;
  if (Object.keys(patch).length === 0) {
    throw new StudentCreationRequestError('No updatable field was provided.', 400);
  }

  const {data, error} = await getSupabaseServerClient()
    .from('students')
    .update(patch)
    .eq('id', normalizedStudentId)
    .eq('organization_id', actor.organizationId)
    .select('id,organization_id,user_id,class_id,student_number,phone,parent_phone,notes,is_active')
    .single();
  if (error && updates.studentNumber !== undefined && isUniqueConstraintViolation(error)) {
    throw new StudentCreationRequestError('Bu okul numarası kurumunuzdaki aktif başka bir öğrenci tarafından kullanılıyor.', 409);
  }
  if (error || !isRecord(data)
    || data.id !== normalizedStudentId
    || data.organization_id !== actor.organizationId
    || data.user_id !== existing.user_id) {
    throw new SupabaseAuthRepositoryError();
  }

  return {
    studentProfile: {
      id: data.id,
      userId: data.user_id,
      classId: data.class_id ?? undefined,
      studentNumber: data.student_number ?? undefined,
      parentPhone: data.parent_phone ?? undefined,
      notes: data.notes ?? undefined,
      organizationId: actor.organizationId,
    },
    phone: data.phone ?? null,
  };
}
