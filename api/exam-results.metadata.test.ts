import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  sessionUserIdMock,
  withSupabaseActorRequestMock,
  listExamResultImportsMock,
  updateExamResultImportMetadataMock,
} = vi.hoisted(() => ({
  sessionUserIdMock: vi.fn(),
  withSupabaseActorRequestMock: vi.fn((operation: () => unknown) => operation()),
  listExamResultImportsMock: vi.fn(),
  updateExamResultImportMetadataMock: vi.fn(),
}));

vi.mock('./_lib/session.js', () => ({sessionUserId: sessionUserIdMock}));
vi.mock('./_lib/supabaseActor.js', () => ({
  withSupabaseActorRequest: withSupabaseActorRequestMock,
  SupabaseActorAuthenticationError: class SupabaseActorAuthenticationError extends Error {},
}));
vi.mock('./_lib/examResultsRepository.js', () => ({
  approveExamResultImportRow: vi.fn(),
  createExamResultUpload: vi.fn(),
  ExamResultsRequestError: class ExamResultsRequestError extends Error {
    constructor(message: string, readonly statusCode: number) {
      super(message);
    }
  },
  getStudentExamResultRankings: vi.fn(),
  isExamResultsFeatureEnabled: vi.fn(() => true),
  listExamResultImports: listExamResultImportsMock,
  listExamResultReviewRows: vi.fn(),
  listStudentExamResults: vi.fn(),
  previewExamResultExcel: vi.fn(),
  previewExamResultPdf: vi.fn(),
  processExamResultExcel: vi.fn(),
  processExamResultPdf: vi.fn(),
  revalidateExamResultExcelPreview: vi.fn(),
  revalidateExamResultPdfPreview: vi.fn(),
  updateExamResultImportMetadata: updateExamResultImportMetadataMock,
}));

import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';
import handler from './exam-results.js';

function createResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionUserIdMock.mockReturnValue('admin-user');
});

describe('/api/exam-results metadata authorization', () => {
  it('lists imports only through the authenticated repository action', async () => {
    listExamResultImportsMock.mockResolvedValue([]);
    const response = createResponse();

    await handler({method: 'GET', query: {action: 'imports'}}, response);

    expect(response.statusCode).toBe(200);
    expect(listExamResultImportsMock).toHaveBeenCalledWith('admin-user');
  });

  it('forwards only import ID, title, and date from metadata update requests', async () => {
    updateExamResultImportMetadataMock.mockResolvedValue({
      importId: '00000000-0000-4000-8000-000000000001',
      title: 'Updated',
      examDate: '2026-11-20',
    });
    const response = createResponse();

    await handler({
      method: 'POST',
      body: {
        action: 'update-metadata',
        importId: '00000000-0000-4000-8000-000000000001',
        title: 'Updated',
        examDate: '2026-11-20',
        organizationId: 'foreign-org',
        subjects: [{correct: 99, incorrect: 0}],
      },
    }, response);

    expect(response.statusCode).toBe(200);
    expect(updateExamResultImportMetadataMock).toHaveBeenCalledWith('admin-user', {
      importId: '00000000-0000-4000-8000-000000000001',
      title: 'Updated',
      examDate: '2026-11-20',
    });
  });

  it('returns forbidden when the repository rejects a non-admin actor', async () => {
    updateExamResultImportMetadataMock.mockRejectedValue(
      new SupabaseActorAuthenticationError('ADMIN role required.'),
    );
    const response = createResponse();

    await handler({
      method: 'POST',
      body: {
        action: 'update-metadata',
        importId: '00000000-0000-4000-8000-000000000001',
        title: 'Updated',
        examDate: '2026-11-20',
      },
    }, response);

    expect(response.statusCode).toBe(403);
    expect(response.body).toEqual({success: false, error: 'Bu işlem için etkin hesap yetkisi gerekir.'});
  });
});
