import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {verifyPbkdf2Password} from './authCrypto.js';
import {SupabaseActorAuthenticationError} from './supabaseActor.js';

const {client, query, results, calls} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const calls: Array<{table: string; method: string; args: unknown[]}> = [];
  let currentTable = '';
  const nextResult = (): Result => results.shift() ?? {data: null, error: null};
  const record = (method: string, args: unknown[]) => calls.push({table: currentTable, method, args});
  const query = {
    select: vi.fn((...args: unknown[]) => { record('select', args); return query; }),
    eq: vi.fn((...args: unknown[]) => { record('eq', args); return query; }),
    order: vi.fn((...args: unknown[]) => { record('order', args); return query; }),
    insert: vi.fn((...args: unknown[]) => { record('insert', args); return query; }),
    update: vi.fn((...args: unknown[]) => { record('update', args); return query; }),
    delete: vi.fn((...args: unknown[]) => { record('delete', args); return query; }),
    maybeSingle: vi.fn(async () => nextResult()),
    single: vi.fn(async () => nextResult()),
    then: vi.fn((resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)),
  };
  return {
    client: {
      from: vi.fn((table: string) => {
        currentTable = table;
        return query;
      }),
    },
    query,
    results,
    calls,
  };
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));

import {
  createSupabaseStudent,
  readQuickMenuStudentDirectory,
  StudentCreationRequestError,
  updateSupabaseStudentProfile,
} from './supabaseStudentsRepository.js';

const adminActor = {
  id: 'admin-1',
  organization_id: 'org-1',
  role: 'ADMIN',
  is_active: true,
};
const teacherActor = {
  id: 'teacher-user-1',
  organization_id: 'org-1',
  role: 'TEACHER',
  is_active: true,
};
const teacherProfile = {
  id: 'teacher-profile-1',
  organization_id: 'org-1',
  user_id: 'teacher-user-1',
  is_active: true,
};
const classRow = {id: 'class-1', organization_id: 'org-1', is_active: true};
const userId = 'user-student-11111111-1111-4111-8111-111111111111';
const studentId = 'sp-22222222-2222-4222-8222-222222222222';
const userRow = {
  id: userId,
  organization_id: 'org-1',
  email: 'student@example.test',
  display_name: 'Student',
  role: 'STUDENT',
  is_active: true,
};
const studentRow = {
  id: studentId,
  organization_id: 'org-1',
  user_id: userId,
  class_id: 'class-1',
  student_number: '123',
  phone: '555-0100',
  parent_phone: '555-0200',
  notes: 'Student note',
  is_active: true,
};
const relationRow = {
  id: `tsr-${studentId}`,
  organization_id: 'org-1',
  teacher_id: 'teacher-profile-1',
  student_id: studentId,
  relation_type: 'PRIVATE_TUTOR',
  is_active: true,
};

function queueAuthCreation(): void {
  results.push(
    {data: userRow, error: null},
    {data: {user_id: userRow.id, password_hash: 'pbkdf2$private', must_change_password: true}, error: null},
  );
}

function authInput(overrides: Record<string, unknown> = {}) {
  return {
    fullName: ' Student ',
    email: 'STUDENT@example.test',
    isIndependent: false,
    classId: 'class-1',
    studentNumber: '123',
    parentPhone: '555-0200',
    notes: 'Student note',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  calls.length = 0;
  vi.spyOn(globalThis.crypto, 'randomUUID')
    .mockReturnValueOnce('11111111-1111-4111-8111-111111111111')
    .mockReturnValueOnce('22222222-2222-4222-8222-222222222222');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase student creation repository', () => {
  it('reads only active class students in the requested organization and excludes private-tutor profiles', async () => {
    results.push(
      {data: [
        {id: 'profile-1', organization_id: 'org-1', user_id: 'user-1', class_id: 'class-1', student_number: '8', is_active: true},
        {id: 'profile-private', organization_id: 'org-1', user_id: 'user-2', class_id: 'class-1', student_number: '9', is_active: true},
        {id: 'profile-independent', organization_id: 'org-1', user_id: 'user-3', class_id: null, student_number: null, is_active: true},
        {id: 'profile-inactive', organization_id: 'org-1', user_id: 'user-4', class_id: 'class-1', student_number: null, is_active: false},
        {id: 'profile-foreign', organization_id: 'org-2', user_id: 'user-5', class_id: 'class-foreign', student_number: null, is_active: true},
      ], error: null},
      {data: [
        {id: 'class-1', organization_id: 'org-1', name: '8-A'},
        {id: 'class-foreign', organization_id: 'org-2', name: 'Foreign class'},
      ], error: null},
      {data: [
        {organization_id: 'org-1', student_id: 'profile-private', relation_type: 'PRIVATE_TUTOR', is_active: true},
        {organization_id: 'org-2', student_id: 'profile-1', relation_type: 'PRIVATE_TUTOR', is_active: true},
      ], error: null},
    );

    await expect(readQuickMenuStudentDirectory('org-1', new Set(['user-1', 'user-2', 'user-3', 'user-4', 'user-5'])))
      .resolves.toEqual({
        studentProfiles: [{id: 'profile-1', userId: 'user-1', classId: 'class-1', studentNumber: '8'}],
        classes: [{id: 'class-1', name: '8-A'}],
      });
    expect(calls.filter((call) => call.method === 'eq' && call.args[0] === 'organization_id'))
      .toHaveLength(3);
    expect(calls.filter((call) => call.method === 'eq' && call.args[0] === 'organization_id')
      .every((call) => call.args[1] === 'org-1')).toBe(true);
  });

  it('does not begin student writes when the session actor is missing', async () => {
    await expect(createSupabaseStudent('missing-user', authInput()))
      .rejects.toBeInstanceOf(SupabaseActorAuthenticationError);

    expect(client.from.mock.calls.map(([table]) => table)).toEqual(['users']);
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('creates an ADMIN student in users, auth_credentials and students without a teacher relation', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: classRow, error: null},
      {data: null, error: null},
    );
    queueAuthCreation();
    results.push({data: studentRow, error: null});

    const result = await createSupabaseStudent('admin-1', authInput({phone: ' 555-0100 '}));

    expect(result.user).toMatchObject({id: userId, organizationId: 'org-1', mustChangePassword: true});
    expect(result.studentProfile).toMatchObject({
      id: studentId,
      userId,
      classId: 'class-1',
    });
    expect(result.relation).toBeUndefined();
    expect(client.from.mock.calls.map(([table]) => table))
      .toEqual(['users', 'classes', 'users', 'users', 'auth_credentials', 'students']);
    expect(calls.find((call) => call.table === 'students' && call.method === 'insert')?.args[0]).toEqual({
      id: expect.stringMatching(/^sp-/),
      organization_id: 'org-1',
      user_id: userId,
      class_id: 'class-1',
      student_number: '123',
      phone: '555-0100',
      parent_phone: '555-0200',
      notes: 'Student note',
      is_active: true,
    });
    expect(calls.find((call) => call.table === 'auth_credentials' && call.method === 'insert')?.args[0])
      .toMatchObject({user_id: userId, must_change_password: true});
    const credentialInsert = calls.find((call) => call.table === 'auth_credentials' && call.method === 'insert')?.args[0] as
      {password_hash: string};
    expect(verifyPbkdf2Password(result.initialPassword, credentialInsert.password_hash)).toBe(true);
    expect(result.initialPassword).toHaveLength(24);
    expect(JSON.stringify([result.user, result.studentProfile, calls]).includes(result.initialPassword)).toBe(false);
    expect(JSON.stringify(result)).not.toContain(credentialInsert.password_hash);
  });

  it('stores a null phone when the supplied phone is empty or whitespace', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: classRow, error: null},
      {data: null, error: null},
    );
    queueAuthCreation();
    results.push({data: studentRow, error: null});

    await createSupabaseStudent('admin-1', authInput({phone: '   '}));

    expect(calls.find((call) => call.table === 'students' && call.method === 'insert')?.args[0])
      .toMatchObject({
        organization_id: 'org-1',
        user_id: userId,
        class_id: 'class-1',
        student_number: '123',
        phone: null,
        parent_phone: '555-0200',
        notes: 'Student note',
        is_active: true,
      });
  });

  describe('Supabase student profile updates', () => {
      const existing = {...studentRow};

      async function updateStudent(
        updates: Parameters<typeof updateSupabaseStudentProfile>[2],
        persisted: Record<string, unknown>,
      ) {
        results.push(
          {data: adminActor, error: null},
          {data: existing, error: null},
          {data: {...existing, ...persisted}, error: null},
        );
        return updateSupabaseStudentProfile('admin-1', studentId, updates);
      }

      it.each([
        ['phone', {phone: ' 555-1111 '}, {phone: '555-1111'}, {phone: '555-1111'}],
        ['parentPhone', {parentPhone: ' 555-2222 '}, {parent_phone: '555-2222'}, {parent_phone: '555-2222'}],
        ['notes', {notes: ' Updated note '}, {notes: 'Updated note'}, {notes: 'Updated note'}],
      ] as const)('updates only %s', async (_label, updates, expectedPatch, persisted) => {
        const result = await updateStudent(updates, persisted);

        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0])
          .toEqual(expectedPatch);
        const persistedFields = persisted as Record<string, string>;
        expect(result.studentProfile).toMatchObject({
          parentPhone: persistedFields.parent_phone ?? existing.parent_phone,
          notes: persistedFields.notes ?? existing.notes,
        });
        expect(result.phone).toBe(persistedFields.phone ?? existing.phone);
      });

      it('updates phone, parentPhone and notes together without touching omitted class fields', async () => {
        const result = await updateStudent({
          phone: '555-1111',
          parentPhone: '555-2222',
          notes: 'Updated note',
        }, {
          phone: '555-1111',
          parent_phone: '555-2222',
          notes: 'Updated note',
        });

        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0]).toEqual({
          phone: '555-1111',
          parent_phone: '555-2222',
          notes: 'Updated note',
        });
        expect(result).toEqual({
          studentProfile: {
            id: studentId,
            userId,
            classId: 'class-1',
            studentNumber: '123',
            parentPhone: '555-2222',
            notes: 'Updated note',
            organizationId: 'org-1',
          },
          phone: '555-1111',
        });
      });

      it('preserves classId/studentNumber updates and clears explicitly empty profile values', async () => {
        results.push(
          {data: adminActor, error: null},
          {data: existing, error: null},
          {data: classRow, error: null},
          {data: {
            ...existing,
            class_id: 'class-1',
            student_number: null,
            phone: null,
            parent_phone: null,
            notes: null,
          }, error: null},
        );

        await updateSupabaseStudentProfile('admin-1', studentId, {
          classId: 'class-1',
          studentNumber: ' ',
          phone: '',
          parentPhone: '',
          notes: '',
        });

        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0]).toEqual({
          class_id: 'class-1',
          student_number: null,
          phone: null,
          parent_phone: null,
          notes: null,
        });
      });

      it('stores school numbers as trimmed text without losing leading zeroes', async () => {
        const result = await updateStudent(
          {studentNumber: ' 00123 '},
          {student_number: '00123'},
        );

        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0])
          .toEqual({student_number: '00123'});
        expect(result.studentProfile.studentNumber).toBe('00123');
      });

      it('reports a duplicate school number as a conflict', async () => {
        results.push(
          {data: adminActor, error: null},
          {data: existing, error: null},
          {data: null, error: {code: '23505'}},
        );

        await expect(updateSupabaseStudentProfile('admin-1', studentId, {
          studentNumber: '123',
        })).rejects.toMatchObject({statusCode: 409});
        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0])
          .toEqual({student_number: '123'});
      });

      it('rejects school numbers longer than the existing text column before writing', async () => {
        results.push(
          {data: adminActor, error: null},
          {data: existing, error: null},
        );

        await expect(updateSupabaseStudentProfile('admin-1', studentId, {
          studentNumber: '1'.repeat(51),
        })).rejects.toMatchObject({statusCode: 400});
        expect(calls.some((call) => call.table === 'students' && call.method === 'update')).toBe(false);
      });

      it('does not overwrite omitted student fields', async () => {
        await updateStudent({notes: 'Only note changes'}, {notes: 'Only note changes'});

        expect(calls.find((call) => call.table === 'students' && call.method === 'update')?.args[0])
          .toEqual({notes: 'Only note changes'});
      });

      it('keeps ADMIN tenant authorization on lookup and update', async () => {
        await updateStudent({phone: '555-1111'}, {phone: '555-1111'});

        expect(calls.filter((call) => call.table === 'students' && call.method === 'eq'
          && call.args[0] === 'organization_id')).toEqual([
          {table: 'students', method: 'eq', args: ['organization_id', 'org-1']},
          {table: 'students', method: 'eq', args: ['organization_id', 'org-1']},
        ]);
      });
  });

  it('generates an unused email from one organization-scoped user list when email is omitted', async () => {
    const generatedEmail = 'student2@tarhankoleji.k12.tr';
    results.push(
      {data: adminActor, error: null},
      {data: [{
        id: 'existing-student',
        organization_id: 'org-1',
        email: 'student@tarhankoleji.k12.tr',
        display_name: 'Existing Student',
        role: 'STUDENT',
        is_active: true,
      }], error: null},
      {data: classRow, error: null},
      {data: null, error: null},
      {data: {...userRow, email: generatedEmail}, error: null},
      {data: {user_id: userId, password_hash: 'pbkdf2$private', must_change_password: true}, error: null},
      {data: {...studentRow, email: generatedEmail}, error: null},
    );

    const result = await createSupabaseStudent('admin-1', authInput({email: undefined, fullName: 'Student'}));

    expect(result.user.email).toBe(generatedEmail);
    expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['organization_id', 'org-1']});
    expect(calls.find((call) => call.table === 'users' && call.method === 'insert')?.args[0])
      .toMatchObject({email: generatedEmail});
  });

  it('uses the next suffix when the generated email belongs to another organization', async () => {
    const generatedEmail = 'student@tarhankoleji.k12.tr';
    const nextEmail = 'student2@tarhankoleji.k12.tr';
    results.push(
      {data: adminActor, error: null},
      {data: [], error: null},
      {data: classRow, error: null},
      {data: {...userRow, id: 'foreign-user', organization_id: 'org-2', email: generatedEmail}, error: null},
      {data: null, error: null},
      {data: {...userRow, email: nextEmail}, error: null},
      {data: {user_id: userId, password_hash: 'pbkdf2$private', must_change_password: true}, error: null},
      {data: {...studentRow, student_number: '123'}, error: null},
    );

    const result = await createSupabaseStudent('admin-1', authInput({email: undefined, fullName: 'Student'}));

    expect(result.user.email).toBe(nextEmail);
    expect(calls.filter((call) => call.table === 'users' && call.method === 'eq' && call.args[0] === 'email')
      .map((call) => call.args[1])).toEqual([generatedEmail, nextEmail]);
    expect(calls.find((call) => call.table === 'users' && call.method === 'insert')?.args[0])
      .toMatchObject({organization_id: 'org-1', email: nextEmail});
    expect(calls.find((call) => call.table === 'students' && call.method === 'insert')?.args[0])
      .toMatchObject({id: studentId, user_id: userId});
  });

  it('preserves the explicit-email duplicate response without generating a suffix', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: classRow, error: null},
      {data: {...userRow, id: 'existing-user'}, error: null},
    );

    await expect(createSupabaseStudent('admin-1', authInput()))
      .rejects.toMatchObject({statusCode: 409});

    expect(calls.filter((call) => call.table === 'users' && call.method === 'eq' && call.args[0] === 'email'))
      .toHaveLength(1);
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
  });

  it('bounds retries when generated-email inserts repeatedly lose a uniqueness race', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: [], error: null},
      {data: classRow, error: null},
    );
    const racedEmails: string[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const email = attempt === 0
        ? 'student@tarhankoleji.k12.tr'
        : `student${attempt + 1}@tarhankoleji.k12.tr`;
      racedEmails.push(email);
      results.push(
        {data: null, error: null},
        {data: null, error: {code: '23505'}},
      );
      if (attempt < 4) {
        results.push({
          data: {...userRow, id: `racing-user-${attempt}`, organization_id: 'org-2', email},
          error: null,
        });
      }
    }

    await expect(createSupabaseStudent('admin-1', authInput({email: undefined, fullName: 'Student'})))
      .rejects.toThrow();

    expect(calls.filter((call) => call.table === 'users' && call.method === 'insert')).toHaveLength(5);
    expect(calls.filter((call) => call.table === 'users' && call.method === 'eq' && call.args[0] === 'email'))
      .toHaveLength(9);
    expect(calls.filter((call) => call.table === 'users' && call.method === 'eq'
      && call.args[0] === 'organization_id')).toHaveLength(1);
    expect(calls.some((call) => call.table === 'auth_credentials' || call.table === 'students')).toBe(false);
    expect(racedEmails).toEqual([
      'student@tarhankoleji.k12.tr',
      'student2@tarhankoleji.k12.tr',
      'student3@tarhankoleji.k12.tr',
      'student4@tarhankoleji.k12.tr',
      'student5@tarhankoleji.k12.tr',
    ]);
  });

  it('creates a PRIVATE_TUTOR relation using the authenticated teacher and student profile IDs', async () => {
    results.push(
      {data: teacherActor, error: null},
      {data: teacherProfile, error: null},
      {data: null, error: null},
    );
    queueAuthCreation();
    results.push(
      {data: {...studentRow, class_id: null}, error: null},
      {data: relationRow, error: null},
    );

    const result = await createSupabaseStudent('teacher-user-1', authInput({
      email: 'private@example.test',
      classId: undefined,
      isIndependent: true,
    }));

    expect(result.relation).toEqual({
      id: `tsr-${studentId}`,
      organizationId: 'org-1',
      teacherId: 'teacher-profile-1',
      studentId,
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    });
    expect(calls.find((call) => call.table === 'teacher_student_relations' && call.method === 'insert')?.args[0])
      .toEqual({
        id: expect.stringMatching(/^tsr-sp-/),
        organization_id: 'org-1',
        teacher_id: 'teacher-profile-1',
        student_id: studentId,
        relation_type: 'PRIVATE_TUTOR',
        is_active: true,
      });
    expect(calls).toContainEqual({table: 'teachers', method: 'eq', args: ['user_id', 'teacher-user-1']});
    expect(calls).toContainEqual({table: 'teachers', method: 'eq', args: ['organization_id', 'org-1']});
    expect(calls).toContainEqual({table: 'teachers', method: 'eq', args: ['is_active', true]});
  });

  it('rejects a foreign or inactive class before creating auth rows', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: {...classRow, organization_id: 'org-2'}, error: null},
    );

    await expect(createSupabaseStudent('admin-1', authInput()))
      .rejects.toBeInstanceOf(StudentCreationRequestError);
    expect(client.from.mock.calls.map(([table]) => table)).toEqual(['users', 'classes']);
  });

  it('rejects a teacher profile outside the authenticated tenant before creating auth rows', async () => {
    results.push(
      {data: teacherActor, error: null},
      {data: {...teacherProfile, organization_id: 'org-2'}, error: null},
    );

    await expect(createSupabaseStudent('teacher-user-1', authInput({
      classId: undefined,
      isIndependent: true,
    }))).rejects.toBeInstanceOf(StudentCreationRequestError);
    expect(client.from.mock.calls.map(([table]) => table)).toEqual(['users', 'teachers']);
  });

  it('rolls back created auth rows if student profile insertion fails', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: classRow, error: null},
      {data: null, error: null},
    );
    queueAuthCreation();
    results.push(
      {data: null, error: {message: 'student insert failed'}},
      {data: null, error: null},
      {data: null, error: null},
      {data: null, error: null},
    );

    await expect(createSupabaseStudent('admin-1', authInput())).rejects.toThrow();
    expect(client.from.mock.calls.map(([table]) => table).slice(-3))
      .toEqual(['students', 'auth_credentials', 'users']);
  });

  it('rolls back the relation, profile, credential and user if relation insertion fails', async () => {
    results.push(
      {data: teacherActor, error: null},
      {data: teacherProfile, error: null},
      {data: null, error: null},
    );
    queueAuthCreation();
    results.push(
      {data: {...studentRow, class_id: null}, error: null},
      {data: null, error: {message: 'relation insert failed'}},
      {data: null, error: null},
      {data: null, error: null},
      {data: null, error: null},
      {data: null, error: null},
    );

    await expect(createSupabaseStudent('teacher-user-1', authInput({
      classId: undefined,
      isIndependent: true,
    }))).rejects.toThrow();
    expect(client.from.mock.calls.map(([table]) => table).slice(-4))
      .toEqual(['teacher_student_relations', 'students', 'auth_credentials', 'users']);
    expect(calls).toContainEqual({table: 'students', method: 'eq', args: ['organization_id', 'org-1']});
    expect(calls).toContainEqual({table: 'students', method: 'eq', args: ['user_id', userId]});
    expect(calls).toContainEqual({table: 'users', method: 'eq', args: ['organization_id', 'org-1']});
  });

  it('relies on the auth repository rollback when credential insertion fails', async () => {
    results.push(
      {data: adminActor, error: null},
      {data: classRow, error: null},
      {data: null, error: null},
      {data: userRow, error: null},
      {data: null, error: {message: 'credential insert failed'}},
      {data: null, error: null},
      {data: null, error: null},
    );

    await expect(createSupabaseStudent('admin-1', authInput())).rejects.toThrow();
    expect(client.from.mock.calls.map(([table]) => table).slice(-3))
      .toEqual(['auth_credentials', 'auth_credentials', 'users']);
    expect(client.from).not.toHaveBeenCalledWith('students');
  });
});
