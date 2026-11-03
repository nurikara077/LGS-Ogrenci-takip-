import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {sessionUserIdMock, createStudentResourceBatchMock} = vi.hoisted(() => ({
  sessionUserIdMock: vi.fn(),
  createStudentResourceBatchMock: vi.fn(),
}));

vi.mock('../../api/_lib/session.js', () => ({
  sessionUserId: sessionUserIdMock,
  sessionMatchesCredential: () => true,
}));
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {
    ...actual,
    findAuthCredentialByUserId: async (userId: string) => ({
      userId,
      passwordHash: 'test-credential-hash',
      mustChangePassword: false,
    }),
  };
});
vi.mock('../../api/_lib/studentResourceAssignments.js', () => ({
  createStudentResourceBatch: createStudentResourceBatchMock,
  listAuthorizedStudentResourceAssignments: vi.fn(async () => []),
  updateStudentResourceAssignment: vi.fn(),
  deleteStudentResourceAssignment: vi.fn(),
  previewStudentResourceAssignmentCleanup: vi.fn(),
  executeStudentResourceAssignmentCleanup: vi.fn(),
}));
vi.mock('../../api/_lib/supabaseCompletedPagesRepository.js', () => ({
  recomputeSupabaseCompletedPages: vi.fn(async () => undefined),
  listSupabaseCompletedPages: vi.fn(async () => []),
}));

import handler from '../../api/data.js';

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

beforeEach(() => {
  vi.clearAllMocks();
  sessionUserIdMock.mockReturnValue('session-admin');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('student resource batch API action', () => {
  it('routes the UI batch request to Supabase and returns the created rows without retired transport', async () => {
    const batchResult = {
      createdStudentIds: ['student-1'],
      skippedStudentIds: [],
      createdCount: 1,
      skippedCount: 0,
      createdAssignments: [{id: 'assignment-1', studentId: 'student-1'}],
      skippedAssignments: [],
    };
    createStudentResourceBatchMock.mockResolvedValue(batchResult);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = response();

    await handler({
      method: 'POST',
      body: {
        action: 'student-resource-batch-create',
        data: {
          resourceId: 'resource-1',
          studentIds: ['student-1'],
          assignment: {
            assignedStartPage: 1,
            assignedEndPage: 10,
            targetDate: '2026-12-31',
            dailyQuestionTarget: 15,
            description: 'Plan',
          },
          organizationId: 'forged-org',
          actorUserId: 'forged-actor',
        },
      },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body).toEqual({success: true, data: batchResult});
    expect(createStudentResourceBatchMock).toHaveBeenCalledWith('session-admin', {
      resourceId: 'resource-1',
      studentIds: ['student-1'],
      assignment: {
        assignedStartPage: 1,
        assignedEndPage: 10,
        targetDate: '2026-12-31',
        dailyQuestionTarget: 15,
        description: 'Plan',
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects malformed batch input without calling the repository', async () => {
    const res = response();
    await handler({
      method: 'POST',
      body: {action: 'student-resource-batch-create', data: {resourceId: 'resource-1', studentIds: 'student-1'}},
    }, res);

    expect(res.statusCode).toBe(400);
    expect(createStudentResourceBatchMock).not.toHaveBeenCalled();
  });
});
