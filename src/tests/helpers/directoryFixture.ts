import type {FakeRow, FakeTable} from './fakeSupabase';

export const ORG = 'kurum-1';
export const FOREIGN_ORG = 'kurum-2';

export const USER_COLUMNS = ['id', 'organization_id', 'email', 'display_name', 'role', 'is_active'] as const;
// Only columns proven to exist in production are listed on purpose: selecting
// anything else (for example students.phone/notes) makes the fake fail.
export const STUDENT_COLUMNS = [
  'id', 'organization_id', 'user_id', 'class_id', 'student_number', 'phone', 'parent_phone', 'notes', 'is_active',
] as const;
const TEACHER_COLUMNS = ['id', 'organization_id', 'user_id', 'branch_subject_id', 'is_active'] as const;
const CLASS_COLUMNS = ['id', 'organization_id', 'name', 'grade_level', 'academic_year', 'is_active', 'created_at', 'updated_at'] as const;
const TEACHER_CLASS_COLUMNS = ['id', 'organization_id', 'teacher_id', 'class_id', 'subject_id', 'is_active', 'created_at', 'updated_at'] as const;
const TEACHER_STUDENT_COLUMNS = ['id', 'organization_id', 'teacher_id', 'student_id', 'relation_type', 'is_active', 'updated_at'] as const;
const CREDENTIAL_COLUMNS = ['user_id', 'password_hash', 'must_change_password'] as const;

export function userRow(id: string, role: string, overrides: FakeRow = {}): FakeRow {
  return {id, organization_id: ORG, email: `${id}@example.test`, display_name: id, role, is_active: true, ...overrides};
}

export function studentRow(id: string, userId: string, classId: string | null, overrides: FakeRow = {}): FakeRow {
  return {
    id,
    organization_id: ORG,
    user_id: userId,
    class_id: classId,
    student_number: null,
    phone: null,
    parent_phone: null,
    notes: null,
    is_active: true,
    ...overrides,
  };
}

export type DirectoryTables = Record<string, FakeTable>;

/**
 * One organization (kurum-1) with an admin, two teachers, 8-A/8-B/8-C classes and
 * many student edge cases, plus a second organization (kurum-2) that must never leak.
 */
export function buildDirectoryTables(): DirectoryTables {
  const users: FakeRow[] = [
    userRow('admin-1', 'ADMIN'),
    userRow('admin-inactive', 'ADMIN', {is_active: false}),
    userRow('admin-foreign', 'ADMIN', {organization_id: FOREIGN_ORG}),
    userRow('teacher-user-1', 'TEACHER', {display_name: 'Nuri Kara'}),
    userRow('teacher-user-2', 'TEACHER'),
  ];
  const students: FakeRow[] = [];
  const addStudent = (suffix: string, classId: string | null, studentOverrides: FakeRow = {}, userOverrides: FakeRow = {}) => {
    users.push(userRow(`su-${suffix}`, 'STUDENT', userOverrides));
    students.push(studentRow(`sp-${suffix}`, `su-${suffix}`, classId, studentOverrides));
  };

  for (let index = 1; index <= 18; index += 1) {
    addStudent(`8a-${String(index).padStart(2, '0')}`, 'class-8a', {student_number: String(index)});
  }
  addStudent('8b-01', 'class-8b');
  addStudent('released', 'class-8b');
  addStudent('8c-01', 'class-8c');
  addStudent('private', null);
  addStudent('private-other', null);
  addStudent('inactive-user', 'class-8a', {}, {is_active: false});
  addStudent('inactive-row', 'class-8a', {is_active: false});
  addStudent('foreign', 'class-foreign', {organization_id: FOREIGN_ORG}, {organization_id: FOREIGN_ORG});
  users.push(userRow('su-orphan', 'STUDENT'));

  const relationBase = {organization_id: ORG, subject_id: 'subject-fen', created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z'};
  return {
    users: {columns: USER_COLUMNS, rows: users},
    students: {columns: STUDENT_COLUMNS, rows: students},
    teachers: {columns: TEACHER_COLUMNS, rows: [
      {id: 'tp-1', organization_id: ORG, user_id: 'teacher-user-1', branch_subject_id: 'subject-fen', is_active: true},
      {id: 'tp-2', organization_id: ORG, user_id: 'teacher-user-2', branch_subject_id: 'subject-fen', is_active: true},
    ]},
    classes: {columns: CLASS_COLUMNS, rows: [
      {id: 'class-8a', organization_id: ORG, name: '8-A', grade_level: 8, academic_year: '2026-2027', is_active: true, created_at: '', updated_at: ''},
      {id: 'class-8b', organization_id: ORG, name: '8-B', grade_level: 8, academic_year: '2026-2027', is_active: true, created_at: '', updated_at: ''},
      {id: 'class-8c', organization_id: ORG, name: '8-C', grade_level: 8, academic_year: '2026-2027', is_active: false, created_at: '', updated_at: ''},
      {id: 'class-foreign', organization_id: FOREIGN_ORG, name: '8-A', grade_level: 8, academic_year: '2026-2027', is_active: true, created_at: '', updated_at: ''},
    ]},
    teacher_class_relations: {columns: TEACHER_CLASS_COLUMNS, rows: [
      {...relationBase, id: 'tcr-1', teacher_id: 'tp-1', class_id: 'class-8a', is_active: true},
      {...relationBase, id: 'tcr-2', teacher_id: 'tp-1', class_id: 'class-8b', is_active: false},
      {...relationBase, id: 'tcr-3', teacher_id: 'tp-1', class_id: 'class-8c', is_active: true},
      {...relationBase, id: 'tcr-4', teacher_id: 'tp-2', class_id: 'class-8b', is_active: true},
    ]},
    teacher_student_relations: {columns: TEACHER_STUDENT_COLUMNS, rows: [
      {id: 'tsr-1', organization_id: ORG, teacher_id: 'tp-1', student_id: 'sp-private', relation_type: 'PRIVATE_TUTOR', is_active: true, updated_at: ''},
      {id: 'tsr-2', organization_id: ORG, teacher_id: 'tp-1', student_id: 'sp-8a-01', relation_type: 'INSTITUTIONAL', is_active: true, updated_at: ''},
      {id: 'tsr-3', organization_id: ORG, teacher_id: 'tp-1', student_id: 'sp-released', relation_type: 'INSTITUTIONAL', is_active: false, updated_at: ''},
      {id: 'tsr-4', organization_id: ORG, teacher_id: 'tp-2', student_id: 'sp-private-other', relation_type: 'PRIVATE_TUTOR', is_active: true, updated_at: ''},
    ]},
    auth_credentials: {columns: CREDENTIAL_COLUMNS, rows: users
      .filter((user) => user.is_active === true)
      .map((user) => ({user_id: user.id, password_hash: 'x', must_change_password: false}))},
  };
}

export const ADMIN_ACTOR = {id: 'admin-1', organizationId: ORG, role: 'ADMIN', isActive: true} as const;
export const TEACHER_ACTOR = {id: 'teacher-user-1', organizationId: ORG, role: 'TEACHER', isActive: true} as const;
export const STUDENT_ACTOR = {id: 'su-8b-01', organizationId: ORG, role: 'STUDENT', isActive: true} as const;
