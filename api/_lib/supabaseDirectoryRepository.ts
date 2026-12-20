import {lgsPortalScope} from './lgsTeacherScope.js';
import {lgsTeacherScope} from './lgsTeacherScope.js';
import type {StudentProfile, User} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseActor} from './supabaseActor.js';
import {normalizeSupabaseRole} from './supabaseRole.js';

const PAGE_SIZE = 500;
const ID_CHUNK_SIZE = 100;
const STUDENT_BASE_COLUMNS = 'id,organization_id,user_id,class_id,student_number,phone,is_active';
const STUDENT_COLUMNS = `${STUDENT_BASE_COLUMNS},parent_phone,notes`;

export type SnapshotDirectory = {
  /** Active ADMIN accounts and the STUDENT accounts visible to the actor. Teachers come from readTeacherDirectory. */
  users: User[];
  studentProfiles: StudentProfile[];
};

type UserRow = {
  id: string;
  organization_id: string;
  email: string;
  display_name: string;
  role: string;
  is_active: boolean;
};

type StudentRow = {
  id: string;
  organization_id: string;
  user_id: string;
  class_id: string | null;
  student_number: string | null;
  phone: string | null;
  parent_phone: string | null;
  notes: string | null;
  is_active: boolean;
};

type QueryResult = {data: unknown; error: unknown};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isUserRow(value: unknown): value is UserRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.organization_id === 'string'
    && typeof value.email === 'string'
    && typeof value.display_name === 'string'
    && typeof value.role === 'string'
    && typeof value.is_active === 'boolean';
}

function isStudentRow(value: unknown): value is StudentRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.organization_id === 'string'
    && typeof value.user_id === 'string'
    && (value.class_id === null || typeof value.class_id === 'string')
    && (value.student_number === null || typeof value.student_number === 'string')
    && (value.phone === null || typeof value.phone === 'string')
    && (value.parent_phone === null || typeof value.parent_phone === 'string')
    && (value.notes === null || typeof value.notes === 'string')
    && typeof value.is_active === 'boolean';
}

function chunk<T>(values: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) chunks.push(values.slice(index, index + size));
  return chunks;
}

async function readPages<T>(
  label: string,
  query: (from: number, to: number) => PromiseLike<QueryResult>,
  isRow: (value: unknown) => value is T,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await query(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`${label} read failed.`);
    if (!Array.isArray(data) || !data.every(isRow)) throw new Error(`Supabase returned an invalid ${label} list.`);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function readIdColumn(
  label: string,
  column: string,
  query: (from: number, to: number) => PromiseLike<QueryResult>,
): Promise<string[]> {
  const isIdRow = (value: unknown): value is Record<string, string> =>
    isRecord(value) && typeof value[column] === 'string';
  return (await readPages(label, query, isIdRow)).map((row) => row[column]);
}

async function readStudentPages(
  label: string,
  query: (columns: string, from: number, to: number) => PromiseLike<QueryResult>,
): Promise<StudentRow[]> {
  const rows: StudentRow[] = [];
  let columns = STUDENT_COLUMNS;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let result = await query(columns, offset, offset + PAGE_SIZE - 1);
    if (result.error && columns === STUDENT_COLUMNS
      && isRecord(result.error) && result.error.code === '42703') {
      console.error('SUPABASE_STUDENT_PROFILE_COLUMNS_MISSING');
      columns = STUDENT_BASE_COLUMNS;
      result = await query(columns, offset, offset + PAGE_SIZE - 1);
    }
    if (result.error) throw new Error(`${label} read failed.`);
    if (!Array.isArray(result.data)) throw new Error(`Supabase returned an invalid ${label} list.`);
    const page = result.data.map((row) => columns === STUDENT_COLUMNS
      ? row
      : isRecord(row) ? {...row, parent_phone: null, notes: null} : row);
    if (!page.every(isStudentRow)) throw new Error(`Supabase returned an invalid ${label} list.`);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

async function readOrganizationUsers(organizationId: string): Promise<UserRow[]> {
  const rows = await readPages('directory users', (from, to) => getSupabaseServerClient()
    .from('users')
    .select('id,organization_id,email,display_name,role,is_active')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .in('role', ['ADMIN', 'INSTITUTE_ADMIN', 'STUDENT'])
    .order('id')
    .range(from, to), isUserRow);
  return rows.filter((row) => row.organization_id === organizationId);
}

async function readStudentsByUserId(actor: SupabaseActor): Promise<StudentRow[]> {
  return readStudentPages('directory students', (columns, from, to) => lgsPortalScope(getSupabaseServerClient()
    .from('students')
    .select(columns))
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .eq('is_active', true)
    .order('id')
    .range(from, to));
}

async function readAllActiveStudents(organizationId: string): Promise<StudentRow[]> {
  return readStudentPages('directory students', (columns, from, to) => getSupabaseServerClient()
    .from('students')
    .select(columns)
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .order('id')
    .range(from, to));
}

/**
 * A teacher sees the students of the active classes they are actively assigned
 * to (teacher_class_relations, same rule as the class relations sent to the
 * client) plus every student with an active teacher_student_relations row
 * (mirrors the client's getTeacherStudents). The same student is never
 * returned twice.
 */
async function readTeacherStudents(actor: SupabaseActor): Promise<StudentRow[]> {
  const organizationId = actor.organizationId;
  const supabase = getSupabaseServerClient();
  const teacherIds = await readIdColumn('directory teachers', 'id', (from, to) => lgsTeacherScope(supabase
    .from('teachers')
    .select('id'))
    .eq('organization_id', organizationId)
    .eq('user_id', actor.id)
    .eq('is_active', true)
    .order('id')
    .range(from, to));
  if (teacherIds.length === 0) return [];

  const [relatedClassIds, relatedStudentIds] = await Promise.all([
    readIdColumn('directory teacher classes', 'class_id', (from, to) => supabase
      .from('teacher_class_relations')
      .select('class_id')
      .eq('organization_id', organizationId)
      .in('teacher_id', teacherIds)
      .eq('is_active', true)
      .order('id')
      .range(from, to)),
    readIdColumn('directory teacher students', 'student_id', (from, to) => supabase
      .from('teacher_student_relations')
      .select('student_id')
      .eq('organization_id', organizationId)
      .in('teacher_id', teacherIds)
      .eq('is_active', true)
      .order('id')
      .range(from, to)),
  ]);

  const activeClassIds: string[] = [];
  for (const ids of chunk(Array.from(new Set(relatedClassIds)), ID_CHUNK_SIZE)) {
    activeClassIds.push(...await readIdColumn('directory classes', 'id', (from, to) => supabase
      .from('classes')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .in('id', ids)
      .order('id')
      .range(from, to)));
  }

  const studentsById = new Map<string, StudentRow>();
  const collect = (rows: StudentRow[]) => {
    for (const row of rows) {
      if (row.organization_id === organizationId && row.is_active) studentsById.set(row.id, row);
    }
  };
  for (const ids of chunk(activeClassIds, ID_CHUNK_SIZE)) {
    collect(await readStudentPages('directory class students', (columns, from, to) => supabase
      .from('students')
      .select(columns)
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .in('class_id', ids)
      .order('id')
      .range(from, to)));
  }
  for (const ids of chunk(Array.from(new Set(relatedStudentIds)), ID_CHUNK_SIZE)) {
    collect(await readStudentPages('directory related students', (columns, from, to) => supabase
      .from('students')
      .select(columns)
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .in('id', ids)
      .order('id')
      .range(from, to)));
  }
  return Array.from(studentsById.values());
}

function toUser(row: UserRow, role: User['role'], phone?: string | null): User {
  return {
    id: row.id,
    email: row.email,
    fullName: row.display_name,
    role,
    ...(phone ? {phone} : {}),
    organizationId: row.organization_id,
    createdAt: '',
    isActive: true,
  };
}

/**
 * Supabase directory for users and student profiles.
 * snapshot collections. Everything is scoped to the actor's organization and
 * role; a read failure throws instead of falling back to any other source.
 */
export async function readSnapshotDirectory(actor: SupabaseActor): Promise<SnapshotDirectory> {
  const [userRows, studentRows] = await Promise.all([
    readOrganizationUsers(actor.organizationId),
    actor.role === 'ADMIN'
      ? readAllActiveStudents(actor.organizationId)
      : actor.role === 'TEACHER'
        ? readTeacherStudents(actor)
        : readStudentsByUserId(actor),
  ]);

  const activeStudentAccounts = new Map(userRows
    .filter((row) => row.is_active && row.role === 'STUDENT')
    .map((row) => [row.id, row]));
  const studentProfiles: StudentProfile[] = studentRows
    .filter((row) => row.is_active
      && row.organization_id === actor.organizationId
      && activeStudentAccounts.has(row.user_id))
    .map((row) => ({
      id: row.id,
      userId: row.user_id,
      ...(row.class_id !== null ? {classId: row.class_id} : {}),
      ...(row.student_number !== null ? {studentNumber: row.student_number} : {}),
      ...(row.parent_phone !== null ? {parentPhone: row.parent_phone} : {}),
      ...(row.notes !== null ? {notes: row.notes} : {}),
      organizationId: row.organization_id,
    }));

  const visibleStudentUserIds = new Set(studentProfiles.map((profile) => profile.userId));
  const studentPhoneByUserId = new Map(studentRows.map((row) => [row.user_id, row.phone]));
  const users: User[] = [];
  for (const row of userRows) {
    if (!row.is_active) continue;
    const role = normalizeSupabaseRole(row.role)?.userRole;
    if (role === 'INSTITUTE_ADMIN') users.push(toUser(row, role));
    else if (role === 'STUDENT' && visibleStudentUserIds.has(row.id)) {
      users.push(toUser(row, role, studentPhoneByUserId.get(row.id)));
    } else if (role === 'STUDENT' && row.id === actor.id) {
      users.push(toUser(row, role, studentPhoneByUserId.get(row.id)));
    }
  }
  return {users, studentProfiles};
}
