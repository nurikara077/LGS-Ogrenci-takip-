import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractRows,
  SUPABASE_READ_CACHE_TTL_MS,
  SupabaseDataStore,
} from '../repositories/supabase/SupabaseDataStore';
import { LocalStorageDataStore } from '../repositories/local/LocalStorageDataStore';

function response(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: {get: () => 'application/json'},
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

describe('SupabaseDataStore', () => {
  const fallback = {} as LocalStorageDataStore;

  it.each([
    ['initial', 'create'], ['initial', 'delete'], ['scoped', 'create'], ['scoped', 'delete'],
  ])('does not restore stale %s snapshot cache after teacher-class %s', async (kind, operation) => {
    const scope = {role: 'INSTITUTE_ADMIN' as const, userId: 'admin-1', organizationId: 'kurum-1'};
    const relation = {id: 'tcr-1', teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1',
      organizationId: 'kurum-1', isActive: true, createdAt: '2026-10-02T10:00:00Z'};
    let current = operation === 'create' ? [] : [relation];
    let release!: () => void;
    const blocked = new Promise<void>(resolve => {release = resolve;});
    let reads = 0;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      if (body.action === 'teacher-class-relation-create' || body.action === 'teacher-class-relation-delete') {
        current = operation === 'create' ? [relation] : [];
        return response({success: true, data: relation});
      }
      const rows = [...current];
      if (++reads === 1) await blocked;
      return response({success: true, data: {
        scope, organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
        classes: [], subjects: [], resources: [], resourceTopics: [], teacherClassRelations: rows,
      }});
    }));
    const store = new SupabaseDataStore(fallback);
    const load = () => kind === 'initial' ? store.getInitialSnapshot(scope) : store.getScopedSnapshot(scope);
    const stale = load();
    if (operation === 'create') await store.teacherClassRelations.create(relation);
    else await store.teacherClassRelations.delete(relation.id);
    // A post-mutation read must not reuse the pre-mutation in-flight request.
    const fresh = await load();
    expect(fresh.teacherClassRelations).toEqual(current);
    release();
    await stale;
    expect((await load()).teacherClassRelations).toEqual(current);
    expect(reads).toBe(2);
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('retired transport iç içe liste yanıtlarını da satır dizisine dönüştürür', () => {
    expect(extractRows({ success: true, result: { rows: [{ id: 'student-1' }] } }))
      .toEqual([{ id: 'student-1' }]);
  });

  it('Kurumlar listesini mevcut Organization modeline dönüştürür', async () => {
    const fetchMock = vi.fn(() => response({ success: true, data: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.organizations.getAll()).resolves.toEqual([{
      id: 'org-1',
      name: 'Tarhan Koleji',
      code: 'TARHAN',
      logoUrl: undefined,
      createdAt: '1970-01-01T00:00:00.000Z',
    }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ action: 'list', entity: 'Kurumlar' }),
    }));
  });

  it('StudyRecord CRUD işlemlerini dedicated Supabase actionlarına yönlendirir', async () => {
    const record = {
      id: 'record-1',
      studentId: 'student-1',
      dailyTaskId: undefined,
      resourceId: undefined,
      recordDate: '2026-10-01',
      actualQuestionCount: 15,
      actualDurationMinutes: 25,
      completedStartPage: 10,
      completedEndPage: 14,
      studentNotes: 'Not',
      isDeleted: false,
      createdAt: '2026-10-02T09:00:00.000Z',
    };
    const requests: Record<string, unknown>[] = [];
    const fetchMock = vi.fn((_url: string, options?: RequestInit) => {
      requests.push(JSON.parse(String(options?.body)) as Record<string, unknown>);
      const action = (requests.at(-1)?.action);
      return response({success: true, data: action === 'study-record-list' ? [record] : record});
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.studyRecords.getAll()).resolves.toMatchObject([{id: 'record-1', recordDate: '2026-10-01'}]);
    await expect(store.studyRecords.getById('record-1')).resolves.toMatchObject({id: 'record-1'});
    await expect(store.studyRecords.create(record)).resolves.toMatchObject({id: 'record-1'});
    await expect(store.studyRecords.update('record-1', {actualQuestionCount: 20})).resolves.toMatchObject({
      actualQuestionCount: 15,
    });
    await expect(store.studyRecords.delete('record-1')).resolves.toBe(true);

    expect(requests.map((request) => request.action)).toEqual([
      'study-record-list',
      'study-record-get',
      'study-record-create',
      'study-record-update',
      'study-record-delete',
    ]);
    expect(requests.every((request) => !('entity' in request))).toBe(true);
  });

  it('scoped snapshotta Supabase teacher-resource alanlarını ve nullable assigned_by değerini map eder', async () => {
    const scope = {
      role: 'INSTITUTE_ADMIN' as const,
      userId: 'admin-1',
      organizationId: 'org-1',
    };
    const fetchMock = vi.fn((_url: string, _options?: RequestInit) => response({
      success: true,
      data: {
        scope,
        completedPagesSource: 'SUPABASE',
        studentCompletedPages: [{
          id: 'scp-assignment-1-10',
          organization_id: 'org-1',
          student_id: 'student-1',
          resource_id: 'resource-1',
          assignment_id: 'assignment-1',
          task_id: null,
          page_number: 10,
          completed_at: '2026-10-01T18:00:00.000Z',
        }],
        teacherResources: [{
          id: 'tr-1',
          organization_id: 'org-1',
          teacher_id: 'teacher-1',
          resource_id: 'resource-1',
          assigned_by: null,
          is_active: false,
          assigned_at: '2026-10-01T08:00:00.000Z',
          created_at: '2026-10-01T08:00:00.000Z',
          updated_at: '2026-10-01T08:00:00.000Z',
        }],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.getScopedSnapshot(scope)).resolves.toMatchObject({
      completedPagesSource: 'SUPABASE',
      studentCompletedPages: [{
        id: 'scp-assignment-1-10',
        studentResourceId: 'assignment-1',
        studentId: 'student-1',
        pageNumber: 10,
        completedAt: '2026-10-01T18:00:00.000Z',
      }],
      teacherResources: [{
        id: 'tr-1',
        organizationId: 'kurum-1',
        institutionId: 'kurum-1',
        teacherId: 'teacher-1',
        resourceId: 'resource-1',
        assignedBy: null,
        isActive: false,
      }],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1] && (fetchMock.mock.calls[0]?.[1] as RequestInit).body)))
      .toEqual({action: 'scopedSnapshot', scope});
  });

  it('reads standalone Completed Pages through Supabase and rejects direct page writes', async () => {
    const fetchMock = vi.fn(() => response({
      success: true,
      data: [{
        id: 'scp-assignment-1-10',
        assignment_id: 'assignment-1',
        student_id: 'student-1',
        resource_id: 'resource-1',
        page_number: 10,
        task_id: null,
        completed_at: '2026-10-01T18:00:00.000Z',
      }],
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.studentCompletedPages.getAll()).resolves.toMatchObject([{
      studentResourceId: 'assignment-1',
      studentId: 'student-1',
      pageNumber: 10,
      completedAt: '2026-10-01T18:00:00.000Z',
    }]);
    await expect(store.studentCompletedPages.create({
      studentResourceId: 'assignment-1',
      studentId: 'student-1',
      pageNumber: 11,
      completedAt: '2026-10-01T18:00:00.000Z',
    })).rejects.toThrow('create işlemi henüz desteklenmiyor');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({action: 'completed-page-list'}),
    }));
  });

  it('tek snapshot isteğiyle dokuz Google koleksiyonunu map eder', async () => {
    const fetchMock = vi.fn(() => response({
      success: true,
      data: {
        organizations: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }],
        users: [{ id: 'user-1', email: 'student@example.com', fullName: 'Student', role: 'STUDENT' }],
        studentProfiles: [{ id: 'sp-1', userId: 'user-1', sinifId: 'class-1' }],
        teacherProfiles: [{ id: 'tp-1', userId: 'teacher-1', bransDersId: 'sub-1' }],
        teacherClassRelations: [{ id: 'tcr-1', teacherId: 'tp-1', classId: 'class-1', subjectId: 'sub-1' }],
        classes: [{ id: 'class-1', kurumId: 'org-1', sinifAdi: '8-A', sinifSeviyesi: 8, akademikYil: '2026-2027', is_active: false }],
        subjects: [{ id: 'sub-1', name: 'Matematik', code: 'MAT' }],
        resources: [{ id: 'resource-1', dersId: 'sub-1', baslik: 'Test' }],
        resourceTopics: [{ id: 'topic-1', kaynakId: 'resource-1', baslik: 'Konu' }],
        studentResources: [{
          id: 'sr-1', organization_id: 'org-1', student_id: 'sp-1', resource_id: 'resource-1',
          teacher_id: 'tp-1', assigned_by: 'admin-1', is_active: true,
          assigned_start_page: 1, assigned_end_page: 10, target_date: '2026-12-31',
          daily_question_target: 20, description: 'Plan', status: 'ACTIVE',
          assigned_at: '2026-09-13T00:00:00.000Z', created_at: '2026-09-13T00:00:00.000Z',
          updated_at: '2026-09-14T00:00:00.000Z',
        }],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.getInitialSnapshot()).resolves.toMatchObject({
      organizations: [{ id: 'org-1' }],
      users: [{ id: 'user-1' }],
      studentProfiles: [{ id: 'sp-1', classId: 'class-1' }],
      teacherProfiles: [{ id: 'tp-1', branchSubjectId: 'sub-1' }],
      teacherClassRelations: [{ id: 'tcr-1' }],
      classes: [{ id: 'class-1', isActive: false }],
      subjects: [{ id: 'sub-1' }],
      resources: [{ id: 'resource-1', title: 'Test' }],
      resourceTopics: [{ id: 'topic-1', resourceId: 'resource-1' }],
      studentResources: [{
        id: 'sr-1', organizationId: 'org-1', studentId: 'sp-1', resourceId: 'resource-1',
        teacherId: 'tp-1', assignedByTeacherId: 'tp-1', assignedBy: 'admin-1', isActive: true,
        assignedStartPage: 1, assignedEndPage: 10, targetDate: '2026-12-31',
        dailyQuestionTarget: 20, description: 'Plan', status: 'ACTIVE',
        assignedAt: '2026-09-13T00:00:00.000Z',
        createdAt: '2026-09-13T00:00:00.000Z', updatedAt: '2026-09-14T00:00:00.000Z',
      }],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'snapshot' }),
    }));
  });

  it('OgrenciKaynakAtamalari create, update ve delete işlemlerini Supabase API yoluna gönderir', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({
        success: true, data: {
          createdAssignments: [{
            id: 'sr-1', studentId: 'sp-1', resourceId: 'resource-1', teacherId: 'tp-1',
            assignedStartPage: 1, assignedEndPage: 10, status: 'ACTIVE',
            assignedAt: '2026-09-13T00:00:00.000Z',
          }],
          skippedAssignments: [],
        },
      }))
      .mockImplementationOnce(() => response({
        success: true, data: {
          id: 'sr-1', studentId: 'sp-1', resourceId: 'resource-1', teacherId: 'tp-1',
          assignedStartPage: 2, assignedEndPage: 12, status: 'ACTIVE',
          assignedAt: '2026-09-13T00:00:00.000Z',
        }
      }))
      .mockImplementationOnce(() => response({ success: true, data: { success: true } }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);
    const assignment = {
      id: 'sr-1', studentId: 'sp-1', resourceId: 'resource-1', assignedByTeacherId: 'tp-1',
      assignedStartPage: 1, assignedEndPage: 10, status: 'ACTIVE' as const, assignedAt: '2026-09-13T00:00:00.000Z',
    };

    await expect(store.studentResources.create(assignment)).resolves.toMatchObject({ id: 'sr-1', studentId: 'sp-1' });
    await expect(store.studentResources.update('sr-1', { assignedStartPage: 2, assignedEndPage: 12 })).resolves.toMatchObject({ assignedStartPage: 2, assignedEndPage: 12 });
    await expect(store.studentResources.delete('sr-1')).resolves.toBe(true);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'student-resource-batch-create',
        data: {
          resourceId: 'resource-1',
          studentIds: ['sp-1'],
          assignment: {
            assignedStartPage: 1,
            assignedEndPage: 10,
            teacherId: 'tp-1',
            targetDate: undefined,
            dailyQuestionTarget: undefined,
            description: undefined,
          },
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'update', entity: 'OgrenciKaynakAtamalari', id: 'sr-1', data: { assignedStartPage: 2, assignedEndPage: 12 } }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'delete', entity: 'OgrenciKaynakAtamalari', id: 'sr-1' }),
    }));
  });

  it('aktif aynı öğrenci-kaynak atamasını batch sonucundan döndürür', async () => {
    const existing = {
      id: 'sr-existing',
      studentId: 'sp-1',
      resourceId: 'resource-1',
      assignedByTeacherId: 'tp-1',
      assignedStartPage: 1,
      assignedEndPage: 10,
      status: 'ACTIVE' as const,
      assignedAt: '2026-09-13T00:00:00.000Z',
    };
    const fetchMock = vi.fn(() => response({
      success: true,
      data: {
        createdAssignments: [],
        skippedAssignments: [existing],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.studentResources.create({ ...existing, id: undefined })).resolves.toMatchObject({ id: 'sr-existing' });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'student-resource-batch-create',
        data: {
          resourceId: 'resource-1',
          studentIds: ['sp-1'],
          assignment: {
            assignedStartPage: 1,
            assignedEndPage: 10,
            teacherId: 'tp-1',
            targetDate: undefined,
            dailyQuestionTarget: undefined,
            description: undefined,
          },
        },
      }),
    }));
  });

  it('OgrenciKaynakAtamalari create başarısızsa başarılı kayıt sonucu üretmez', async () => {
    vi.stubGlobal('fetch', vi.fn(() => response({ success: false, error: 'Sheets write failed' }, 502)));
    const store = new SupabaseDataStore(fallback);

    await expect(store.studentResources.create({
      id: 'sr-failed',
      studentId: 'sp-1',
      resourceId: 'resource-1',
      assignedByTeacherId: 'tp-1',
      assignedStartPage: 1,
      assignedEndPage: 10,
      status: 'ACTIVE',
      assignedAt: '2026-09-13T00:00:00.000Z',
    })).rejects.toThrow('Sheets write failed');
  });

  it('öğrenci kaynak batch atamasını Supabase API actionına yönlendirir, Sheets entity write kullanmaz', async () => {
    const result = {
      createdStudentIds: ['sp-1'],
      skippedStudentIds: [],
      createdCount: 1,
      skippedCount: 0,
      createdAssignments: [{
        id: 'assignment-1',
        organizationId: 'org-server',
        studentId: 'sp-1',
        resourceId: 'resource-1',
        assignedBy: 'admin-server',
        teacherId: null,
        isActive: true,
        assignedStartPage: 1,
        assignedEndPage: 10,
        status: 'ACTIVE',
        assignedAt: '2026-10-01T10:00:00.000Z',
      }],
      skippedAssignments: [],
    };
    const fetchMock = vi.fn(() => response({success: true, data: result}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.studentResources.createBatch('resource-1', ['sp-1'], {
      organizationId: 'forged-org',
      assignedBy: 'forged-user',
      isActive: false,
      assignedStartPage: 1,
      assignedEndPage: 10,
      targetDate: '2026-12-31',
      dailyQuestionTarget: 15,
      description: 'Plan',
      status: 'ACTIVE',
      assignedAt: '2026-01-01T00:00:00.000Z',
    }, 'forged-actor')).resolves.toEqual(result);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        action: 'student-resource-batch-create',
        data: {
          resourceId: 'resource-1',
          studentIds: ['sp-1'],
          assignment: {
            assignedStartPage: 1,
            assignedEndPage: 10,
            targetDate: '2026-12-31',
            dailyQuestionTarget: 15,
            description: 'Plan',
          },
        },
      }),
    }));
  });

  it('eşzamanlı snapshot okumalarını tek network isteğinde birleştirir', async () => {
    let releaseSnapshot!: () => void;
    const snapshotBlocked = new Promise<void>((resolve) => { releaseSnapshot = resolve; });
    const snapshot = {
      organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
      teacherClassRelations: [], classes: [], subjects: [], resources: [], resourceTopics: [],
    };
    const fetchMock = vi.fn(async () => {
      await snapshotBlocked;
      return response({ success: true, data: snapshot });
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    const first = store.getInitialSnapshot();
    const second = store.getInitialSnapshot();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    releaseSnapshot();
    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('başarılı snapshot kapsamı mutation sonrası initial snapshot cacheini invalidate eder', async () => {
    const firstSnapshot = {
      organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
      teacherClassRelations: [], classes: [], subjects: [], resources: [], resourceTopics: [],
    };
    const secondSnapshot = {
      ...firstSnapshot,
      users: [{ id: 'user-2', email: 'two@example.com', fullName: 'Two', role: 'STUDENT' }],
    };
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: firstSnapshot }))
      .mockImplementationOnce(() => response({ success: true, data: { id: 'user-2', email: 'two@example.com', fullName: 'Two', role: 'STUDENT' } }))
      .mockImplementationOnce(() => response({ success: true, data: secondSnapshot }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.getInitialSnapshot();
    await store.users.create({ id: 'user-2', email: 'two@example.com', fullName: 'Two', role: 'STUDENT', createdAt: '2026-09-13T00:00:00.000Z', isActive: true });
    await expect(store.getInitialSnapshot()).resolves.toMatchObject({ users: [{ id: 'user-2' }] });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('eski dokuz gruplu snapshot yanıtını studentResources olmadan geriye dönük okur', async () => {
    const fetchMock = vi.fn(() => response({
      success: true,
      data: {
        organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
        teacherClassRelations: [], classes: [], subjects: [], resources: [], resourceTopics: [],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.getInitialSnapshot()).resolves.toMatchObject({ studentResources: undefined });
  });

  it('aynı entity için eş zamanlı getAll çağrılarını tek network isteğinde birleştirir', async () => {
    let releaseList!: () => void;
    const listBlocked = new Promise<void>((resolve) => { releaseList = resolve; });
    const fetchMock = vi.fn(async () => {
      await listBlocked;
      return response({ success: true, data: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }] });
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    const first = store.organizations.getAll();
    const second = store.organizations.getAll();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    releaseList();

    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('başarılı getAll sonrası TTL içinde memory cache kullanır', async () => {
    const fetchMock = vi.fn(() => response({ success: true, data: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.organizations.getAll();
    await store.organizations.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('TTL dolduğunda aynı entity için yeni network isteği gönderir', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(() => response({ success: true, data: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }] }));
      vi.stubGlobal('fetch', fetchMock);
      const store = new SupabaseDataStore(fallback);

      await store.organizations.getAll();
      vi.advanceTimersByTime(SUPABASE_READ_CACHE_TTL_MS);
      await store.organizations.getAll();

      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('create sonrası ilgili entity cacheini invalidate eder', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'user-1', email: 'one@example.com' }] }))
      .mockImplementationOnce(() => response({ success: true, data: { id: 'user-2', email: 'two@example.com', fullName: 'Two', role: 'STUDENT' } }))
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'user-1', email: 'one@example.com' }, { id: 'user-2', email: 'two@example.com', fullName: 'Two', role: 'STUDENT' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.users.getAll();
    await store.users.create({ email: 'two@example.com', fullName: 'Two', role: 'STUDENT', createdAt: '2026-09-13T00:00:00.000Z', isActive: true });
    await store.users.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('update sonrası ilgili entity cacheini invalidate eder', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'sp-1', userId: 'u-1' }] }))
      .mockImplementationOnce(() => response({ success: true, data: { id: 'sp-1', userId: 'u-1', notes: 'Güncel' } }))
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'sp-1', userId: 'u-1', notes: 'Güncel' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.studentProfiles.getAll();
    await store.studentProfiles.update('sp-1', { notes: 'Güncel' });
    await store.studentProfiles.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('delete sonrası ilgili entity cacheini invalidate eder', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'tp-1', userId: 'u-1', branchSubjectId: 'sub-1' }] }))
      .mockImplementationOnce(() => response({ success: true, data: { success: true } }))
      .mockImplementationOnce(() => response({ success: true, data: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.teacherProfiles.getAll();
    await store.teacherProfiles.delete('tp-1');
    await store.teacherProfiles.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('farklı entity cacheleri birbirini etkilemez', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'class-1', kurumId: 'org-1', sinifAdi: '8-A', sinifSeviyesi: 8, akademikYil: '2026-2027' }] }))
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'subject-1', name: 'Matematik', code: 'MAT' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.classes.getAll();
    await store.subjects.getAll();
    await store.classes.getAll();
    await store.subjects.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('başarısız request cachee yazılmaz ve başarısız in-flight Promise temizlenir', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => Promise.reject(new TypeError('network failure')))
      .mockImplementationOnce(() => response({ success: true, data: [{ id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.organizations.getAll()).rejects.toThrow('Veri servisine ulaşılamadı');
    await expect(store.organizations.getAll()).resolves.toHaveLength(1);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('Siniflar ve Dersler listelerini uygulama modellerine dönüştürür', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({
        success: true, data: [{
          id: 'class-8b',
          kurumId: 'kurum-1',
          sinifAdi: '8-B',
          sinifSeviyesi: '8',
          akademikYil: '2026-2027',
        }]
      }))
      .mockImplementationOnce(() => response({
        success: true, data: [{
          id: 'sub-fen',
          name: 'Fen Bilimleri',
          code: 'FEN',
          colorHex: '#059669',
          isCustom: false,
        }]
      }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.classes.getAll()).resolves.toEqual([{
      id: 'class-8b',
      organizationId: 'kurum-1',
      name: '8-B',
      gradeLevel: 8,
      academicYear: '2026-2027',
    }]);
    await expect(store.subjects.getAll()).resolves.toEqual([{
      id: 'sub-fen',
      name: 'Fen Bilimleri',
      code: 'FEN',
      colorHex: '#059669',
      isCustom: false,
    }]);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'list', entity: 'Siniflar' }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'list', entity: 'Dersler' }),
    }));
  });

  it('Siniflar yazma, Dersler ise salt okunur olarak desteklenir', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    fetchMock.mockResolvedValueOnce(response({
      success: true,
      data: {
        id: 'class-new',
        organizationId: 'kurum-1',
        name: '8-C',
        gradeLevel: 8,
        academicYear: '2026-2027',
      },
    }));
    await expect(store.classes.create({
      id: 'class-new',
      organizationId: 'kurum-1',
      name: '8-C',
      gradeLevel: 8,
      academicYear: '2026-2027',
    })).resolves.toMatchObject({ id: 'class-new', name: '8-C' });
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Siniflar',
        data: {
          id: 'class-new',
          organizationId: 'kurum-1',
          name: '8-C',
          gradeLevel: 8,
          academicYear: '2026-2027',
        },
      }),
    }));
    await expect(store.subjects.create({ name: 'Matematik', code: 'MAT', colorHex: '#2563EB' }))
      .rejects.toThrow('henüz desteklenmiyor');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('Ogrenciler update işlemini id ve data ile gönderir', async () => {
    const fetchMock = vi.fn(() => response({ success: true, data: { id: 'sp-1', userId: 'u-1', notes: 'Güncel' } }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.studentProfiles.update('sp-1', { notes: 'Güncel' })).resolves.toMatchObject({
      id: 'sp-1',
      notes: 'Güncel',
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'update', entity: 'Ogrenciler', id: 'sp-1', data: { notes: 'Güncel' } }),
    }));
  });

  it('yeni kullanıcı ve öğrenci kayıtlarını ilgili Supabase sekmelerine gönderir', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({
        success: true, data: {
          id: 'user-student-1',
          email: 'yeni.ogrenci@okul.k12.tr',
          fullName: 'Yeni Öğrenci',
          role: 'STUDENT',
          organizationId: 'org-1',
          createdAt: '2026-09-09T00:00:00.000Z',
          isActive: true,
        }
      }))
      .mockImplementationOnce(() => response({
        success: true, data: {
          id: 'sp-1',
          userId: 'user-student-1',
          studentNumber: '100',
          organizationId: 'org-1',
        }
      }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await store.users.create({
      id: 'user-student-1',
      email: 'yeni.ogrenci@okul.k12.tr',
      fullName: 'Yeni Öğrenci',
      role: 'STUDENT',
      organizationId: 'org-1',
      createdAt: '2026-09-09T00:00:00.000Z',
      isActive: true,
    });
    await store.studentProfiles.create({
      id: 'sp-1',
      userId: 'user-student-1',
      studentNumber: '100',
      organizationId: 'org-1',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Kullanicilar',
        data: {
          id: 'user-student-1',
          email: 'yeni.ogrenci@okul.k12.tr',
          fullName: 'Yeni Öğrenci',
          role: 'STUDENT',
          organizationId: 'org-1',
          createdAt: '2026-09-09T00:00:00.000Z',
          isActive: true,
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Ogrenciler',
        data: {
          id: 'sp-1',
          userId: 'user-student-1',
          studentNumber: '100',
          organizationId: 'org-1',
        },
      }),
    }));
  });

  it('öğretmen profilini Ogretmenler sekmesine kaydeder', async () => {
    const persistedProfile = {
      id: 'tp-1',
      userId: 'user-teacher-1',
      branchSubjectId: 'subject-science',
      branch: 'Fen Bilimleri',
      isIndependent: false,
      organizationId: 'kurum-1',
    };
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({ success: true, data: [] }))
      .mockImplementationOnce(() => response({ success: true, data: persistedProfile }))
      .mockImplementationOnce(() => response({ success: true, data: [persistedProfile] }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.teacherProfiles.create({
      id: 'tp-1',
      userId: 'user-teacher-1',
      branchSubjectId: 'subject-science',
      branch: 'Fen Bilimleri',
      isIndependent: false,
      organizationId: 'kurum-1',
    })).resolves.toMatchObject({ id: 'tp-1', userId: 'user-teacher-1' });
    await expect(store.teacherProfiles.getByUserId('user-teacher-1'))
      .resolves.toEqual(persistedProfile);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'list', entity: 'Ogretmenler' }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Ogretmenler',
        data: {
          id: 'tp-1',
          userId: 'user-teacher-1',
          branchSubjectId: 'subject-science',
          branch: 'Fen Bilimleri',
          isIndependent: false,
          organizationId: 'kurum-1',
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'list', entity: 'Ogretmenler' }),
    }));
  });

  it('aynı userId için ikinci öğretmen profilini create çağrısı yapmadan reddeder', async () => {
    const fetchMock = vi.fn(() => response({
      success: true, data: [{
        id: 'tp-existing', userId: 'user-teacher-1', branchSubjectId: 'sub-mat', branch: 'Matematik',
        isIndependent: false, organizationId: 'kurum-1',
      }]
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.teacherProfiles.create({
      userId: 'user-teacher-1', branchSubjectId: 'sub-fen', branch: 'Fen', isIndependent: false, organizationId: 'kurum-1',
    })).rejects.toThrow('öğretmen profili zaten kayıtlı');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({ action: 'list', entity: 'Ogretmenler' }),
    }));
  });

  it('eş zamanlı aynı userId profil isteklerinden yalnız birini oluşturur', async () => {
    let releaseList!: () => void;
    const listBlocked = new Promise<void>((resolve) => { releaseList = resolve; });
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as { action: string };
      if (body.action === 'list') {
        await listBlocked;
        return response({ success: true, data: [] });
      }
      return response({
        success: true, data: {
          id: 'tp-concurrent', userId: 'user-concurrent', branchSubjectId: 'sub-mat',
          branch: 'Matematik', isIndependent: false, organizationId: 'kurum-1',
        }
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);
    const profile = {
      userId: 'user-concurrent', branchSubjectId: 'sub-mat', branch: 'Matematik',
      isIndependent: false, organizationId: 'kurum-1',
    };

    const firstCreate = store.teacherProfiles.create(profile);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await expect(store.teacherProfiles.create(profile)).rejects.toThrow('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
    releaseList();
    await expect(firstCreate).resolves.toMatchObject({ id: 'tp-concurrent', userId: 'user-concurrent' });

    const createCalls = fetchMock.mock.calls.filter(([, options]) =>
      JSON.parse(String(options?.body)).action === 'create'
    );
    expect(createCalls).toHaveLength(1);
  });

  it('öğretmen-sınıf ilişkisini Supabase API üzerinden oluşturur', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({
      success: true,
      data: {
        id: 'tcr-1',
        teacherId: 'tp-1',
        classId: 'class-8a',
        subjectId: 'subject-fen',
        createdAt: '2026-09-12T00:00:00.000Z',
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.teacherClassRelations.create({
      id: 'tcr-1',
      teacherId: 'tp-1',
      classId: 'class-8a',
      subjectId: 'subject-fen',
      organizationId: 'kurum-1',
      isActive: true,
      createdAt: '2026-09-12T00:00:00.000Z',
    })).resolves.toMatchObject({ id: 'tcr-1', teacherId: 'tp-1', classId: 'class-8a', subjectId: 'subject-fen' });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'teacher-class-relation-create',
        data: {
          teacherId: 'tp-1',
          classId: 'class-8a',
          subjectId: 'subject-fen',
        },
      }),
    }));
  });

  it('öğretmen-sınıf ilişkisini Supabase üzerinde fiziksel olarak kaldırır', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({
      success: true,
      data: {
        id: 'tcr-1',
        teacherId: 'tp-1',
        classId: 'class-8a',
        subjectId: 'subject-fen',
        createdAt: '2026-09-12T00:00:00.000Z',
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.teacherClassRelations.delete('tcr-1')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'teacher-class-relation-delete',
        data: {relationId: 'tcr-1'},
      }),
    }));
  });

  it('force-revalidates teacher class relations without allowing an older in-flight response to replace them', async () => {
    let releaseStaleResponse!: () => void;
    const staleResponse = new Promise<void>((resolve) => {
      releaseStaleResponse = resolve;
    });
    const staleRelation = {id: 'tcr-old', teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1'};
    const currentRelation = {id: 'tcr-current', teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1'};
    const fetchMock = vi.fn(async () => {
      if (fetchMock.mock.calls.length === 1) {
        await staleResponse;
        return response({success: true, data: [staleRelation]});
      }
      return response({success: true, data: [currentRelation]});
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    const staleRead = store.teacherClassRelations.getAll();
    const freshRead = store.teacherClassRelations.getAllFresh();
    await expect(freshRead).resolves.toMatchObject([{id: 'tcr-current'}]);
    releaseStaleResponse();
    await expect(staleRead).resolves.toMatchObject([{id: 'tcr-old'}]);
    await expect(store.teacherClassRelations.getAll()).resolves.toMatchObject([{id: 'tcr-current'}]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('daily task create, update ve delete için yalnız Supabase task API aksiyonlarını kullanır', async () => {
    const task = {
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET' as const,
      targetQuestionCount: 20,
      description: 'Yeni görev',
      status: 'PLANNED' as const,
      isCompleted: false,
      verificationStatus: 'PENDING' as const,
      isDeleted: false,
      createdAt: '2026-09-30T10:00:00.000Z',
    };
    const fetchMock = vi.fn((_url: string, _options?: RequestInit) => response({success: true, data: task}))
      .mockImplementationOnce(() => response({success: true, data: task}))
      .mockImplementationOnce(() => response({success: true, data: {...task, description: 'Revize görev'}}))
      .mockImplementationOnce(() => response({success: true, data: {
        ...task, verificationStatus: 'VERIFIED', verifiedBy: 'teacher-user',
      }}))
      .mockImplementationOnce(() => response({success: true, data: {
        ...task, verificationStatus: 'REJECTED', verificationNote: 'Tekrar kontrol et.',
      }}))
      .mockImplementationOnce(() => response({success: true, data: {id: 'task-1', deleted: true}}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.create(task)).resolves.toMatchObject({id: 'task-1', taskDate: '2026-10-01'});
    await expect(store.dailyTasks.update('task-1', {
      description: 'Revize görev',
      revisionCount: 1,
      revisionHistory: [],
      dayOfWeek: 'Perşembe',
    })).resolves.toMatchObject({id: 'task-1', description: 'Revize görev'});
    await expect(store.dailyTasks.verifyTask('task-1', 'teacher-user'))
      .resolves.toMatchObject({verificationStatus: 'VERIFIED'});
    await expect(store.dailyTasks.rejectTask('task-1', 'teacher-user', 'Tekrar kontrol et.'))
      .resolves.toMatchObject({verificationStatus: 'REJECTED'});
    await expect(store.dailyTasks.delete('task-1')).resolves.toBe(true);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'task-create',
        data: {
          id: 'task-1',
          studentId: 'student-1',
          teacherId: 'teacher-1',
          subjectId: 'subject-1',
          taskDate: '2026-10-01',
          taskType: 'QUESTION_TARGET',
          targetQuestionCount: 20,
          description: 'Yeni görev',
          status: 'PLANNED',
          isCompleted: false,
          verificationStatus: 'PENDING',
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/data', expect.objectContaining({
      body: JSON.stringify({action: 'task-update', id: 'task-1', data: {description: 'Revize görev'}}),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/data', expect.objectContaining({
      body: expect.stringContaining('"action":"task-update"'),
    }));
    expect(JSON.parse(String((fetchMock.mock.calls[2]?.[1] as RequestInit).body)))
      .toMatchObject({data: {verificationStatus: 'VERIFIED', verifiedBy: 'teacher-user'}});
    expect(JSON.parse(String((fetchMock.mock.calls[3]?.[1] as RequestInit).body)))
      .toMatchObject({data: {verificationStatus: 'REJECTED', verificationNote: 'Tekrar kontrol et.'}});
    expect(fetchMock).toHaveBeenNthCalledWith(5, '/api/data', expect.objectContaining({
      body: JSON.stringify({action: 'task-delete', id: 'task-1'}),
    }));
  });

  it('gelecekteki konu seçimi için öğrenci ve kaynak kapsamlı sayfa kilidi ister', async () => {
    const locks = [{
      taskId: 'task-1',
      studentId: 'student-1',
      resourceId: 'book-1',
      startPage: 18,
      endPage: 23,
      taskDate: '2026-10-01',
      isCompleted: true,
    }];
    const fetchMock = vi.fn(() => response({success: true, data: locks}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1'))
      .resolves.toEqual(locks);
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({
        action: 'task-page-lock-list',
        studentIds: ['student-1'],
        resourceId: 'book-1',
      }),
    }));
  });

  it('accepts a confirmed empty page history', async () => {
    vi.stubGlobal('fetch', vi.fn(() => response({success: true, data: []})));
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.([], 'book-1', 'class-1'))
      .resolves.toEqual([]);
  });

  it.each([
    ['missing data', {success: true}],
    ['non-array data', {success: true, data: {}}],
    ['null data', {success: true, data: null}],
    ['missing success flag', {data: []}],
    ['malformed row', {success: true, data: [null]}],
    ['incomplete row', {success: true, data: [{}]}],
  ])('rejects %s instead of treating it as empty history', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(() => response(body)));
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1'))
      .rejects.toThrow('Atanmış sayfa kilidi yanıtı geçersiz.');
  });

  it('rejects an empty API response instead of treating it as empty history', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(''),
    })));
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1'))
      .rejects.toThrow('Veri servisi geçerli JSON döndürmedi');
  });

  it.each([
    [401, 'Authenticated session required.'],
    [403, 'An active authenticated account is required.'],
    [404, 'Kaynak etkin kurumda bulunamadı.'],
    [502, 'Supabase task operation failed.'],
  ])('rejects a page-history HTTP %i response', async (status, error) => {
    vi.stubGlobal('fetch', vi.fn(() => response({success: false, error}, status)));
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1'))
      .rejects.toThrow(error);
  });

  it('rejects page-history timeout instead of treating it as empty', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, options: RequestInit) =>
      new Promise((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })));
    const store = new SupabaseDataStore(fallback);

    try {
      const request = store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1');
      const timeoutAssertion = expect(request).rejects.toThrow('Veri isteği zaman aşımına uğradı.');
      await vi.advanceTimersByTimeAsync(30_000);
      await timeoutAssertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails page-lock loading explicitly instead of returning an empty history', async () => {
    const fetchMock = vi.fn(() => response({
      success: false,
      error: 'Ödev geçmişi yüklenemedi.',
    }, 502));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.dailyTasks.getAssignedPageLocks?.(['student-1'], 'book-1'))
      .rejects.toThrow('Ödev geçmişi yüklenemedi.');
  });

  it('task scoped snapshotı aynı API yanıtından alır ve eski Sheets görevlerini göstermez', async () => {
    const scope = {role: 'STUDENT' as const, userId: 'student-user', organizationId: 'org-1'};
    const task = {
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      status: 'PLANNED',
      verificationStatus: 'PENDING',
      isCompleted: false,
      isDeleted: false,
      createdAt: '2026-09-30T10:00:00.000Z',
    };
    const fetchMock = vi.fn(() => response({
      success: true,
      data: {scope, dailyTasks: [task]},
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.getScopedSnapshot(scope)).resolves.toMatchObject({dailyTasks: [{id: 'task-1'}]});
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.objectContaining({
      body: JSON.stringify({action: 'scopedSnapshot', scope}),
    }));
  });

  it('forces a fresh scoped snapshot for teacher homework review', async () => {
    const scope = {role: 'TEACHER' as const, userId: 'teacher-user', organizationId: 'org-1'};
    const pendingTask = {
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      status: 'COMPLETED',
      verificationStatus: 'PENDING',
      isCompleted: true,
      isDeleted: false,
      createdAt: '2026-09-30T10:00:00.000Z',
    };
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({
        success: true,
        data: {scope, dailyTasks: []},
      }))
      .mockImplementationOnce(() => response({
        success: true,
        data: {scope, dailyTasks: [pendingTask]},
      }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.getScopedSnapshot(scope)).resolves.toMatchObject({dailyTasks: []});
    await expect(store.getScopedSnapshot(scope, {forceRefresh: true}))
      .resolves.toMatchObject({dailyTasks: [{id: 'task-1', isCompleted: true, verificationStatus: 'PENDING'}]});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries an in-flight scoped snapshot invalidated by a task write', async () => {
    const scope = {role: 'TEACHER' as const, userId: 'teacher-user', organizationId: 'org-1'};
    const plannedTask = {
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskDate: '2026-10-01',
      taskType: 'QUESTION_TARGET',
      status: 'PLANNED',
      verificationStatus: 'PENDING',
      isCompleted: false,
      isDeleted: false,
      createdAt: '2026-09-30T10:00:00.000Z',
    };
    const completedTask = {...plannedTask, status: 'COMPLETED', isCompleted: true};
    let releaseOldSnapshot!: () => void;
    let markOldSnapshotStarted!: () => void;
    const oldSnapshotBlocked = new Promise<void>((resolve) => {releaseOldSnapshot = resolve;});
    const oldSnapshotStarted = new Promise<void>((resolve) => {markOldSnapshotStarted = resolve;});
    let snapshotReads = 0;
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      if (body.action === 'task-update') {
        return response({success: true, data: completedTask});
      }
      const isOldSnapshot = ++snapshotReads === 1;
      const dailyTasks = isOldSnapshot ? [plannedTask] : [completedTask];
      if (isOldSnapshot) {
        markOldSnapshotStarted();
        await oldSnapshotBlocked;
      }
      return response({success: true, data: {scope, dailyTasks}});
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    const snapshotPromise = store.getScopedSnapshot(scope);
    await oldSnapshotStarted;
    await store.dailyTasks.update('task-1', {status: 'COMPLETED', isCompleted: true});
    releaseOldSnapshot();

    await expect(snapshotPromise).resolves.toMatchObject({
      dailyTasks: [{id: 'task-1', status: 'COMPLETED', isCompleted: true}],
    });
    expect(snapshotReads).toBe(2);
  });

  it('ana yönetici kullanıcısının Supabase silinmesini engeller', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore(fallback);

    await expect(store.users.delete('admin-nuri-kara')).rejects.toThrow('silinemez');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('geçersiz JSON ve API hatasını anlaşılır Error olarak döndürür', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({'content-type': 'text/html'}),
      text: () => Promise.resolve('not-json'),
    })));
    const store = new SupabaseDataStore(fallback);
    await expect(store.organizations.getAll()).rejects.toThrow('geçerli JSON');

    vi.stubGlobal('fetch', vi.fn(() => response({ success: false, error: 'Yetkisiz token' }, 403)));
    await expect(store.organizations.getAll()).rejects.toThrow('Yetkisiz token');
  });
});
