import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createFakeSupabase} from '../../src/tests/helpers/fakeSupabase';
import {
  ADMIN_ACTOR, buildDirectoryTables, FOREIGN_ORG, ORG, STUDENT_ACTOR, studentRow, TEACHER_ACTOR, userRow,
  type DirectoryTables,
} from '../../src/tests/helpers/directoryFixture';

const supabase = vi.hoisted(() => ({current: undefined as unknown}));
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => supabase.current}));
import {readSnapshotDirectory} from './supabaseDirectoryRepository.js';
import type {SupabaseActor} from './supabaseActor.js';

let tables: DirectoryTables;
let queries: ReturnType<typeof createFakeSupabase>['queries'];

function install(next: DirectoryTables): void {
  tables = next;
  const fake = createFakeSupabase(next);
  queries = fake.queries;
  supabase.current = fake.client;
}

const ids = (items: Array<{id: string}>) => items.map((item) => item.id).sort();
const eightA = Array.from({length: 18}, (_, index) => `sp-8a-${String(index + 1).padStart(2, '0')}`);

beforeEach(() => install(buildDirectoryTables()));

describe('Supabase snapshot directory — students', () => {
  it('teacher sees the 18 students of the actively assigned class plus active relation students, once each', async () => {
    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);

    // 8-A (18, incl. the student that also has an INSTITUTIONAL relation) + the private student.
    expect(ids(studentProfiles)).toEqual([...eightA, 'sp-private'].sort());
    expect(studentProfiles.filter((profile) => profile.id === 'sp-8a-01')).toHaveLength(1);
  });

  it.each([
    ['another class of the same organization (inactive class relation)', 'sp-8b-01'],
    ['a class whose class row is inactive', 'sp-8c-01'],
    ['a student whose relation to the teacher is inactive', 'sp-released'],
    ['another teacher\'s private student', 'sp-private-other'],
    ['a student whose account is inactive', 'sp-inactive-user'],
    ['an inactive student row', 'sp-inactive-row'],
    ['a student of another organization', 'sp-foreign'],
  ])('teacher never sees %s', async (_label, studentId) => {
    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    expect(ids(studentProfiles)).not.toContain(studentId);
  });

  it('maps private students without a class and keeps profile fields / organization', async () => {
    const row = tables.students.rows.find((item) => item.id === 'sp-private')!;
    row.parent_phone = '555-0200';
    row.notes = 'Parent prefers messages';
    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    const privateStudent = studentProfiles.find((profile) => profile.id === 'sp-private')!;
    expect(privateStudent).toEqual({
      id: 'sp-private',
      userId: 'su-private',
      parentPhone: '555-0200',
      notes: 'Parent prefers messages',
      organizationId: ORG,
    });
    expect(studentProfiles.find((profile) => profile.id === 'sp-8a-03')).toEqual({
      id: 'sp-8a-03', userId: 'su-8a-03', classId: 'class-8a', studentNumber: '3', organizationId: ORG,
    });
  });

  it('admin sees every active student with an active account of its own organization only', async () => {
    const {studentProfiles} = await readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor);
    expect(ids(studentProfiles)).toEqual([
      ...eightA, 'sp-8b-01', 'sp-released', 'sp-8c-01', 'sp-private', 'sp-private-other',
    ].sort());
  });

  it('student sees only their own profile', async () => {
    const {studentProfiles, users} = await readSnapshotDirectory(STUDENT_ACTOR as SupabaseActor);
    expect(studentProfiles).toEqual([{id: 'sp-8b-01', userId: 'su-8b-01', classId: 'class-8b', organizationId: ORG}]);
    expect(users.filter((user) => user.role === 'STUDENT').map((user) => user.id)).toEqual(['su-8b-01']);
  });

  it('a teacher without an active teacher profile sees no students', async () => {
    for (const row of tables.teachers.rows) row.is_active = false;
    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    expect(studentProfiles).toEqual([]);
  });

  it('a teacher with no relations sees no students', async () => {
    tables.teacher_class_relations.rows = [];
    tables.teacher_student_relations.rows = [];
    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    expect(studentProfiles).toEqual([]);
  });

  it('an administrator of another organization sees none of this organization', async () => {
    const {studentProfiles, users} = await readSnapshotDirectory({
      id: 'admin-foreign', organizationId: FOREIGN_ORG, role: 'ADMIN', isActive: true,
    });
    expect(ids(studentProfiles)).toEqual(['sp-foreign']);
    expect(users.map((user) => user.id).sort()).toEqual(['admin-foreign', 'su-foreign']);
  });
});

describe('Supabase snapshot directory — users', () => {
  it('returns only active admins and the student accounts of the visible student profiles', async () => {
    const {users, studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    expect(users.map((user) => user.id).sort()).toEqual([
      'admin-1', ...studentProfiles.map((profile) => profile.userId),
    ].sort());
  });

  it('maps Supabase roles and fields to the frontend user shape and excludes teachers', async () => {
    const {users} = await readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor);
    expect(users.find((user) => user.id === 'admin-1')).toEqual({
      id: 'admin-1', email: 'admin-1@example.test', fullName: 'admin-1', role: 'INSTITUTE_ADMIN',
      organizationId: ORG, createdAt: '', isActive: true,
    });
    expect(users.some((user) => user.role === 'TEACHER')).toBe(false);
    expect(users.find((user) => user.id === 'su-8a-01')).toMatchObject({role: 'STUDENT', isActive: true});
  });

  it.each(['admin-inactive', 'admin-foreign', 'su-inactive-user', 'su-orphan', 'su-foreign', 'teacher-user-1'])(
    'never returns %s to an administrator',
    async (userId) => {
      const {users} = await readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor);
      expect(users.map((user) => user.id)).not.toContain(userId);
    },
  );

  it('still returns the actor\'s own account when a student has no active profile', async () => {
    tables.students.rows = tables.students.rows.filter((row) => row.user_id !== 'su-8b-01');
    const {users, studentProfiles} = await readSnapshotDirectory(STUDENT_ACTOR as SupabaseActor);
    expect(studentProfiles).toEqual([]);
    expect(users.filter((user) => user.role === 'STUDENT').map((user) => user.id)).toEqual(['su-8b-01']);
  });

  it('lets students see other students\' profiles never, even in the same class', async () => {
    const {studentProfiles, users} = await readSnapshotDirectory({
      id: 'su-8a-05', organizationId: ORG, role: 'STUDENT', isActive: true,
    });
    expect(studentProfiles.map((profile) => profile.id)).toEqual(['sp-8a-05']);
    expect(users.filter((user) => user.role === 'STUDENT')).toHaveLength(1);
  });
});

describe('Supabase snapshot directory — query safety', () => {
  it('scopes every query to the actor organization and reads the Supabase profile fields', async () => {
    for (const actor of [ADMIN_ACTOR, TEACHER_ACTOR, STUDENT_ACTOR]) {
      queries.length = 0;
      await readSnapshotDirectory(actor as SupabaseActor);
      expect(queries.length).toBeGreaterThan(0);
      for (const query of queries) {
        expect(query.filters, `${actor.role} ${query.table}`).toContainEqual(['organization_id', 'eq', ORG]);
      }
      for (const query of queries.filter((item) => item.table === 'students')) {
        expect(query.select).toContain('phone');
        expect(query.select).toContain('parent_phone');
        expect(query.select).toContain('notes');
      }
    }
  });

  it('filters inactive and teacher accounts in the database user-directory query', async () => {
    await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    const userQuery = queries.find((query) => query.table === 'users');

    expect(userQuery?.filters).toContainEqual(['is_active', 'eq', true]);
    expect(userQuery?.filters).toContainEqual(['role', 'in', ['ADMIN', 'INSTITUTE_ADMIN', 'STUDENT']]);
  });

  it('maps the Supabase student phone to the visible student user', async () => {
    const student = tables.students.rows.find((row) => row.id === 'sp-8b-01')!;
    student.phone = '555-0100';

    const {users} = await readSnapshotDirectory(STUDENT_ACTOR as SupabaseActor);

    expect(users.find((user) => user.id === 'su-8b-01')).toMatchObject({phone: '555-0100'});
  });

  it('keeps the Supabase directory available while optional profile columns await migration', async () => {
    tables.students.columns = tables.students.columns
      .filter((column) => column !== 'parent_phone' && column !== 'notes');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const {studentProfiles} = await readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor);

    expect(studentProfiles).toHaveLength(23);
    expect(log).toHaveBeenCalledWith('SUPABASE_STUDENT_PROFILE_COLUMNS_MISSING');
    expect(queries.some((query) => query.table === 'students'
      && !query.select.includes('parent_phone')
      && !query.select.includes('notes'))).toBe(true);
    log.mockRestore();
  });

  it('pages through more than one page of students', async () => {
    const extra = Array.from({length: 1100}, (_, index) => {
      const suffix = `bulk-${String(index).padStart(4, '0')}`;
      return {user: userRow(`su-${suffix}`, 'STUDENT'), student: studentRow(`sp-${suffix}`, `su-${suffix}`, 'class-8a')};
    });
    tables.users.rows.push(...extra.map((item) => item.user));
    tables.students.rows.push(...extra.map((item) => item.student));

    const {studentProfiles, users} = await readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor);
    expect(studentProfiles).toHaveLength(23 + 1100);
    expect(users.filter((user) => user.role === 'STUDENT')).toHaveLength(23 + 1100);
  });

  it('never sends more than 100 ids in one IN filter', async () => {
    const extra = Array.from({length: 250}, (_, index) => {
      const suffix = `many-${index}`;
      return {user: userRow(`su-${suffix}`, 'STUDENT'), student: studentRow(`sp-${suffix}`, `su-${suffix}`, null)};
    });
    tables.users.rows.push(...extra.map((item) => item.user));
    tables.students.rows.push(...extra.map((item) => item.student));
    tables.teacher_student_relations.rows.push(...extra.map((item, index) => ({
      id: `tsr-many-${index}`, organization_id: ORG, teacher_id: 'tp-1', student_id: item.student.id,
      relation_type: 'PRIVATE_TUTOR', is_active: true, updated_at: '',
    })));

    const {studentProfiles} = await readSnapshotDirectory(TEACHER_ACTOR as SupabaseActor);
    expect(studentProfiles).toHaveLength(19 + 250);
    for (const query of queries) {
      for (const [, operator, value] of query.filters) {
        if (operator === 'in') expect((value as unknown[]).length).toBeLessThanOrEqual(100);
      }
    }
  });

  it.each(['users', 'students', 'teachers', 'teacher_class_relations', 'teacher_student_relations', 'classes'])(
    'fails explicitly, with no partial result, when reading %s fails',
    async (table) => {
      // An unknown column makes the fake return the same shape of error PostgREST would.
      tables[table].columns = tables[table].columns.filter((column) => column === 'nothing');
      const actor = table === 'teachers' || table.startsWith('teacher_') || table === 'classes' ? TEACHER_ACTOR : ADMIN_ACTOR;
      await expect(readSnapshotDirectory(actor as SupabaseActor)).rejects.toThrow(/read failed/);
    },
  );

  it('rejects malformed rows instead of silently dropping them', async () => {
    tables.students.rows.push({...studentRow('sp-bad', 'su-bad', null), student_number: 5});
    await expect(readSnapshotDirectory(ADMIN_ACTOR as SupabaseActor)).rejects.toThrow(/invalid/);
  });
});
