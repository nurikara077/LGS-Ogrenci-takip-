import {beforeEach, describe, expect, it, vi} from 'vitest';

const {tables, getSupabaseServerClientMock, requireSupabaseActorMock, assignmentsMock} = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  assignmentsMock: vi.fn(),
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: requireSupabaseActorMock}));
vi.mock('./studentResourceAssignments.js', () => ({
  listAuthorizedStudentResourceAssignments: assignmentsMock,
}));

import {
  listSupabaseCompletedPages,
  recomputeSupabaseCompletedPages,
} from './supabaseCompletedPagesRepository.js';

class Query {
  private operation: 'select' | 'upsert' | 'delete' = 'select';
  private payload: Array<Record<string, unknown>> = [];
  private filters: Array<[string, unknown]> = [];
  private memberships: Array<[string, unknown[]]> = [];
  private notNull: string[] = [];
  private limitCount = Number.MAX_SAFE_INTEGER;
  private start = 0;
  private end = Number.MAX_SAFE_INTEGER;

  constructor(private readonly table: string) {}

  select() { return this; }
  eq(column: string, value: unknown) { this.filters.push([column, value]); return this; }
  in(column: string, values: unknown[]) { this.memberships.push([column, values]); return this; }
  not(column: string, operator: string, value: unknown) {
    if (operator === 'is' && value === null) this.notNull.push(column);
    return this;
  }
  order() { return this; }
  range(start: number, end: number) { this.start = start; this.end = end; return this; }
  limit(count: number) { this.limitCount = count; return this; }
  upsert(rows: Array<Record<string, unknown>>) { this.operation = 'upsert'; this.payload = rows; return this; }
  delete() { this.operation = 'delete'; return this; }

  private matchingIndexes(rows: Array<Record<string, unknown>>): number[] {
    return rows.flatMap((row, index) =>
      this.filters.every(([column, value]) => row[column] === value)
      && this.memberships.every(([column, values]) => values.includes(row[column]))
      && this.notNull.every((column) => row[column] !== null)
        ? [index]
        : []);
  }

  private execute(): {data: unknown; error: null} {
    const rows = tables[this.table] ?? (tables[this.table] = []);
    const matching = this.matchingIndexes(rows);
    if (this.operation === 'delete') {
      const ids = new Set(matching.map((index) => rows[index]?.id));
      tables[this.table] = rows.filter((row) => !ids.has(row.id));
      return {data: null, error: null};
    }
    if (this.operation === 'upsert') {
      for (const row of this.payload) {
        const existing = rows.find((current) =>
          current.organization_id === row.organization_id
          && current.assignment_id === row.assignment_id
          && current.page_number === row.page_number);
        if (!existing) rows.push({...row, created_at: '2026-10-01T18:00:00.000Z'});
      }
      return {data: null, error: null};
    }
    return {
      data: matching.slice(this.start, Math.min(this.end + 1, this.start + this.limitCount))
        .map((index) => rows[index]),
      error: null,
    };
  }

  async maybeSingle() {
    const result = this.execute();
    const rows = Array.isArray(result.data) ? result.data : [result.data];
    return {data: rows[0] ?? null, error: null};
  }

  then(resolve: (value: {data: unknown; error: null}) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

function assignment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'assignment-1',
    organization_id: 'org-1',
    student_id: 'student-1',
    resource_id: 'resource-1',
    is_active: true,
    assigned_start_page: 1,
    assigned_end_page: 100,
    ...overrides,
  };
}

function studyRecord(id: string, startPage: number, endPage: number, isDeleted = false) {
  return {
    id,
    organization_id: 'org-1',
    student_id: 'student-1',
    resource_id: 'resource-1',
    is_deleted: isDeleted,
    start_page: startPage,
    end_page: endPage,
  };
}

function completedPage(pageNumber: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `scp-assignment-1-${pageNumber}`,
    organization_id: 'org-1',
    student_id: 'student-1',
    resource_id: 'resource-1',
    assignment_id: 'assignment-1',
    task_id: null,
    page_number: pageNumber,
    completed_at: '2026-10-01T18:00:00.000Z',
    ...overrides,
  };
}

function actor(role: 'ADMIN' | 'TEACHER' | 'STUDENT' = 'ADMIN', id = 'admin-1') {
  requireSupabaseActorMock.mockResolvedValue({id, organizationId: 'org-1', role, isActive: true});
}

function client() {
  return {from: vi.fn((table: string) => new Query(table))};
}

describe('Supabase completed pages repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(tables).forEach((key) => delete tables[key]);
    getSupabaseServerClientMock.mockReturnValue(client());
    actor();
    assignmentsMock.mockResolvedValue([{
      id: 'assignment-1',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'resource-1',
      isActive: true,
    }]);
  });

  it('reads only actor-authorized assignment pages and maps the production row shape', async () => {
    tables.completed_pages = [
      completedPage(10, {completed_at: '2026-10-01T20:00:00+02:00'}),
      completedPage(10, {
        id: 'other-assignment-page',
        assignment_id: 'assignment-2',
      }),
      completedPage(11, {
        id: 'other-organization-page',
        organization_id: 'org-other',
        assignment_id: 'assignment-other',
      }),
    ];

    await expect(listSupabaseCompletedPages('admin-1')).resolves.toEqual([{
      id: 'scp-assignment-1-10',
      studentResourceId: 'assignment-1',
      studentId: 'student-1',
      pageNumber: 10,
      completedAt: '2026-10-01T20:00:00+02:00',
    }]);
    expect(assignmentsMock).toHaveBeenCalledWith('admin-1');
  });

  it('limits student and teacher reads to assignments authorized for their actor scope', async () => {
    tables.completed_pages = [
      completedPage(10),
      completedPage(20, {
        id: 'unauthorized-assignment-page',
        assignment_id: 'assignment-2',
        student_id: 'student-2',
      }),
    ];

    actor('STUDENT', 'student-user');
    assignmentsMock.mockResolvedValue([{
      id: 'assignment-1',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'resource-1',
      isActive: true,
    }]);
    await expect(listSupabaseCompletedPages('student-user')).resolves.toHaveLength(1);

    actor('TEACHER', 'teacher-1');
    assignmentsMock.mockResolvedValue([{
      id: 'assignment-1',
      organizationId: 'org-1',
      studentId: 'student-1',
      resourceId: 'resource-1',
      isActive: true,
    }]);
    await expect(listSupabaseCompletedPages('teacher-1')).resolves.toHaveLength(1);
    expect(assignmentsMock).toHaveBeenLastCalledWith('teacher-1');
  });

  it('returns no rows for an actor with no authorized assignments', async () => {
    actor('TEACHER', 'teacher-1');
    assignmentsMock.mockResolvedValue([]);
    tables.completed_pages = [completedPage(10)];

    await expect(listSupabaseCompletedPages('teacher-1')).resolves.toEqual([]);
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('rejects teachers from projection writes', async () => {
    actor('TEACHER', 'teacher-1');
    await expect(recomputeSupabaseCompletedPages('teacher-1', 'student-1', 'resource-1'))
      .rejects.toThrow('Teachers cannot recompute completed pages.');
  });

  it('materializes a clipped inclusive 10-15 range with a null task and is idempotent', async () => {
    tables.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-user', is_active: true}];
    tables.resources = [{id: 'resource-1', organization_id: 'org-1'}];
    tables.student_resource_assignments = [assignment({assigned_start_page: 10, assigned_end_page: 15})];
    tables.study_records = [studyRecord('record-1', 8, 18)];

    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages?.map((row) => row.page_number)).toEqual([10, 11, 12, 13, 14, 15]);
    expect(tables.completed_pages?.every((row) => row.task_id === null)).toBe(true);

    const firstRows = structuredClone(tables.completed_pages);
    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages).toEqual(firstRows);
  });

  it('materializes recorded pages for an assignment without a page scope', async () => {
    tables.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-user', is_active: true}];
    tables.resources = [{id: 'resource-1', organization_id: 'org-1'}];
    tables.student_resource_assignments = [assignment({assigned_start_page: 0, assigned_end_page: 0})];
    tables.study_records = [studyRecord('record-1', 4, 8)];

    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');

    expect(tables.completed_pages?.map((row) => row.page_number)).toEqual([4, 5, 6, 7, 8]);
  });

  it('unions overlapping active records and removes only pages no longer supported', async () => {
    tables.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-user', is_active: true}];
    tables.resources = [{id: 'resource-1', organization_id: 'org-1'}];
    tables.student_resource_assignments = [assignment({assigned_start_page: 10, assigned_end_page: 18})];
    tables.study_records = [studyRecord('record-a', 10, 15), studyRecord('record-b', 13, 18)];

    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages?.map((row) => row.page_number)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18]);

    tables.study_records[0]!.is_deleted = true;
    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages?.map((row) => row.page_number)).toEqual([13, 14, 15, 16, 17, 18]);

    tables.study_records[1]!.is_deleted = true;
    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages).toEqual([]);
  });

  it('preserves completed_at for unchanged projection rows', async () => {
    tables.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-user', is_active: true}];
    tables.resources = [{id: 'resource-1', organization_id: 'org-1'}];
    tables.student_resource_assignments = [assignment({assigned_start_page: 10, assigned_end_page: 12})];
    tables.study_records = [studyRecord('record-1', 10, 12)];
    tables.completed_pages = [completedPage(10, {completed_at: '2026-09-21T08:30:00.000Z'})];

    await recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1');
    expect(tables.completed_pages?.find((row) => row.page_number === 10)?.completed_at)
      .toBe('2026-09-21T08:30:00.000Z');
    expect(tables.completed_pages?.map((row) => row.page_number)).toEqual([10, 11, 12]);
  });

  it('refuses ambiguous active assignment scope and never trusts a different organization', async () => {
    tables.students = [{id: 'student-1', organization_id: 'org-1', user_id: 'student-user', is_active: true}];
    tables.resources = [{id: 'resource-1', organization_id: 'org-1'}];
    tables.student_resource_assignments = [
      assignment(),
      assignment({id: 'assignment-2'}),
    ];
    await expect(recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1'))
      .rejects.toThrow('one active student-resource assignment');

    tables.student_resource_assignments = [assignment({organization_id: 'org-other'})];
    await expect(recomputeSupabaseCompletedPages('admin-1', 'student-1', 'resource-1'))
      .resolves.toBeUndefined();
    expect(tables.completed_pages).toBeUndefined();
  });
});
