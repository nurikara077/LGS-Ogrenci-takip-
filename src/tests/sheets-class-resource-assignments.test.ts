import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {
  sessionUserIdMock,  requireSupabaseActorMock,
  getAuthorizedTeacherStudentScopeMock,
  listTeacherResourceAssignmentsMock,
  listAuthorizedStudentResourceAssignmentsMock,
  listClassResourceAssignmentsMock,
  createClassResourceAssignmentMock,
  deactivateClassResourceAssignmentMock,
  listAuthorizedTeacherClassRelationsMock,
  createTeacherClassRelationMock,
  deleteTeacherClassRelationMock,
} = vi.hoisted(() => ({
  sessionUserIdMock: vi.fn(),  requireSupabaseActorMock: vi.fn(),
  getAuthorizedTeacherStudentScopeMock: vi.fn(),
  listTeacherResourceAssignmentsMock: vi.fn(),
  listAuthorizedStudentResourceAssignmentsMock: vi.fn(),
  listClassResourceAssignmentsMock: vi.fn(),
  createClassResourceAssignmentMock: vi.fn(),
  deactivateClassResourceAssignmentMock: vi.fn(),
  listAuthorizedTeacherClassRelationsMock: vi.fn(),
  createTeacherClassRelationMock: vi.fn(),
  deleteTeacherClassRelationMock: vi.fn(),
}));

vi.mock('../../api/_lib/session.js', () => ({sessionUserId: sessionUserIdMock}));
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {...actual, findMustChangePasswordByUserId: async () => false};
});
vi.mock('../../api/_lib/supabaseActor.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseActor.js')>();
  return {...actual, requireSupabaseActor: requireSupabaseActorMock};
});
vi.mock('../../api/_lib/supabaseTeacherStudentRelations.js', () => ({
  getAuthorizedTeacherStudentScope: getAuthorizedTeacherStudentScopeMock,
}));
vi.mock('../../api/_lib/classResourceAssignments.js', () => ({
  listClassResourceAssignments: listClassResourceAssignmentsMock,
  createClassResourceAssignment: createClassResourceAssignmentMock,
  deactivateClassResourceAssignment: deactivateClassResourceAssignmentMock,
}));
vi.mock('../../api/_lib/supabaseTeacherResourceAssignments.js', () => ({
  listTeacherResourceAssignments: listTeacherResourceAssignmentsMock,
}));
vi.mock('../../api/_lib/studentResourceAssignments.js', () => ({
  listAuthorizedStudentResourceAssignments: listAuthorizedStudentResourceAssignmentsMock,
}));
vi.mock('../../api/_lib/teacherClassRelations.js', () => ({
  listAuthorizedTeacherClassRelations: listAuthorizedTeacherClassRelationsMock,
  createTeacherClassRelation: createTeacherClassRelationMock,
  deleteTeacherClassRelation: deleteTeacherClassRelationMock,
}));

import handler from '../../api/data.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string>;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
  setHeader: (name: string, value: string) => void;
};

function response(): MockResponse {
  const result = {headers: {}} as MockResponse;
  result.status = (code) => {
    result.statusCode = code;
    return result;
  };
  result.json = (value) => {
    result.body = value;
    return result;
  };
  result.setHeader = (name, value) => {
    result.headers[name] = value;
  };
  return result;
}

function post(body: unknown) {
  return {method: 'POST', body, headers: {cookie: 'test-session'}};
}

const assignment = {id: 'cra-1', classId: 'class-1', resourceId: 'resource-1'};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-only-token');
  vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.invalid/apps-script');
  sessionUserIdMock.mockReturnValue('session-admin');  requireSupabaseActorMock.mockImplementation(async (userId: string) => ({
    id: userId,
    role: userId === 'session-teacher' ? 'TEACHER' : 'ADMIN',
    organizationId: 'org-1',
  }));
  getAuthorizedTeacherStudentScopeMock.mockResolvedValue({relations: []});
  listTeacherResourceAssignmentsMock.mockResolvedValue([]);
  listAuthorizedStudentResourceAssignmentsMock.mockResolvedValue([]);
  listClassResourceAssignmentsMock.mockResolvedValue([assignment]);
  createClassResourceAssignmentMock.mockResolvedValue(assignment);
  deactivateClassResourceAssignmentMock.mockResolvedValue({...assignment, isActive: false});
  listAuthorizedTeacherClassRelationsMock.mockResolvedValue([]);
  createTeacherClassRelationMock.mockResolvedValue({
    id: 'tcr-1',
    teacherId: 'teacher-profile-1',
    classId: 'class-1',
    subjectId: 'subject-1',
    organizationId: 'org-1',
    isActive: true,
  });
  deleteTeacherClassRelationMock.mockResolvedValue({
    id: 'tcr-1',
    teacherId: 'teacher-profile-1',
    classId: 'class-1',
    subjectId: 'subject-1',
    organizationId: 'org-1',
    isActive: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/data class resource assignment actions', () => {
  it('passes the verified session user ID to LIST and bypasses retired transport', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({action: 'class-resource-assignment-list'}), res);

    expect(res.statusCode).toBe(200);
    expect(listClassResourceAssignmentsMock).toHaveBeenCalledWith('session-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adds verified class assignments to the existing scoped snapshot response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => JSON.stringify({
        success: true,
        data: {
          scope: {userId: 'session-teacher', role: 'TEACHER', organizationId: 'org-1'},
          teacherStudentRelations: [],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    sessionUserIdMock.mockReturnValue('session-teacher');
    const res = response();

    await handler(post({
      action: 'scopedSnapshot',
      scope: {userId: 'session-teacher', role: 'TEACHER', organizationId: 'org-1'},
    }), res);

    expect(res.statusCode).toBe(200);
    expect(listClassResourceAssignmentsMock).toHaveBeenCalledWith('session-teacher');
    expect(listAuthorizedTeacherClassRelationsMock).toHaveBeenCalledWith('session-teacher');
    expect((res.body as {data: Record<string, unknown>}).data.classResourceAssignments).toEqual([assignment]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('replaces teacher class relations in the scoped snapshot with Supabase rows', async () => {
    const teacherRelation = {id: 'tcr-1', classId: 'class-1'};
    listAuthorizedTeacherClassRelationsMock.mockResolvedValue([teacherRelation]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => JSON.stringify({
        success: true,
        data: {
          scope: {userId: 'session-teacher', role: 'TEACHER', organizationId: 'org-1'},
          teacherClassRelations: [{id: 'legacy-stale-relation'}],
        },
      }),
    }));
    sessionUserIdMock.mockReturnValue('session-teacher');
    const res = response();

    await handler(post({
      action: 'scopedSnapshot',
      scope: {userId: 'session-teacher', role: 'TEACHER', organizationId: 'org-1'},
    }), res);

    expect((res.body as {data: Record<string, unknown>}).data.teacherClassRelations).toEqual([teacherRelation]);
  });

  it('keeps an ADMIN scoped snapshot successful without teacher profile data', async () => {
    listAuthorizedTeacherClassRelationsMock.mockResolvedValue([]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => JSON.stringify({
        success: true,
        data: {
          scope: {userId: 'session-admin', role: 'INSTITUTE_ADMIN', organizationId: 'org-1'},
          users: [
            {id: 'admin-1', organizationId: 'org-1', role: 'INSTITUTE_ADMIN'},
          ],
          classes: [
            {id: 'class-1', organizationId: 'org-1'},
          ],
        },
      }),
    }));
    sessionUserIdMock.mockReturnValue('session-admin');
    const res = response();

    await handler(post({
      action: 'scopedSnapshot',
      scope: {userId: 'session-admin', role: 'INSTITUTE_ADMIN', organizationId: 'org-1'},
    }), res);

    expect(res.statusCode).toBe(200);
    expect(listAuthorizedTeacherClassRelationsMock).toHaveBeenCalledWith('session-admin');
    expect((res.body as {data: {
      classes: Array<{organizationId: string}>;
      users: Array<{organizationId: string}>;
    }}).data.classes).toEqual([{id: 'class-1', organizationId: 'org-1'}]);
    expect((res.body as {data: {
      users: Array<{organizationId: string}>;
    }}).data.users).toEqual([{id: 'admin-1', organizationId: 'org-1', role: 'INSTITUTE_ADMIN'}]);
  });

  it('routes teacher class relation creation and deletion through the verified session', async () => {
    const createRes = response();
    const deleteRes = response();

    await handler(post({
      action: 'teacher-class-relation-create',
      data: {
        teacherId: 'teacher-profile-1',
        classId: 'class-1',
        subjectId: 'subject-1',
        organizationId: 'forged-org',
      },
    }), createRes);
    await handler(post({
      action: 'teacher-class-relation-delete',
      data: {relationId: 'tcr-1', role: 'TEACHER'},
    }), deleteRes);

    expect(createTeacherClassRelationMock).toHaveBeenCalledWith('session-admin', {
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
    });
    expect(deleteTeacherClassRelationMock).toHaveBeenCalledWith('session-admin', 'tcr-1');
    expect(createRes.statusCode).toBe(200);
    expect(deleteRes.statusCode).toBe(200);
  });

  it('passes only classId and resourceId to CREATE, ignoring forged authorization fields', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({
      action: 'class-resource-assignment-create',
      data: {
        classId: 'class-1',
        resourceId: 'resource-1',
        role: 'ADMIN',
        organizationId: 'forged-org',
        organization_id: 'forged-org',
        assignedBy: 'forged-user',
        assigned_by: 'forged-user',
        isAdmin: true,
      },
    }), res);

    expect(createClassResourceAssignmentMock).toHaveBeenCalledWith('session-admin', {
      classId: 'class-1',
      resourceId: 'resource-1',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes only assignmentId to DEACTIVATE and bypasses retired transport', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({
      action: 'class-resource-assignment-deactivate',
      data: {
        assignmentId: 'cra-1',
        role: 'ADMIN',
        organizationId: 'forged-org',
        assignedBy: 'forged-user',
        isAdmin: true,
      },
    }), res);

    expect(deactivateClassResourceAssignmentMock).toHaveBeenCalledWith('session-admin', 'cra-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retires generic organization reads without affecting class assignment routing', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => '{"success":true,"data":[]}',
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({action: 'list', entity: 'Kurumlar'}), res);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(listClassResourceAssignmentsMock).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(410);
  });

  it('replaces client task authorization with current Supabase class relations and assignments', async () => {
    const currentRelation = {
      id: 'tcr-current',
      teacherId: 'teacher-profile-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-1',
      isActive: true,
    };
    const currentAssignment = {...assignment, organizationId: 'org-1', isActive: true};
    listAuthorizedTeacherClassRelationsMock.mockResolvedValue([currentRelation]);
    listClassResourceAssignmentsMock.mockResolvedValue([currentAssignment]);
    sessionUserIdMock.mockReturnValue('session-teacher');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => '{"success":true,"data":{"id":"task-1"}}',
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({
      action: 'create',
      entity: 'Gorevler',
      data: {id: 'task-1', studentId: 'student-1', resourceId: 'resource-1'},
      taskAuthorization: {
        teacherClassRelations: [{id: 'stale-sheet-relation'}],
        classResourceAssignments: [{id: 'forged-assignment'}],
      },
    }), res);

    const forwarded = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(listAuthorizedTeacherClassRelationsMock).toHaveBeenCalledWith('session-teacher');
    expect(listClassResourceAssignmentsMock).toHaveBeenCalledWith('session-teacher');
    expect(forwarded.taskAuthorization).toEqual({
      teacherClassRelations: [currentRelation],
      classResourceAssignments: [currentAssignment],
      teacherStudentRelations: [],
      studentResourceAssignments: [],
    });
    expect(forwarded.taskAuthorization.teacherClassRelations).not.toContainEqual(
      expect.objectContaining({id: 'stale-sheet-relation'}),
    );
    expect(res.statusCode).toBe(200);
  });

  it('forwards no class grant after Supabase revoke despite stale Sheet-side relations', async () => {
    listAuthorizedTeacherClassRelationsMock.mockResolvedValue([]);
    listClassResourceAssignmentsMock.mockResolvedValue([]);
    sessionUserIdMock.mockReturnValue('session-teacher');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: async () => '{"success":true,"data":{"id":"task-1"}}',
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler(post({
      action: 'create',
      entity: 'Gorevler',
      data: {id: 'task-1', studentId: 'student-1', resourceId: 'resource-1'},
      taskAuthorization: {
        teacherClassRelations: [{id: 'stale-revoked-relation'}],
        classResourceAssignments: [{id: 'stale-class-assignment'}],
      },
    }), res);

    const forwarded = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(forwarded.taskAuthorization).toEqual({
      teacherClassRelations: [],
      classResourceAssignments: [],
      teacherStudentRelations: [],
      studentResourceAssignments: [],
    });
    expect(res.statusCode).toBe(200);
  });

  it('rejects a missing session without calling the Supabase helper', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    sessionUserIdMock.mockReturnValue(undefined);
    const res = response();

    await handler(post({action: 'class-resource-assignment-list'}), res);

    expect(res.statusCode).toBe(401);
    expect(listClassResourceAssignmentsMock).not.toHaveBeenCalled();
    expect(createClassResourceAssignmentMock).not.toHaveBeenCalled();
    expect(deactivateClassResourceAssignmentMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a Supabase actor authorization failure to 403 without leaking details', async () => {
    listClassResourceAssignmentsMock.mockRejectedValue(
      new SupabaseActorAuthenticationError('ADMIN role required.'),
    );
    const res = response();

    await handler(post({action: 'class-resource-assignment-list'}), res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({
      success: false,
      error: 'Bu işlem için yetkili aktif bir hesap gerekir.',
    });
  });

  it('maps duplicate active assignments to 409', async () => {
    createClassResourceAssignmentMock.mockRejectedValue(
      new Error('An active assignment already exists for this class and resource.'),
    );
    const res = response();

    await handler(post({
      action: 'class-resource-assignment-create',
      data: {classId: 'class-1', resourceId: 'resource-1'},
    }), res);

    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      success: false,
      error: 'Bu sınıf ve kaynak için aktif atama zaten mevcut.',
    });
  });

  it('maps missing assignment targets to 404 and invalid input to 400', async () => {
    deactivateClassResourceAssignmentMock.mockRejectedValue(
      new Error('Active class resource assignment was not found in the ADMIN’s organization.'),
    );
    const missingAssignmentRes = response();
    await handler(post({
      action: 'class-resource-assignment-deactivate',
      data: {assignmentId: 'missing'},
    }), missingAssignmentRes);

    const invalidInputRes = response();
    await handler(post({
      action: 'class-resource-assignment-create',
      data: {classId: 'class-1'},
    }), invalidInputRes);

    expect(missingAssignmentRes.statusCode).toBe(404);
    expect(invalidInputRes.statusCode).toBe(400);
    expect(createClassResourceAssignmentMock).not.toHaveBeenCalled();
  });
});
