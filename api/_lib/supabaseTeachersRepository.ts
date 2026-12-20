import {lgsTeacherScope} from './lgsTeacherScope.js';
import type {DataManagementPreview, TeacherProfile, User} from '../../src/types.js';
import {requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseTeacherSummary} from './teacherDirectoryTypes.js';

const PAGE_SIZE = 500;

export async function readShadowTeachers(): Promise<SupabaseTeacherSummary[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,branch_subject_id,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) throw new Error('Teachers read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    branchSubjectId: row.branch_subject_id ?? '',
  }));
}

export async function readActiveQuickMenuTeacherUserIds(organizationId: string): Promise<Set<string>> {
  const tenantId = requiredValue(organizationId, 'organizationId');
  const readActiveTeachers = () => getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,is_active')
    .eq('organization_id', tenantId)
    .eq('is_active', true)
    .order('id');
  let {data, error} = await readActiveTeachers();
  if (error?.code === 'PGRST303') {
    ({data, error} = await readActiveTeachers());
  }
  if (error) throw new Error('Quick Menu teachers read failed.');
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid Quick Menu teacher list.');
  const userIds = new Set<string>();
  for (const value of data) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Supabase returned an invalid Quick Menu teacher.');
    }
    const row = value as Record<string, unknown>;
    if (row.organization_id !== tenantId) continue;
    if (row.is_active === false) continue;
    if (row.is_active !== true || typeof row.id !== 'string' || typeof row.user_id !== 'string') {
      throw new Error('Supabase returned an invalid Quick Menu teacher.');
    }
    userIds.add(row.user_id);
  }
  return userIds;
}

type TeacherRow = {
  id: string;
  organization_id: string;
  user_id: string;
  branch_subject_id: string | null;
  is_active: boolean;
};

type TeacherUserRow = {
  id: string;
  organization_id: string;
  role: string;
  email: string;
  display_name: string;
  is_active: boolean;
};

export type CreateSupabaseTeacherInput = {
  email: string;
  fullName: string;
  passwordHash: string;
  branchSubjectId?: string;
};

export type UpdateSupabaseTeacherInput = {
  branchSubjectId: string | null;
};

function requiredValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function databaseError(operation: string): never {
  throw new Error(`Teacher ${operation} failed.`);
}

async function teacherProfileForAdmin(
  actor: SupabaseActor,
  teacherId: string,
): Promise<{id: string; user_id: string; is_active: boolean}> {
  const {data, error} = await getSupabaseServerClient()
    .from('teachers')
    .select('id,user_id,organization_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (error) throw new Error('Teacher lookup failed.');
  if (!data || data.id !== teacherId || data.organization_id !== actor.organizationId
    || typeof data.user_id !== 'string' || typeof data.is_active !== 'boolean') {
    throw new Error("Teacher was not found in the ADMIN's organization.");
  }
  return {id: data.id, user_id: data.user_id, is_active: data.is_active};
}

function isTeacherRow(value: unknown): value is TeacherRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string'
    && typeof row.organization_id === 'string'
    && typeof row.user_id === 'string'
    && (typeof row.branch_subject_id === 'string' || row.branch_subject_id === null)
    && typeof row.is_active === 'boolean';
}

function isTeacherUserRow(value: unknown): value is TeacherUserRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string'
    && typeof row.organization_id === 'string'
    && typeof row.role === 'string'
    && typeof row.email === 'string'
    && typeof row.display_name === 'string'
    && typeof row.is_active === 'boolean';
}

async function readTeacherRows(organizationId: string, teacherId?: string, lgs = false): Promise<TeacherRow[]> {
  const rows: TeacherRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('teachers')
      .select('id,organization_id,user_id,branch_subject_id,is_active')
      .eq('organization_id', organizationId)
      .order('id');
    if (lgs) query = lgsTeacherScope(query);
    if (teacherId !== undefined) query = query.eq('id', teacherId);
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Teachers read failed.');
    if (!Array.isArray(data) || !data.every(isTeacherRow)) {
      throw new Error('Supabase returned an invalid teacher list.');
    }
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function readTeacherUsers(organizationId: string): Promise<TeacherUserRow[]> {
  const rows: TeacherUserRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await getSupabaseServerClient()
      .from('users')
      .select('id,organization_id,role,email,display_name,is_active')
      .eq('organization_id', organizationId)
      .eq('role', 'TEACHER')
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Teacher users read failed.');
    if (!Array.isArray(data) || !data.every(isTeacherUserRow)) {
      throw new Error('Supabase returned an invalid teacher user list.');
    }
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

export type SupabaseTeacherDirectory = {
  users: User[];
  teacherProfiles: TeacherProfile[];
};

export async function readTeacherDirectory(
  actor: Pick<SupabaseActor, 'organizationId'> & Partial<Pick<SupabaseActor, 'role'>>,
  teacherId?: string,
): Promise<SupabaseTeacherDirectory> {
  const [teacherRows, userRows] = await Promise.all([
    readTeacherRows(actor.organizationId, teacherId, actor.role === 'TEACHER' || actor.role === 'ADMIN'),
    readTeacherUsers(actor.organizationId),
  ]);
  // users and teacherProfiles describe one active directory: a user appears only
  // when it is an active TEACHER account of the tenant that has an active teacher
  // profile, and a profile appears only when its account is in that same set.
  const activeTeacherUsers = userRows.filter((user) =>
    user.role === 'TEACHER'
    && user.is_active
    && user.organization_id === actor.organizationId);
  const usersById = new Map(activeTeacherUsers.map((user) => [user.id, user]));
  const teacherProfiles = teacherRows
    .filter((teacher) => teacher.is_active
      && teacher.organization_id === actor.organizationId
      && usersById.has(teacher.user_id)
    )
    .map((teacher) => ({
      id: teacher.id,
      userId: teacher.user_id,
      branchSubjectId: teacher.branch_subject_id ?? '',
      isIndependent: false,
      organizationId: teacher.organization_id,
    }));
  const directoryUserIds = new Set(teacherProfiles.map((profile) => profile.userId));

  return {
    users: activeTeacherUsers
      .filter((user) => directoryUserIds.has(user.id))
      .map((user) => ({
        id: user.id,
        email: user.email,
        fullName: user.display_name,
        role: 'TEACHER',
        organizationId: user.organization_id,
        createdAt: '',
        isActive: true,
      })),
    teacherProfiles,
  };
}

export async function readTeacherProfiles(
  actor: Pick<SupabaseActor, 'organizationId'>,
  teacherId?: string,
): Promise<TeacherProfile[]> {
  return (await readTeacherDirectory(actor, teacherId)).teacherProfiles;
}

export async function createTeacher(
  sessionUserId: string,
  input: CreateSupabaseTeacherInput,
): Promise<TeacherProfile> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const email = requiredValue(input.email, 'email');
  const fullName = requiredValue(input.fullName, 'fullName');
  const passwordHash = requiredValue(input.passwordHash, 'passwordHash');
  const branchSubjectId = input.branchSubjectId?.trim() || null;
  const supabase = getSupabaseServerClient();

  const existing = await supabase
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (existing.error) throw new Error('Teacher email lookup failed.');
  if (existing.data) throw new Error('A user with this email already exists.');

  if (branchSubjectId) {
    const subject = await supabase
      .from('subjects')
      .select('id,organization_id,is_active')
      .eq('id', branchSubjectId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (subject.error) throw new Error('Subject lookup failed.');
    if (!subject.data || subject.data.is_active !== true) {
      throw new Error('Subject was not found in the ADMIN organization.');
    }
  }

  const userId = crypto.randomUUID();
  const userResult = await supabase
    .from('users')
    .insert({
      id: userId,
      organization_id: actor.organizationId,
      email,
      display_name: fullName,
      role: 'TEACHER',
      is_active: true,
    })
    .select('id,organization_id,role,is_active')
    .single();
  if (userResult.error || !userResult.data) databaseError('user creation');

  const credentialResult = await supabase
    .from('auth_credentials')
    .insert({
      user_id: userId,
      password_hash: passwordHash,
      must_change_password: true,
    });
  if (credentialResult.error) {
    const rollback = await supabase
      .from('users')
      .delete()
      .eq('id', userId)
      .eq('organization_id', actor.organizationId);
    if (rollback.error) throw new Error('Teacher creation rollback failed.');
    databaseError('credential creation');
  }

  const teacherResult = await supabase
    .from('teachers')
    .insert({
      id: crypto.randomUUID(),
      organization_id: actor.organizationId,
      user_id: userId,
      branch_subject_id: branchSubjectId,
      is_active: true,
    })
    .select('id,organization_id,user_id,branch_subject_id')
    .single();
  if (teacherResult.error || !teacherResult.data) {
    const credentialRollback = await supabase
      .from('auth_credentials')
      .delete()
      .eq('user_id', userId);
    const userRollback = await supabase
      .from('users')
      .delete()
      .eq('id', userId)
      .eq('organization_id', actor.organizationId);
    if (credentialRollback.error || userRollback.error) {
      throw new Error('Teacher creation rollback failed.');
    }
    databaseError('profile creation');
  }

  return {
    id: teacherResult.data.id,
    userId: teacherResult.data.user_id,
    branchSubjectId: teacherResult.data.branch_subject_id ?? '',
    isIndependent: false,
    organizationId: teacherResult.data.organization_id,
  };
}

export async function updateTeacher(
  sessionUserId: string,
  teacherId: string,
  input: UpdateSupabaseTeacherInput,
): Promise<TeacherProfile> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const normalizedTeacherId = requiredValue(teacherId, 'teacherId');
  const profile = await teacherProfileForAdmin(actor, normalizedTeacherId);
  if (!profile.is_active) throw new Error('Only active teachers can be updated.');

  const branchSubjectId = input.branchSubjectId?.trim() || null;
  const supabase = getSupabaseServerClient();
  if (branchSubjectId) {
    const {data: subject, error: subjectError} = await supabase
      .from('subjects')
      .select('id,organization_id,is_active')
      .eq('id', branchSubjectId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (subjectError) throw new Error('Subject lookup failed.');
    if (!subject || subject.organization_id !== actor.organizationId || subject.is_active !== true) {
      throw new Error('Subject was not found in the ADMIN organization.');
    }
  }

  const {data, error} = await supabase
    .from('teachers')
    .update({branch_subject_id: branchSubjectId})
    .eq('id', profile.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .select('id,organization_id,user_id,branch_subject_id,is_active')
    .maybeSingle();
  if (error || !isTeacherRow(data)
    || data.id !== profile.id
    || data.user_id !== profile.user_id
    || data.organization_id !== actor.organizationId
    || data.is_active !== true) {
    throw new Error('Teacher update failed.');
  }
  return {
    id: data.id,
    userId: data.user_id,
    branchSubjectId: data.branch_subject_id ?? '',
    isIndependent: false,
    organizationId: data.organization_id,
  };
}

// Archiving must never touch teacher_student_relations or
// teacher_resource_assignments: student and resource assignments are preserved.
type TeacherRelationTable = 'teacher_class_relations';

async function deactivateTeacherRelations(
  table: TeacherRelationTable,
  organizationId: string,
  teacherId: string,
): Promise<string[]> {
  const {data, error} = await getSupabaseServerClient()
    .from(table)
    .update({is_active: false, updated_at: new Date().toISOString()})
    .eq('organization_id', organizationId)
    .eq('teacher_id', teacherId)
    .eq('is_active', true)
    .select('id');
  if (error) throw new Error('Teacher assignment archive failed.');
  if (!Array.isArray(data)
    || !data.every((row: unknown) => isRecord(row) && typeof row.id === 'string')) {
    throw new Error('Teacher assignment archive could not be verified.');
  }
  return data.map((row: {id: string}) => row.id);
}

async function restoreTeacherRelations(
  changes: {table: TeacherRelationTable; ids: string[]}[],
  organizationId: string,
  teacherId: string,
): Promise<void> {
  for (const change of [...changes].reverse()) {
    if (change.ids.length === 0) continue;
    const {data, error} = await getSupabaseServerClient()
      .from(change.table)
      .update({is_active: true, updated_at: new Date().toISOString()})
      .eq('organization_id', organizationId)
      .eq('teacher_id', teacherId)
      .in('id', change.ids)
      .select('id');
    if (error || !Array.isArray(data) || data.length !== change.ids.length) {
      throw new Error('Teacher assignment rollback failed.');
    }
  }
}

export async function previewTeacherArchive(
  sessionUserId: string,
  teacherId: string,
): Promise<DataManagementPreview> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const profile = await teacherProfileForAdmin(actor, requiredValue(teacherId, 'teacherId'));
  const supabase = getSupabaseServerClient();
  const {data: account, error: accountError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (accountError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(account)
    || account.id !== profile.user_id
    || account.organization_id !== actor.organizationId
    || account.role !== 'TEACHER'
    || typeof account.is_active !== 'boolean') {
    throw new Error("Teacher account was not found in the ADMIN's organization.");
  }
  if (!profile.is_active || account.is_active !== true) {
    throw new Error('Only active teachers can be archived.');
  }

  const countForTeacher = (
    table: 'teacher_class_relations' | 'teacher_student_relations' | 'teacher_resource_assignments' | 'tasks',
  ) => supabase.from(table)
    .select('id', {count: 'exact', head: true})
    .eq('organization_id', actor.organizationId)
    .eq('teacher_id', profile.id);
  const counts = await Promise.all([
    countForTeacher('teacher_class_relations').eq('is_active', true),
    countForTeacher('teacher_student_relations').eq('is_active', true).eq('relation_type', 'INSTITUTIONAL'),
    countForTeacher('teacher_student_relations').eq('is_active', true).eq('relation_type', 'PRIVATE_TUTOR'),
    countForTeacher('teacher_resource_assignments').eq('is_active', true),
    countForTeacher('tasks'),
  ]);
  const [classRelations, institutionalRelations, privateTutorRelations, resourceAssignments, tasks] =
    counts.map(({count, error}) => {
      if (error || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
        throw new Error('Teacher archive preview dependency count failed.');
      }
      return count;
    });

  return {
    operation: 'TEACHER_ARCHIVE',
    organizationId: actor.organizationId,
    teacherId: profile.id,
    targetCount: 2 + classRelations,
    protectedPrivateTutorCount: privateTutorRelations,
    // Archive execution does not consume a preview token; this is an advisory read.
    planToken: '',
    teacherArchiveEffects: {
      deactivated: {users: 1, teachers: 1, activeTeacherClassRelations: classRelations},
      preserved: {
        activeInstitutionalRelations: institutionalRelations,
        activePrivateTutorRelations: privateTutorRelations,
        activeTeacherResourceAssignments: resourceAssignments,
        tasks,
      },
      completedPagesAttribution: 'UNAVAILABLE',
    },
    blocked: false,
  };
}

export async function archiveTeacher(
  sessionUserId: string,
  teacherId: string,
): Promise<void> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const normalizedTeacherId = requiredValue(teacherId, 'teacherId');
  const profile = await teacherProfileForAdmin(actor, normalizedTeacherId);
  const supabase = getSupabaseServerClient();
  const {data: account, error: accountError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (accountError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(account)
    || account.id !== profile.user_id
    || account.organization_id !== actor.organizationId
    || account.role !== 'TEACHER'
    || typeof account.is_active !== 'boolean') {
    throw new Error("Teacher account was not found in the ADMIN's organization.");
  }
  if (!profile.is_active || account.is_active !== true) {
    throw new Error('Only active teachers can be archived.');
  }

  const relationChanges: {table: TeacherRelationTable; ids: string[]}[] = [];
  try {
    for (const table of ['teacher_class_relations'] as const) {
      relationChanges.push({
        table,
        ids: await deactivateTeacherRelations(table, actor.organizationId, profile.id),
      });
    }
  } catch (error) {
    await restoreTeacherRelations(relationChanges, actor.organizationId, profile.id);
    throw error;
  }

  const teacherUpdate = await supabase
    .from('teachers')
    .update({is_active: false})
    .eq('id', profile.id)
    .eq('organization_id', actor.organizationId)
    .select('id,is_active')
    .maybeSingle();
  if (teacherUpdate.error) {
    const rollback = await supabase
      .from('teachers')
      .update({is_active: true})
      .eq('id', profile.id)
      .eq('organization_id', actor.organizationId);
    let relationRollbackError: unknown;
    try {
      await restoreTeacherRelations(relationChanges, actor.organizationId, profile.id);
    } catch (error) {
      relationRollbackError = error;
    }
    if (rollback.error && relationRollbackError) {
      throw new Error('Teacher archive and profile/assignment rollback both failed.');
    }
    if (rollback.error) throw new Error('Teacher archive profile rollback failed.');
    if (relationRollbackError) throw new Error('Teacher archive assignment rollback failed.');
    databaseError('archive');
  }
  if (!isRecord(teacherUpdate.data)
    || teacherUpdate.data.id !== profile.id
    || teacherUpdate.data.is_active !== false) {
    const profileRollback = await supabase
      .from('teachers')
      .update({is_active: true})
      .eq('id', profile.id)
      .eq('organization_id', actor.organizationId);
    if (profileRollback.error) {
      try {
        await restoreTeacherRelations(relationChanges, actor.organizationId, profile.id);
      } catch {
        throw new Error('Teacher archive verification and rollback both failed.');
      }
      throw new Error('Teacher archive profile rollback failed.');
    }
    await restoreTeacherRelations(relationChanges, actor.organizationId, profile.id);
    throw new Error('Teacher archive could not be verified.');
  }

  const userUpdate = await supabase
    .from('users')
    .update({is_active: false})
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .eq('role', 'TEACHER')
    .select('id,organization_id,role,is_active')
    .maybeSingle();
  if (userUpdate.error || !isRecord(userUpdate.data)
    || userUpdate.data.id !== profile.user_id
    || userUpdate.data.organization_id !== actor.organizationId
    || userUpdate.data.role !== 'TEACHER'
    || userUpdate.data.is_active !== false) {
    const [teacherRollback, accountRollback] = await Promise.all([
      supabase
        .from('teachers')
        .update({is_active: true})
        .eq('id', profile.id)
        .eq('organization_id', actor.organizationId),
      supabase
        .from('users')
        .update({is_active: true})
        .eq('id', profile.user_id)
        .eq('organization_id', actor.organizationId),
    ]);
    let relationRollbackError: unknown;
    try {
      await restoreTeacherRelations(relationChanges, actor.organizationId, profile.id);
    } catch (error) {
      relationRollbackError = error;
    }
    if (teacherRollback.error && accountRollback.error && relationRollbackError) {
      throw new Error('Teacher archive and profile/assignment rollback both failed.');
    }
    if (teacherRollback.error || accountRollback.error) throw new Error('Teacher archive profile/account rollback failed.');
    if (relationRollbackError) throw new Error('Teacher archive assignment rollback failed.');
    databaseError('archive');
  }
}

export type ArchivedTeacher = {
  id: string;
  userId: string;
  branchSubjectId: string;
  fullName: string;
  email: string;
};

/**
 * Task 1C: restores a previously archived teacher inside the ADMIN actor's own
 * organization. The organization is always taken from the trusted session actor,
 * never from the client, and no teacher_class_relations are reactivated so class
 * assignments must be created again deliberately.
 */
export async function reactivateTeacher(
  sessionUserId: string,
  teacherId: string,
): Promise<{teacher: TeacherProfile; user: TeacherUserRow}> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const normalizedTeacherId = requiredValue(teacherId, 'teacherId');
  const profile = await teacherProfileForAdmin(actor, normalizedTeacherId);
  const supabase = getSupabaseServerClient();

  const {data: account, error: accountError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (accountError) throw new Error('Teacher account lookup failed.');
  if (!isRecord(account)
    || account.id !== profile.user_id
    || account.organization_id !== actor.organizationId
    || account.role !== 'TEACHER'
    || typeof account.is_active !== 'boolean') {
    throw new Error("Teacher account was not found in the ADMIN's organization.");
  }
  if (profile.is_active || account.is_active) {
    throw new Error('Only archived teachers can be reactivated.');
  }

  const userUpdate = await supabase
    .from('users')
    .update({is_active: true})
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId)
    .eq('role', 'TEACHER')
    .select('id,organization_id,role,email,display_name,is_active')
    .maybeSingle();
  if (userUpdate.error) {
    const rollback = await supabase
      .from('users')
      .update({is_active: false})
      .eq('id', profile.user_id)
      .eq('organization_id', actor.organizationId);
    if (rollback.error) throw new Error('Teacher reactivation and account rollback both failed.');
    databaseError('reactivate');
  }
  if (!isTeacherUserRow(userUpdate.data)
    || userUpdate.data.id !== profile.user_id
    || userUpdate.data.organization_id !== actor.organizationId
    || userUpdate.data.role !== 'TEACHER'
    || userUpdate.data.is_active !== true) {
    const rollback = await supabase
      .from('users')
      .update({is_active: false})
      .eq('id', profile.user_id)
      .eq('organization_id', actor.organizationId);
    if (rollback.error) throw new Error('Teacher reactivation and account rollback both failed.');
    throw new Error('Active teacher account could not be restored.');
  }

  const teacherUpdate = await supabase
    .from('teachers')
    .update({is_active: true})
    .eq('id', profile.id)
    .eq('organization_id', actor.organizationId)
    .select('id,organization_id,user_id,branch_subject_id,is_active')
    .maybeSingle();
  if (teacherUpdate.error || !isTeacherRow(teacherUpdate.data)
    || teacherUpdate.data.id !== profile.id
    || teacherUpdate.data.user_id !== profile.user_id
    || teacherUpdate.data.organization_id !== actor.organizationId
    || teacherUpdate.data.is_active !== true) {
    const [teacherRollback, accountRollback] = await Promise.all([
      supabase
        .from('teachers')
        .update({is_active: false})
        .eq('id', profile.id)
        .eq('organization_id', actor.organizationId),
      supabase
        .from('users')
        .update({is_active: false})
        .eq('id', profile.user_id)
        .eq('organization_id', actor.organizationId),
    ]);
    if (teacherRollback.error && accountRollback.error) {
      throw new Error('Teacher reactivation and profile/account rollback both failed.');
    }
    if (teacherRollback.error) throw new Error('Teacher reactivation profile rollback failed.');
    if (accountRollback.error) throw new Error('Teacher reactivation account rollback failed.');
    databaseError('reactivate');
  }

  return {
    teacher: {
      id: teacherUpdate.data.id,
      userId: teacherUpdate.data.user_id,
      branchSubjectId: teacherUpdate.data.branch_subject_id ?? '',
      isIndependent: false,
      organizationId: teacherUpdate.data.organization_id,
    },
    user: userUpdate.data,
  };
}

export async function listArchivedTeachers(sessionUserId: string): Promise<ArchivedTeacher[]> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const [teacherRows, userRows] = await Promise.all([
    readTeacherRows(actor.organizationId),
    readTeacherUsers(actor.organizationId),
  ]);
  const archivedUsers = new Map(
    userRows.filter((user) => user.is_active === false).map((user) => [user.id, user]),
  );
  return teacherRows
    .filter((teacher) => !teacher.is_active
      && teacher.organization_id === actor.organizationId
      && archivedUsers.has(teacher.user_id))
    .map((teacher) => {
      const user = archivedUsers.get(teacher.user_id) as TeacherUserRow;
      return {
        id: teacher.id,
        userId: teacher.user_id,
        branchSubjectId: teacher.branch_subject_id ?? '',
        fullName: user.display_name,
        email: user.email,
      };
    });
}
