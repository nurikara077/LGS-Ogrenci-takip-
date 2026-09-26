import type {TeacherProfile} from '../../src/types.js';
import type {SupabaseActor} from './supabaseActor.js';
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
};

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
    && typeof row.role === 'string';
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
      .select('id,organization_id,role')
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

export async function readTeacherProfiles(
  actor: Pick<SupabaseActor, 'organizationId'>,
  teacherId?: string,
): Promise<TeacherProfile[]> {
  const [teacherRows, userRows] = await Promise.all([
    readTeacherRows(actor.organizationId, teacherId),
    readTeacherUsers(actor.organizationId),
  ]);
  const tenantTeacherUsers = new Set(userRows
    .filter((user) => user.organization_id === actor.organizationId && user.role === 'TEACHER')
    .map((user) => user.id));

  return teacherRows
    .filter((teacher) =>
      teacher.organization_id === actor.organizationId
      && tenantTeacherUsers.has(teacher.user_id))
    .map((teacher) => ({
      id: teacher.id,
      userId: teacher.user_id,
      branchSubjectId: teacher.branch_subject_id ?? '',
      isIndependent: false,
      organizationId: teacher.organization_id,
    }));
}
