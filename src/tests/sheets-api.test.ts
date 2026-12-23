import {verifyPbkdf2Password} from '../../api/_lib/authCrypto';
import {issueSession} from '../../api/_lib/session';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {...actual, findMustChangePasswordByUserId: async () => false};
});
import realHandler from '../../api/data';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';
const {
  requireSupabaseActor,
  requireSupabaseAdminActor,
  readTeacherDirectory,
  readTeacherProfiles,
  createTeacher,
  archiveTeacher,
  updateTeacher,
  previewTeacherArchive,
  createResource,
  archiveResource,
  softDeleteResource,
  createResourceTopic,
  updateResource,
  updateResourceTopic,
  deleteResourceTopic,
  readResources,
  readResourceTopics,
  readSubjects,
  createTeacherStudentRelation,
  deactivateTeacherStudentRelation,
  executeTeacherStudentRelationCleanup,
  getAuthorizedTeacherStudentScope,
  listAuthorizedTeacherStudentRelations,
  previewTeacherStudentRelationCleanup,
  updateTeacherStudentRelation,
  createTeacherClassRelation,
  deleteTeacherClassRelation,
  listAuthorizedTeacherClassRelations,
  listClassResourceAssignments,
  assignTeacherResource,
  deactivateTeacherResourceAssignment,
  getTeacherResourceAssignment,
  listTeacherResourceAssignments,
  createStudentResourceBatch,
  listAuthorizedStudentResourceAssignments,
  updateStudentResourceAssignment,
  deleteStudentResourceAssignment,
  createSupabaseDailyTask,
  createSupabaseClassDailyTasks,
  getSupabaseDailyTask,
  listSupabaseDailyTasks,
  softDeleteSupabaseDailyTask,
  updateSupabaseDailyTask,
  createSupabaseStudyRecord,
  getSupabaseStudyRecord,
  listSupabaseStudyRecords,
  softDeleteSupabaseStudyRecord,
  updateSupabaseStudyRecord,
  listSupabaseCompletedPages,
  recomputeSupabaseCompletedPages,
  listSupabaseNotifications,
  listSupabaseClassTaskExemptions,
  createSupabaseWeeklyPlan,
  deleteSupabaseWeeklyPlan,
  getSupabaseWeeklyPlan,
  listSupabaseWeeklyPlans,
  updateSupabaseWeeklyPlan,
  appendSupabaseAuditLog,
  getSupabaseAuditLog,
  listSupabaseAuditLogs,
  listSupabaseClasses,
  listSupabaseOrganizations,
  createSupabaseClass,
  readSnapshotDirectory,
  updateSupabaseStudentProfile,
} = vi.hoisted(() => ({
  requireSupabaseActor: vi.fn(),
  requireSupabaseAdminActor: vi.fn(),
  readTeacherDirectory: vi.fn(),
  readTeacherProfiles: vi.fn(),
  createTeacher: vi.fn(),
  archiveTeacher: vi.fn(),
  updateTeacher: vi.fn(),
  previewTeacherArchive: vi.fn(),
  createResource: vi.fn(),
  archiveResource: vi.fn(),
  softDeleteResource: vi.fn(),
  createResourceTopic: vi.fn(),
  updateResource: vi.fn(),
  updateResourceTopic: vi.fn(),
  deleteResourceTopic: vi.fn(),
  readResources: vi.fn(async () => []),
  readResourceTopics: vi.fn(async () => []),
  readSubjects: vi.fn(async () => [{
    id: 'subject-1', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false,
  }]),
  createTeacherStudentRelation: vi.fn(),
  deactivateTeacherStudentRelation: vi.fn(),
  executeTeacherStudentRelationCleanup: vi.fn(),
  getAuthorizedTeacherStudentScope: vi.fn(async () => ({relations: []})),
  listAuthorizedTeacherStudentRelations: vi.fn(async () => []),
  previewTeacherStudentRelationCleanup: vi.fn(),
  updateTeacherStudentRelation: vi.fn(),
  createTeacherClassRelation: vi.fn(),
  deleteTeacherClassRelation: vi.fn(),
  listAuthorizedTeacherClassRelations: vi.fn(async () => []),
  listClassResourceAssignments: vi.fn(async () => []),
  assignTeacherResource: vi.fn(),
  deactivateTeacherResourceAssignment: vi.fn(),
  getTeacherResourceAssignment: vi.fn(),
  listTeacherResourceAssignments: vi.fn(async () => []),
  createStudentResourceBatch: vi.fn(),
  listAuthorizedStudentResourceAssignments: vi.fn(async () => []),
  updateStudentResourceAssignment: vi.fn(),
  deleteStudentResourceAssignment: vi.fn(),
  createSupabaseDailyTask: vi.fn(),
  createSupabaseClassDailyTasks: vi.fn(),
  getSupabaseDailyTask: vi.fn(),
  listSupabaseDailyTasks: vi.fn(),
  softDeleteSupabaseDailyTask: vi.fn(),
  updateSupabaseDailyTask: vi.fn(),
  createSupabaseStudyRecord: vi.fn(),
  getSupabaseStudyRecord: vi.fn(),
  listSupabaseStudyRecords: vi.fn(),
  softDeleteSupabaseStudyRecord: vi.fn(),
  updateSupabaseStudyRecord: vi.fn(),
  listSupabaseCompletedPages: vi.fn(),
  recomputeSupabaseCompletedPages: vi.fn(),
  listSupabaseNotifications: vi.fn(),
  listSupabaseClassTaskExemptions: vi.fn(async () => []),
  createSupabaseWeeklyPlan: vi.fn(),
  deleteSupabaseWeeklyPlan: vi.fn(),
  getSupabaseWeeklyPlan: vi.fn(),
  listSupabaseWeeklyPlans: vi.fn(),
  updateSupabaseWeeklyPlan: vi.fn(),
  appendSupabaseAuditLog: vi.fn(),
  getSupabaseAuditLog: vi.fn(),
  listSupabaseAuditLogs: vi.fn(),
  listSupabaseClasses: vi.fn(),
  listSupabaseOrganizations: vi.fn(),
  createSupabaseClass: vi.fn(),
  readSnapshotDirectory: vi.fn(),
  updateSupabaseStudentProfile: vi.fn(),
}));
vi.mock('../../api/_lib/supabaseDirectoryRepository.js', () => ({readSnapshotDirectory}));
vi.mock('../../api/_lib/supabaseStudentsRepository.js', () => ({
  updateSupabaseStudentProfile,
  StudentCreationRequestError: class extends Error {
    constructor(message: string, readonly statusCode: number = 400) { super(message); }
  },
}));
vi.mock('../../api/_lib/supabaseDailyTasksRepository.js', () => ({
  createSupabaseDailyTask,
  createSupabaseClassDailyTasks,
  getSupabaseDailyTask,
  listSupabaseDailyTasks,
  softDeleteSupabaseDailyTask,
  updateSupabaseDailyTask,
  SupabaseDailyTaskError: class SupabaseDailyTaskError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
}));
vi.mock('../../api/_lib/supabaseStudyRecordsRepository.js', () => ({
  createSupabaseStudyRecord,
  getSupabaseStudyRecord,
  listSupabaseStudyRecords,
  softDeleteSupabaseStudyRecord,
  updateSupabaseStudyRecord,
  SupabaseStudyRecordError: class SupabaseStudyRecordError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
}));
vi.mock('../../api/_lib/supabaseCompletedPagesRepository.js', () => ({
  listSupabaseCompletedPages,
  recomputeSupabaseCompletedPages,
}));
vi.mock('../../api/_lib/supabaseNotificationsRepository.js', () => ({
  listSupabaseNotifications,
  createSupabaseNotification: vi.fn(),
  markAllSupabaseNotificationsRead: vi.fn(),
  markSupabaseNotificationRead: vi.fn(),
  SupabaseNotificationError: class extends Error {},
}));
vi.mock('../../api/_lib/supabaseClassMembershipRepository.js', () => ({
  listSupabaseClassTaskExemptions,
}));
vi.mock('../../api/_lib/supabaseWeeklyPlansRepository.js', () => ({
  createSupabaseWeeklyPlan,
  deleteSupabaseWeeklyPlan,
  getSupabaseWeeklyPlan,
  listSupabaseWeeklyPlans,
  updateSupabaseWeeklyPlan,
  SupabaseWeeklyPlanError: class SupabaseWeeklyPlanError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
}));
import {SupabaseWeeklyPlanError as WeeklyPlanApiError} from '../../api/_lib/supabaseWeeklyPlansRepository.js';
vi.mock('../../api/_lib/supabaseAuditLogsRepository.js', () => ({
  appendSupabaseAuditLog,
  getSupabaseAuditLog,
  listSupabaseAuditLogs,
  SupabaseAuditLogError: class SupabaseAuditLogError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
}));
import {SupabaseAuditLogError as AuditLogApiError} from '../../api/_lib/supabaseAuditLogsRepository.js';
vi.mock('../../api/_lib/supabaseClassesRepository.js', () => ({
  listSupabaseClasses,
  createSupabaseClass,
  ClassCreationError: class extends Error {
    constructor(message: string, readonly statusCode: number = 400) { super(message); }
  },
}));
vi.mock('../../api/_lib/supabaseOrganizationsRepository.js', () => ({
  listSupabaseOrganizations,
}));
vi.mock('../../api/_lib/studentResourceAssignments.js', () => ({
  createStudentResourceBatch,
  listAuthorizedStudentResourceAssignments,
  updateStudentResourceAssignment,
  deleteStudentResourceAssignment,
  previewStudentResourceAssignmentCleanup: vi.fn(async () => ({
    operation: 'STUDENT_RESOURCE_ASSIGNMENTS',
    organizationId: 'org-server',
    targetCount: 0,
    protectedPrivateTutorCount: 0,
    protectedRecords: {},
    planToken: 'assignment-plan-token',
  })),
  executeStudentResourceAssignmentCleanup: vi.fn(async () => ({
    operation: 'STUDENT_RESOURCE_ASSIGNMENTS',
    organizationId: 'org-server',
    targetCount: 0,
    cleanedCount: 0,
    residualCount: 0,
  })),
}));
vi.mock('../../api/_lib/supabaseTeacherStudentRelations.js', () => ({
  createTeacherStudentRelation,
  deactivateTeacherStudentRelation,
  executeTeacherStudentRelationCleanup,
  getAuthorizedTeacherStudentScope,
  listAuthorizedTeacherStudentRelations,
  previewTeacherStudentRelationCleanup,
  updateTeacherStudentRelation,
}));
vi.mock('../../api/_lib/teacherClassRelations.js', () => ({
  createTeacherClassRelation,
  deleteTeacherClassRelation,
  listAuthorizedTeacherClassRelations,
  teacherClassRelationsForTeacherRead: vi.fn(async () => []),
}));
vi.mock('../../api/_lib/classResourceAssignments.js', () => ({
  createClassResourceAssignment: vi.fn(),
  deactivateClassResourceAssignment: vi.fn(),
  listClassResourceAssignments,
}));
vi.mock('../../api/_lib/supabaseTeacherResourceAssignments.js', () => ({
  assignTeacherResource,
  deactivateTeacherResourceAssignment,
  getTeacherResourceAssignment,
  listTeacherResourceAssignments,
}));
vi.mock('../../api/_lib/supabaseActor.js', () => ({
  requireSupabaseActor,
  requireSupabaseAdminActor,
  withSupabaseActorRequest: <T>(operation: () => T): T => operation(),
  diagnoseSupabaseActor: vi.fn(),
  SupabaseActorAuthenticationError: class extends Error {},
}));
vi.mock('../../api/_lib/supabaseTeachersRepository.js', () => ({
  readTeacherDirectory, readTeacherProfiles, createTeacher, archiveTeacher, updateTeacher, previewTeacherArchive,
}));
vi.mock('../../api/_lib/supabaseResourcesRepository.js', () => ({
  readResources, createResource, archiveResource, softDeleteResource, updateResource,
}));
vi.mock('../../api/_lib/supabaseResourceTopicsRepository.js', () => ({
  readResourceTopics, createResourceTopic, updateResourceTopic, deleteResourceTopic,
}));
vi.mock('../../api/_lib/supabaseSubjectsRepository.js', () => ({readSubjects}));
const handler: typeof realHandler = (req, res) => realHandler({...req, headers: {cookie: testCookie}}, res);
const unauthenticatedHandler: typeof realHandler = (req, res) => realHandler({...req, headers: {}}, res);

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
  setHeader: () => void;
};

function response(): MockResponse {
  const result = {} as MockResponse;
  result.status = (code) => {
    result.statusCode = code;
    return result;
  };
  result.json = (value) => {
    result.body = value;
    return result;
  };
  result.setHeader = () => undefined;
  return result;
}

describe('/api/data', () => {
  it('serves teacher-resource list and item reads from Supabase', async () => {
    const assignment = {
      id: 'tr-1',
      organizationId: 'org-server',
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
      assignedBy: null,
      isActive: false,
    };
    listTeacherResourceAssignments.mockResolvedValueOnce([assignment] as never);
    const listResult = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'OgretmenKaynakAtamalari'}}, listResult);
    expect(listResult.statusCode).toBe(200);
    expect(listResult.body).toEqual({success: true, data: [assignment]});

    getTeacherResourceAssignment.mockResolvedValueOnce(assignment as never);
    const getResult = response();
    await handler({method: 'POST', body: {action: 'get', entity: 'OgretmenKaynakAtamalari', id: 'tr-1'}}, getResult);
    expect(getResult.statusCode).toBe(200);
    expect(getResult.body).toEqual({success: true, data: assignment});
    expect(listTeacherResourceAssignments).toHaveBeenCalledWith('test-admin');
    expect(getTeacherResourceAssignment).toHaveBeenCalledWith('test-admin', 'tr-1');
  });

  it('validates teacher-resource writes and rejects physical deletion', async () => {
    assignTeacherResource.mockResolvedValueOnce({
      id: 'tr-new', teacherId: 'teacher-1', resourceId: 'resource-1', assignedBy: 'test-admin',
    } as never);
    const createResult = response();
    await handler({
      method: 'POST',
      body: {
        action: 'create',
        entity: 'OgretmenKaynakAtamalari',
        data: {teacherId: 'teacher-1', resourceId: 'resource-1', organizationId: 'forged-org', assignedBy: 'forged-user'},
      },
    }, createResult);
    expect(createResult.statusCode).toBe(200);
    expect(assignTeacherResource).toHaveBeenCalledWith('test-admin', {
      teacherId: 'teacher-1',
      resourceId: 'resource-1',
    });

    const invalidCreate = response();
    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'OgretmenKaynakAtamalari', data: {teacherId: 'teacher-1'}},
    }, invalidCreate);
    expect(invalidCreate.statusCode).toBe(400);

    deactivateTeacherResourceAssignment.mockResolvedValueOnce({id: 'tr-new', isActive: false} as never);
    const updateResult = response();
    await handler({
      method: 'POST',
      body: {action: 'update', entity: 'OgretmenKaynakAtamalari', id: 'tr-new', data: {isActive: false}},
    }, updateResult);
    expect(updateResult.statusCode).toBe(200);
    expect(deactivateTeacherResourceAssignment).toHaveBeenCalledWith('test-admin', 'tr-new');

    const invalidUpdate = response();
    await handler({
      method: 'POST',
      body: {action: 'update', entity: 'OgretmenKaynakAtamalari', id: 'tr-new', data: {isActive: true}},
    }, invalidUpdate);
    expect(invalidUpdate.statusCode).toBe(400);

    const deleteResult = response();
    await handler({
      method: 'POST',
      body: {action: 'delete', entity: 'OgretmenKaynakAtamalari', id: 'tr-new'},
    }, deleteResult);
    expect(deleteResult.statusCode).toBe(405);
  });

  it('injects Supabase teacher-class relations into the existing snapshot response', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const relation = {
      id: 'relation-class-1',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-server',
      isActive: true,
    };
    listAuthorizedTeacherClassRelations.mockResolvedValueOnce([relation]);
    readTeacherDirectory.mockResolvedValueOnce({users: [], teacherProfiles: []});
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          studentResources: [],
        },
      })),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {
      teacherClassRelations: [relation],
      studentResources: [],
    }});
    expect(listAuthorizedTeacherClassRelations).toHaveBeenCalledOnce();
    expect(listAuthorizedTeacherClassRelations).toHaveBeenCalledWith('test-admin');
    expect(listAuthorizedStudentResourceAssignments).toHaveBeenCalledWith('test-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('replaces legacy Sheets classes with organization-scoped Supabase classes in snapshots', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const supabaseClasses = [{
      id: 'class-8a',
      organizationId: 'org-server',
      name: '8-A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    }, {
      id: 'class-smoke',
      organizationId: 'org-server',
      name: 'ZZ-SMOKE-TEST-8',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    }];
    listSupabaseClasses.mockResolvedValueOnce(supabaseClasses as never);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          classes: [{id: 'legacy-class', name: 'Sheets only'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {classes: supabaseClasses}});
    expect(listSupabaseClasses).toHaveBeenCalledWith('test-admin');
  });

  it('keeps a successful empty Supabase class result instead of falling back to Sheets', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    listSupabaseClasses.mockResolvedValueOnce([]);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          classes: [{id: 'legacy-class', name: 'Sheets only'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {classes: []}});
  });

  it('returns a controlled error when the Supabase class read fails instead of returning Sheets classes', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    listSupabaseClasses.mockRejectedValueOnce(new Error('Supabase classes read failed.'));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          classes: [{id: 'legacy-class', name: 'Sheets only'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
  });

  it('replaces legacy Sheets organizations with the actor-scoped Supabase result in snapshots', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const orgs = [{id: 'kurum-1', name: 'Tarhan Koleji', code: 'TARHAN', createdAt: '2025-01-01T00:00:00.000Z'}];
    listSupabaseOrganizations.mockResolvedValueOnce(orgs as never);
    listSupabaseClasses.mockResolvedValueOnce([]);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          organizations: [{id: 'legacy-org', name: 'Sheets only', code: 'LEGACY', createdAt: '2024-01-01T00:00:00.000Z'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {organizations: orgs}});
    expect(listSupabaseOrganizations).toHaveBeenCalledWith('test-admin');
  });

  it('keeps a successful empty Supabase organization result instead of falling back to Sheets', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    listSupabaseOrganizations.mockResolvedValueOnce([]);
    listSupabaseClasses.mockResolvedValueOnce([]);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          organizations: [{id: 'legacy-org', name: 'Sheets only', code: 'LEGACY', createdAt: '2024-01-01T00:00:00.000Z'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {organizations: []}});
  });

  it('returns a controlled error when the Supabase organization read fails instead of returning Sheets organizations', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    listSupabaseOrganizations.mockRejectedValueOnce(new Error('Supabase organizations read failed.'));
    listSupabaseClasses.mockResolvedValueOnce([]);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          organizations: [{id: 'legacy-org', name: 'Sheets only', code: 'LEGACY', createdAt: '2024-01-01T00:00:00.000Z'}],
        },
      })),
    })));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
  });

  it('injects canonical Supabase student-resource results into the existing snapshot', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const assignment = {
      id: 'assignment-1',
      organizationId: 'org-server',
      studentId: 'student-1',
      resourceId: 'resource-1',
      teacherId: null,
      assignedBy: 'test-admin',
      isActive: true,
      assignedStartPage: 2,
      assignedEndPage: 12,
      targetDate: '2026-12-31',
      dailyQuestionTarget: 20,
      description: 'Plan',
      status: 'ACTIVE',
      assignedAt: '2026-09-30T12:00:00.000Z',
    };
    listAuthorizedStudentResourceAssignments.mockResolvedValueOnce([assignment]);
    readTeacherDirectory.mockResolvedValueOnce({users: [], teacherProfiles: []});
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'ADMIN', organizationId: 'org-server'}],
          studentResources: [],
        },
      })),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {studentResources: [assignment]}});
    expect(listAuthorizedStudentResourceAssignments).toHaveBeenCalledWith('test-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects the retired generic Sheets task create action', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'Gorevler', data: {id: 'task-1'}},
    }, result);

    expect(result.statusCode).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes student-resource update and hard delete to Supabase without retired transport', async () => {
    updateStudentResourceAssignment.mockResolvedValueOnce({id: 'assignment-1', assignedStartPage: 3});
    deleteStudentResourceAssignment.mockResolvedValueOnce(undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const updateResult = response();
    await handler({method: 'POST', body: {
      action: 'update',
      entity: 'OgrenciKaynakAtamalari',
      id: 'assignment-1',
      data: {assignedStartPage: 3},
    }}, updateResult);
    const deleteResult = response();
    await handler({method: 'POST', body: {
      action: 'delete',
      entity: 'OgrenciKaynakAtamalari',
      id: 'assignment-1',
    }}, deleteResult);

    expect(updateResult.statusCode).toBe(200);
    expect(deleteResult.statusCode).toBe(200);
    expect(updateStudentResourceAssignment).toHaveBeenCalledWith(
      'test-admin',
      'assignment-1',
      {assignedStartPage: 3},
    );
    expect(deleteStudentResourceAssignment).toHaveBeenCalledWith('test-admin', 'assignment-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes teacher-class creation and deletion to Supabase without retired transport writes', async () => {
    const relation = {
      id: 'relation-class-1',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-server',
      isActive: true,
    };
    createTeacherClassRelation.mockResolvedValueOnce(relation);
    deleteTeacherClassRelation.mockResolvedValueOnce(relation);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const createResult = response();
    await handler({method: 'POST', body: {
      action: 'teacher-class-relation-create',
      data: {teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1'},
    }}, createResult);
    const deleteResult = response();
    await handler({method: 'POST', body: {
      action: 'teacher-class-relation-delete',
      data: {relationId: relation.id},
    }}, deleteResult);

    expect(createResult.statusCode).toBe(200);
    expect(deleteResult.statusCode).toBe(200);
    expect(createTeacherClassRelation).toHaveBeenCalledWith('test-admin', {
      teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1',
    });
    expect(deleteTeacherClassRelation).toHaveBeenCalledWith('test-admin', relation.id);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads direct teacher-class relation lists from Supabase', async () => {
    const relation = {
      id: 'relation-class-1',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-server',
      isActive: true,
    };
    listAuthorizedTeacherClassRelations.mockResolvedValueOnce([relation]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'list',
      entity: 'OgretmenSinifIliskileri',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: [relation]});
    expect(listAuthorizedTeacherClassRelations).toHaveBeenCalledWith('test-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retires generic student listing without reading relations or forwarding a legacy scope', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const relation = {
      id: 'relation-class-1',
      teacherId: 'teacher-1',
      classId: 'class-1',
      subjectId: 'subject-1',
      organizationId: 'org-server',
      isActive: true,
    };
    listAuthorizedTeacherClassRelations.mockResolvedValueOnce([relation]);
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: {get: () => 'application/json'},
      text: () => Promise.resolve(JSON.stringify({success: true, data: []})),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Ogrenciler'}}, result);

    expect(result.statusCode).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(listAuthorizedTeacherClassRelations).not.toHaveBeenCalled();
  });

  describe('scopedSnapshot is Supabase-only (zero retired transport dependency)', () => {
    it('rejects unauthorized actors before starting parallel collection reads', async () => {
      requireSupabaseActor.mockRejectedValueOnce(new SupabaseActorAuthenticationError('Inactive account'));
      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);
      expect(result.statusCode).toBe(403);
      expect(listSupabaseDailyTasks).not.toHaveBeenCalled();
      expect(listAuthorizedTeacherClassRelations).not.toHaveBeenCalled();
    });

    it('does not publish partial data when a parallel relationship read fails', async () => {
      listClassResourceAssignments.mockRejectedValueOnce(new Error('Database unavailable'));
      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);
      expect(result.statusCode).toBe(502);
      expect(result.body).toMatchObject({success: false});
      expect(result.body).not.toHaveProperty('data');
    });

    it('starts homework and resource reads while class relations are still loading', async () => {
      let releaseClasses!: (value: never[]) => void;
      listAuthorizedTeacherClassRelations.mockImplementationOnce(() => new Promise(resolve => { releaseClasses = resolve; }));
      const result = response();
      const pending = handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);
      try {
        await vi.waitFor(() => {
          expect(listSupabaseDailyTasks).toHaveBeenCalledWith('test-admin');
          expect(listSupabaseStudyRecords).toHaveBeenCalledWith('test-admin');
          expect(listClassResourceAssignments).toHaveBeenCalledWith('test-admin');
          expect(listTeacherResourceAssignments).toHaveBeenCalledWith('test-admin');
        });
      } finally {
        releaseClasses([]);
        await pending;
      }
      expect(result.statusCode).toBe(200);
    });

    const scopedData = (supabaseOverrides: {
      tasks?: unknown[]; studyRecords?: unknown[]; completedPages?: unknown[]; notifications?: unknown[];
      auditLogs?: unknown[];
    } = {}) => {
      listSupabaseDailyTasks.mockResolvedValueOnce((supabaseOverrides.tasks ?? []) as never);
      listSupabaseStudyRecords.mockResolvedValueOnce((supabaseOverrides.studyRecords ?? []) as never);
      listSupabaseCompletedPages.mockResolvedValueOnce((supabaseOverrides.completedPages ?? []) as never);
      listSupabaseNotifications.mockResolvedValueOnce((supabaseOverrides.notifications ?? []) as never);
      listSupabaseClassTaskExemptions.mockResolvedValueOnce([] as never);
      listSupabaseAuditLogs.mockResolvedValueOnce((supabaseOverrides.auditLogs ?? []) as never);
    };

    it('never calls fetch even when retired transport would otherwise be fully configured and fetch would throw if invoked', async () => {
      vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
      vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
      vi.stubEnv('ACTOR_ASSERTION_SECRET', 'unit-test-assertion-secret');
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData({tasks: [{id: 'task-1'}], auditLogs: [{id: 'audit-1'}]});
      listSupabaseWeeklyPlans.mockResolvedValueOnce([{id: 'plan-1'}]);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        success: true,
        data: {dailyTasks: [{id: 'task-1'}], weeklyPlans: [{id: 'plan-1'}], auditLogs: [{id: 'audit-1'}]},
      });
      expect(listSupabaseWeeklyPlans).toHaveBeenCalledWith('test-admin');
      expect(listSupabaseAuditLogs).toHaveBeenCalledWith('test-admin');
    });

    it('returns Supabase-only data with no GOOGLE_SHEETS_API_TOKEN configured', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData({tasks: [{id: 'task-1'}]});

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        success: true,
        data: {
          dailyTasks: [{id: 'task-1'}],
          studyRecords: [],
          studentCompletedPages: [],
          notifications: [],
          completedPagesSource: 'SUPABASE',
          weeklyPlans: [],
          auditLogs: [],
        },
      });
    });

    it('returns Supabase-only data with no GOOGLE_SHEETS_API_URL configured', async () => {
      vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData({completedPages: [{id: 'page-1'}]});

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        success: true,
        data: {studentCompletedPages: [{id: 'page-1'}], completedPagesSource: 'SUPABASE'},
      });
    });

    it('returns Supabase-only data even when ACTOR_ASSERTION_SECRET is unset (createActorAssertion would throw if called)', async () => {
      vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
      vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
      vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData({studyRecords: [{id: 'record-1'}]});

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {studyRecords: [{id: 'record-1'}]}});
    });

    it.each([
      ['ADMIN', 'INSTITUTE_ADMIN'],
      ['TEACHER', 'TEACHER'],
      ['STUDENT', 'STUDENT'],
    ])('works Supabase-only for a %s actor with zero retired transport dependency', async (_label, role) => {
      requireSupabaseActor.mockResolvedValue({
        id: 'test-admin', organizationId: 'org-server', role, isActive: true,
      });
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      scopedData({notifications: [{id: 'own-notification'}]});

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {notifications: [{id: 'own-notification'}]}});
      expect(listSupabaseDailyTasks).toHaveBeenCalledWith('test-admin');
      expect(listSupabaseStudyRecords).toHaveBeenCalledWith('test-admin');
      expect(listSupabaseCompletedPages).toHaveBeenCalledWith('test-admin');
      expect(listSupabaseNotifications).toHaveBeenCalledWith('test-admin');
      expect(listSupabaseClassTaskExemptions).toHaveBeenCalledWith('test-admin');
    });

    it('does not fall back to Sheets data when every Supabase collection is empty', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      scopedData();

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        data: {
          weeklyPlans: [], dailyTasks: [], studyRecords: [], studentCompletedPages: [], notifications: [],
        },
      });
    });

    it('returns an explicit error when the weekly plan read fails instead of falling back to Sheets', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData();
      listSupabaseWeeklyPlans.mockRejectedValueOnce(new Error('Weekly plans read failed.'));

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(502);
      expect(result.body).toEqual({
        success: false,
        error: 'Rol bazlı özet verisi okunamadı: weeklyPlans.',
        failedCollections: ['weeklyPlans'],
        schemaErrors: [],
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns an explicit error when the audit log read fails instead of falling back to Sheets', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      scopedData();
      listSupabaseAuditLogs.mockReset();
      listSupabaseAuditLogs.mockRejectedValueOnce(new Error('Audit logs read failed.'));

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(502);
      expect(result.body).toEqual({
        success: false,
        error: 'Rol bazlı özet verisi okunamadı: auditLogs.',
        failedCollections: ['auditLogs'],
        schemaErrors: [],
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('injects Supabase teacher relations and resource assignments into the response, with retired transport never contacted', async () => {
      requireSupabaseActor.mockResolvedValueOnce({
        id: 'test-admin', organizationId: 'org-server', role: 'TEACHER', isActive: true,
      });

      const relation = {
        id: 'relation-current',
        organizationId: 'org-server',
        teacherId: 'teacher-current',
        studentId: 'student-current',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      };
      getAuthorizedTeacherStudentScope.mockResolvedValueOnce({
        relations: [relation],
        teacherProfile: {
          id: 'teacher-current',
          organizationId: 'org-server',
          userId: 'test-admin',
          branchSubjectId: 'subject-current',
        },
      } as never);
      listTeacherResourceAssignments.mockResolvedValueOnce([{
        id: 'tr-current',
        organizationId: 'org-server',
        teacherId: 'teacher-current',
        resourceId: 'resource-current',
        assignedBy: null,
        isActive: true,
        assignedAt: '2026-10-01T08:00:00.000Z',
        createdAt: '2026-10-01T08:00:00.000Z',
        updatedAt: '2026-10-01T08:00:00.000Z',
      }] as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      scopedData();

      const result = response();
      await handler({
        method: 'POST',
        body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}},
      }, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        data: {
          teacherStudentRelations: [relation],
          teacherResources: [{id: 'tr-current', assignedBy: null}],
        },
      });
    });

    it('returns an empty relation list from Supabase with retired transport never contacted', async () => {
      getAuthorizedTeacherStudentScope.mockResolvedValueOnce({relations: []});
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      scopedData();

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {teacherStudentRelations: []}});
    });

    it('still fails with 502 (no silent empty-list degrade) on a genuine Supabase notification read error, with retired transport never contacted', async () => {
      listSupabaseNotifications.mockRejectedValueOnce(new Error('notification database unavailable'));
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(502);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toEqual({
        success: false,
        error: 'Rol bazlı özet verisi okunamadı: notifications.',
        failedCollections: ['notifications'],
        schemaErrors: [],
      });
    });

    it('still fails with 502 (no silent degrade) on a genuine Supabase study-record read error, with retired transport never contacted', async () => {
      listSupabaseStudyRecords.mockRejectedValueOnce(new Error('study record database unavailable'));
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(502);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sources study records from Supabase only, with retired transport never contacted', async () => {
      const supabaseRecords = [{id: 'supabase-record', recordDate: '2026-10-01'}];
      listSupabaseStudyRecords.mockResolvedValueOnce(supabaseRecords as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {studyRecords: supabaseRecords}});
      expect(listSupabaseStudyRecords).toHaveBeenCalledWith('test-admin');
    });

    it('returns an empty Supabase study-record result, with retired transport never contacted', async () => {
      listSupabaseStudyRecords.mockResolvedValueOnce([] as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {studyRecords: []}});
    });

    it('sources completed pages from Supabase only, with retired transport never contacted', async () => {
      const supabasePages = [{
        id: 'scp-assignment-1-10',
        studentResourceId: 'assignment-1',
        studentId: 'student-1',
        pageNumber: 10,
        completedAt: '2026-10-01T18:00:00.000Z',
      }];
      listSupabaseCompletedPages.mockResolvedValueOnce(supabasePages as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        data: {
          studentCompletedPages: supabasePages,
          completedPagesSource: 'SUPABASE',
        },
      });
      expect(listSupabaseCompletedPages).toHaveBeenCalledWith('test-admin');
    });

    it('sources notifications from Supabase only, with retired transport never contacted', async () => {
      const notifications = [{id: 'own-notification'}];
      listSupabaseNotifications.mockResolvedValueOnce(notifications as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {notifications, appSettings: []}});
      expect(listSupabaseNotifications).toHaveBeenCalledWith('test-admin');
    });

    it('returns empty notifications from Supabase, with retired transport never contacted', async () => {
      listSupabaseNotifications.mockResolvedValueOnce([] as never);
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const result = response();
      await handler({method: 'POST', body: {action: 'scopedSnapshot', scope: {userId: 'test-admin'}}}, result);

      expect(result.statusCode).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({data: {notifications: []}});
      expect(listSupabaseNotifications).toHaveBeenCalledWith('test-admin');
    });
  });

  describe('IslemKayitlari uses Supabase before the legacy retired transport path', () => {
    const auditLog = {
      id: '11111111-1111-4111-8111-111111111111',
      actorId: 'test-admin',
      actorName: 'Test Admin',
      actorRole: 'ADMIN',
      action: 'RESOURCE_CREATED',
      targetType: 'RESOURCE',
      targetId: 'resource-1',
      timestamp: '2026-10-03T17:00:00.000Z',
    };

    it('lists and gets audit logs without a Sheets token or fetch', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      listSupabaseAuditLogs.mockResolvedValueOnce([auditLog]);
      getSupabaseAuditLog.mockResolvedValueOnce(auditLog);

      const listResult = response();
      await handler({method: 'POST', body: {action: 'list', entity: 'IslemKayitlari'}}, listResult);
      const getResult = response();
      await handler({
        method: 'POST',
        body: {action: 'get', entity: 'IslemKayitlari', id: auditLog.id},
      }, getResult);

      expect(listResult.body).toEqual({success: true, data: [auditLog]});
      expect(getResult.body).toEqual({success: true, data: auditLog});
      expect(listSupabaseAuditLogs).toHaveBeenCalledWith('test-admin');
      expect(getSupabaseAuditLog).toHaveBeenCalledWith('test-admin', auditLog.id);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('appends through Supabase and forwards only to the audit repository without fetch', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      appendSupabaseAuditLog.mockResolvedValueOnce(auditLog);
      const event = {
        id: 'forged-id',
        actorId: 'forged-user',
        actorName: 'Forged Name',
        actorRole: 'STUDENT',
        timestamp: '1999-01-01T00:00:00.000Z',
        action: 'RESOURCE_CREATED',
        targetType: 'RESOURCE',
        targetId: 'resource-1',
      };

      const result = response();
      await handler({
        method: 'POST',
        body: {action: 'create', entity: 'IslemKayitlari', data: event},
      }, result);

      expect(result.body).toEqual({success: true, data: auditLog});
      expect(appendSupabaseAuditLog).toHaveBeenCalledWith('test-admin', event);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects STUDENT append authorization errors without a Sheets fallback', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      appendSupabaseAuditLog.mockRejectedValueOnce(
        new AuditLogApiError('Students may not create audit logs.', 403),
      );

      const result = response();
      await handler({
        method: 'POST',
        body: {
          action: 'create',
          entity: 'IslemKayitlari',
          data: {action: 'TASK_COMPLETED', targetType: 'DAILY_TASK', targetId: 'task-1'},
        },
      }, result);

      expect(result.statusCode).toBe(403);
      expect(result.body).toEqual({success: false, error: 'Students may not create audit logs.'});
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each(['update', 'delete'])('rejects append-only %s requests before legacy setup', async (action) => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      const result = response();

      await handler({
        method: 'POST',
        body: {action, entity: 'IslemKayitlari', id: auditLog.id, data: {note: 'forged'}},
      }, result);

      expect(result.statusCode).toBe(405);
      expect(result.body).toEqual({success: false, error: 'Audit logs are append-only.'});
      expect(fetchMock).not.toHaveBeenCalled();
      expect(appendSupabaseAuditLog).not.toHaveBeenCalled();
    });

    it.each(['list', 'create'] as const)(
      'returns an explicit Supabase error for %s without attempting a Sheets fallback',
      async (action) => {
        const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
        vi.stubGlobal('fetch', fetchMock);
        if (action === 'list') listSupabaseAuditLogs.mockRejectedValueOnce(new Error('database unavailable'));
        if (action === 'create') appendSupabaseAuditLog.mockRejectedValueOnce(new Error('database unavailable'));
        const result = response();

        await handler({
          method: 'POST',
          body: {
            action,
            entity: 'IslemKayitlari',
            ...(action === 'create'
              ? {data: {action: 'RESOURCE_CREATED', targetType: 'RESOURCE', targetId: 'resource-1'}}
              : {}),
          },
        }, result);

        expect(result.statusCode).toBe(502);
        expect(result.body).toEqual({success: false, error: 'Supabase audit log operation failed.'});
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );
  });

  describe('HaftalikPlanlar uses Supabase before the legacy retired transport path', () => {
    const plan = {
      id: 'plan-1',
      studentId: 'student-1',
      weekStartDate: '2026-10-05',
      weekEndDate: '2026-10-11',
      title: 'Haftalık plan',
      createdAt: '2026-10-03T10:00:00.000Z',
    };

    it('lists and gets weekly plans without a Sheets token or fetch', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      listSupabaseWeeklyPlans.mockResolvedValueOnce([plan]);
      getSupabaseWeeklyPlan.mockResolvedValueOnce(plan);

      const listResult = response();
      await handler({method: 'POST', body: {action: 'list', entity: 'HaftalikPlanlar'}}, listResult);
      const getResult = response();
      await handler({
        method: 'POST',
        body: {action: 'get', entity: 'HaftalikPlanlar', id: 'plan-1'},
      }, getResult);

      expect(listResult.statusCode).toBe(200);
      expect(listResult.body).toEqual({success: true, data: [plan]});
      expect(getResult.statusCode).toBe(200);
      expect(getResult.body).toEqual({success: true, data: plan});
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('creates, updates, and deletes weekly plans through Supabase without fetch', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      createSupabaseWeeklyPlan.mockResolvedValueOnce(plan);
      updateSupabaseWeeklyPlan.mockResolvedValueOnce({...plan, title: 'Güncel'});
      deleteSupabaseWeeklyPlan.mockResolvedValueOnce({...plan, title: 'Güncel'});

      const createResult = response();
      await handler({
        method: 'POST',
        body: {action: 'create', entity: 'HaftalikPlanlar', data: {studentId: 'student-1'}},
      }, createResult);
      const updateResult = response();
      await handler({
        method: 'POST',
        body: {action: 'update', entity: 'HaftalikPlanlar', id: 'plan-1', data: {title: 'Güncel'}},
      }, updateResult);
      const deleteResult = response();
      await handler({
        method: 'POST',
        body: {action: 'delete', entity: 'HaftalikPlanlar', id: 'plan-1'},
      }, deleteResult);

      expect(createResult.body).toEqual({success: true, data: plan});
      expect(updateResult.body).toEqual({success: true, data: {...plan, title: 'Güncel'}});
      expect(deleteResult.body).toEqual({success: true, data: {...plan, title: 'Güncel'}});
      expect(createSupabaseWeeklyPlan).toHaveBeenCalledWith('test-admin', {studentId: 'student-1'});
      expect(updateSupabaseWeeklyPlan).toHaveBeenCalledWith('test-admin', 'plan-1', {title: 'Güncel'});
      expect(deleteSupabaseWeeklyPlan).toHaveBeenCalledWith('test-admin', 'plan-1');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns an explicit Supabase error without attempting a Sheets fallback', async () => {
      const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
      vi.stubGlobal('fetch', fetchMock);
      listSupabaseWeeklyPlans.mockRejectedValueOnce(new Error('database unavailable'));

      const result = response();
      await handler({method: 'POST', body: {action: 'list', entity: 'HaftalikPlanlar'}}, result);

      expect(result.statusCode).toBe(502);
      expect(result.body).toEqual({success: false, error: 'Supabase weekly plan operation failed.'});
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each(['create', 'update', 'delete'] as const)(
      'returns weekly plan authorization errors for %s without a Sheets fallback',
      async (action) => {
        const fetchMock = vi.fn(() => { throw new Error('APPS_SCRIPT_MUST_NOT_BE_CALLED'); });
        vi.stubGlobal('fetch', fetchMock);
        const authorizationError = new WeeklyPlanApiError('Only teachers may modify weekly plans.', 403);
        if (action === 'create') createSupabaseWeeklyPlan.mockRejectedValueOnce(authorizationError);
        if (action === 'update') updateSupabaseWeeklyPlan.mockRejectedValueOnce(authorizationError);
        if (action === 'delete') deleteSupabaseWeeklyPlan.mockRejectedValueOnce(authorizationError);

        const result = response();
        await handler({
          method: 'POST',
          body: {
            action,
            entity: 'HaftalikPlanlar',
            ...(action === 'create' ? {data: {studentId: 'student-1'}} : {id: 'plan-1', data: {title: 'X'}}),
          },
        }, result);

        expect(result.statusCode).toBe(403);
        expect(result.body).toEqual({success: false, error: 'Only teachers may modify weekly plans.'});
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );
  });

  it('routes StudyRecord CRUD actions to Supabase and rejects generic Sheets CRUD', async () => {
    const record = {
      id: 'record-1',
      studentId: 'student-1',
      resourceId: 'resource-1',
      recordDate: '2026-10-01',
    };
    listSupabaseStudyRecords.mockResolvedValueOnce([record] as never);
    const listResult = response();
    await handler({method: 'POST', body: {action: 'study-record-list'}}, listResult);
    expect(listResult.body).toEqual({success: true, data: [record]});

    getSupabaseStudyRecord.mockResolvedValue(record as never);
    const getResult = response();
    await handler({method: 'POST', body: {action: 'study-record-get', id: 'record-1'}}, getResult);
    expect(getSupabaseStudyRecord).toHaveBeenCalledWith('test-admin', 'record-1');

    createSupabaseStudyRecord.mockResolvedValueOnce(record as never);
    const createResult = response();
    await handler({method: 'POST', body: {action: 'study-record-create', data: {id: 'record-1'}}}, createResult);
    expect(createSupabaseStudyRecord).toHaveBeenCalledWith('test-admin', {id: 'record-1'});
    expect(recomputeSupabaseCompletedPages).toHaveBeenCalledWith('test-admin', 'student-1', 'resource-1');

    updateSupabaseStudyRecord.mockResolvedValueOnce(record as never);
    const updateResult = response();
    await handler({
      method: 'POST',
      body: {action: 'study-record-update', id: 'record-1', data: {actualQuestionCount: 10}},
    }, updateResult);
    expect(updateSupabaseStudyRecord).toHaveBeenCalledWith('test-admin', 'record-1', {actualQuestionCount: 10});

    softDeleteSupabaseStudyRecord.mockResolvedValueOnce(undefined);
    const deleteResult = response();
    await handler({method: 'POST', body: {action: 'study-record-delete', id: 'record-1'}}, deleteResult);
    expect(softDeleteSupabaseStudyRecord).toHaveBeenCalledWith('test-admin', 'record-1');
    expect(recomputeSupabaseCompletedPages).toHaveBeenCalledTimes(3);
    expect(recomputeSupabaseCompletedPages).toHaveBeenNthCalledWith(2, 'test-admin', 'student-1', 'resource-1');
    expect(recomputeSupabaseCompletedPages).toHaveBeenNthCalledWith(3, 'test-admin', 'student-1', 'resource-1');

    const legacyResult = response();
    await handler({method: 'POST', body: {action: 'create', entity: 'CalismaKayitlari', data: record}}, legacyResult);
    expect(legacyResult.statusCode).toBe(410);
  });

  it('does not sync Completed Pages after a failed StudyRecord source write', async () => {
    createSupabaseStudyRecord.mockRejectedValueOnce(new Error('study write failed'));
    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'study-record-create', data: {id: 'record-failed'}},
    }, result);

    expect(result.statusCode).toBe(502);
    expect(recomputeSupabaseCompletedPages).not.toHaveBeenCalled();
  });

  it('rejects generic TamamlananSayfalar operations rather than forwarding them to Sheets', async () => {
    const result = response();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'TamamlananSayfalar', data: {id: 'page-1'}},
    }, result);

    expect(result.statusCode).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recomputes existing study progress when a new assignment is created', async () => {
    createStudentResourceBatch.mockResolvedValueOnce({
      createdAssignments: [{
        id: 'assignment-1',
        organizationId: 'org-server',
        studentId: 'student-1',
        resourceId: 'resource-1',
      }],
      skippedAssignments: [],
      createdCount: 1,
      skippedCount: 0,
      createdStudentIds: ['student-1'],
      skippedStudentIds: [],
    } as never);
    const result = response();
    await handler({
      method: 'POST',
      body: {
        action: 'student-resource-batch-create',
        data: {
          resourceId: 'resource-1',
          studentIds: ['student-1'],
          assignment: {assignedStartPage: 1, assignedEndPage: 15},
        },
      },
    }, result);

    expect(result.statusCode).toBe(200);
    expect(recomputeSupabaseCompletedPages).toHaveBeenCalledWith(
      'test-admin',
      'student-1',
      'resource-1',
    );
  });

  it('routes relation creation and deactivation to Supabase without forwarding to retired transport', async () => {
    const relation = {
      id: 'relation-1',
      organizationId: 'org-server',
      teacherId: 'teacher-1',
      studentId: 'student-1',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    };
    requireSupabaseAdminActor.mockResolvedValue({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    });
    createTeacherStudentRelation.mockResolvedValueOnce(relation);
    deactivateTeacherStudentRelation.mockResolvedValueOnce({...relation, isActive: false});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const createResult = response();
    await handler({method: 'POST', body: {
      action: 'teacher-student-relation-create',
      data: {teacherId: 'teacher-1', studentId: 'student-1', relationType: 'PRIVATE_TUTOR'},
    }}, createResult);
    const deactivateResult = response();
    await handler({method: 'POST', body: {
      action: 'teacher-student-relation-deactivate',
      data: {relationId: 'relation-1'},
    }}, deactivateResult);

    expect(createResult.statusCode).toBe(200);
    expect(deactivateResult.statusCode).toBe(200);
    expect(createTeacherStudentRelation).toHaveBeenCalledWith('test-admin', {
      teacherId: 'teacher-1', studentId: 'student-1', relationType: 'PRIVATE_TUTOR',
    });
    expect(deactivateTeacherStudentRelation).toHaveBeenCalledWith('test-admin', 'relation-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes institutional relation cleanup previews to Supabase', async () => {
    const preview = {
      operation: 'INSTITUTIONAL_RELATIONS_ALL',
      organizationId: 'org-server',
      targetCount: 0,
      protectedPrivateTutorCount: 0,
      protectedRecords: {},
      planToken: 'preview-token',
    };
    previewTeacherStudentRelationCleanup.mockResolvedValueOnce(preview);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'data-management-preview',
      entity: 'OgretmenOgrenciIliskileri',
      data: {operation: 'INSTITUTIONAL_RELATIONS_ALL'},
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(previewTeacherStudentRelationCleanup).toHaveBeenCalledWith(
      'test-admin',
      'INSTITUTIONAL_RELATIONS_ALL',
      {teacherId: undefined, relationId: undefined, studentIds: undefined},
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    'supabase-teacher-create',
    'supabase-teacher-archive',
    'supabase-teacher-update',
    'supabase-resource-create',
    'supabase-resource-archive',
    'supabase-resource-delete',
  ])('%s unauthenticated isteği reddeder', async (action) => {
    const result = response();
    await unauthenticatedHandler({method: 'POST', body: {action}}, result);
    expect(result.statusCode).toBe(401);
  });

  it('ADMIN teacher create action calls the repository without trusting client organization', async () => {
    requireSupabaseAdminActor.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
    createTeacher.mockResolvedValue({
      id: 'teacher-1', userId: 'user-1', branchSubjectId: 'subject-1',
      isIndependent: false, organizationId: 'org-1',
    });

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'supabase-teacher-create', data: {
        email: 'teacher@example.test', fullName: 'Teacher', initialPassword: '12345',
        organizationId: 'forged-org', role: 'ADMIN',
      }},
    }, result);
    expect(result.statusCode).toBe(200);
    const issued = (result.body as {data: {initialPassword: string}}).data.initialPassword;
    expect(issued).toHaveLength(24);
    expect(verifyPbkdf2Password(issued, createTeacher.mock.calls[0][1].passwordHash)).toBe(true);
    expect(result.body).not.toHaveProperty('data.user.initialPassword');
    expect(createTeacher).toHaveBeenCalledWith('test-admin', expect.objectContaining({
      email: 'teacher@example.test', fullName: 'Teacher', branchSubjectId: undefined,
    }));
    expect(JSON.stringify(result.body)).not.toContain('passwordHash');
  });

  it.each([
    ['supabase-resource-delete', softDeleteResource],
    ['supabase-resource-archive', archiveResource],
  ])('non-ADMIN %s authorization is returned as forbidden', async (action, repository) => {
    requireSupabaseAdminActor.mockRejectedValue(new Error('ADMIN role required.'));
    const result = response();
    await handler({method: 'POST', body: {
      action, data: {resourceId: 'resource-1'},
    }}, result);
    expect(result.statusCode).toBe(403);
    expect(repository).not.toHaveBeenCalled();
  });

  it('teacher archive and resource actions call repositories and hide repository errors', async () => {
    archiveTeacher.mockResolvedValue(undefined);
    const archiveResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-teacher-archive', data: {teacherId: 'teacher-1', organizationId: 'forged-org'},
    }}, archiveResult);
    expect(archiveResult.statusCode).toBe(200);
    expect(archiveTeacher).toHaveBeenCalledWith('test-admin', 'teacher-1');

    createResource.mockResolvedValue({
      id: 'resource-1', organizationId: 'org-1', subjectId: 'subject-1',
      title: 'Book', publisher: 'Publisher', totalPages: 100, startPage: 1, endPage: 100,
      status: 'ACTIVE', isArchived: false, isDeleted: false,
      createdAt: '2026-01-01',
    });

    const createResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-create',
      data: {
        subjectId: 'subject-1', title: 'Book', publisher: 'Publisher',
        totalPages: 100, startPage: 1, endPage: 100, organizationId: 'forged-org',
      },
    }}, createResult);
    expect(createResult.statusCode).toBe(200);
    expect(createResource).toHaveBeenCalledWith('test-admin', expect.objectContaining({subjectId: 'subject-1'}));

    softDeleteResource.mockRejectedValue(new Error('private database detail'));
    const deleteResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-delete', data: {resourceId: 'resource-1'},
    }}, deleteResult);
    expect(deleteResult.statusCode).toBe(502);
    expect(deleteResult.body).toEqual({success: false, error: 'Supabase write işlemi tamamlanamadı.'});
    expect(JSON.stringify(deleteResult.body)).not.toContain('private database detail');
  });

  it('routes the canonical teacher update action to Supabase without retired transport', async () => {
    requireSupabaseAdminActor.mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    });
    const persisted = {
      id: 'teacher-1', userId: 'user-1', organizationId: 'org-server', branchSubjectId: 'subject-2',
    };
    updateTeacher.mockResolvedValueOnce(persisted);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'supabase-teacher-update',
      data: {teacherId: 'teacher-1', branchSubjectId: 'subject-2', organizationId: 'forged-org'},
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: {teacher: persisted}});
    expect(updateTeacher).toHaveBeenCalledWith('test-admin', 'teacher-1', {branchSubjectId: 'subject-2'});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('archives a resource through Supabase without token, actor assertion, or retired transport fallback', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const persisted = {
      id: 'resource-1', organizationId: 'org-server', subjectId: 'subject-1',
      title: 'Book', publisher: 'Publisher', totalPages: 100, startPage: 1, endPage: 100,
      status: 'ARCHIVED', isArchived: true, isDeleted: false,
      createdAt: '2026-01-01', updatedAt: '2026-01-02',
    };
    archiveResource.mockResolvedValue(persisted);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-archive',
      data: {resourceId: 'resource-1', organizationId: 'forged-org', role: 'ADMIN'},
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: {resource: persisted}});
    expect(archiveResource).toHaveBeenCalledWith('test-admin', 'resource-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns archive errors without falling back to retired transport', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    archiveResource.mockRejectedValueOnce(new Error('private database detail'));

    const result = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-archive', data: {resourceId: 'resource-1'},
    }}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase write işlemi tamamlanamadı.'});
    expect(JSON.stringify(result.body)).not.toContain('private database detail');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("Resource was not found in the ADMIN's organization."), 404, 'Kaynak bulunamadı.'],
    [new Error('Deleted resources cannot be archived.'), 409, 'Silinmiş kaynak arşivlenemez.'],
  ])('handles missing and deleted archive targets safely', async (error, status, message) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    archiveResource.mockRejectedValueOnce(error);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-archive', data: {resourceId: 'resource-1'},
    }}, result);

    expect(result.statusCode).toBe(status);
    expect(result.body).toEqual({success: false, error: message});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ana yönetici kullanıcısının delete isteğini retired transport’e göndermeden reddeder', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({
      method: 'POST',
      body: { action: 'delete', entity: 'Kullanicilar', id: 'admin-nuri-kara' },
    }, result);

    expect(result.statusCode).toBe(403);
    expect(result.body).toEqual({ success: false, error: 'Ana kurum yöneticisi hesabı silinemez.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes resource and topic updates/deletes to Supabase repositories', async () => {
    updateResource.mockResolvedValue({id: 'resource-1'});
    createResourceTopic.mockResolvedValue({id: 'topic-1'});
    updateResourceTopic.mockResolvedValue({id: 'topic-1'});
    deleteResourceTopic.mockResolvedValue(undefined);

    const updateResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-update',
      data: {resourceId: 'resource-1', title: 'Updated', organizationId: 'forged-org'},
    }}, updateResult);
    expect(updateResult.statusCode).toBe(200);
    expect(updateResource).toHaveBeenCalledWith('test-admin', 'resource-1', expect.objectContaining({title: 'Updated'}));

    const topicCreateResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-topic-create',
      data: {resourceId: 'resource-1', title: 'Chapter', startPage: 1, endPage: 10, orderIndex: 1},
    }}, topicCreateResult);
    expect(topicCreateResult.statusCode).toBe(200);
    expect(createResourceTopic).toHaveBeenCalledWith('test-admin', expect.objectContaining({resourceId: 'resource-1'}));

    const topicUpdateResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-topic-update',
      data: {topicId: 'topic-1', title: 'Updated chapter'},
    }}, topicUpdateResult);
    expect(topicUpdateResult.statusCode).toBe(200);
    expect(updateResourceTopic).toHaveBeenCalledWith('test-admin', 'topic-1', expect.objectContaining({title: 'Updated chapter'}));

    const topicDeleteResult = response();
    await handler({method: 'POST', body: {
      action: 'supabase-resource-topic-delete',
      data: {topicId: 'topic-1'},
    }}, topicDeleteResult);
    expect(topicDeleteResult.statusCode).toBe(200);
    expect(deleteResourceTopic).toHaveBeenCalledWith('test-admin', 'topic-1');
  });

  it('rejects legacy user creation instead of forwarding upstream errors or secrets', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({ success: false, error: 'Kullanicilar sekmesi bulunamadı.' })),
    })));

    const result = response();
    await handler({
      method: 'POST',
      body: { action: 'create', entity: 'Kullanicilar', data: { id: 'u-1' } },
    }, result);

    expect(result.statusCode).toBe(410);
    expect(result.body).toEqual({
      success: false,
      error: 'Eski veri erişim işlemi artık desteklenmiyor.',
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(result.body)).not.toContain('test-token');
  });

  it('rejects legacy user reads instead of returning upstream credential fields', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true, data: [{
          id: 'user-1',
          email: 'ogrenci@tarhankoleji.k12.tr',
          passwordHash: 'secret-hash',
          password_hash: 'secret-hash-snake',
          mustChangePassword: true,
        }]
      })),
    })));

    for (const action of ['list', 'get']) {
      const result = response();
      await handler({
        method: 'POST', body: {
          action, entity: 'Kullanicilar', id: action === 'get' ? 'user-1' : undefined,
        }
      }, result);

      expect(result.statusCode).toBe(410);
      expect(JSON.stringify(result.body)).not.toContain('passwordHash');
      expect(JSON.stringify(result.body)).not.toContain('password_hash');
      expect(result.body).toEqual({success: false, error: 'Eski veri erişim işlemi artık desteklenmiyor.'});
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it('snapshot action entity olmadan geçer ve tüm hassas alanları response içinden çıkarır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true, data: {
          organizations: [],
          users: [{
            id: 'test-admin',
            role: 'INSTITUTE_ADMIN',
            organizationId: 'kurum-1',
            passwordHash: 'hash',
            password_hash: 'snake-hash',
            password: 'password',
            accessToken: 'access',
            refreshToken: 'refresh',
            apiToken: 'api',
            token: 'token',
            secret: 'secret',
            fullName: 'User',
          }],
          studentProfiles: [],
          teacherProfiles: [],
          teacherClassRelations: [],
          classes: [],
          resourceTopics: [],
        }
      })),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    const supabaseTeacher = {
      id: 'teacher-profile-supabase',
      userId: 'teacher-user-supabase',
      branchSubjectId: 'subject-supabase',
      isIndependent: false,
      organizationId: 'org-server',
    };
    readTeacherDirectory.mockResolvedValueOnce({
      users: [{
        id: 'teacher-user-supabase',
        email: 'teacher@example.test',
        fullName: 'Supabase Teacher',
        role: 'TEACHER',
        organizationId: 'org-server',
        createdAt: '2026-01-01T00:00:00.000Z',
        isActive: true,
      }],
      teacherProfiles: [supabaseTeacher],
    });
    const supabaseResource = {
      id: 'resource-supabase',
      organizationId: 'org-server',
      subjectId: 'subject-1',
      title: 'Science workbook',
      publisher: 'Publisher',
      gradeLevel: 8,
      totalPages: 286,
      startPage: 5,
      endPage: 286,
      status: 'ACTIVE',
      isArchived: false,
      isDeleted: false,
      createdAt: '2026-01-01',
    };
    readResources.mockResolvedValueOnce([supabaseResource]);
    await handler({ method: 'POST', body: { action: 'snapshot' } }, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {
      scope: {userId: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'org-server'},
      teacherProfiles: [supabaseTeacher],
      users: [
        {id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'org-server'},
        {id: 'teacher-user-supabase', role: 'TEACHER', organizationId: 'org-server'},
      ],
      studentProfiles: [],
      classes: [],
      subjects: [{id: 'subject-1', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false}],
      resources: [supabaseResource],
      resourceTopics: [],
    }});
    expect(readSnapshotDirectory).toHaveBeenCalledWith({
      id: 'test-admin',
      organizationId: 'org-server',
      role: 'ADMIN',
      isActive: true,
    });
    expect(readSubjects).toHaveBeenCalledWith('test-admin');
    expect(readResources).toHaveBeenCalledWith('test-admin');
    expect(requireSupabaseActor).toHaveBeenCalledWith('test-admin');
    expect(readTeacherDirectory).toHaveBeenCalledWith({
      id: 'test-admin',
      organizationId: 'org-server',
      role: 'ADMIN',
      isActive: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    const serialized = JSON.stringify(result.body);
    expect(serialized).toContain('fullName');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('password_hash');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('accessToken');
    expect(serialized).not.toContain('refreshToken');
    expect(serialized).not.toContain('apiToken');
    expect(serialized).not.toContain('token');
    expect(serialized).not.toContain('secret');
  });

  it('snapshot ignores Sheets users and students and does not require the actor to exist in Kullanicilar', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{ id: 'sheets-only-user', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1' }],
          studentProfiles: [{ id: 'sheets-only-student', userId: 'sheets-only-user' }],
          teacherProfiles: [{ id: 'sheets-only-teacher', userId: 'sheets-only-user' }],
        },
      })),
    })));

    const result = response();
    await handler({ method: 'POST', body: { action: 'snapshot' } }, result);

    expect(result.statusCode).toBe(200);
    const serialized = JSON.stringify(result.body);
    expect(serialized).not.toContain('sheets-only');
    expect(result.body).toMatchObject({data: {
      users: [{id: 'test-admin'}],
      studentProfiles: [],
      teacherProfiles: [],
    }});
  });

  it('snapshot fails when the Supabase actor cannot be verified even if Sheets knows the user', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    requireSupabaseActor.mockRejectedValueOnce(new Error('inactive'));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: { users: [{ id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1' }] },
      })),
    })));

    const result = response();
    await handler({ method: 'POST', body: { action: 'snapshot' } }, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
    expect(readSnapshotDirectory).not.toHaveBeenCalled();
  });

  it.each([
    ['teacher directory', () => readTeacherDirectory.mockRejectedValueOnce(new Error('read failed'))],
    ['user/student directory', () => readSnapshotDirectory.mockRejectedValueOnce(new Error('read failed'))],
  ])('snapshot fails explicitly on a %s read error instead of returning Sheets collections', async (_label, fail) => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1'}],
          teacherProfiles: [{id: 'teacher-profile-google', userId: 'teacher-user-google'}],
          studentProfiles: [{id: 'student-profile-google'}],
          classes: [],
          subjects: [{id: 'subject-1'}],
          resources: [],
          resourceTopics: [],
        },
      })),
    })));
    fail();

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
    expect(JSON.stringify(result.body)).not.toContain('google');
  });

  it('successful empty Supabase teacher READ replaces stale Google teachers with an empty list', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1'}],
          teacherProfiles: [{id: 'stale-google-teacher'}],
          studentProfiles: [],
          classes: [],
          subjects: [],
          resources: [],
          resourceTopics: [],
        },
      })),
    })));
    readTeacherDirectory.mockResolvedValueOnce({users: [], teacherProfiles: []});

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {teacherProfiles: []}});
  });

  it('Ogretmenler list Supabase READ sonucunu döndürür', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const teacher = {id: 'teacher-profile-1', userId: 'teacher-user-1', organizationId: 'org-server'};
    readTeacherProfiles.mockResolvedValueOnce([teacher]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'list', entity: 'Ogretmenler', organizationId: 'forged-org'},
    }, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: [teacher]});
    expect(readTeacherProfiles).toHaveBeenCalledWith(
      {id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true},
      undefined,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ogretmenler get returns the tenant-scoped Supabase teacher without retired transport', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const teacher = {id: 'teacher-profile-1', userId: 'teacher-user-1', organizationId: 'org-server'};
    readTeacherProfiles.mockResolvedValueOnce([teacher]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'get', entity: 'Ogretmenler', id: 'teacher-profile-1'},
    }, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: teacher});
    expect(readTeacherProfiles).toHaveBeenCalledWith(
      {id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true},
      'teacher-profile-1',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['admin-user', 'ADMIN'],
    ['teacher-user', 'TEACHER'],
    ['student-user', 'STUDENT'],
  ])('Ogretmenler list preserves %s tenant scope from the server actor', async (sessionUserId, role) => {
    await issueSession({setHeader: (_name, value) => { testCookie = value.split(';')[0]; }}, {id: sessionUserId});
    requireSupabaseActor.mockResolvedValueOnce({
      id: sessionUserId,
      organizationId: 'org-server',
      role,
      isActive: true,
    });
    readTeacherProfiles.mockResolvedValueOnce([]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'list', entity: 'Ogretmenler', organizationId: 'other-org'},
    }, result);

    expect(result.statusCode).toBe(200);
    expect(readTeacherProfiles).toHaveBeenCalledWith({
      id: sessionUserId,
      organizationId: 'org-server',
      role,
      isActive: true,
    }, undefined);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ogretmenler read failure returns an explicit error without Sheets fallback', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    readTeacherProfiles.mockRejectedValueOnce(new Error('private database detail'));
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: [{id: 'stale-google-teacher'}],
      })),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Ogretmenler'}}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Teachers read failed.'});
    expect(JSON.stringify(result.body)).not.toContain('private database detail');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ogretmenler create/update/delete isteklerini Supabase repositorylerine yönlendirir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    requireSupabaseAdminActor.mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    }).mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    }).mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const teacher = {id: 'teacher-1', userId: 'user-1', organizationId: 'org-server', branchSubjectId: 'subject-1'};
    createTeacher.mockResolvedValueOnce(teacher);
    updateTeacher.mockResolvedValueOnce({...teacher, branchSubjectId: 'subject-2'});
    archiveTeacher.mockResolvedValueOnce(undefined);

    const createResult = response();
    await handler({method: 'POST', body: {
      action: 'create',
      entity: 'Ogretmenler',
      data: {
        email: 'teacher@example.test',
        fullName: 'Teacher One',
        branchSubjectId: 'subject-1',
        organizationId: 'forged-org',
      },
    }}, createResult);
    expect(createResult.statusCode).toBe(200);
    expect(createTeacher).toHaveBeenCalledWith('test-admin', expect.objectContaining({
      email: 'teacher@example.test',
      fullName: 'Teacher One',
      branchSubjectId: 'subject-1',
      passwordHash: expect.stringMatching(/^pbkdf2\$/),
    }));
    expect(JSON.stringify(createTeacher.mock.calls[0])).not.toContain('forged-org');
    const issued = (createResult.body as {data: {initialPassword: string}}).data.initialPassword;
    expect(verifyPbkdf2Password(issued, createTeacher.mock.calls[0][1].passwordHash)).toBe(true);

    const updateResult = response();
    await handler({method: 'POST', body: {
      action: 'update',
      entity: 'Ogretmenler',
      id: 'teacher-1',
      data: {branchSubjectId: 'subject-2', organizationId: 'forged-org'},
    }}, updateResult);
    expect(updateResult.statusCode).toBe(200);
    expect(updateTeacher).toHaveBeenCalledWith('test-admin', 'teacher-1', {branchSubjectId: 'subject-2'});

    const deleteResult = response();
    await handler({method: 'POST', body: {
      action: 'delete',
      entity: 'Ogretmenler',
      id: 'teacher-1',
      data: {organizationId: 'forged-org'},
    }}, deleteResult);
    expect(deleteResult.statusCode).toBe(200);
    expect(archiveTeacher).toHaveBeenCalledWith('test-admin', 'teacher-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['create', 'update', 'delete'])(
    'Ogretmenler %s rejects unauthorized actors before repository writes',
    async (action) => {
      requireSupabaseAdminActor.mockRejectedValueOnce(new Error('ADMIN role required.'));
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const result = response();
      await handler({
        method: 'POST',
        body: {
          action,
          entity: 'Ogretmenler',
          id: 'teacher-1',
          data: {email: 'teacher@example.test', fullName: 'Teacher', initialPassword: '12345', branchSubjectId: null},
        },
      }, result);
      expect(result.statusCode).toBe(403);
      expect(createTeacher).not.toHaveBeenCalled();
      expect(updateTeacher).not.toHaveBeenCalled();
      expect(archiveTeacher).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('Ogretmenler Supabase write failure does not fall back to retired transport', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    requireSupabaseAdminActor.mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    });
    updateTeacher.mockRejectedValueOnce(new Error('private database detail'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {
      action: 'update',
      entity: 'Ogretmenler',
      id: 'teacher-1',
      data: {branchSubjectId: 'subject-2'},
    }}, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase öğretmen işlemi tamamlanamadı.'});
    expect(updateTeacher).toHaveBeenCalledWith('test-admin', 'teacher-1', {branchSubjectId: 'subject-2'});
    expect(JSON.stringify(result.body)).not.toContain('private database detail');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normal list action için entity validation devam eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({ method: 'POST', body: { action: 'list' } }, result);

    expect(result.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not contact a legacy upstream even when it would return HTML', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/html; charset=utf-8' }),
      text: () => Promise.resolve('<!DOCTYPE html><html><body>Google login</body></html>'),
    })));

    const result = response();
    await handler({ method: 'POST', body: { action: 'list', entity: 'Kullanicilar' } }, result);

    expect(result.statusCode).toBe(410);
    expect(result.body).toEqual({
      success: false,
      error: 'Eski veri erişim işlemi artık desteklenmiyor.',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('task-list Supabase repository sonucunu retired transport çağrısı olmadan döndürür', async () => {
    vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
    const tasks = [{id: 'task-1', studentId: 'student-1'}];
    listSupabaseDailyTasks.mockResolvedValueOnce(tasks);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({method: 'POST', body: {action: 'task-list'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: tasks});
    expect(listSupabaseDailyTasks).toHaveBeenCalledWith('test-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['task-create', 'task-create-class-batch'])(
    '%s bakım bayrağı true iken herhangi bir repository yazımı yapmadan 503 döndürür',
    async (action) => {
      vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
      const result = response();

      await handler({
        method: 'POST',
        body: {action, id: 'task-1', classId: 'class-1', idempotencyKey: 'key-1', data: {}},
      }, result);

      expect(result.statusCode).toBe(503);
      expect(result.body).toEqual({
        success: false,
        error: 'Yeni ödev oluşturma işlemleri geçici bakım nedeniyle kapalı.',
        code: 'TASK_CREATION_MAINTENANCE',
      });
      expect(createSupabaseDailyTask).not.toHaveBeenCalled();
      expect(createSupabaseClassDailyTasks).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['', 'task-create'],
    ['', 'task-create-class-batch'],
    ['false', 'task-create'],
    ['false', 'task-create-class-batch'],
    [undefined, 'task-create'],
    [undefined, 'task-create-class-batch'],
  ])('%s bakım bayrağında %s mevcut repository davranışını korur', async (maintenance, action) => {
    if (maintenance === undefined) delete process.env.TASK_CREATION_MAINTENANCE;
    else vi.stubEnv('TASK_CREATION_MAINTENANCE', maintenance);
    createSupabaseDailyTask.mockResolvedValueOnce({id: 'task-1'} as never);
    createSupabaseClassDailyTasks.mockResolvedValueOnce({
      tasks: [{id: 'task-1'}],
      studentCount: 1,
      createdCount: 1,
      replayed: false,
    } as never);
    const result = response();

    await handler({
      method: 'POST',
      body: {action, id: 'task-1', classId: 'class-1', idempotencyKey: 'key-1', data: {}},
    }, result);

    expect(result.statusCode).toBe(200);
    if (action === 'task-create') expect(createSupabaseDailyTask).toHaveBeenCalledTimes(1);
    else expect(createSupabaseClassDailyTasks).toHaveBeenCalledTimes(1);
  });

  it('bakım sırasında task-update ve study-record işlemlerini açık tutar', async () => {
    vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
    updateSupabaseDailyTask.mockResolvedValueOnce({id: 'task-1'} as never);
    createSupabaseStudyRecord.mockResolvedValueOnce({id: 'record-1'} as never);

    const taskUpdate = response();
    await handler({
      method: 'POST',
      body: {action: 'task-update', id: 'task-1', data: {isCompleted: true}},
    }, taskUpdate);
    const studyRecordCreate = response();
    await handler({
      method: 'POST',
      body: {action: 'study-record-create', data: {dailyTaskId: 'task-1'}},
    }, studyRecordCreate);

    expect(taskUpdate.statusCode).toBe(200);
    expect(updateSupabaseDailyTask).toHaveBeenCalledTimes(1);
    expect(studyRecordCreate.statusCode).toBe(200);
    expect(createSupabaseStudyRecord).toHaveBeenCalledTimes(1);
  });

  it.each(['task-create', 'task-create-class-batch'])(
    'unauthenticated %s isteğini bakım yanıtından önce reddeder',
    async (action) => {
      vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
      const result = response();

      await unauthenticatedHandler({method: 'POST', body: {action, data: {}}}, result);

      expect(result.statusCode).toBe(401);
      expect(createSupabaseDailyTask).not.toHaveBeenCalled();
      expect(createSupabaseClassDailyTasks).not.toHaveBeenCalled();
    },
  );

  it('retired generic Gorevler CRUD cannot reach the Supabase service', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'Gorevler', data: {id: 'task-1'}},
    }, result);

    expect(result.statusCode).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sources tasks from Supabase in the scoped snapshot response, with retired transport never contacted', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const supabaseTasks = [{id: 'new-task', studentId: 'student-1'}];
    listSupabaseDailyTasks.mockResolvedValueOnce(supabaseTasks as never);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({
      method: 'POST',
      body: {
        action: 'scopedSnapshot',
        scope: {userId: 'test-admin', role: 'ADMIN', organizationId: 'org-server'},
      },
    }, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {dailyTasks: supabaseTasks}});
    expect(listSupabaseDailyTasks).toHaveBeenCalledWith('test-admin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects generic CalismaKayitlari CRUD instead of forwarding a Sheets write', async () => {
    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'CalismaKayitlari', data: {id: 'record-1'}},
    }, result);

    expect(result.statusCode).toBe(410);
    expect(getSupabaseDailyTask).not.toHaveBeenCalled();
  });

  it('updates all Supabase student profile parity fields without forwarding to retired transport', async () => {
    requireSupabaseAdminActor.mockResolvedValueOnce({
      id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true,
    });
    updateSupabaseStudentProfile.mockResolvedValueOnce({
      studentProfile: {
        id: 'student-1',
        userId: 'student-user-1',
        parentPhone: '555-2222',
        notes: 'Updated note',
        organizationId: 'org-server',
      },
      phone: '555-1111',
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({
      method: 'POST',
      body: {
        action: 'supabase-student-profile-update',
        data: {
          studentId: 'student-1',
          phone: '555-1111',
          parentPhone: '555-2222',
          notes: 'Updated note',
        },
      },
    }, result);

    expect(result.statusCode).toBe(200);
    expect(updateSupabaseStudentProfile).toHaveBeenCalledWith('test-admin', 'student-1', {
      classId: undefined,
      studentNumber: undefined,
      phone: '555-1111',
      parentPhone: '555-2222',
      notes: 'Updated note',
    });
    expect(result.body).toMatchObject({success: true, data: {phone: '555-1111'}});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects legacy reads without starting a request that could time out', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(abortError)));

    const result = response();
    await handler({ method: 'POST', body: { action: 'list', entity: 'Kullanicilar' } }, result);

    expect(result.statusCode).toBe(410);
    expect(result.body).toEqual({ success: false, error: 'Eski veri erişim işlemi artık desteklenmiyor.' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Retired generic Sheets forwarding', () => {
  const retiredRequests = [
    ...['resource-delete-preview', 'resource-delete'].map((action) => ({action, entity: 'Kaynaklar', id: 'resource-1'})),
    ...['Kaynaklar', 'KaynakKonulari'].flatMap((entity) =>
      ['create', 'update', 'delete'].map((action) => ({action, entity, id: 'resource-1'}))),
    ...['Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Siniflar', 'Dersler'].flatMap((entity) =>
      ['list', 'get', 'create', 'update', 'delete'].map((action) => ({action, entity, id: 'legacy-1'}))),
  ];

  it.each(retiredRequests)('fails closed for $action / $entity with no legacy configuration or mutation', async (body) => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = response();
      await handler({method: 'POST', body}, result);
      expect(result.statusCode).toBe(410);
      expect(result.body).toEqual({success: false, error: 'Eski veri erişim işlemi artık desteklenmiyor.'});
      expect(fetchMock).not.toHaveBeenCalled();
      for (const mutation of [createResource, updateResource, archiveResource, softDeleteResource,
        createResourceTopic, updateResourceTopic, deleteResourceTopic, createTeacher, archiveTeacher,
        createSupabaseClass, updateSupabaseStudentProfile]) {
        expect(mutation).not.toHaveBeenCalled();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('cannot restore generic forwarding by providing working legacy configuration', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', 'test-assertion-secret');
    const fetchMock = vi.fn(async () => ({
      ok: true, status: 200, text: async () => JSON.stringify({success: true, data: []}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      for (const body of retiredRequests) {
        const result = response();
        await handler({method: 'POST', body}, result);
        expect(result.statusCode).toBe(410);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Retired direct teacher archive execution', () => {
  const request = {
    method: 'POST',
    body: {
      action: 'data-management-execute',
      entity: 'Ogretmenler',
      data: {
        operation: 'TEACHER_ARCHIVE', teacherId: 'foreign-teacher',
        organization_id: 'foreign-org', confirmation: 'ÖĞRETMENİ ARŞİVLE', planToken: 'legacy-plan',
      },
    },
  };

  it.each(['', 'test-token'])('rejects execution without touching legacy infrastructure (token=%s)', async (token) => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', token);
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = response();
      await handler(request, result);
      expect(result.statusCode).toBe(410);
      expect(result.body).toEqual({
        success: false, error: 'Eski öğretmen arşiv yürütme işlemi artık desteklenmiyor.',
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(archiveTeacher).not.toHaveBeenCalled();
      expect(previewTeacherArchive).not.toHaveBeenCalled();
      expect(executeTeacherStudentRelationCleanup).not.toHaveBeenCalled();
      expect(archiveResource).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('requires authentication before returning the retired-route response', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();
    await unauthenticatedHandler(request, result);
    expect(result.statusCode).toBe(401);
    expect(archiveTeacher).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves normal Supabase teacher archive without legacy infrastructure', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    archiveTeacher.mockResolvedValueOnce(undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = response();
      await handler({
        method: 'POST',
        body: {action: 'supabase-teacher-archive', data: {teacherId: 'teacher-1'}},
      }, result);
      expect(result.statusCode).toBe(200);
      expect(archiveTeacher).toHaveBeenCalledExactlyOnceWith('test-admin', 'teacher-1');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps RESOURCE_ARCHIVE invalid before legacy infrastructure', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = response();
      await handler({
        method: 'POST',
        body: {...request.body, entity: 'Kaynaklar', data: {operation: 'RESOURCE_ARCHIVE'}},
      }, result);
      expect(result.statusCode).toBe(400);
      expect(result.body).toEqual({success: false, error: 'Geçersiz veri yönetimi işlemi.'});
      expect(fetchMock).not.toHaveBeenCalled();
      expect(archiveResource).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Supabase teacher archive preview routing', () => {
  const request = {
    method: 'POST',
    body: {
      action: 'data-management-preview',
      entity: 'Ogretmenler',
      data: {operation: 'TEACHER_ARCHIVE', teacherId: 'teacher-1', organization_id: 'foreign-org'},
    },
  };

  it('returns canonical Supabase preview without a Sheets token, assertion, fetch or write', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const preview = {
      operation: 'TEACHER_ARCHIVE', organizationId: 'org-server', teacherId: 'teacher-1',
      targetCount: 4, protectedPrivateTutorCount: 2, planToken: '',
      teacherArchiveEffects: {
        deactivated: {users: 1, teachers: 1, activeTeacherClassRelations: 2},
        preserved: {activeInstitutionalRelations: 3, activePrivateTutorRelations: 2, activeTeacherResourceAssignments: 4, tasks: 5},
        completedPagesAttribution: 'UNAVAILABLE',
      },
    };
    previewTeacherArchive.mockResolvedValueOnce(preview);
    const result = response();
    try {
      await handler(request, result);
      expect(result.statusCode).toBe(200);
      expect(result.body).toEqual({success: true, data: preview});
      expect(previewTeacherArchive).toHaveBeenCalledExactlyOnceWith('test-admin', 'teacher-1');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(archiveTeacher).not.toHaveBeenCalled();
      expect(updateTeacher).not.toHaveBeenCalled();
      expect(createTeacher).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(['TEACHER', 'STUDENT'])('returns 403 for a %s management preview without legacy fallback', async () => {
    previewTeacherArchive.mockRejectedValueOnce(new SupabaseActorAuthenticationError('ADMIN role required.'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();
    await handler(request, result);
    expect(result.statusCode).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(archiveTeacher).not.toHaveBeenCalled();
  });

  it('returns 404 for a cross-tenant teacher without legacy fallback', async () => {
    previewTeacherArchive.mockRejectedValueOnce(new Error("Teacher was not found in the ADMIN's organization."));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();
    await handler(request, result);
    expect(result.statusCode).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns explicit failure even when a legacy endpoint/token is available', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    previewTeacherArchive.mockRejectedValueOnce(new Error('private database detail'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();
    try {
      await handler(request, result);
      expect(result.statusCode).toBe(502);
      expect(result.body).toEqual({success: false, error: 'Supabase öğretmen arşiv önizlemesi alınamadı.'});
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('rejects missing teacher IDs and mismatched entities before preview or legacy reads', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const body of [
      {...request.body, data: {operation: 'TEACHER_ARCHIVE'}},
      {...request.body, entity: 'Kullanicilar'},
    ]) {
      const result = response();
      await handler({method: 'POST', body}, result);
      expect(result.statusCode).toBe(400);
    }
    expect(previewTeacherArchive).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

let testCookie = '';
beforeEach(async () => {
  vi.clearAllMocks();
  requireSupabaseActor.mockReset();
  requireSupabaseAdminActor.mockReset();
  createTeacher.mockReset();
  archiveTeacher.mockReset();
  updateTeacher.mockReset();
  previewTeacherArchive.mockReset();
  createResource.mockReset();
  archiveResource.mockReset();
  softDeleteResource.mockReset();
  createResourceTopic.mockReset();
  readTeacherProfiles.mockReset();
  createSupabaseDailyTask.mockReset();
  createSupabaseClassDailyTasks.mockReset();
  getSupabaseDailyTask.mockReset();
  listSupabaseDailyTasks.mockReset();
  softDeleteSupabaseDailyTask.mockReset();
  updateSupabaseDailyTask.mockReset();
  createSupabaseStudyRecord.mockReset();
  getSupabaseStudyRecord.mockReset();
  listSupabaseStudyRecords.mockReset();
  softDeleteSupabaseStudyRecord.mockReset();
  updateSupabaseStudyRecord.mockReset();
  listSupabaseNotifications.mockReset();
  createSupabaseWeeklyPlan.mockReset();
  deleteSupabaseWeeklyPlan.mockReset();
  getSupabaseWeeklyPlan.mockReset();
  listSupabaseWeeklyPlans.mockReset();
  updateSupabaseWeeklyPlan.mockReset();
  appendSupabaseAuditLog.mockReset();
  getSupabaseAuditLog.mockReset();
  listSupabaseAuditLogs.mockReset();
  listSupabaseClasses.mockReset();
  listSupabaseOrganizations.mockReset();
  updateSupabaseStudentProfile.mockReset();
  listAuthorizedTeacherClassRelations.mockReset();
  listAuthorizedStudentResourceAssignments.mockReset();
  readResources.mockReset();
  readResourceTopics.mockReset();
  readSubjects.mockReset();
  createSupabaseClass.mockReset();
  vi.stubEnv('AUTH_SESSION_SECRET', 'unit-test-session-secret');
  vi.stubEnv('ACTOR_ASSERTION_SECRET', 'unit-test-assertion-secret');
  vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
  requireSupabaseActor.mockResolvedValue({
    id: 'test-admin',
    organizationId: 'org-server',
    role: 'ADMIN',
    isActive: true,
  });
  readTeacherProfiles.mockResolvedValue([]);
  readTeacherDirectory.mockReset();
  readTeacherDirectory.mockResolvedValue({users: [], teacherProfiles: []});
  readSnapshotDirectory.mockReset();
  readSnapshotDirectory.mockResolvedValue({
    users: [{
      id: 'test-admin', email: 'admin@example.test', fullName: 'Test Admin', role: 'INSTITUTE_ADMIN',
      organizationId: 'org-server', createdAt: '', isActive: true,
    }],
    studentProfiles: [],
  });
  listSupabaseNotifications.mockResolvedValue([]);
  listSupabaseWeeklyPlans.mockResolvedValue([]);
  listSupabaseAuditLogs.mockResolvedValue([]);
  listSupabaseClasses.mockResolvedValue([]);
  listSupabaseOrganizations.mockResolvedValue([]);
  listAuthorizedTeacherClassRelations.mockResolvedValue([]);
  getAuthorizedTeacherStudentScope.mockResolvedValue({relations: []});
  listSupabaseDailyTasks.mockResolvedValue([]);
  listSupabaseStudyRecords.mockResolvedValue([]);
  listSupabaseCompletedPages.mockResolvedValue([]);
  listAuthorizedStudentResourceAssignments.mockResolvedValue([]);
  readResources.mockResolvedValue([]);
  readResourceTopics.mockResolvedValue([]);
  readSubjects.mockResolvedValue([{
    id: 'subject-1', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false,
  }]);
  await issueSession({setHeader: (_name, value) => { testCookie = value.split(';')[0]; }}, {id: 'test-admin'});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
