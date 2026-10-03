import {beforeEach, describe, expect, it, vi} from 'vitest';

const {tables, requests, mutations, failures, client} = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const tables: Record<string, Row[]> = {};
  const requests: {table: string; filters: [string, unknown][]; count: boolean}[] = [];
  const mutations = vi.fn(() => { throw new Error('Preview must not mutate.'); });
  const failures = new Map<string, {error: unknown; count?: number | null}>();
  const client = {
    from: vi.fn((table: string) => {
      const request = {table, filters: [] as [string, unknown][], count: false};
      requests.push(request);
      const result = () => {
        const rows = (tables[table] ?? []).filter((row) =>
          request.filters.every(([key, value]) => row[key] === value));
        return {data: rows, count: rows.length, error: null, ...failures.get(table)};
      };
      const query = {
        select: vi.fn((_columns: string, options?: {count?: string; head?: boolean}) => {
          request.count = options?.count === 'exact' && options.head === true;
          return query;
        }),
        eq: vi.fn((key: string, value: unknown) => {
          request.filters.push([key, value]);
          return query;
        }),
        maybeSingle: vi.fn(async () => {
          const response = result();
          return {...response, data: response.data[0] ?? null};
        }),
        insert: mutations, update: mutations, delete: mutations, upsert: mutations,
        then: (resolve: (value: ReturnType<typeof result>) => unknown) =>
          Promise.resolve(result()).then(resolve),
      };
      return query;
    }),
  };
  return {tables, requests, mutations, failures, client};
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
import {previewTeacherArchive} from './supabaseTeachersRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  requests.length = 0;
  failures.clear();
  for (const table of Object.keys(tables)) delete tables[table];
  tables.users = [
    {id: 'admin', organization_id: 'org-1', role: 'ADMIN', is_active: true},
    {id: 'teacher-user', organization_id: 'org-1', role: 'TEACHER', is_active: true},
    {id: 'student-user', organization_id: 'org-1', role: 'STUDENT', is_active: true},
  ];
  tables.teachers = [
    {id: 'teacher-1', user_id: 'teacher-user', organization_id: 'org-1', is_active: true},
    {id: 'foreign-teacher', user_id: 'foreign-user', organization_id: 'org-2', is_active: true},
  ];
  for (const table of ['teacher_class_relations', 'teacher_student_relations', 'teacher_resource_assignments', 'tasks']) {
    tables[table] = [
      {id: 'active', organization_id: 'org-1', teacher_id: 'teacher-1', is_active: true, relation_type: 'INSTITUTIONAL'},
      {id: 'inactive', organization_id: 'org-1', teacher_id: 'teacher-1', is_active: false, relation_type: 'PRIVATE_TUTOR'},
      {id: 'foreign', organization_id: 'org-2', teacher_id: 'teacher-1', is_active: true, relation_type: 'PRIVATE_TUTOR'},
      {id: 'other', organization_id: 'org-1', teacher_id: 'other-teacher', is_active: true, relation_type: 'PRIVATE_TUTOR'},
    ];
  }
  tables.teacher_student_relations.push({
    id: 'private', organization_id: 'org-1', teacher_id: 'teacher-1', is_active: true, relation_type: 'PRIVATE_TUTOR',
  });
});

describe('Supabase teacher archive preview', () => {
  it('counts only actual deactivations and explicitly preserves relations/tasks without page attribution', async () => {
    const before = JSON.stringify(tables);
    const preview = await previewTeacherArchive('admin', 'teacher-1');
    expect(preview).toEqual({
      operation: 'TEACHER_ARCHIVE', organizationId: 'org-1', teacherId: 'teacher-1',
      targetCount: 3, protectedPrivateTutorCount: 1, planToken: '', blocked: false,
      teacherArchiveEffects: {
        deactivated: {users: 1, teachers: 1, activeTeacherClassRelations: 1},
        preserved: {
          activeInstitutionalRelations: 1, activePrivateTutorRelations: 1,
          activeTeacherResourceAssignments: 1, tasks: 2,
        },
        completedPagesAttribution: 'UNAVAILABLE',
      },
    });
    expect(mutations).not.toHaveBeenCalled();
    expect(JSON.stringify(tables)).toBe(before);
    expect(client.from).not.toHaveBeenCalledWith('completed_pages');
    expect(preview).not.toHaveProperty('dependencyCounts');
    expect(preview).not.toHaveProperty('protectedRecords');
    const counts = requests.filter((request) => request.count);
    expect(counts).toHaveLength(5);
    for (const request of counts) {
      expect(request.filters).toContainEqual(['organization_id', 'org-1']);
      expect(request.filters).toContainEqual(['teacher_id', 'teacher-1']);
    }
    expect(counts.find((request) => request.table === 'tasks')?.filters).toHaveLength(2);
    expect(client.from).not.toHaveBeenCalledWith('daily_tasks');
  });

  it('counts preserved tasks from the authoritative table without including another teacher or tenant', async () => {
    expect(tables.tasks).toHaveLength(4);
    const preview = await previewTeacherArchive('admin', 'teacher-1');
    expect(preview.teacherArchiveEffects?.preserved.tasks).toBe(2);
    const taskCounts = requests.filter((request) => request.table === 'tasks' && request.count);
    expect(taskCounts).toEqual([{
      table: 'tasks',
      count: true,
      filters: [['organization_id', 'org-1'], ['teacher_id', 'teacher-1']],
    }]);
    expect(client.from).not.toHaveBeenCalledWith('daily_tasks');
    expect(mutations).not.toHaveBeenCalled();
  });

  it.each(['teacher-user', 'student-user'])('blocks %s using the real server actor authorization', async (actorId) => {
    await expect(previewTeacherArchive(actorId, 'teacher-1')).rejects.toThrow('ADMIN role required.');
    expect(requests.map((request) => request.table)).toEqual(['users']);
    expect(mutations).not.toHaveBeenCalled();
  });

  it('rejects foreign teacher IDs before reading dependencies', async () => {
    await expect(previewTeacherArchive('admin', 'foreign-teacher')).rejects.toThrow(
      "Teacher was not found in the ADMIN's organization.",
    );
    expect(requests).toHaveLength(2);
    expect(requests[1].filters).toContainEqual(['organization_id', 'org-1']);
    expect(mutations).not.toHaveBeenCalled();
  });

  it.each(['teachers', 'users'])('rejects inactive %s just like archive execution', async (table) => {
    const row = tables[table].find((row) => row.id === (table === 'teachers' ? 'teacher-1' : 'teacher-user'))!;
    row.is_active = false;
    await expect(previewTeacherArchive('admin', 'teacher-1')).rejects.toThrow('Only active teachers');
    expect(requests.some((request) => request.count)).toBe(false);
  });

  it.each(['teacher_class_relations', 'teacher_student_relations', 'teacher_resource_assignments', 'tasks'])(
    'fails explicitly when %s cannot be read', async (table) => {
      failures.set(table, {error: {message: 'database unavailable'}});
      await expect(previewTeacherArchive('admin', 'teacher-1')).rejects.toThrow('dependency count failed');
      expect(mutations).not.toHaveBeenCalled();
    },
  );

  it('does not turn an unavailable count into an empty successful preview', async () => {
    failures.set('tasks', {error: null, count: null});
    await expect(previewTeacherArchive('admin', 'teacher-1')).rejects.toThrow('dependency count failed');
  });
});
