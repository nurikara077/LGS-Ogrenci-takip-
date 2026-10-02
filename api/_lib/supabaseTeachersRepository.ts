import type {TeacherProfile, User} from '../../src/types.js';
import {requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import type {ComparableTeacher} from './compareTeachers.js';

const PAGE_SIZE = 500;

export async function readShadowTeachers(): Promise<ComparableTeacher[]> {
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
  const {data, error} = await getSupabaseServerClient()
    .from('teachers')
    .select('id,organization_id,user_id,is_active')
    .eq('organization_id', tenantId)
    .eq('is_active', true)
    .order('id');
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

function requiredValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
}

function databaseError(operation: string): never {
  throw new Error(`Teacher ${operation} failed.`);
}

async function teacherProfileForAdmin(
  actor: SupabaseActor,
  teacherId: string,
): Promise<{id: string; user_id: string}> {
  const {data, error} = await getSupabaseServerClient()
    .from('teachers')
    .select('id,user_id,organization_id')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (error) throw new Error('Teacher lookup failed.');
  if (!data || data.id !== teacherId || data.organization_id !== actor.organizationId) {
    throw new Error("Teacher was not found in the ADMIN's organization.");
  }
  return {id: data.id, user_id: data.user_id};
}

function isTeacherRow(value: unknown): value is TeacherRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string'
    && typeof row.organization_id === 'string'
    && typeof row.user_id === 'string'
    && (typeof row.branch_subject_id === 'string' || row.branch_subject_id === null);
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

async function readTeacherRows(organizationId: string, teacherId?: string): Promise<TeacherRow[]> {
  const rows: TeacherRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('teachers')
      .select('id,organization_id,user_id,branch_subject_id')
      .eq('organization_id', organizationId)
      .order('id');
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
  actor: Pick<SupabaseActor, 'organizationId'>,
  teacherId?: string,
): Promise<SupabaseTeacherDirectory> {
  const [teacherRows, userRows] = await Promise.all([
    readTeacherRows(actor.organizationId, teacherId),
    readTeacherUsers(actor.organizationId),
  ]);
  const teacherUsers = userRows.filter((user) => user.role === 'TEACHER');
  const usersById = new Map(teacherUsers.map((user) => [user.id, user]));
  const teacherProfiles = teacherRows
    .filter((teacher) =>
      teacher.organization_id === actor.organizationId
      && usersById.has(teacher.user_id)
    )
    .map((teacher) => ({
      id: teacher.id,
      userId: teacher.user_id,
      branchSubjectId: teacher.branch_subject_id ?? '',
      isIndependent: false,
      organizationId: teacher.organization_id,
    }));

  return {
    users: teacherUsers.map((user) => ({
      id: user.id,
      email: user.email,
      fullName: user.display_name,
      role: 'TEACHER',
      organizationId: user.organization_id,
      createdAt: '',
      isActive: user.is_active,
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

export async function archiveTeacher(
  sessionUserId: string,
  teacherId: string,
): Promise<void> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const normalizedTeacherId = requiredValue(teacherId, 'teacherId');
  const profile = await teacherProfileForAdmin(actor, normalizedTeacherId);
  const supabase = getSupabaseServerClient();

  const teacherUpdate = await supabase
    .from('teachers')
    .update({is_active: false})
    .eq('id', profile.id)
    .eq('organization_id', actor.organizationId);
  if (teacherUpdate.error) databaseError('archive');

  const userUpdate = await supabase
    .from('users')
    .update({is_active: false})
    .eq('id', profile.user_id)
    .eq('organization_id', actor.organizationId);
  if (userUpdate.error) {
    await supabase
      .from('teachers')
      .update({is_active: true})
      .eq('id', profile.id)
      .eq('organization_id', actor.organizationId);
    databaseError('archive');
  }
}
