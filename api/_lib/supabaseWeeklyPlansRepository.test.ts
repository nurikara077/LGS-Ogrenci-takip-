import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  db,
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  teacherScopeMock,
  teacherClassRelationsMock,
  state,
} = vi.hoisted(() => ({
  db: {} as Record<string, Array<Record<string, unknown>>>,
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  teacherScopeMock: vi.fn(),
  teacherClassRelationsMock: vi.fn(),
  state: {failedTable: ''},
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: requireSupabaseActorMock}));
vi.mock('./supabaseTeacherStudentRelations.js', () => ({
  getAuthorizedTeacherStudentScope: teacherScopeMock,
}));
vi.mock('./teacherClassRelations.js', () => ({
  teacherClassRelationsForTeacherRead: teacherClassRelationsMock,
}));

import {
  createSupabaseWeeklyPlan,
  deleteSupabaseWeeklyPlan,
  getSupabaseWeeklyPlan,
  listSupabaseWeeklyPlans,
  updateSupabaseWeeklyPlan,
} from './supabaseWeeklyPlansRepository.js';

type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';

class Query {
  private operation: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Record<string, unknown> = {};
  private filters: Array<(row: Record<string, unknown>) => boolean> = [];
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

  delete() {
    this.operation = 'delete';
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  order() { return this; }

  range(start: number, end: number) {
    this.start = start;
    this.end = end;
    return this;
  }

  private execute(): {data: unknown; error: null | {message: string}} {
    if (state.failedTable === this.table) {
      return {data: null, error: {message: 'database error'}};
    }
    const rows = db[this.table] ?? (db[this.table] = []);
    if (this.operation === 'insert') {
      const inserted = weeklyPlanRow({
        id: `plan-${rows.length + 1}`,
        week_number: 1,
        created_at: '2026-10-03T12:00:00.000Z',
        ...this.payload,
      });
      rows.push(inserted);
      return {data: inserted, error: null};
    }
    const matches = rows.filter((row) => this.filters.every((filter) => filter(row)));
    if (this.operation === 'update') {
      matches.forEach((row) => Object.assign(row, this.payload));
      return {data: matches, error: null};
    }
    if (this.operation === 'delete') {
      const deleted = [...matches];
      db[this.table] = rows.filter((row) => !matches.includes(row));
      return {data: deleted, error: null};
    }
    return {data: matches.slice(this.start, this.end + 1), error: null};
  }

  async maybeSingle() {
    const result = this.execute();
    if (result.error) return {data: null, error: result.error};
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  async single() {
    const result = this.execute();
    if (result.error) return {data: null, error: result.error};
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  then(
    resolve: (value: {data: unknown; error: null | {message: string}}) => unknown,
    reject?: (reason: unknown) => unknown,
  ) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

function studentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'student-1',
    organization_id: 'org-1',
    user_id: 'student-user',
    class_id: 'class-1',
    is_active: true,
    ...overrides,
  };
}

function weeklyPlanRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'plan-1',
    student_id: 'student-1',
    created_by_teacher_id: 'teacher-1',
    start_date: '2026-10-05',
    end_date: '2026-10-11',
    week_number: 1,
    title: '5-11 Ekim',
    created_at: '2026-10-03T10:00:00.000Z',
    ...overrides,
  };
}

function setActor(role: Role, id: string, organizationId = 'org-1') {
  requireSupabaseActorMock.mockResolvedValue({id, organizationId, role, isActive: true});
}

function setTeacherScope() {
  teacherScopeMock.mockResolvedValue({
    teacherProfile: {
      id: 'teacher-1',
      organizationId: 'org-1',
      userId: 'teacher-user',
      branchSubjectId: 'subject-1',
    },
    relations: [{
      id: 'private-relation',
      organizationId: 'org-1',
      teacherId: 'teacher-1',
      studentId: 'student-private',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    }],
  });
  teacherClassRelationsMock.mockResolvedValue([{
    id: 'class-relation',
    organizationId: 'org-1',
    teacherId: 'teacher-1',
    classId: 'class-1',
    subjectId: 'subject-1',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
  }]);
}

describe('Supabase weekly plans repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(db).forEach((key) => delete db[key]);
    state.failedTable = '';
    getSupabaseServerClientMock.mockReturnValue({
      from: vi.fn((table: string) => new Query(table)),
    });
    setActor('ADMIN', 'admin-user');
    setTeacherScope();
  });

  it('returns only plans whose students belong to the ADMIN organization', async () => {
    db.students = [
      studentRow(),
      studentRow({id: 'student-inactive', user_id: 'inactive-user', is_active: false}),
      studentRow({id: 'student-foreign', organization_id: 'org-2', user_id: 'foreign-user'}),
    ];
    db.weekly_plans = [
      weeklyPlanRow(),
      weeklyPlanRow({id: 'plan-inactive', student_id: 'student-inactive'}),
      weeklyPlanRow({id: 'plan-foreign', student_id: 'student-foreign'}),
    ];

    await expect(listSupabaseWeeklyPlans('admin-user')).resolves.toMatchObject([
      {id: 'plan-1', studentId: 'student-1'},
      {id: 'plan-inactive', studentId: 'student-inactive'},
    ]);
  });

  it('returns only active class-assigned and PRIVATE_TUTOR student plans for a TEACHER', async () => {
    setActor('TEACHER', 'teacher-user');
    db.students = [
      studentRow(),
      studentRow({id: 'student-private', user_id: 'private-user', class_id: null}),
      studentRow({id: 'student-other', user_id: 'other-user', class_id: 'class-2'}),
      studentRow({id: 'student-inactive', user_id: 'inactive-user', is_active: false}),
    ];
    db.weekly_plans = [
      weeklyPlanRow(),
      weeklyPlanRow({id: 'plan-private', student_id: 'student-private'}),
      weeklyPlanRow({id: 'plan-other', student_id: 'student-other'}),
      weeklyPlanRow({id: 'plan-inactive', student_id: 'student-inactive'}),
    ];

    await expect(listSupabaseWeeklyPlans('teacher-user')).resolves.toMatchObject([
      {id: 'plan-1'},
      {id: 'plan-private'},
    ]);
  });

  it('returns only the STUDENT actor own active profile plans', async () => {
    setActor('STUDENT', 'student-user');
    db.students = [
      studentRow(),
      studentRow({id: 'student-other', user_id: 'other-user'}),
    ];
    db.weekly_plans = [
      weeklyPlanRow(),
      weeklyPlanRow({id: 'plan-other', student_id: 'student-other'}),
    ];

    await expect(listSupabaseWeeklyPlans('student-user')).resolves.toMatchObject([{id: 'plan-1'}]);
  });

  it('reads the domain projection without depending on unused teacher and week-number columns', async () => {
    setActor('STUDENT', 'student-user');
    db.students = [studentRow()];
    const row = weeklyPlanRow();
    delete row.created_by_teacher_id;
    delete row.week_number;
    db.weekly_plans = [row];
    await expect(listSupabaseWeeklyPlans('student-user')).resolves.toMatchObject([{id: 'plan-1', studentId: 'student-1'}]);
  });
  it('keeps empty Supabase results empty and surfaces read failures', async () => {
    db.students = [];
    await expect(listSupabaseWeeklyPlans('admin-user')).resolves.toEqual([]);

    db.students = [studentRow()];
    state.failedTable = 'weekly_plans';
    await expect(listSupabaseWeeklyPlans('admin-user')).rejects.toThrow('Weekly plans read failed.');
  });

  it('creates for an authorized TEACHER student with server-derived teacher identity, then reads it', async () => {
    setActor('TEACHER', 'teacher-user');
    db.students = [studentRow()];
    db.weekly_plans = [];

    const created = await createSupabaseWeeklyPlan('teacher-user', {
      studentId: 'student-1',
      weekStartDate: '2026-10-12',
      weekEndDate: '2026-10-18',
      title: 'Yeni plan',
      createdByTeacherId: 'forged-teacher',
    });

    expect(created).toMatchObject({
      studentId: 'student-1',
      weekStartDate: '2026-10-12',
      weekEndDate: '2026-10-18',
      title: 'Yeni plan',
    });
    expect(db.weekly_plans[0]).toMatchObject({
      created_by_teacher_id: 'teacher-1',
      student_id: 'student-1',
    });
    await expect(getSupabaseWeeklyPlan('teacher-user', created.id)).resolves.toEqual(created);
  });

  it('rejects TEACHER create for unauthorized and foreign students', async () => {
    setActor('TEACHER', 'teacher-user');
    db.students = [
      studentRow(),
      studentRow({id: 'student-foreign', organization_id: 'org-2', user_id: 'foreign-user'}),
    ];
    db.weekly_plans = [];

    await expect(createSupabaseWeeklyPlan('teacher-user', {
      studentId: 'student-foreign',
      weekStartDate: '2026-10-12',
      weekEndDate: '2026-10-18',
    })).rejects.toMatchObject({status: 403});
    expect(db.weekly_plans).toEqual([]);
  });

  it('updates only an authorized TEACHER plan and preserves read parity', async () => {
    setActor('TEACHER', 'teacher-user');
    db.students = [studentRow(), studentRow({id: 'student-other', class_id: 'class-2'})];
    db.weekly_plans = [
      weeklyPlanRow(),
      weeklyPlanRow({id: 'plan-other', student_id: 'student-other'}),
    ];

    const updated = await updateSupabaseWeeklyPlan('teacher-user', 'plan-1', {
      title: 'Güncel plan',
      weekEndDate: '2026-10-12',
    });
    expect(updated).toMatchObject({id: 'plan-1', title: 'Güncel plan', weekEndDate: '2026-10-12'});
    await expect(getSupabaseWeeklyPlan('teacher-user', 'plan-1')).resolves.toEqual(updated);
    await expect(updateSupabaseWeeklyPlan('teacher-user', 'plan-other', {
      title: 'Yetkisiz',
    })).rejects.toMatchObject({status: 404});
  });

  it('deletes only an authorized TEACHER plan', async () => {
    setActor('TEACHER', 'teacher-user');
    db.students = [studentRow(), studentRow({id: 'student-other', class_id: 'class-2'})];
    db.weekly_plans = [
      weeklyPlanRow(),
      weeklyPlanRow({id: 'plan-other', student_id: 'student-other'}),
    ];

    await expect(deleteSupabaseWeeklyPlan('teacher-user', 'plan-1')).resolves.toMatchObject({id: 'plan-1'});
    expect(db.weekly_plans.map((plan) => plan.id)).toEqual(['plan-other']);
    await expect(deleteSupabaseWeeklyPlan('teacher-user', 'plan-other'))
      .rejects.toMatchObject({status: 404});
  });

  it.each([
    ['ADMIN', 'admin-user'],
    ['STUDENT', 'student-user'],
  ] as const)('blocks %s create, update, and delete', async (role, userId) => {
    setActor(role, userId);
    db.students = [studentRow()];
    db.weekly_plans = [weeklyPlanRow()];

    await expect(createSupabaseWeeklyPlan(userId, {
      studentId: 'student-1',
      weekStartDate: '2026-10-12',
      weekEndDate: '2026-10-18',
    })).rejects.toMatchObject({status: 403});
    await expect(updateSupabaseWeeklyPlan(userId, 'plan-1', {title: 'Blocked'}))
      .rejects.toMatchObject({status: 403});
    await expect(deleteSupabaseWeeklyPlan(userId, 'plan-1'))
      .rejects.toMatchObject({status: 403});
  });
});
