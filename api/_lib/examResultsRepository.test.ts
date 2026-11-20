import {afterEach, describe, expect, it, vi} from 'vitest';
import {createHash} from 'node:crypto';

const {
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  requireSupabaseAdminActorMock,
  extractExamPdfPagesMock,
  parseExamResultsPdfPagesMock,
  matchExamStudentMock,
} = vi.hoisted(() => ({
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  extractExamPdfPagesMock: vi.fn(),
  parseExamResultsPdfPagesMock: vi.fn(),
  matchExamStudentMock: vi.fn(),
}));

vi.mock('./supabase.js', () => ({
  getSupabaseServerClient: getSupabaseServerClientMock,
  validateStagingSupabaseConfiguration: vi.fn(),
}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./examResultsPdf.js', () => ({
  extractExamPdfPages: extractExamPdfPagesMock,
  parseExamResultsPdfPages: parseExamResultsPdfPagesMock,
  matchExamStudent: matchExamStudentMock,
}));

import {
  approveExamResultImportRow,
  createExamResultUpload,
  listExamResultReviewRows,
  listStudentExamResults,
  processExamResultPdf,
} from './examResultsRepository.js';

type MockQuery = {
  filters: Array<[string, unknown, 'eq' | 'in']>;
  table: string;
};

function mockSupabase(rows: Record<string, unknown>[], queries: MockQuery[] = []) {
  const rpc = vi.fn();
  const remove = vi.fn(async () => ({error: null}));
  const download = vi.fn(async () => ({data: new Blob(['%PDF-staging-fixture']), error: null}));
  const createSignedUploadUrl = vi.fn(async (path: string) => ({
    data: {
      token: 'upload-token',
      signedUrl: `https://staging-project.supabase.co/storage/v1/object/upload/sign/exam-result-pdfs/${path}?token=upload-token`,
    },
    error: null,
  }));
  const from = vi.fn((table: string) => {
    const query: MockQuery = {table, filters: []};
    queries.push(query);
    const matches = (row: Record<string, unknown>) => query.filters.every(([column, value, operator]) =>
      operator === 'eq' ? row[column] === value : Array.isArray(value) && value.includes(row[column]));
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn((column: string, value: unknown) => {
        query.filters.push([column, value, 'eq']);
        return builder;
      }),
      in: vi.fn((column: string, value: unknown) => {
        query.filters.push([column, value, 'in']);
        return builder;
      }),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => ({
        data: rows.find((row) => row.table === table && matches(row)) || null,
        error: null,
      })),
      single: vi.fn(async () => ({
        data: rows.find((row) => row.table === table && matches(row)) || null,
        error: null,
      })),
      then: (resolve: (value: {data: Record<string, unknown>[]; error: null}) => unknown) =>
        Promise.resolve({
          data: rows.filter((row) => row.table === table && matches(row)),
          error: null,
        }).then(resolve),
    };
    return builder;
  });
  const storage = {
    from: vi.fn(() => ({createSignedUploadUrl, download, remove})),
  };
  getSupabaseServerClientMock.mockReturnValue({from, rpc, storage});
  return {from, rpc, storage, createSignedUploadUrl, download, remove};
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('exam result access and bulk PDF imports', () => {
  it('derives the student identity from the authenticated account, not a requested student id', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'student-user-1',
      organizationId: 'staging-org',
      role: 'STUDENT',
      isActive: true,
    });
    const queries: MockQuery[] = [];
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'student-user-1', is_active: true},
      {
        table: 'student_exam_results',
        id: 'result-1',
        organization_id: 'staging-org',
        student_id: 'student-1',
        title: 'Staging denemesi',
        exam_date: '2026-11-18',
        subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 10, incorrect: 2}],
        created_at: '2026-11-18T12:00:00.000Z',
      },
      {
        table: 'student_exam_results',
        id: 'result-other',
        organization_id: 'staging-org',
        student_id: 'student-2',
        title: 'Başka öğrenci',
        exam_date: '2026-11-18',
        subject_scores: [],
        created_at: '2026-11-18T12:00:00.000Z',
      },
    ], queries);

    await expect(listStudentExamResults('student-user-1', 'student-2')).resolves.toMatchObject([
      {id: 'result-1', subjects: [{subjectName: 'Matematik', correct: 10, incorrect: 2}]},
    ]);
    const resultQuery = queries.find((query) => query.table === 'student_exam_results');
    expect(resultQuery?.filters).toContainEqual(['student_id', 'student-1', 'eq']);
    expect(resultQuery?.filters).not.toContainEqual(['student_id', 'student-2', 'eq']);
  });

  it('does not allow a teacher to read a student result without an active relation', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'teacher-user-1',
      organizationId: 'staging-org',
      role: 'TEACHER',
      isActive: true,
    });
    const queries: MockQuery[] = [];
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', is_active: true},
      {table: 'teachers', id: 'teacher-1', organization_id: 'staging-org', is_active: true},
    ], queries);

    await expect(listStudentExamResults('teacher-user-1', 'student-1'))
      .rejects.toMatchObject({statusCode: 403});
    expect(queries.some((query) => query.table === 'student_exam_results')).toBe(false);
  });

  it('requires an admin before creating a signed PDF upload URL', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));
    getSupabaseServerClientMock.mockReset();

    await expect(createExamResultUpload('teacher-user-1')).rejects.toThrow('ADMIN role required.');
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('creates a signed upload URL only for an admin', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase([]);
    vi.stubEnv('SUPABASE_URL', 'https://staging-project.supabase.co');

    const upload = await createExamResultUpload('admin-user-1');

    expect(upload.importId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(upload.uploadUrl).toContain('staging-project.supabase.co');
    expect(client.createSignedUploadUrl).toHaveBeenCalledWith(`${upload.importId}.pdf`, {upsert: false});
  });

  it('automatically saves unique matches and leaves unmatched PDF rows in the admin review queue', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    extractExamPdfPagesMock.mockImplementation(async (bytes: Uint8Array) => {
      bytes.fill(0);
      return [];
    });
    parseExamResultsPdfPagesMock.mockReturnValue([
      {
        studentLabel: '1001 Ayşe Yılmaz',
        studentName: 'Ayşe Yılmaz',
        studentNumber: '1001',
        subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 16, incorrect: 4}],
      },
      {
        studentLabel: 'Belirsiz Öğrenci',
        studentName: 'Belirsiz Öğrenci',
        subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 13, incorrect: 7}],
      },
    ]);
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string}) =>
      row.studentNumber === '1001' ? 'student-1' : undefined);
    const client = mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'user-1', student_number: '1001', is_active: true},
      {table: 'users', id: 'user-1', organization_id: 'staging-org', display_name: 'Ayşe Yılmaz', is_active: true},
      {table: 'subjects', id: 'math', organization_id: 'staging-org', name: 'Matematik', code: 'MAT', is_active: true},
    ]);
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 1},
      error: null,
    }));

    const summary = await processExamResultPdf('admin-user-1', {
      importId: 'e0d9b6b9-59b2-4efb-8b12-9e35329aee11',
      title: 'Staging denemesi',
      examDate: '2026-11-18',
    });

    expect(summary).toEqual({importId: 'e0d9b6b9-59b2-4efb-8b12-9e35329aee11', matchedCount: 1, pendingCount: 1});
    expect(client.rpc).toHaveBeenCalledWith('create_exam_result_import', expect.objectContaining({
      p_organization_id: 'staging-org',
      p_title: 'Staging denemesi',
      p_pdf_sha256: createHash('sha256').update('%PDF-staging-fixture').digest('hex'),
      p_rows: [
        {
          student_label: '1001 Ayşe Yılmaz',
          student_number: '1001',
          student_id: 'student-1',
          subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 16, incorrect: 4}],
        },
        {
          student_label: 'Belirsiz Öğrenci',
          student_number: null,
          student_id: null,
          subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 13, incorrect: 7}],
        },
      ],
    }));
    expect(client.remove).not.toHaveBeenCalled();
  });

  it('rejects duplicate PDFs and removes the newly uploaded duplicate object', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    extractExamPdfPagesMock.mockResolvedValue([]);
    parseExamResultsPdfPagesMock.mockReturnValue([{
      studentLabel: '1001 Ayşe Yılmaz',
      studentName: 'Ayşe Yılmaz',
      studentNumber: '1001',
      subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 16, incorrect: 4}],
    }]);
    matchExamStudentMock.mockReturnValue('student-1');
    const client = mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'user-1', student_number: '1001', is_active: true},
      {table: 'users', id: 'user-1', organization_id: 'staging-org', display_name: 'Ayşe Yılmaz', is_active: true},
      {table: 'subjects', id: 'math', organization_id: 'staging-org', name: 'Matematik', code: 'MAT', is_active: true},
    ]);
    client.rpc.mockResolvedValue({data: null, error: {code: '23505'}});

    await expect(processExamResultPdf('admin-user-1', {
      importId: 'e0d9b6b9-59b2-4efb-8b12-9e35329aee11',
      title: 'Staging denemesi',
      examDate: '2026-11-18',
    })).rejects.toMatchObject({statusCode: 409});
    expect(client.remove).toHaveBeenCalledWith(['e0d9b6b9-59b2-4efb-8b12-9e35329aee11.pdf']);
  });

  it('limits the pending-student review queue to organization admins', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));
    getSupabaseServerClientMock.mockReset();

    await expect(listExamResultReviewRows('teacher-user-1')).rejects.toThrow('ADMIN role required.');
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('approves an unmatched row only for an active student in the admin organization', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const resultId = 'c0d9b6b9-59b2-4efb-8b12-9e35329aee11';
    const client = mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', is_active: true},
      {
        table: 'student_exam_results',
        id: resultId,
        organization_id: 'staging-org',
        student_id: 'student-1',
        title: 'Staging denemesi',
        exam_date: '2026-11-18',
        subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 16, incorrect: 4}],
        created_at: '2026-11-18T12:00:00.000Z',
      },
    ]);
    client.rpc.mockResolvedValue({data: resultId, error: null});

    await expect(approveExamResultImportRow(
      'admin-user-1',
      'e0d9b6b9-59b2-4efb-8b12-9e35329aee11',
      'student-1',
    )).resolves.toMatchObject({id: resultId, title: 'Staging denemesi'});
    expect(client.rpc).toHaveBeenCalledWith('approve_exam_result_import_row', {
      p_row_id: 'e0d9b6b9-59b2-4efb-8b12-9e35329aee11',
      p_student_id: 'student-1',
      p_organization_id: 'staging-org',
    });
  });
});
