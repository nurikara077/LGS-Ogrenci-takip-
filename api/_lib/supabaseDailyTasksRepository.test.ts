import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  db,
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  teacherScopeMock,
  listClassResourceAssignmentsMock,
  listStudentResourceAssignmentsMock,
  teacherClassRelationsMock,
} = vi.hoisted(() => ({
  db: {} as Record<string, Array<Record<string, unknown>>>,
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  teacherScopeMock: vi.fn(),
  listClassResourceAssignmentsMock: vi.fn(async () => []),
  listStudentResourceAssignmentsMock: vi.fn(async () => []),
  teacherClassRelationsMock: vi.fn(async () => []),
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  SupabaseActorAuthenticationError: class SupabaseActorAuthenticationError extends Error {},
}));
vi.mock('./classResourceAssignments.js', () => ({
  listClassResourceAssignments: listClassResourceAssignmentsMock,
}));
vi.mock('./studentResourceAssignments.js', () => ({
  listAuthorizedStudentResourceAssignments: listStudentResourceAssignmentsMock,
}));
vi.mock('./supabaseTeacherStudentRelations.js', () => ({
  getAuthorizedTeacherStudentScope: teacherScopeMock,
}));
vi.mock('./teacherClassRelations.js', () => ({
  teacherClassRelationsForTeacherRead: teacherClassRelationsMock,
}));

import {
  createSupabaseDailyTask,
  getSupabaseDailyTask,
  listSupabaseDailyTasks,
  softDeleteSupabaseDailyTask,
  updateSupabaseDailyTask,
} from './supabaseDailyTasksRepository.js';

type ActorRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

class MockQuery {
  private operation: 'select' | 'insert' | 'update' = 'select';
  private payload: Record<string, unknown> = {};
  private filters: Array<[string, unknown, 'eq' | 'in']> = [];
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
    this.filters.push([column, value, 'eq']);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push([column, values, 'in']);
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
    if (this.operation === 'insert') {
      const inserted = this.table === 'tasks'
        ? taskRow({
            ...this.payload,
            created_at: this.payload.created_at ?? '2026-10-01T12:00:00.000Z',
            updated_at: this.payload.updated_at ?? '2026-10-01T12:00:00.000Z',
          })
        : {...this.payload};
      rows.push(inserted);
      return {data: inserted, error: null};
    }
    const matches = rows.filter((row) => this.filters.every(([column, value, operator]) =>
      operator === 'in'
        ? Array.isArray(value) && value.includes(row[column])
        : row[column] === value));
    if (this.operation === 'update') {
      matches.forEach((row) => Object.assign(row, this.payload));
      return {data: matches, error: null};
    }
    return {data: matches.slice(this.start, this.end + 1), error: null};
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

function taskRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'task-1',
    organization_id: 'org-1',
    student_id: 'student-1',
    teacher_id: 'teacher-1',
    subject_id: 'subject-1',
    resource_id: null,
    resource_topic_id: null,
    weekly_plan_id: null,
    title: 'Çalışma',
    task_date: '2026-10-01',
    start_page: null,
    end_page: null,
    due_date: '2026-10-02',
    status: 'PLANNED',
    task_type: 'QUESTION_TARGET',
    target_question_count: 25,
    target_duration_minutes: null,
    is_completed: false,
    student_completed_at: null,
    verification_status: 'PENDING',
    verified_by: null,
    teacher_verified_at: null,
    verification_note: null,
    original_task_date: null,
    is_deleted: false,
    created_at: '2026-09-30T10:00:00.000Z',
    updated_at: '2026-09-30T10:00:00.000Z',
    ...overrides,
  };
}

function actor(role: ActorRole, id = 'admin-user', organizationId = 'org-1') {
  requireSupabaseActorMock.mockResolvedValue({
    id,
    organizationId,
    role,
    isActive: true,
  });
}

function prepareTeacherScope() {
  teacherScopeMock.mockResolvedValue({
    teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
    relations: [{
      id: 'relation-1',
      teacherId: 'teacher-1',
      studentId: 'student-1',
      organizationId: 'org-1',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    }],
  });
}

function prepareTeacherIdentity() {
  db.teachers = [{
    id: 'teacher-1',
    organization_id: 'org-1',
    user_id: 'teacher-user',
    branch_subject_id: 'subject-1',
    is_active: true,
  }];
  db.users = [
    ...(db.users ?? []),
    {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
  ];
}

function prepareActiveStudent(studentId = 'student-1', classId: string | null = null) {
  db.students = [
    ...(db.students ?? []),
    {
      id: studentId,
      organization_id: 'org-1',
      user_id: `${studentId}-account`,
      class_id: classId,
      is_active: true,
    },
  ];
  db.users = [
    ...(db.users ?? []),
    {id: `${studentId}-account`, organization_id: 'org-1', role: 'STUDENT', is_active: true},
  ];
}

function createClient() {
  return {
    from: vi.fn((table: string) => new MockQuery(table)),
  };
}

describe('Supabase daily tasks repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(db)) delete db[key];
    getSupabaseServerClientMock.mockReturnValue(createClient());
    teacherClassRelationsMock.mockResolvedValue([]);
    actor('ADMIN');
    prepareTeacherScope();
  });

  it('maps fields and lists admin tasks with explicit organization and soft-delete scope', async () => {
    db.tasks = [taskRow()];

    await expect(listSupabaseDailyTasks('admin-user')).resolves.toMatchObject([{
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      startDate: '2026-10-01',
      dueDate: '2026-10-02',
      dayOfWeek: 'Perşembe',
      description: 'Çalışma',
      targetQuestionCount: 25,
      status: 'PLANNED',
      verificationStatus: 'PENDING',
      isCompleted: false,
    }]);
  });

  it('limits teacher reads to their own assigned teacher profile', async () => {
    actor('TEACHER', 'teacher-user');
    db.tasks = [taskRow(), taskRow({id: 'task-other', teacher_id: 'teacher-other'})];
    prepareTeacherScope();
    prepareActiveStudent();

    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toMatchObject([{id: 'task-1'}]);
  });

  it('allows a teacher to list and read tasks for a currently authorized student', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareActiveStudent();
    db.tasks = [taskRow()];

    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toMatchObject([{id: 'task-1'}]);
    await expect(getSupabaseDailyTask('teacher-user', 'task-1')).resolves.toMatchObject({id: 'task-1'});
  });

  it('denies task list and ID-based access after the teacher-student relation is removed', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    teacherScopeMock.mockResolvedValueOnce({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    }).mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    prepareActiveStudent();
    prepareTeacherIdentity();
    db.tasks = [taskRow()];

    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toEqual([]);
    await expect(getSupabaseDailyTask('teacher-user', 'task-1')).rejects.toThrow('not found');
  });

  it('denies class students after the class relation is removed unless another current relation grants access', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([]);
    prepareActiveStudent('class-student', 'class-1');
    prepareTeacherIdentity();
    db.tasks = [taskRow({id: 'class-task', student_id: 'class-student'})];

    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toEqual([]);
    await expect(getSupabaseDailyTask('teacher-user', 'class-task')).rejects.toThrow('not found');

    teacherClassRelationsMock.mockResolvedValue([{
      id: 'class-relation',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
      createdAt: '2026-10-01T00:00:00.000Z',
    }]);
    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toMatchObject([{id: 'class-task'}]);

    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [{
        id: 'private-relation',
        teacherId: 'teacher-1',
        studentId: 'class-student',
        organizationId: 'org-1',
        relationType: 'INSTITUTIONAL',
        isActive: true,
      }],
    });
    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toMatchObject([{id: 'class-task'}]);
  });

  it('denies ID-based update and deletion after authorization is removed', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {description: 'Güncellendi'}))
      .rejects.toThrow('not found');
    await expect(softDeleteSupabaseDailyTask('teacher-user', 'task-1')).rejects.toThrow('not found');
    expect(db.tasks[0]).toMatchObject({title: 'Çalışma', is_deleted: false});
  });

  it('keeps access when another current relation for the same student remains', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [
        {
          id: 'removed-relation',
          teacherId: 'teacher-1',
          studentId: 'student-1',
          organizationId: 'org-1',
          relationType: 'PRIVATE_TUTOR',
          isActive: false,
        },
        {
          id: 'remaining-relation',
          teacherId: 'teacher-1',
          studentId: 'student-1',
          organizationId: 'org-1',
          relationType: 'INSTITUTIONAL',
          isActive: true,
        },
      ],
    });
    prepareActiveStudent();
    db.tasks = [taskRow()];

    await expect(getSupabaseDailyTask('teacher-user', 'task-1')).resolves.toMatchObject({id: 'task-1'});
  });

  it('denies access when the only teacher-student relation is inactive', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [{
        id: 'inactive-relation',
        teacherId: 'teacher-1',
        studentId: 'student-1',
        organizationId: 'org-1',
        relationType: 'PRIVATE_TUTOR',
        isActive: false,
      }],
    });
    db.tasks = [taskRow()];

    await expect(listSupabaseDailyTasks('teacher-user')).resolves.toEqual([]);
  });

  it('denies teacher access to tasks in another organization', async () => {
    actor('TEACHER', 'teacher-user', 'org-2');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user', organizationId: 'org-2'},
      relations: [{
        id: 'relation-1',
        teacherId: 'teacher-1',
        studentId: 'student-1',
        organizationId: 'org-2',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      }],
    });
    db.tasks = [taskRow()];

    await expect(getSupabaseDailyTask('teacher-user', 'task-1')).rejects.toThrow('not found');
  });

  it('denies teacher creation when no current student authorization remains', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    prepareActiveStudent();
    prepareTeacherIdentity();
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];

    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('scope');
    expect(db.tasks ?? []).toHaveLength(0);
  });

  it('fails closed when teacher authorization data cannot be loaded', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockRejectedValue(new Error('relation lookup failed'));
    db.tasks = [taskRow()];

    await expect(listSupabaseDailyTasks('teacher-user')).rejects.toThrow('relation lookup failed');
  });

  it('denies a teacher direct reads of another teacher task', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareActiveStudent();
    db.tasks = [taskRow({teacher_id: 'teacher-other'})];

    await expect(getSupabaseDailyTask('teacher-user', 'task-1')).rejects.toThrow('not found');
  });

  it('limits student reads to the active profile bound to their session user', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow(), taskRow({id: 'task-other', student_id: 'student-other'})];

    await expect(listSupabaseDailyTasks('student-user')).resolves.toMatchObject([{id: 'task-1'}]);
    await expect(getSupabaseDailyTask('student-user', 'task-other')).rejects.toThrow('not found');
  });

  it('rejects cross-organization reads even for an admin', async () => {
    actor('ADMIN', 'other-admin', 'org-2');
    db.tasks = [taskRow()];

    await expect(getSupabaseDailyTask('other-admin', 'task-1')).rejects.toThrow('not found');
  });

  it('creates with actor organization, explicit PLANNED status, distinct task/due dates, and a null weekly plan', async () => {
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-account',
      class_id: null,
      is_active: true,
    }];
    db.users = [{id: 'student-account', organization_id: 'org-1', role: 'STUDENT', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-account',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.users.push({id: 'teacher-account', organization_id: 'org-1', role: 'TEACHER', is_active: true});
    db.subjects = [
      {id: 'subject-1', organization_id: 'org-1', is_active: true},
      {id: 'other-subject', organization_id: 'org-1', is_active: true},
    ];

    const created = await createSupabaseDailyTask('admin-user', {
      id: 'new-task',
      organizationId: 'forged-org',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      dueDate: '2026-10-03',
      weeklyPlanId: null,
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    });

    expect(created).toMatchObject({
      id: 'new-task',
      taskDate: '2026-10-01',
      dueDate: '2026-10-03',
      weeklyPlanId: undefined,
      status: 'PLANNED',
    });
    expect(db.tasks[0]).toMatchObject({
      organization_id: 'org-1',
      task_date: '2026-10-01',
      due_date: '2026-10-03',
      weekly_plan_id: null,
      status: 'PLANNED',
    });
    expect(db.tasks[0]).not.toHaveProperty('assigned_date');
  });

  it('allows a teacher to create only within their authorized student and subject scope', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-account',
      class_id: null,
      is_active: true,
    }];
    db.users = [
      {id: 'student-account', organization_id: 'org-1', role: 'STUDENT', is_active: true},
      {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    ];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.subjects = [
      {id: 'subject-1', organization_id: 'org-1', is_active: true},
      {id: 'other-subject', organization_id: 'org-1', is_active: true},
    ];

    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'subject-1',
      teacherId: 'forged-teacher',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).resolves.toMatchObject({teacherId: 'teacher-1', status: 'PLANNED'});

    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'other-subject',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('subject scope');
  });

  it('creates page-based homework without a question or duration target', async () => {
    actor('ADMIN', 'admin-user');
    db.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-account', class_id: null, is_active: true}];
    db.users = [{id: 'student-account', organization_id: 'org-1', role: 'STUDENT', is_active: true}, {id: 'teacher-account', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    db.teachers = [{id: 'teacher-1', organization_id: 'org-1', user_id: 'teacher-account', branch_subject_id: 'subject-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.resources = [{id: 'book-1', organization_id: 'org-1', subject_id: 'subject-1', is_deleted: false, is_archived: false}];
    const input = {studentId: 'student-1', teacherId: 'teacher-1', subjectId: 'subject-1', resourceId: 'book-1', taskDate: '2026-10-04', taskType: 'PAGE_TARGET', startPage: 18, endPage: 23, targetQuestionCount: 0, targetDurationMinutes: 0};
    await expect(createSupabaseDailyTask('admin-user', input)).resolves.toMatchObject({startPage: 18, endPage: 23, targetQuestionCount: 0, targetDurationMinutes: 0});
    await expect(createSupabaseDailyTask('admin-user', {...input, startPage: 23, endPage: 18})).rejects.toThrow('valid page range');
    await expect(createSupabaseDailyTask('admin-user', {...input, resourceId: null, startPage: null, endPage: null, taskType: 'QUESTION_TARGET'})).rejects.toThrow('target is required');
    await expect(createSupabaseDailyTask('admin-user', {...input, resourceId: null, startPage: null, endPage: null, taskType: 'FREE_TASK', description: 'Defterindeki etkinliği tamamla.'})).resolves.toMatchObject({description: 'Defterindeki etkinliği tamamla.'});
  });

  it('allows removing numerical targets from a page-based task but rejects an empty task', async () => {
    actor('ADMIN', 'admin-user');
    db.tasks = [taskRow({resource_id: 'book-1', task_type: 'TOPIC_TARGET', start_page: 18, end_page: 23})];
    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      targetQuestionCount: 0, targetDurationMinutes: 0,
    })).resolves.toMatchObject({targetQuestionCount: 0, targetDurationMinutes: 0, startPage: 18, endPage: 23});
    db.tasks = [taskRow()];
    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      targetQuestionCount: 0, targetDurationMinutes: 0,
    })).rejects.toThrow('target is required');
  });

  it('denies task updates by a teacher who does not own the task', async () => {
    actor('TEACHER', 'teacher-user');
    db.tasks = [taskRow({teacher_id: 'teacher-other'})];
    db.teachers = [];

    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {description: 'Tampering'}))
      .rejects.toThrow();
  });

  it('denies student ownership and authorization field mutation', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      studentId: 'student-other',
      teacherId: 'teacher-other',
      organizationId: 'org-2',
      subjectId: 'subject-other',
      isCompleted: true,
    })).rejects.toThrow('Task identity and organization fields cannot be changed.');
    expect(db.tasks[0]?.is_completed).toBe(false);
  });

  it('rejects client attempts to change task organization, student, teacher, or subject', async () => {
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      organizationId: 'org-2',
      studentId: 'student-2',
      teacherId: 'teacher-2',
      subjectId: 'subject-2',
    })).rejects.toThrow('identity and organization fields cannot be changed');
    expect(db.tasks[0]).toMatchObject({
      organization_id: 'org-1',
      student_id: 'student-1',
      teacher_id: 'teacher-1',
      subject_id: 'subject-1',
    });
  });

  it('persists student completion, completion date, original task date, and on-time status', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      isCompleted: true,
      completionDate: '2026-10-02',
    })).resolves.toMatchObject({
      isCompleted: true,
      completionDate: '2026-10-02',
      status: 'COMPLETED',
      originalTaskDate: '2026-10-01',
    });
    expect(db.tasks[0]).toMatchObject({
      student_completed_at: '2026-10-02',
      original_task_date: '2026-10-01',
      status: 'COMPLETED',
      verification_status: 'PENDING',
    });
  });

  it('marks late completion and non-completed progress with the matching status', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      isCompleted: true,
      completionDate: '2026-10-04',
    })).resolves.toMatchObject({status: 'LATE_COMPLETED'});
    expect(db.tasks[0]?.status).toBe('LATE_COMPLETED');

    db.tasks[0] = taskRow();
    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      isCompleted: false,
    })).resolves.toMatchObject({isCompleted: false, status: 'IN_PROGRESS'});
  });

  it('persists verification and rejection notes with the authenticated actor id', async () => {
    db.tasks = [taskRow()];

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'VERIFIED',
      verifiedBy: 'forged-user',
      verifiedAt: '1999-01-01T00:00:00.000Z',
    })).resolves.toMatchObject({verificationStatus: 'VERIFIED', verifiedBy: 'admin-user'});
    expect(db.tasks[0]).toMatchObject({verified_by: 'admin-user', verification_status: 'VERIFIED', is_completed: true, status: 'COMPLETED'});

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'REJECTED',
      verificationNote: 'Lütfen çalışmayı tekrar kontrol et.',
    })).resolves.toMatchObject({
      verificationStatus: 'REJECTED',
      verificationNote: 'Lütfen çalışmayı tekrar kontrol et.',
      verifiedBy: 'admin-user',
    });
    expect(db.tasks[0]).toMatchObject({
      verified_by: 'admin-user',
      verification_status: 'REJECTED',
      verification_note: 'Lütfen çalışmayı tekrar kontrol et.',
    });
  });

  it('soft-deletes eligible tasks without removing their row', async () => {
    db.tasks = [taskRow()];

    await expect(softDeleteSupabaseDailyTask('admin-user', 'task-1')).resolves.toBeUndefined();
    expect(db.tasks).toHaveLength(1);
    expect(db.tasks[0]?.is_deleted).toBe(true);
  });

  it('rejects malformed records instead of returning success-shaped task data', async () => {
    db.tasks = [taskRow({verification_status: 'UNKNOWN'})];

    await expect(listSupabaseDailyTasks('admin-user')).rejects.toThrow('invalid task record');
  });
});
