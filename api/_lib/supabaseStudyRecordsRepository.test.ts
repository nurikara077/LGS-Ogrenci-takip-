import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  db,
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  teacherScopeMock,
  teacherClassRelationsMock,
  studentResourceAssignmentsMock,
} = vi.hoisted(() => ({
  db: {} as Record<string, Array<Record<string, unknown>>>,
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  teacherScopeMock: vi.fn(),
  teacherClassRelationsMock: vi.fn(async () => []),
  studentResourceAssignmentsMock: vi.fn(async () => []),
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  SupabaseActorAuthenticationError: class SupabaseActorAuthenticationError extends Error {},
}));
vi.mock('./supabaseTeacherStudentRelations.js', () => ({
  getAuthorizedTeacherStudentScope: teacherScopeMock,
}));
vi.mock('./teacherClassRelations.js', () => ({
  teacherClassRelationsForTeacherRead: teacherClassRelationsMock,
}));
vi.mock('./studentResourceAssignments.js', () => ({
  listAuthorizedStudentResourceAssignments: studentResourceAssignmentsMock,
}));

import {
  createSupabaseStudyRecord,
  getSupabaseStudyRecord,
  listSupabaseStudyRecords,
  softDeleteSupabaseStudyRecord,
  updateSupabaseStudyRecord,
} from './supabaseStudyRecordsRepository.js';

class MockQuery {
  private operation: 'select' | 'insert' | 'update' = 'select';
  private payload: Record<string, unknown> = {};
  private filters: Array<[string, unknown]> = [];
  private memberships: Array<[string, unknown[]]> = [];
  private start = 0;
  private end = Number.MAX_SAFE_INTEGER;

  constructor(private readonly table: string) {}

  select() { return this; }

  insert(payload: Record<string, unknown>) {
    this.operation = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Record<string, unknown>) {
    this.operation = 'update';
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.memberships.push([column, values]);
    return this;
  }

  order() { return this; }

  range(start: number, end: number) {
    this.start = start;
    this.end = end;
    return this;
  }

  private execute(): {data: unknown; error: null} {
    const rows = db[this.table] ?? (db[this.table] = []);
    const matches = () => rows.filter((row) =>
      this.filters.every(([column, value]) => row[column] === value)
      && this.memberships.every(([column, values]) => values.includes(row[column])));

    if (this.operation === 'insert') {
      const inserted = {
        created_at: '2026-10-02T09:00:00.000Z',
        updated_at: '2026-10-02T09:00:00.000Z',
        ...this.payload,
      };
      rows.push(inserted);
      return {data: inserted, error: null};
    }

    const matched = matches();
    if (this.operation === 'update') {
      matched.forEach((row) => Object.assign(row, this.payload));
      return {data: matched, error: null};
    }
    return {data: matched.slice(this.start, this.end + 1), error: null};
  }

  async maybeSingle() {
    const result = this.execute();
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  async single() {
    const result = this.execute();
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  then(resolve: (value: {data: unknown; error: null}) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

function recordRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'record-1',
    organization_id: 'org-1',
    student_id: 'student-1',
    resource_id: null,
    task_id: null,
    studied_on: '2026-10-01',
    start_page: null,
    end_page: null,
    duration_minutes: null,
    actual_question_count: 12,
    notes: null,
    is_deleted: false,
    deleted_at: null,
    created_at: '2026-10-02T09:00:00.000Z',
    updated_at: '2026-10-02T09:00:00.000Z',
    ...overrides,
  };
}

function actor(role: 'ADMIN' | 'TEACHER' | 'STUDENT', id = 'admin-user', organizationId = 'org-1') {
  requireSupabaseActorMock.mockResolvedValue({id, organizationId, role, isActive: true});
}

function prepareTeacherScope() {
  teacherScopeMock.mockResolvedValue({
    teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
    relations: [{
      id: 'relation-1',
      teacherId: 'teacher-1',
      studentId: 'student-1',
      organizationId: 'org-1',
      relationType: 'INSTITUTIONAL',
      isActive: true,
    }],
  });
}

function createClient() {
  return {from: vi.fn((table: string) => new MockQuery(table))};
}

describe('Supabase study records repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(db)) delete db[key];
    getSupabaseServerClientMock.mockReturnValue(createClient());
    actor('ADMIN');
    prepareTeacherScope();
  });

  it('maps nullable links and preserves studied_on as a date-only calendar value', async () => {
    db.study_records = [recordRow()];

    await expect(listSupabaseStudyRecords('admin-user')).resolves.toEqual([expect.objectContaining({
      id: 'record-1',
      studentId: 'student-1',
      dailyTaskId: undefined,
      resourceId: undefined,
      recordDate: '2026-10-01',
      actualDurationMinutes: 0,
      isDeleted: false,
    })]);
  });

  it('creates with actor organization, nullable task/resource, validated page range, and the student calendar date', async () => {
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-account',
      class_id: null,
      is_active: true,
    }];

    const created = await createSupabaseStudyRecord('admin-user', {
      id: 'supabase-study-record-new',
      organizationId: 'forged-org',
      studentId: 'student-1',
      dailyTaskId: null,
      resourceId: null,
      recordDate: '2026-10-01',
      actualQuestionCount: 15,
      actualDurationMinutes: 35,
      completedStartPage: 10,
      completedEndPage: 14,
      studentNotes: 'Çalışma notu',
    });

    expect(created).toMatchObject({
      id: 'supabase-study-record-new',
      recordDate: '2026-10-01',
      completedStartPage: 10,
      completedEndPage: 14,
      actualDurationMinutes: 35,
    });
    expect(db.study_records[0]).toMatchObject({
      organization_id: 'org-1',
      student_id: 'student-1',
      task_id: null,
      resource_id: null,
      studied_on: '2026-10-01',
      duration_minutes: 35,
      start_page: 10,
      end_page: 14,
    });
    expect(db.study_records[0]).not.toHaveProperty('recordDate');
    await expect(createSupabaseStudyRecord('admin-user', {
      studentId: 'student-1',
      recordDate: '2026-10-01',
      actualQuestionCount: 1,
      completedStartPage: 20,
      completedEndPage: 10,
    })).rejects.toThrow('endPage must be greater than or equal to startPage');
  });

  it('binds student create and reads to the session student profile, ignoring a forged student id', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      class_id: null,
      is_active: true,
    }];
    db.study_records = [recordRow(), recordRow({id: 'record-other', student_id: 'student-2'})];

    await expect(listSupabaseStudyRecords('student-user')).resolves.toMatchObject([{id: 'record-1'}]);
    await expect(createSupabaseStudyRecord('student-user', {
      studentId: 'student-2',
      recordDate: '2026-10-01',
      actualQuestionCount: 3,
    })).resolves.toMatchObject({studentId: 'student-1'});
    expect(db.study_records.at(-1)).toMatchObject({student_id: 'student-1', organization_id: 'org-1'});
    await expect(getSupabaseStudyRecord('student-user', 'record-other')).rejects.toThrow('not found');
  });

  it('rejects student study-record creation for a verified task', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      class_id: null,
      is_active: true,
    }];
    db.tasks = [{
      id: 'task-verified',
      organization_id: 'org-1',
      student_id: 'student-1',
      teacher_id: 'teacher-1',
      resource_id: null,
      subject_id: 'subject-1',
      start_page: null,
      end_page: null,
      verification_status: 'VERIFIED',
      is_deleted: false,
    }];
    db.study_records = [];

    await expect(createSupabaseStudyRecord('student-user', {
      dailyTaskId: 'task-verified',
      recordDate: '2026-10-05',
      actualQuestionCount: 10,
    })).rejects.toThrow('Verified tasks cannot receive student study records.');

    expect(db.study_records).toHaveLength(0);
  });

  it('limits teacher reads to authorized students and teacher-owned linked tasks', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    db.study_records = [
      recordRow({task_id: 'task-authorized'}),
      recordRow({id: 'record-unauthorized-task', task_id: 'task-other'}),
      recordRow({id: 'record-unauthorized-student', student_id: 'student-2'}),
    ];
    db.tasks = [{
      id: 'task-authorized',
      organization_id: 'org-1',
      teacher_id: 'teacher-1',
      is_deleted: false,
    }, {
      id: 'task-other',
      organization_id: 'org-1',
      student_id: 'student-1',
      teacher_id: 'teacher-other',
      is_deleted: false,
    }];

    await expect(listSupabaseStudyRecords('teacher-user')).resolves.toMatchObject([{id: 'record-1'}]);
    await expect(getSupabaseStudyRecord('teacher-user', 'record-unauthorized-task')).rejects.toThrow('not authorized');
  });

  it('denies cross-organization reads even for an admin', async () => {
    actor('ADMIN', 'other-admin', 'org-2');
    db.study_records = [recordRow()];

    await expect(getSupabaseStudyRecord('other-admin', 'record-1')).rejects.toThrow('not found');
    await expect(listSupabaseStudyRecords('other-admin')).resolves.toEqual([]);
  });

  it('allows content edits but rejects ownership mutation and invalid page ranges', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.study_records = [recordRow()];

    await expect(updateSupabaseStudyRecord('student-user', 'record-1', {
      studentId: 'student-2',
      organizationId: 'org-2',
    })).rejects.toThrow('identity and ownership fields cannot be changed');
    await expect(updateSupabaseStudyRecord('student-user', 'record-1', {
      recordDate: '2026-10-02',
      actualQuestionCount: 20,
      completedEndPage: 9,
    })).resolves.toMatchObject({recordDate: '2026-10-02', actualQuestionCount: 20});
    expect(db.study_records[0]).toMatchObject({
      organization_id: 'org-1',
      student_id: 'student-1',
      studied_on: '2026-10-02',
    });
  });

  it('soft deletes an owned record without removing the row', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.study_records = [recordRow()];

    await expect(softDeleteSupabaseStudyRecord('student-user', 'record-1')).resolves.toBeUndefined();
    expect(db.study_records).toHaveLength(1);
    expect(db.study_records[0]).toMatchObject({is_deleted: true});
    expect(db.study_records[0]?.deleted_at).toEqual(expect.any(String));
  });
});
