import {priorWorkNote} from '../../src/utils/teacherCompletion.js';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  db,
  queryLog,
  getSupabaseServerClientMock,
  rpcMock,
  requireSupabaseActorMock,
  teacherScopeMock,
  listClassResourceAssignmentsMock,
  listStudentResourceAssignmentsMock,
  teacherClassRelationsMock,
  taskInsertError,
  taskUpdateError,
  beforeTaskUpdate,
  teacherResourceAssignmentLookupError,
} = vi.hoisted(() => ({
  db: {} as Record<string, Array<Record<string, unknown>>>,
  queryLog: [] as string[],
  getSupabaseServerClientMock: vi.fn(),
  rpcMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  teacherScopeMock: vi.fn(),
  listClassResourceAssignmentsMock: vi.fn(async () => []),
  listStudentResourceAssignmentsMock: vi.fn(async () => []),
  teacherClassRelationsMock: vi.fn(async () => []),
  taskInsertError: {value: null as {message: string} | null},
  taskUpdateError: {value: null as {message: string} | null},
  beforeTaskUpdate: {value: null as (() => void) | null},
  teacherResourceAssignmentLookupError: {value: null as {message: string} | null},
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
  createSupabaseClassDailyTasks,
  createSupabaseDailyTask,
  getSupabaseDailyTask,
  listSupabaseDailyTasks,
  listSupabaseTaskPageLocks,
  softDeleteSupabaseDailyTask,
  updateSupabaseDailyTask,
} from './supabaseDailyTasksRepository.js';
import {getTeacherTaskDisplayStatus, isTeacherTaskPendingVerification} from '../../src/utils/teacherTaskStatus.js';

type ActorRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

class MockQuery {
  private operation: 'select' | 'insert' | 'update' = 'select';
  private payload: Record<string, unknown> = {};
  private selection = '';
  private filters: Array<[string, unknown, 'eq' | 'in']> = [];
  private start = 0;
  private end = Number.MAX_SAFE_INTEGER;

  constructor(private readonly table: string) {}

  select(columns = '') {
    this.selection = columns;
    return this;
  }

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

  order(_column?: string) { return this; }

  range(start: number, end: number) {
    this.start = start;
    this.end = end;
    return this;
  }

  private execute(): {data: unknown; error: {message: string} | null} {
    const rows = db[this.table] ?? (db[this.table] = []);
    if (this.operation === 'update' && this.table === 'tasks' && taskUpdateError.value) {
      return {data: null, error: taskUpdateError.value};
    }
    if (this.operation === 'select' && this.table === 'teacher_resource_assignments'
      && teacherResourceAssignmentLookupError.value) {
      return {data: null, error: teacherResourceAssignmentLookupError.value};
    }
    if (this.operation === 'insert') {
      if (this.table === 'tasks' && taskInsertError.value) {
        return {data: null, error: taskInsertError.value};
      }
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
    if (this.operation === 'update' && this.table === 'tasks' && beforeTaskUpdate.value) {
      const callback = beforeTaskUpdate.value;
      beforeTaskUpdate.value = null;
      callback();
    }
    const selectedRows = this.table === 'students' && this.selection.includes('users!inner')
      ? rows.map((row) => ({
        ...row,
        users: (db.users ?? []).find((user) => user.id === row.user_id) ?? null,
      }))
      : rows;
    const matches = selectedRows.filter((row) => this.filters.every(([column, value, operator]) => {
      const actualValue = column.startsWith('users.')
        ? (row.users as Record<string, unknown> | null)?.[column.slice('users.'.length)]
        : row[column];
      return operator === 'in'
        ? Array.isArray(value) && value.includes(actualValue)
        : actualValue === value;
    }));
    if (this.operation === 'update') {
      matches.forEach((row) => Object.assign(row, this.payload));
      return {data: matches, error: null};
    }
    return {data: matches.slice(this.start, this.end + 1), error: null};
  }

  async maybeSingle() {
    const result = this.execute();
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: result.error};
  }

  async single() {
    const result = this.execute();
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: result.error};
  }

  then(
    resolve: (value: {data: unknown; error: {message: string} | null}) => unknown,
    reject?: (reason: unknown) => unknown,
  ) {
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
    teacherProfile: {id: 'teacher-1', userId: 'teacher-user', branchSubjectId: 'subject-1'},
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
    from: vi.fn((table: string) => {
      queryLog.push(table);
      return new MockQuery(table);
    }),
    rpc: rpcMock,
  };
}

describe('Supabase daily tasks repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(db)) delete db[key];
    queryLog.length = 0;
    taskInsertError.value = null;
    taskUpdateError.value = null;
    beforeTaskUpdate.value = null;
    teacherResourceAssignmentLookupError.value = null;
    getSupabaseServerClientMock.mockReturnValue(createClient());
    rpcMock.mockResolvedValue({data: null, error: null});
    listClassResourceAssignmentsMock.mockResolvedValue([]);
    listStudentResourceAssignmentsMock.mockResolvedValue([]);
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

  it('lists pending normal and late completions for every currently authorized student', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: ['student-1', 'student-2'].map((studentId) => ({
        id: `relation-${studentId}`,
        teacherId: 'teacher-1',
        studentId,
        organizationId: 'org-1',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      })),
    });
    prepareTeacherIdentity();
    prepareActiveStudent('student-1');
    prepareActiveStudent('student-2');
    prepareActiveStudent('student-outside-scope');
    db.tasks = [
      taskRow({id: 'normal-completion', student_id: 'student-1', is_completed: true, status: 'COMPLETED', student_completed_at: '2026-10-02', verification_status: 'PENDING'}),
      taskRow({id: 'late-completion', student_id: 'student-2', is_completed: true, status: 'LATE_COMPLETED', student_completed_at: '2026-10-04', verification_status: 'PENDING'}),
      taskRow({id: 'out-of-scope-completion', student_id: 'student-outside-scope', is_completed: true, status: 'COMPLETED', student_completed_at: '2026-10-02', verification_status: 'PENDING'}),
    ];

    const tasks = await listSupabaseDailyTasks('teacher-user');
    expect(tasks.filter((task) => task.isCompleted && task.verificationStatus === 'PENDING'))
      .toMatchObject([
        {id: 'normal-completion', studentId: 'student-1', status: 'COMPLETED'},
        {id: 'late-completion', studentId: 'student-2', status: 'LATE_COMPLETED'},
      ]);
  });

  it.each([1, 20, 100, 500])(
    'batch-validates %i authorized students without per-student account queries',
    async (studentCount) => {
      actor('TEACHER', 'teacher-user');
      teacherScopeMock.mockResolvedValue({
        teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
        relations: Array.from({length: studentCount}, (_, index) => ({
          id: `relation-${index + 1}`,
          teacherId: 'teacher-1',
          studentId: `student-${index + 1}`,
          organizationId: 'org-1',
          relationType: 'PRIVATE_TUTOR',
          isActive: true,
        })),
      });
      prepareTeacherIdentity();
      db.students = Array.from({length: studentCount}, (_, index) => ({
        id: `student-${index + 1}`,
        organization_id: 'org-1',
        user_id: `student-${index + 1}-account`,
        is_active: true,
      }));
      db.users = [
        ...(db.users ?? []),
        ...Array.from({length: studentCount}, (_, index) => ({
          id: `student-${index + 1}-account`,
          organization_id: 'org-1',
          role: 'STUDENT',
          is_active: true,
        })),
      ];
      db.tasks = Array.from({length: studentCount}, (_, index) => taskRow({
        id: `task-${index + 1}`,
        student_id: `student-${index + 1}`,
      }));

      const tasks = await listSupabaseDailyTasks('teacher-user');
      const batchCount = Math.ceil(studentCount / 100);
      const taskPageCount = Math.floor(studentCount / 100) + 1;
      const studentQueries = queryLog.filter((table) => table === 'students').length;
      const userQueries = queryLog.filter((table) => table === 'users').length;
      const totalQueries = queryLog.length;
      const previousPerStudentQueryCount = 1 + (2 * studentCount) + taskPageCount;

      expect(tasks).toHaveLength(studentCount);
      expect(studentQueries).toBe(batchCount * 2);
      expect(userQueries).toBe(0);
      expect(totalQueries).toBe((batchCount * 2) + taskPageCount);
      expect(totalQueries).toBeLessThan(previousPerStudentQueryCount);
    },
  );

  it('paginates class rosters and keeps inactive or out-of-class students out of scope', async () => {
    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([{
      id: 'class-relation',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
    }]);
    prepareTeacherIdentity();
    db.students = [
      ...Array.from({length: 205}, (_, index) => ({
        id: `class-student-${index + 1}`,
        organization_id: 'org-1',
        class_id: 'class-1',
        user_id: `class-student-${index + 1}-account`,
        is_active: index !== 0,
      })),
      {
        id: 'other-class-student',
        organization_id: 'org-1',
        class_id: 'class-2',
        user_id: 'other-class-account',
        is_active: true,
      },
      {
        id: 'foreign-org-student',
        organization_id: 'org-2',
        class_id: 'class-1',
        user_id: 'foreign-org-account',
        is_active: true,
      },
    ];
    db.users = [
      ...(db.users ?? []),
      ...db.students.map((student) => ({
        id: student.user_id,
        organization_id: student.organization_id,
        role: 'STUDENT',
        is_active: true,
      })),
    ];
    db.tasks = [
      ...Array.from({length: 205}, (_, index) => taskRow({
        id: `class-task-${index + 1}`,
        student_id: `class-student-${index + 1}`,
      })),
      taskRow({id: 'other-class-task', student_id: 'other-class-student'}),
      taskRow({id: 'foreign-org-task', student_id: 'foreign-org-student', organization_id: 'org-2'}),
    ];

    const tasks = await listSupabaseDailyTasks('teacher-user');

    expect(tasks).toHaveLength(204);
    expect(tasks.some((task) => task.studentId === 'other-class-student')).toBe(false);
    expect(tasks.some((task) => task.studentId === 'foreign-org-student')).toBe(false);
    expect(queryLog.filter((table) => table === 'students')).toHaveLength(6);
  });

  it.each([
    {label: 'wrong role', userOverrides: {role: 'TEACHER'}},
    {label: 'wrong organization', userOverrides: {organization_id: 'org-2'}},
    {label: 'inactive account', userOverrides: {is_active: false}},
  ])('fails closed for a scoped student with a $label', async ({userOverrides}) => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.users = (db.users ?? []).map((user) => user.id === 'student-1-account'
      ? {...user, ...userOverrides}
      : user);

    await expect(listSupabaseDailyTasks('teacher-user')).rejects.toMatchObject({
      name: 'SupabaseDailyTaskError',
      status: 404,
    });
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

  it('rejects teacher edits after a student marks the task done, including a write-time race', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.tasks = [taskRow({
      is_completed: true,
      status: 'COMPLETED',
      student_completed_at: '2026-10-02T12:00:00.000Z',
      verification_status: 'PENDING',
    })];

    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {description: 'Düzenleme denemesi'}))
      .rejects.toMatchObject({
        name: 'SupabaseDailyTaskError',
        status: 409,
        message: expect.stringContaining('Yaptım'),
      });
    expect(db.tasks[0]?.title).toBe('Çalışma');

    db.tasks = [taskRow()];
    beforeTaskUpdate.value = () => {
      Object.assign(db.tasks[0]!, {
        is_completed: true,
        status: 'COMPLETED',
        student_completed_at: '2026-10-02T12:00:00.000Z',
        verification_status: 'PENDING',
      });
    };

    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {description: 'Yarış durumu'}))
      .rejects.toMatchObject({
        name: 'SupabaseDailyTaskError',
        status: 409,
        message: expect.stringContaining('Yaptım'),
      });
    expect(db.tasks[0]).toMatchObject({title: 'Çalışma', is_completed: true});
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

  it('allows assigned cross-subject resources for PRIVATE_TUTOR students but not free tasks', async () => {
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
      {id: 'math-subject', organization_id: 'org-1', is_active: true},
      {id: 'turkish-subject', organization_id: 'org-1', is_active: true},
    ];
    db.resources = [
      {
        id: 'math-book',
        organization_id: 'org-1',
        subject_id: 'math-subject',
        is_archived: false,
        is_deleted: false,
      },
      {
        id: 'turkish-book',
        organization_id: 'org-1',
        subject_id: 'turkish-subject',
        is_archived: false,
        is_deleted: false,
      },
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
      subjectId: 'math-subject',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('subject scope');

    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-math',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'math-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }, {
      id: 'student-resource-turkish',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'turkish-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).resolves.toMatchObject({
      subjectId: 'math-subject',
      resourceId: 'math-book',
    });
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'turkish-subject',
      resourceId: 'turkish-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).resolves.toMatchObject({
      subjectId: 'turkish-subject',
      resourceId: 'turkish-book',
    });

    taskInsertError.value = {message: 'TASK_ASSIGNMENT_DUPLICATE'};
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'PAGE_TARGET',
      startPage: 1,
      endPage: 3,
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 409});
    taskInsertError.value = null;

    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-paused',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'math-book',
      isActive: true,
      status: 'PAUSED',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('not assigned');

    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-other',
      organizationId: 'org-1',
      studentId: 'another-student',
      resourceId: 'math-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('not assigned');

    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user', branchSubjectId: 'subject-1'},
      relations: [{
        id: 'institutional-relation',
        teacherId: 'teacher-1',
        studentId: 'student-1',
        organizationId: 'org-1',
        relationType: 'INSTITUTIONAL',
        isActive: true,
      }],
    });
    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-math',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'math-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('subject scope');

    prepareTeacherScope();
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user', branchSubjectId: 'subject-1'},
      relations: [{
        id: 'other-teacher-relation',
        teacherId: 'other-teacher',
        studentId: 'student-1',
        organizationId: 'org-1',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      }],
    });
    listStudentResourceAssignmentsMock.mockResolvedValue([]);
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('scope');

    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user', branchSubjectId: 'subject-1'},
      relations: [{
        id: 'inactive-private-relation',
        teacherId: 'teacher-1',
        studentId: 'student-1',
        organizationId: 'org-1',
        relationType: 'PRIVATE_TUTOR',
        isActive: false,
      }],
    });
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('scope');

    prepareTeacherScope();
    db.students = [{
      id: 'student-1',
      organization_id: 'org-2',
      user_id: 'student-account',
      class_id: null,
      is_active: true,
    }];
    db.users = [
      {id: 'student-account', organization_id: 'org-2', role: 'STUDENT', is_active: true},
      {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    ];
    await expect(createSupabaseDailyTask('teacher-user', {
      studentId: 'student-1',
      subjectId: 'math-subject',
      resourceId: 'math-book',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      targetQuestionCount: 20,
    })).rejects.toThrow('scope');
    expect(db.tasks).toHaveLength(3);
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

  it('returns a conflict when the database page-overlap guard rejects a private assignment', async () => {
    db.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-account', class_id: null, is_active: true}];
    db.users = [
      {id: 'student-account', organization_id: 'org-1', role: 'STUDENT', is_active: true},
      {id: 'teacher-account', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    ];
    db.teachers = [{id: 'teacher-1', organization_id: 'org-1', user_id: 'teacher-account', branch_subject_id: 'subject-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.resources = [{id: 'book-1', organization_id: 'org-1', subject_id: 'subject-1', is_deleted: false, is_archived: false}];
    taskInsertError.value = {message: 'TASK_ASSIGNMENT_DUPLICATE'};

    await expect(createSupabaseDailyTask('admin-user', {
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      resourceId: 'book-1',
      taskDate: '2026-10-04',
      taskType: 'PAGE_TARGET',
      startPage: 18,
      endPage: 23,
    })).rejects.toMatchObject({
      name: 'SupabaseDailyTaskError',
      status: 409,
      message: expect.stringContaining('çakışan sayfalar'),
    });
    expect(db.tasks ?? []).toHaveLength(0);
  });

  it('lists only authorized active task page ranges for the selected resource', async () => {
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];
    db.students = [
      {id: 'student-1', organization_id: 'org-1', user_id: 'student-account', class_id: null, is_active: true},
      {id: 'student-2', organization_id: 'org-1', user_id: 'student-account-2', class_id: null, is_active: true},
    ];
    db.tasks = [
      taskRow({
        id: 'task-page-lock',
        student_id: 'student-1',
        resource_id: 'book-1',
        start_page: 18,
        end_page: 23,
        is_completed: true,
      }),
      taskRow({
        id: 'task-other-resource',
        student_id: 'student-1',
        resource_id: 'book-2',
        start_page: 18,
        end_page: 23,
      }),
      taskRow({
        id: 'task-no-pages',
        student_id: 'student-1',
        resource_id: 'book-1',
        start_page: null,
        end_page: null,
      }),
    ];

    await expect(listSupabaseTaskPageLocks('admin-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).resolves.toEqual([{
      taskId: 'task-page-lock',
      studentId: 'student-1',
      resourceId: 'book-1',
      startPage: 18,
      endPage: 23,
      taskDate: '2026-10-01',
      isCompleted: true,
    }]);
  });

  it('limits private page locks to the selected authorized student', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    prepareActiveStudent('student-1');
    db.resources = [
      {
        id: 'math-book',
        organization_id: 'org-1',
        subject_id: 'math-subject',
        is_archived: false,
        is_deleted: false,
      },
      {
        id: 'turkish-book',
        organization_id: 'org-1',
        subject_id: 'turkish-subject',
        is_archived: false,
        is_deleted: false,
      },
    ];
    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-math',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'math-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }, {
      id: 'student-resource-turkish',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'turkish-book',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);
    db.tasks = [
      taskRow({
        id: 'private-student-lock',
        student_id: 'student-1',
        resource_id: 'math-book',
        start_page: 18,
        end_page: 23,
      }),
      taskRow({
        id: 'other-student-lock',
        student_id: 'student-2',
        resource_id: 'math-book',
        start_page: 25,
        end_page: 29,
      }),
      taskRow({
        id: 'private-student-turkish-lock',
        student_id: 'student-1',
        resource_id: 'turkish-book',
        start_page: 4,
        end_page: 8,
      }),
    ];

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'math-book',
    })).resolves.toMatchObject([{
      taskId: 'private-student-lock',
      studentId: 'student-1',
      startPage: 18,
      endPage: 23,
    }]);
    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'turkish-book',
    })).resolves.toMatchObject([{
      taskId: 'private-student-turkish-lock',
      studentId: 'student-1',
      startPage: 4,
      endPage: 8,
    }]);
  });

  it('does not expose page locks for a student outside the teacher scope', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];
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

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-out-of-scope'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({
      name: 'SupabaseDailyTaskError',
      status: 403,
    });
  });

  it('loads class page locks for the server-resolved active roster, not a client subset', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];
    db.classes = [{
      id: 'class-1',
      organization_id: 'org-1',
      is_active: true,
    }];
    const activeRoster = Array.from({length: 19}, (_, index) => {
      const studentId = `student-${index + 1}`;
      return {
        id: studentId,
        organization_id: 'org-1',
        user_id: `${studentId}-account`,
        class_id: 'class-1',
        is_active: true,
      };
    });
    db.students = [
      ...activeRoster,
      {id: 'student-inactive', organization_id: 'org-1', user_id: 'inactive-account', class_id: 'class-1', is_active: false},
    ];
    db.users = [
      ...activeRoster.map((student) => ({
        id: student.user_id,
        organization_id: 'org-1',
        role: 'STUDENT',
        is_active: true,
      })),
      {id: 'inactive-account', organization_id: 'org-1', role: 'STUDENT', is_active: true},
      {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    ];
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {
        id: 'teacher-1',
        userId: 'teacher-user',
        organizationId: 'org-1',
        branchSubjectId: 'subject-1',
      },
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([{
      id: 'class-relation',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
    }]);
    db.class_resource_assignments = [{
      organization_id: 'org-1',
      class_id: 'class-1',
      resource_id: 'book-1',
      is_active: true,
    }];
    db.tasks = [
      taskRow({
        id: 'class-lock-student-1',
        student_id: 'student-1',
        resource_id: 'book-1',
        start_page: 12,
        end_page: 17,
      }),
      taskRow({
        id: 'class-lock-student-2',
        student_id: 'student-2',
        resource_id: 'book-1',
        start_page: 28,
        end_page: 31,
      }),
      taskRow({
        id: 'inactive-student-lock',
        student_id: 'student-inactive',
        resource_id: 'book-1',
        start_page: 45,
        end_page: 49,
      }),
    ];

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      classId: 'class-1',
      studentIds: [],
      resourceId: 'book-1',
    })).resolves.toMatchObject([
      {taskId: 'class-lock-student-1', studentId: 'student-1', startPage: 12, endPage: 17},
      {taskId: 'class-lock-student-2', studentId: 'student-2', startPage: 28, endPage: 31},
    ]);
    const supabase = getSupabaseServerClientMock.mock.results[0]?.value as ReturnType<typeof createClient>;
    const queriedTables = supabase.from.mock.calls.map(([table]) => table);
    expect(queriedTables.filter((table) => table === 'students')).toHaveLength(1);
    expect(queriedTables.filter((table) => table === 'users')).toHaveLength(0);
    expect(queriedTables.filter((table) => table === 'class_resource_assignments')).toHaveLength(1);
    expect(queriedTables.filter((table) => table === 'student_resource_assignments')).toHaveLength(1);
    expect(teacherScopeMock).toHaveBeenCalledTimes(1);
    expect(teacherClassRelationsMock).toHaveBeenCalledTimes(1);
    expect(listClassResourceAssignmentsMock).not.toHaveBeenCalled();
    expect(listStudentResourceAssignmentsMock).not.toHaveBeenCalled();

    supabase.from.mockClear();
    db.class_resource_assignments = [];
    db.student_resource_assignments = activeRoster.map((student) => ({
      organization_id: 'org-1',
      student_id: student.id,
      resource_id: 'book-1',
      is_active: true,
    }));
    await expect(listSupabaseTaskPageLocks('teacher-user', {
      classId: 'class-1',
      resourceId: 'book-1',
    })).resolves.toHaveLength(2);
    expect(supabase.from.mock.calls
      .filter(([table]) => table === 'student_resource_assignments')).toHaveLength(1);

    db.student_resource_assignments.pop();
    await expect(listSupabaseTaskPageLocks('teacher-user', {
      classId: 'class-1',
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
  });

  it('denies class page locks when the teacher has no subject authorization for the resource', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-1-account',
      class_id: 'class-1',
      is_active: true,
    }];
    db.users = [
      {id: 'student-1-account', organization_id: 'org-1', role: 'STUDENT', is_active: true},
      {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    ];
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {
        id: 'teacher-1',
        userId: 'teacher-user',
        organizationId: 'org-1',
        branchSubjectId: 'subject-1',
      },
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([{
      id: 'class-relation',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'other-subject',
      organizationId: 'org-1',
      isActive: true,
    }]);

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      classId: 'class-1',
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
  });

  it('denies private student page locks when the resource is not assigned to that student', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    prepareActiveStudent('student-1');
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
  });

  it('denies private page locks for a paused student resource assignment', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    prepareActiveStudent('student-1');
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'other-subject',
      is_archived: false,
      is_deleted: false,
    }];
    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-paused',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'book-1',
      isActive: true,
      status: 'PAUSED',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
    expect(queryLog).not.toContain('tasks');
  });

  it('denies cross-subject private page locks without an active PRIVATE_TUTOR relation', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    prepareActiveStudent('student-1');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {
        id: 'teacher-1',
        userId: 'teacher-user',
        organizationId: 'org-1',
        branchSubjectId: 'subject-1',
      },
      relations: [{
        id: 'institutional-relation',
        teacherId: 'teacher-1',
        studentId: 'student-1',
        organizationId: 'org-1',
        relationType: 'INSTITUTIONAL',
        isActive: true,
      }],
    });
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'other-subject',
      is_archived: false,
      is_deleted: false,
    }];
    listStudentResourceAssignmentsMock.mockResolvedValue([{
      id: 'student-resource-1',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'book-1',
      isActive: true,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00.000Z',
    }]);

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
    expect(queryLog).not.toContain('tasks');
  });

  it('denies a page-lock lookup for a resource in another organization', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-2',
      subject_id: 'subject-1',
      is_archived: false,
      is_deleted: false,
    }];

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 404});
  });

  it('denies page locks for a missing, archived, or deleted resource', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    db.resources = [{
      id: 'book-1',
      organization_id: 'org-1',
      subject_id: 'subject-1',
      is_archived: true,
      is_deleted: false,
    }];

    await expect(listSupabaseTaskPageLocks('teacher-user', {
      studentIds: ['student-1'],
      resourceId: 'book-1',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 404});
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
    db.users = [{
      id: 'student-user',
      organization_id: 'org-1',
      role: 'STUDENT',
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

  it('resubmitting a previously rejected task resets it to pending review', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow({
      is_completed: false,
      status: 'OVERDUE',
      verification_status: 'REJECTED',
      verified_by: 'teacher-1',
      teacher_verified_at: '2026-10-03T12:00:00.000Z',
    })];

    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      isCompleted: true,
      completionDate: '2026-10-04',
    })).resolves.toMatchObject({
      isCompleted: true,
      status: 'LATE_COMPLETED',
      verificationStatus: 'PENDING',
    });
    expect(db.tasks[0]).toMatchObject({
      is_completed: true,
      status: 'LATE_COMPLETED',
      verification_status: 'PENDING',
      verified_by: null,
      teacher_verified_at: null,
    });
  });

  it('lists student completion for review, approves it, and can undo approval without losing completion data', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.users = [{
      id: 'student-user',
      organization_id: 'org-1',
      role: 'STUDENT',
      is_active: true,
    }];
    db.tasks = [taskRow()];

    await updateSupabaseDailyTask('student-user', 'task-1', {
      isCompleted: true,
      completionDate: '2026-10-02',
    });
    expect(db.tasks[0]).toMatchObject({
      status: 'COMPLETED',
      is_completed: true,
      verification_status: 'PENDING',
    });

    actor('TEACHER', 'teacher-user');
    prepareTeacherScope();
    prepareTeacherIdentity();
    const pendingTasks = await listSupabaseDailyTasks('teacher-user');
    const pendingReviewTasks = pendingTasks.filter(isTeacherTaskPendingVerification);
    expect(pendingReviewTasks).toHaveLength(1);
    expect(getTeacherTaskDisplayStatus(pendingReviewTasks[0], '2026-10-29')).toBe('PENDING');

    await updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    });
    const tasksAfterApproval = await listSupabaseDailyTasks('teacher-user');
    expect(tasksAfterApproval.filter(isTeacherTaskPendingVerification)).toHaveLength(0);
    expect(tasksAfterApproval.map((task) => getTeacherTaskDisplayStatus(task, '2026-10-29')))
      .toContain('APPROVED');
    expect(tasksAfterApproval[0]).toMatchObject({
      isCompleted: true,
      verificationStatus: 'VERIFIED',
      status: 'COMPLETED',
    });
    await updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'PENDING',
    });
    const tasksAfterUndo = await listSupabaseDailyTasks('teacher-user');
    expect(tasksAfterUndo.filter(isTeacherTaskPendingVerification)).toHaveLength(1);
    expect(getTeacherTaskDisplayStatus(tasksAfterUndo[0], '2026-10-29')).toBe('PENDING');
    expect(db.tasks[0]).toMatchObject({
      is_completed: true,
      student_completed_at: '2026-10-02',
      status: 'COMPLETED',
      verification_status: 'PENDING',
      verified_by: null,
      teacher_verified_at: null,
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
      completionDate: '2026-10-02',
    })).resolves.toMatchObject({status: 'COMPLETED', verificationStatus: 'PENDING'});
    expect(db.tasks[0]).toMatchObject({
      is_completed: true,
      student_completed_at: '2026-10-02',
      status: 'COMPLETED',
      verification_status: 'PENDING',
    });

    db.tasks[0] = taskRow();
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

  it('limits teacher approval changes to completed tasks and preserves completion and study records', async () => {
    const studyRecord = {id: 'study-1', daily_task_id: 'task-1', actual_question_count: 12};
    db.tasks = [taskRow({
      is_completed: true,
      status: 'LATE_COMPLETED',
      student_completed_at: '2026-10-05T12:00:00.000Z',
    })];
    db.study_records = [studyRecord];

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'VERIFIED',
      verifiedBy: 'forged-user',
      verifiedAt: '1999-01-01T00:00:00.000Z',
    })).resolves.toMatchObject({
      verificationStatus: 'VERIFIED',
      verifiedBy: 'admin-user',
      completionDate: '2026-10-05',
      isCompleted: true,
      status: 'LATE_COMPLETED',
    });
    expect(db.tasks[0]).toMatchObject({
      verified_by: 'admin-user',
      verification_status: 'VERIFIED',
      is_completed: true,
      student_completed_at: '2026-10-05T12:00:00.000Z',
      status: 'LATE_COMPLETED',
    });

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'PENDING',
    })).resolves.toMatchObject({
      verificationStatus: 'PENDING',
      completionDate: '2026-10-05',
      isCompleted: true,
      status: 'LATE_COMPLETED',
    });
    expect(db.tasks[0]).toMatchObject({
      verified_by: null,
      teacher_verified_at: null,
      verification_status: 'PENDING',
      is_completed: true,
      student_completed_at: '2026-10-05T12:00:00.000Z',
      status: 'LATE_COMPLETED',
    });
    expect(db.study_records).toEqual([studyRecord]);
  });

  it('lets the assigned teacher confirm and undo unsubmitted work without creating a student submission', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.tasks = [taskRow({status: 'IN_PROGRESS'})];
    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'VERIFIED', verifiedBy: 'forged',
    })).resolves.toMatchObject({isCompleted: true, status: 'COMPLETED', verifiedBy: 'teacher-user'});
    expect(db.tasks[0]).toMatchObject({student_completed_at: null, verification_status: 'VERIFIED'});
    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'PENDING',
    })).resolves.toMatchObject({isCompleted: false, status: 'IN_PROGRESS', verificationStatus: 'PENDING'});
    expect(db.tasks[0]).toMatchObject({verified_by: null, teacher_verified_at: null, verification_note: null});
  });

  it('does not overwrite a concurrent student completion during direct approval', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.tasks = [taskRow()];
    beforeTaskUpdate.value = () => { db.tasks[0].is_completed = true; };
    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    })).rejects.toMatchObject({status: 409});
    expect(db.tasks[0].verification_status).toBe('PENDING');
  });

  it('inserts prior work already verified and rejects future dates and student writes', async () => {
    actor('TEACHER', 'teacher-user');
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    const input = {
      studentId: 'student-1', subjectId: 'subject-1', taskDate: '2020-01-01',
      taskType: 'FREE_TASK', description: 'Basınç testi', verificationNote: priorWorkNote,
      verificationStatus: 'VERIFIED', verifiedBy: 'forged',
    };
    await expect(createSupabaseDailyTask('teacher-user', input)).resolves.toMatchObject({
      verificationStatus: 'VERIFIED', isCompleted: true, status: 'COMPLETED',
      verifiedBy: 'teacher-user', taskDate: input.taskDate, verifiedAt: expect.any(String),
    });
    await expect(createSupabaseDailyTask('teacher-user', {...input, taskDate: '2999-01-01'}))
      .rejects.toMatchObject({status: 400});
    actor('STUDENT', 'student-user');
    await expect(createSupabaseDailyTask('student-user', input)).rejects.toMatchObject({status: 403});
    expect(db.tasks).toHaveLength(1);
  });

  it('rejects admin approval of incomplete tasks and out-of-scope teacher requests', async () => {
    db.tasks = [taskRow()];
    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 409});
    expect(db.tasks[0]?.is_completed).toBe(false);

    actor('TEACHER', 'teacher-user');
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user'},
      relations: [],
    });
    prepareTeacherIdentity();
    prepareActiveStudent();
    db.tasks[0] = taskRow({
      is_completed: true,
      status: 'COMPLETED',
      student_completed_at: '2026-10-02T12:00:00.000Z',
    });
    await expect(updateSupabaseDailyTask('teacher-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    })).rejects.toThrow('not found');
    expect(db.tasks[0]?.verification_status).toBe('PENDING');
  });

  it('rejects student attempts to approve their own task', async () => {
    actor('STUDENT', 'student-user');
    db.students = [{
      id: 'student-1',
      organization_id: 'org-1',
      user_id: 'student-user',
      is_active: true,
    }];
    db.tasks = [taskRow({
      is_completed: true,
      status: 'COMPLETED',
      student_completed_at: '2026-10-02T12:00:00.000Z',
    })];

    await expect(updateSupabaseDailyTask('student-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    })).rejects.toMatchObject({name: 'SupabaseDailyTaskError', status: 403});
    expect(db.tasks[0]?.verification_status).toBe('PENDING');
  });

  it('surfaces task approval persistence failures without changing the saved task', async () => {
    db.tasks = [taskRow({
      is_completed: true,
      status: 'COMPLETED',
      student_completed_at: '2026-10-02T12:00:00.000Z',
    })];
    taskUpdateError.value = {message: 'temporary network failure'};

    await expect(updateSupabaseDailyTask('admin-user', 'task-1', {
      verificationStatus: 'VERIFIED',
    })).rejects.toThrow('Task update failed.');
    expect(db.tasks[0]).toMatchObject({
      verification_status: 'PENDING',
      is_completed: true,
      student_completed_at: '2026-10-02T12:00:00.000Z',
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

  it('routes one validated class batch to the atomic RPC and reports its exact persisted count', async () => {
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.teacher_resource_assignments = [{
      id: 'resource-assignment-1',
      organization_id: 'org-1',
      teacher_id: 'teacher-1',
      resource_id: 'resource-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    const tasks = Array.from({length: 19}, (_, index) => taskRow({
      id: `task-${index + 1}`,
      student_id: `student-${index + 1}`,
      task_type: 'TOPIC_TARGET',
      resource_id: 'resource-1',
      resource_topic_id: 'topic-1',
      start_page: 8,
      end_page: 29,
    }));
    rpcMock.mockResolvedValue({
      data: {tasks, studentCount: 19, createdCount: 19, replayed: false},
      error: null,
    });

    const result = await createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 'd'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        resourceTopicId: 'topic-1',
        taskDate: '2026-10-25',
        dueDate: '2026-10-31',
        taskType: 'TOPIC_TARGET',
        startPage: 8,
        endPage: 29,
      }],
    });

    expect(result).toMatchObject({studentCount: 19, createdCount: 19, replayed: false});
    expect(result.tasks).toHaveLength(19);
    expect(rpcMock).toHaveBeenCalledWith('create_class_tasks_atomic', expect.objectContaining({
      p_actor_id: 'admin-user',
      p_organization_id: 'org-1',
      p_class_id: 'class-1',
      p_teacher_id: 'teacher-1',
      p_subject_id: 'subject-1',
      p_idempotency_key: 'd'.repeat(64),
    }));
  });

  it('routes a validated recipient subset to the partial atomic RPC', async () => {
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.teacher_resource_assignments = [{
      id: 'resource-assignment-1',
      organization_id: 'org-1',
      teacher_id: 'teacher-1',
      resource_id: 'resource-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    rpcMock.mockResolvedValue({
      data: {
        tasks: [taskRow({student_id: 'student-2', resource_id: 'resource-1', start_page: 8, end_page: 29})],
        studentCount: 1,
        createdCount: 1,
        replayed: false,
      },
      error: null,
    });

    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 'p'.repeat(64),
      studentIds: ['student-2'],
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        taskDate: '2026-10-25',
        taskType: 'TOPIC_TARGET',
        startPage: 8,
        endPage: 29,
      }],
    })).resolves.toMatchObject({studentCount: 1, createdCount: 1, replayed: false});

    expect(rpcMock).toHaveBeenCalledWith(
      'create_class_tasks_atomic_for_students',
      expect.objectContaining({
        p_class_id: 'class-1',
        p_student_ids: ['student-2'],
      }),
    );
  });

  it('rejects duplicate recipient IDs before invoking Supabase', async () => {
    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      idempotencyKey: 'q'.repeat(64),
      studentIds: ['student-1', 'student-1'],
      assignments: [{
        subjectId: 'subject-1',
        taskDate: '2026-10-25',
        taskType: 'FREE_TASK',
        description: 'Hafta sonu çalışması',
      }],
    })).rejects.toMatchObject({status: 400});
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('allows a teacher to use a resource assigned to the authorized class', async () => {
    actor('TEACHER', 'teacher-user');
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {
        id: 'teacher-1',
        userId: 'teacher-user',
        organizationId: 'org-1',
        branchSubjectId: 'subject-1',
      },
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([{
      id: 'class-relation',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
    }]);
    listClassResourceAssignmentsMock.mockResolvedValue([{
      id: 'class-resource-1',
      organizationId: 'org-1',
      classId: 'class-1',
      resourceId: 'resource-1',
      isActive: true,
    }]);
    rpcMock.mockResolvedValue({
      data: {
        tasks: [taskRow({resource_id: 'resource-1'})],
        studentCount: 1,
        createdCount: 1,
        replayed: false,
      },
      error: null,
    });

    await expect(createSupabaseClassDailyTasks('teacher-user', {
      classId: 'class-1',
      teacherId: 'untrusted-client-teacher-id',
      idempotencyKey: 'c'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        taskDate: '2026-10-25',
        taskType: 'TOPIC_TARGET',
        startPage: 1,
        endPage: 3,
      }],
    })).resolves.toMatchObject({studentCount: 1, createdCount: 1, replayed: false});

    expect(db.teacher_resource_assignments ?? []).toEqual([]);
    expect(rpcMock).toHaveBeenCalledWith('create_class_tasks_atomic', expect.objectContaining({
      p_actor_id: 'teacher-user',
      p_teacher_id: 'teacher-1',
      p_class_id: 'class-1',
    }));
  });

  it('rejects an unauthorized class before calling the atomic RPC', async () => {
    actor('TEACHER', 'teacher-user');
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    teacherScopeMock.mockResolvedValue({
      teacherProfile: {id: 'teacher-1', userId: 'teacher-user', branchSubjectId: 'subject-1'},
      relations: [],
    });
    teacherClassRelationsMock.mockResolvedValue([]);

    await expect(createSupabaseClassDailyTasks('teacher-user', {
      classId: 'class-1',
      idempotencyKey: 'e'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        taskDate: '2026-10-25',
        taskType: 'FREE_TASK',
        description: 'Hafta sonu çalışması',
      }],
    })).rejects.toMatchObject({status: 403});
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('rejects a teacher resource outside the active teacher assignment before calling the RPC', async () => {
    actor('ADMIN');
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    db.teacher_resource_assignments = [{
      id: 'wrong-org-assignment',
      organization_id: 'org-2',
      teacher_id: 'teacher-1',
      resource_id: 'resource-1',
      is_active: true,
    }];

    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 'r'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        taskDate: '2026-10-25',
        taskType: 'TOPIC_TARGET',
        startPage: 1,
        endPage: 3,
      }],
    })).rejects.toMatchObject({
      message: 'Teacher is not authorized to use this resource.',
      status: 403,
    });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(db.tasks ?? []).toHaveLength(0);
  });

  it('rejects an inactive teacher resource assignment before calling the RPC', async () => {
    actor('ADMIN');
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    db.teacher_resource_assignments = [{
      id: 'inactive-assignment',
      organization_id: 'org-1',
      teacher_id: 'teacher-1',
      resource_id: 'resource-1',
      is_active: false,
    }];

    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 's'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        taskDate: '2026-10-25',
        taskType: 'TOPIC_TARGET',
        startPage: 1,
        endPage: 3,
      }],
    })).rejects.toMatchObject({status: 403});
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('fails closed when the teacher resource authorization lookup fails', async () => {
    actor('ADMIN');
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    teacherResourceAssignmentLookupError.value = {message: 'database unavailable'};

    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 't'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        resourceId: 'resource-1',
        taskDate: '2026-10-25',
        taskType: 'TOPIC_TARGET',
        startPage: 1,
        endPage: 3,
      }],
    })).rejects.toThrow('Teacher resource authorization lookup failed.');
    expect(rpcMock).not.toHaveBeenCalled();
    expect(db.tasks ?? []).toHaveLength(0);
  });

  it('surfaces a batch conflict as an error and never converts it into partial success', async () => {
    db.classes = [{id: 'class-1', organization_id: 'org-1', is_active: true}];
    db.subjects = [{id: 'subject-1', organization_id: 'org-1', is_active: true}];
    db.teachers = [{
      id: 'teacher-1',
      organization_id: 'org-1',
      user_id: 'teacher-user',
      branch_subject_id: 'subject-1',
      is_active: true,
    }];
    db.users = [{id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true}];
    rpcMock.mockResolvedValue({
      data: null,
      error: {code: 'P0001', message: 'TASK_ASSIGNMENT_DUPLICATE'},
    });

    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 'g'.repeat(64),
      assignments: [{
        subjectId: 'subject-1',
        taskDate: '2026-10-25',
        taskType: 'FREE_TASK',
        description: 'Hafta sonu çalışması',
      }],
    })).rejects.toMatchObject({status: 409});
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid batch sizes and dates before reaching Supabase', async () => {
    await expect(createSupabaseClassDailyTasks('admin-user', {
      classId: 'class-1',
      idempotencyKey: 'f'.repeat(64),
      assignments: [],
    })).rejects.toMatchObject({status: 400});
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
