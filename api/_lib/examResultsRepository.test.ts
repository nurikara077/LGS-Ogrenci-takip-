import {afterEach, describe, expect, it, vi} from 'vitest';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Workbook} from 'exceljs';
import {parseOkulistikExcel} from '../../src/utils/okulistikExcelParser.js';
import {withAssessmentRequest} from './assessmentRequest.js';

const {
  getSupabaseServerClientMock,
  requireSupabaseActorMock,
  requireSupabaseAdminActorMock,
  extractExamPdfPagesMock,
  parseExamResultsPdfPagesMock,
  matchExamStudentMock,
  detectPdfMetadataMock,
  validateStagingSupabaseConfigurationMock,
} = vi.hoisted(() => ({
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  extractExamPdfPagesMock: vi.fn(),
  parseExamResultsPdfPagesMock: vi.fn(),
  matchExamStudentMock: vi.fn(),
  detectPdfMetadataMock: vi.fn(),
  validateStagingSupabaseConfigurationMock: vi.fn(),
}));

vi.mock('./supabase.js', async (importOriginal) => ({
  productionSchoolPortalEnabled: (await importOriginal<typeof import('./supabase.js')>()).productionSchoolPortalEnabled,
  getSupabaseServerClient: getSupabaseServerClientMock,
  validateStagingSupabaseConfiguration: validateStagingSupabaseConfigurationMock,
}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: requireSupabaseActorMock,
  requireSupabaseAdminActor: requireSupabaseAdminActorMock,
}));
vi.mock('./examResultsPdf.js', () => ({
  DEFAULT_HBS_SUBJECT_QUESTION_COUNTS: {
    turkish: 15,
    social: 10,
    religion: 10,
    english: 10,
    math: 15,
    science: 15,
  },
  extractExamPdfPages: extractExamPdfPagesMock,
  parseExamResultsPdfPages: parseExamResultsPdfPagesMock,
  matchExamStudent: matchExamStudentMock,
  detectPdfMetadata: detectPdfMetadataMock,
}));

import {
  approveExamResultImportRow,
  createExamResultUpload,
  getStudentExamResultRankings,
  listExamResultCandidates,
  listExamResultImports,
  listExamResultReviewRows,
  listStudentExamResults,
  previewExamResultExcel,
  previewExamResultPdf,
  processExamResultExcel,
  processExamResultPdf,
  revalidateExamResultExcelPreview,
  revalidateExamResultPdfPreview,
  updateExamResultImportMetadata,
} from './examResultsRepository.js';

type MockQuery = {
  filters: Array<[string, unknown, 'eq' | 'in']>;
  table: string;
  start: number;
  end: number;
};

function mockSupabase(rows: Record<string, unknown>[], queries: MockQuery[] = []) {
  rows = rows.map(row => ['students', 'subjects'].includes(String(row.table))
    ? {education_level: 'MIDDLE_SCHOOL', ...row} : row);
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
    const query: MockQuery = {table, filters: [], start: 0, end: Number.MAX_SAFE_INTEGER};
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
      range: vi.fn((start: number, end: number) => {
        query.start = start;
        query.end = end;
        return builder;
      }),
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
          data: rows.filter((row) => row.table === table && matches(row)).slice(query.start, query.end + 1),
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

function syntheticExcelRows() {
  const scores = (offset: number) => ({
    turkish: {correct: 12 + offset, incorrect: 1},
    social: {correct: 10 + offset, incorrect: 2},
    religion: {correct: 9 + offset, incorrect: 3},
    english: {correct: 8 + offset, incorrect: 4},
    math: {correct: 7 + offset, incorrect: 5},
    science: {correct: 6 + offset, incorrect: 6},
  });
  return [
    {rowNumber: 3, studentNumber: '1001', studentName: 'Ayşe Yılmaz', className: '8-A', subjects: scores(0)},
    {rowNumber: 4, studentNumber: '9999', studentName: 'Anonim Öğrenci', className: '8-B', subjects: scores(1)},
  ];
}

function excelFixtures() {
  return [
    {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'user-1', student_number: '1001', is_active: true},
    {table: 'users', id: 'user-1', organization_id: 'staging-org', display_name: 'Ayşe Yılmaz', is_active: true},
    {table: 'subjects', id: 'turkish', organization_id: 'staging-org', name: 'Türkçe', code: 'TUR', is_active: true},
    {table: 'subjects', id: 'social', organization_id: 'staging-org', name: 'Sosyal Bilgiler', code: 'SOS', is_active: true},
    {table: 'subjects', id: 'religion', organization_id: 'staging-org', name: 'Din Kültürü ve Ahlak Bilgisi', code: 'DIN', is_active: true},
    {table: 'subjects', id: 'english', organization_id: 'staging-org', name: 'İngilizce', code: 'ING', is_active: true},
    {table: 'subjects', id: 'math', organization_id: 'staging-org', name: 'Matematik', code: 'MAT', is_active: true},
    {table: 'subjects', id: 'science', organization_id: 'staging-org', name: 'Fen Bilimleri', code: 'FEN', is_active: true},
  ];
}

async function createSyntheticExcelPreview(queries: MockQuery[] = []) {
  requireSupabaseAdminActorMock.mockResolvedValue({
    id: 'admin-user-1',
    organizationId: 'staging-org',
    role: 'ADMIN',
    isActive: true,
  });
  matchExamStudentMock.mockImplementation((row: {studentNumber?: string}) =>
    row.studentNumber === '1001' ? 'student-1' : undefined);
  mockSupabase([
    ...excelFixtures(),
    {...excelFixtures()[0], id: 'high-student', education_level: 'HIGH_SCHOOL'},
    {...excelFixtures().find(row => row.code === 'MAT'), id: 'high-math', education_level: 'HIGH_SCHOOL'},
  ], queries);
  vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
  const input = {
    title: 'Sentetik deneme',
    examDate: '2026-11-18',
    rows: syntheticExcelRows().map((row) => ({
      ...row,
      subjects: Object.fromEntries(
        Object.entries(row.subjects).map(([key, score]) => [key, {...score, questionCount: 20}]),
      ),
    })),
  };
  const preview = await previewExamResultExcel('admin-user-1', input);
  return {input, preview};
}

async function syntheticHbsWorkbook() {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');
  const subjectNames = [
    'Türkçe',
    'Sosyal Bilgiler',
    'Din Kültürü',
    'İngilizce',
    'Matematik',
    'Fen Bilimleri',
  ];
  const header = ['Sınıf', 'Öğrenci No', 'Öğrenci Adı Soyadı'];
  const data: Array<string | number> = ['8-A', '1001', 'Ayşe Yılmaz'];
  for (const [index, subject] of subjectNames.entries()) {
    header.push(`${subject} Doğru`, `${subject} Yanlış`, `${subject} Net`);
    data.push(12 + index, index + 1, 10.5);
  }
  header.push('HBS 78', 'Puan', 'Genel Ortalama');
  data.push(78, 450, 82);
  worksheet.addRow(header);
  worksheet.addRow(data);
  const parsed = await parseOkulistikExcel(await workbook.xlsx.writeBuffer());
  return parsed.rows;
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('exam results environment gating', () => {
  it('production ortamında varsayılan olarak kapalıdır', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');

    await expect(createExamResultUpload('admin-1')).rejects.toMatchObject({
      statusCode: 503,
      message: 'Deneme sonuçları şu anda kullanılamıyor.',
    });
    expect(validateStagingSupabaseConfigurationMock).not.toHaveBeenCalled();
  });

  it('yanlış Vercel projesi veya ortam bağlantısını reddeder', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');

    await expect(createExamResultUpload('admin-1')).rejects.toMatchObject({
      statusCode: 503,
      message: 'Deneme sonuçları şu anda kullanılamıyor.',
    });

    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_unknown_project');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');

    await expect(createExamResultUpload('admin-1')).rejects.toMatchObject({statusCode: 503});
    expect(validateStagingSupabaseConfigurationMock).not.toHaveBeenCalled();
  });

  it('staging preview izolasyonunu korur ve staging yapılandırmasını doğrular', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SUPABASE_URL', 'https://staging-project.supabase.co');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {createSignedUploadUrl} = mockSupabase([], []);

    await expect(createExamResultUpload('admin-1')).resolves.toMatchObject({
      uploadUrl: expect.stringContaining('upload/sign/exam-result-pdfs/'),
    });
    expect(validateStagingSupabaseConfigurationMock).toHaveBeenCalled();
    expect(createSignedUploadUrl).toHaveBeenCalled();
  });

  it('production bayrağı açık olsa bile staging veritabanına işaret eden yanlış yapılandırmayı reddeder', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_TARGET_ENV', 'production');
    vi.stubEnv('EXAM_RESULTS_PRODUCTION_ENABLED', 'true');
    vi.stubEnv('SUPABASE_URL', 'https://fzzjcwphfrzzrxdqkyvr.supabase.co');

    await expect(createExamResultUpload('admin-1')).rejects.toMatchObject({
      statusCode: 503,
      message: 'Veritabanı yapılandırması doğrulanamadı.',
    });
    expect(validateStagingSupabaseConfigurationMock).not.toHaveBeenCalled();
  });
});

describe('exam result access and bulk PDF imports', () => {
  it('limits legacy LGS import candidates to middle school even without the teacher portal', async () => {
    const queries: MockQuery[] = [];
    await createSyntheticExcelPreview(queries);
    for (const table of ['students', 'subjects']) {
      expect(queries.find(query => query.table === table)?.filters)
        .toContainEqual(['education_level', 'MIDDLE_SCHOOL', 'eq']);
    }
  });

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
        import_id: '00000000-0000-4000-8000-000000000001',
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

  it('calculates class and institution rankings within the selected import without exposing cohort results', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'teacher-user-1',
      organizationId: 'staging-org',
      role: 'TEACHER',
      isActive: true,
    });
    const subjectsFor = (scores: number[]) => [
      ['turkish', 'Türkçe'],
      ['social', 'Sosyal Bilgiler'],
      ['religion', 'Din Kültürü'],
      ['english', 'İngilizce'],
      ['math', 'Matematik'],
      ['science', 'Fen Bilimleri'],
    ].map(([subjectId, subjectName], index) => ({
      subject_id: subjectId,
      subject_name: subjectName,
      correct: scores[index],
      incorrect: 0,
    }));
    const importId = '00000000-0000-4000-8000-000000000001';
    const cohortScores: Array<[string, number[]]> = [
      ['student-1', [17, 8, 7, 7, 17, 17]],
      ['student-2', [19, 10, 9, 9, 19, 19]],
      ['student-3', [15, 7, 7, 7, 15, 15]],
    ];
    const queries: MockQuery[] = [];
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', is_active: true, class_id: 'class-1'},
      {table: 'students', id: 'student-2', organization_id: 'staging-org', is_active: true, class_id: 'class-1'},
      {table: 'students', id: 'student-3', organization_id: 'staging-org', is_active: true, class_id: 'class-2'},
      {table: 'teachers', id: 'teacher-1', user_id: 'teacher-user-1', organization_id: 'staging-org', is_active: true, branch_subject_id: 'math'},
      {table: 'teacher_class_relations', id: 'relation-1', organization_id: 'staging-org', teacher_id: 'teacher-1', class_id: 'class-1', subject_id: 'math', is_active: true},
      {table: 'classes', id: 'class-1', organization_id: 'staging-org', is_active: true},
      ...cohortScores.map(([studentId, scores]) => ({
        table: 'student_exam_results',
        id: `result-${studentId}`,
        organization_id: 'staging-org',
        student_id: studentId,
        import_id: importId,
        title: 'Sentetik deneme',
        exam_date: '2026-11-18',
        subject_scores: subjectsFor(scores),
        created_at: '2026-11-18T12:00:00.000Z',
      })),
    ], queries);

    await expect(getStudentExamResultRankings('teacher-user-1', 'student-1', importId)).resolves.toEqual({
      classRank: 2,
      classParticipantCount: 2,
      institutionRank: 2,
      institutionParticipantCount: 3,
      institutionPercentile: null,
    });
    expect(queries.some((query) => query.table === 'student_exam_results')).toBe(true);
  });

  it('shows no comparison for a single valid student exam and never returns a participant-calculated percentile', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'student-user-1',
      organizationId: 'staging-org',
      role: 'STUDENT',
      isActive: true,
    });
    const subjectsFor = (scores: number[]) => [
      ['turkish', 'Türkçe'],
      ['social', 'Sosyal Bilgiler'],
      ['religion', 'Din Kültürü'],
      ['english', 'İngilizce'],
      ['math', 'Matematik'],
      ['science', 'Fen Bilimleri'],
    ].map(([subjectId, subjectName], index) => ({
      subject_id: subjectId,
      subject_name: subjectName,
      correct: scores[index],
      incorrect: 0,
    }));
    const importId = '00000000-0000-4000-8000-000000000011';
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'student-user-1', is_active: true, class_id: 'class-1'},
      {
        table: 'student_exam_results',
        id: 'result-1',
        organization_id: 'staging-org',
        student_id: 'student-1',
        import_id: importId,
        title: 'Tek öğrenci denemesi',
        exam_date: '2026-11-18',
        subject_scores: subjectsFor([18, 9, 9, 9, 18, 18]),
        created_at: '2026-11-18T12:00:00.000Z',
      },
    ]);

    await expect(getStudentExamResultRankings('student-user-1', 'student-1', importId)).resolves.toEqual({
      classRank: null,
      classParticipantCount: 1,
      institutionRank: null,
      institutionParticipantCount: 1,
      institutionPercentile: null,
    });
  });

  it('excludes invalid scores from comparison so a lone valid result does not produce a misleading rank', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'teacher-user-1',
      organizationId: 'staging-org',
      role: 'TEACHER',
      isActive: true,
    });
    const validSubjects = [
      ['turkish', 'Türkçe', 18, 1],
      ['social', 'Sosyal Bilgiler', 8, 1],
      ['religion', 'Din Kültürü', 8, 0],
      ['english', 'İngilizce', 7, 1],
      ['math', 'Matematik', 17, 1],
      ['science', 'Fen Bilimleri', 18, 1],
    ].map(([subjectId, subjectName, correct, incorrect]) => ({
      subject_id: subjectId,
      subject_name: subjectName,
      correct,
      incorrect,
    }));
    const invalidSubjects = [
      ['turkish', 'Türkçe', 20, 1], // exceeds question limit
      ['social', 'Sosyal Bilgiler', 8, 1],
      ['religion', 'Din Kültürü', 8, 0],
      ['english', 'İngilizce', 7, 1],
      ['math', 'Matematik', 17, 1],
      ['science', 'Fen Bilimleri', 18, 1],
    ].map(([subjectId, subjectName, correct, incorrect]) => ({
      subject_id: subjectId,
      subject_name: subjectName,
      correct,
      incorrect,
    }));
    const importId = '00000000-0000-4000-8000-000000000012';
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', is_active: true, class_id: 'class-1'},
      {table: 'students', id: 'student-2', organization_id: 'staging-org', is_active: true, class_id: 'class-1'},
      {table: 'teachers', id: 'teacher-1', user_id: 'teacher-user-1', organization_id: 'staging-org', is_active: true, branch_subject_id: 'math'},
      {table: 'teacher_class_relations', id: 'relation-1', organization_id: 'staging-org', teacher_id: 'teacher-1', class_id: 'class-1', subject_id: 'math', is_active: true},
      {table: 'classes', id: 'class-1', organization_id: 'staging-org', is_active: true},
      {
        table: 'student_exam_results',
        id: 'result-1',
        organization_id: 'staging-org',
        student_id: 'student-1',
        import_id: importId,
        title: 'Geçersiz sonuçlu deneme',
        exam_date: '2026-11-18',
        subject_scores: validSubjects,
        created_at: '2026-11-18T12:00:00.000Z',
      },
      {
        table: 'student_exam_results',
        id: 'result-2',
        organization_id: 'staging-org',
        student_id: 'student-2',
        import_id: importId,
        title: 'Geçersiz sonuçlu deneme',
        exam_date: '2026-11-18',
        subject_scores: invalidSubjects,
        created_at: '2026-11-18T12:00:00.000Z',
      },
    ]);

    await expect(getStudentExamResultRankings('teacher-user-1', 'student-1', importId)).resolves.toEqual({
      classRank: null,
      classParticipantCount: 1,
      institutionRank: null,
      institutionParticipantCount: 1,
      institutionPercentile: null,
    });
  });

  it('checks teacher access before reading a ranking cohort', async () => {
    requireSupabaseActorMock.mockResolvedValue({
      id: 'teacher-user-1',
      organizationId: 'staging-org',
      role: 'TEACHER',
      isActive: true,
    });
    const queries: MockQuery[] = [];
    mockSupabase([
      {table: 'students', id: 'student-1', organization_id: 'staging-org', is_active: true, class_id: 'class-2'},
      {table: 'teachers', id: 'teacher-1', user_id: 'teacher-user-1', organization_id: 'staging-org', is_active: true, branch_subject_id: 'math'},
      {table: 'teacher_class_relations', id: 'relation-1', organization_id: 'staging-org', teacher_id: 'teacher-1', class_id: 'class-1', subject_id: 'math', is_active: true},
    ], queries);

    await expect(getStudentExamResultRankings(
      'teacher-user-1',
      'student-1',
      '00000000-0000-4000-8000-000000000001',
    )).rejects.toMatchObject({statusCode: 403});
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
    parseExamResultsPdfPagesMock.mockReturnValue({rows: [
      {
        studentLabel: '1001 Ayşe Yılmaz',
        studentName: 'Ayşe Yılmaz',
        studentNumber: '1001',
        subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 12, incorrect: 3}],
      },
      {
        studentLabel: 'Belirsiz Öğrenci',
        studentName: 'Belirsiz Öğrenci',
        subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 10, incorrect: 5}],
      },
    ]});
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
      p_pdf_sha256: createHash('sha256').update(JSON.stringify({
        title: 'staging denemesi',
        examDate: '2026-11-18',
        rows: [
          {studentNumber: null, studentName: 'belirsiz ogrenci', subjects: [{subjectId: 'math', correct: 10, incorrect: 5, questionCount: null}]},
          {studentNumber: '1001', studentName: 'ayse yilmaz', subjects: [{subjectId: 'math', correct: 12, incorrect: 3, questionCount: null}]},
        ],
      })).digest('hex'),
      p_rows: [
        {
          import_source: {kind: 'PDF', sha256: createHash('sha256').update('%PDF-staging-fixture').digest('hex')},
          student_label: '1001 Ayşe Yılmaz',
          student_number: '1001',
          student_id: 'student-1',
          subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 12, incorrect: 3}],
        },
        {
          student_label: 'Belirsiz Öğrenci',
          student_number: null,
          student_id: null,
          subject_scores: [{subject_id: 'math', subject_name: 'Matematik', correct: 10, incorrect: 5}],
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
    parseExamResultsPdfPagesMock.mockReturnValue({rows: [{
      studentLabel: '1001 Ayşe Yılmaz',
      studentName: 'Ayşe Yılmaz',
      studentNumber: '1001',
      subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 12, incorrect: 3}],
    }]});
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

  it('previews synthetic Excel rows and leaves unmatched students for admin review without writing', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string; studentName: string}) =>
      row.studentNumber === '1001' && row.studentName === 'Ayşe Yılmaz' ? 'student-1' : undefined);
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');

    const preview = await previewExamResultExcel('admin-user-1', {
      title: 'Sentetik deneme',
      examDate: '2026-11-18',
      rows: syntheticExcelRows(),
    });

    expect(preview).toMatchObject({
      matchedCount: 1,
      pendingCount: 1,
      rows: [
        {studentNumber: '1001', matchedStudentId: 'student-1', matchedStudentName: 'Ayşe Yılmaz'},
        {studentNumber: '9999'},
      ],
    });
    expect(preview.previewToken).toBeTruthy();
    expect(client.rpc).not.toHaveBeenCalled();
    expect(client.storage.from).not.toHaveBeenCalled();
  });

  it('previews Excel without exam metadata, keeps preview read-only, and requires a metadata-bound token before saving', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string; studentName: string}) =>
      row.studentNumber === '1001' && row.studentName === 'Ayşe Yılmaz' ? 'student-1' : undefined);
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const rows = syntheticExcelRows();

    const preview = await previewExamResultExcel('admin-user-1', {
      title: undefined,
      examDate: undefined,
      rows,
    });

    expect(preview).toMatchObject({matchedCount: 1, pendingCount: 1, corrected: false});
    expect(client.rpc).not.toHaveBeenCalled();
    expect(client.storage.from).not.toHaveBeenCalled();
    await expect(processExamResultExcel('admin-user-1', {
      previewToken: preview.previewToken,
      title: 'Sonradan girilen deneme',
      examDate: '',
      rows,
    })).rejects.toMatchObject({statusCode: 400});
    await expect(processExamResultExcel('admin-user-1', {
      previewToken: preview.previewToken,
      title: 'Sonradan girilen deneme',
      examDate: '2026-11-25',
      rows,
    })).rejects.toMatchObject({statusCode: 409});
    await expect(revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: 'Sonradan girilen deneme',
      examDate: '2026-02-30',
      originalRows: rows,
      rows: preview.rows,
    })).rejects.toMatchObject({statusCode: 400});
    expect(client.rpc).not.toHaveBeenCalled();

    const revalidated = await revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: 'Sonradan girilen deneme',
      examDate: '2026-11-25',
      originalRows: rows,
      rows: preview.rows,
    });

    expect(revalidated).toMatchObject({matchedCount: 1, pendingCount: 1, corrected: false});
    expect(client.rpc).not.toHaveBeenCalled();
    expect(client.storage.from).not.toHaveBeenCalled();

    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 1},
      error: null,
    }));
    const summary = await processExamResultExcel('admin-user-1', {
      previewToken: revalidated.previewToken,
      title: 'Sonradan girilen deneme',
      examDate: '2026-11-25',
      rows,
    });

    expect(summary).toMatchObject({matchedCount: 1, pendingCount: 1});
    expect(client.rpc).toHaveBeenCalledTimes(1);
    expect(client.rpc).toHaveBeenCalledWith('create_exam_result_import_once', expect.objectContaining({
      p_title: 'Sonradan girilen deneme',
      p_exam_date: '2026-11-25',
    }));
  });

  it('previews classless Excel rows and only auto-matches when school number and full name agree', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {matchExamStudent} = await vi.importActual<typeof import('./examResultsPdf.js')>('./examResultsPdf.js');
    matchExamStudentMock.mockImplementation(matchExamStudent);
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');

    const rows = syntheticExcelRows().map(({className: _className, ...row}) => row);
    const preview = await previewExamResultExcel('admin-user-1', {
      title: 'Sınıfsız sentetik deneme',
      examDate: '2026-11-18',
      rows,
    });

    expect(preview).toMatchObject({
      matchedCount: 1,
      pendingCount: 1,
      rows: [
        {studentNumber: '1001', studentName: 'Ayşe Yılmaz', matchedStudentId: 'student-1'},
        {studentNumber: '9999', studentName: 'Anonim Öğrenci'},
      ],
    });
    expect(preview.rows.every((row) => !('className' in row))).toBe(true);
    expect(client.rpc).not.toHaveBeenCalled();

    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 1},
      error: null,
    }));
    await processExamResultExcel('admin-user-1', {
      title: 'Sınıfsız sentetik deneme',
      examDate: '2026-11-18',
      rows,
      previewToken: preview.previewToken,
    });
    const saveArgs = client.rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(saveArgs.p_rows).toEqual(expect.arrayContaining([
      expect.objectContaining({student_label: '1001 Ayşe Yılmaz'}),
      expect.objectContaining({student_label: '9999 Anonim Öğrenci'}),
    ]));
  });

  it('matches 18 synthetic Excel students by number and name, bulk-saves once, and leaves mismatches for manual review', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {matchExamStudent} = await vi.importActual<typeof import('./examResultsPdf.js')>('./examResultsPdf.js');
    matchExamStudentMock.mockImplementation(matchExamStudent);
    const students = Array.from({length: 18}, (_, index) => {
      const suffix = String(index + 1).padStart(4, '0');
      return {
        id: `synthetic-student-${suffix}`,
        userId: `synthetic-user-${suffix}`,
        studentNumber: `SYN-${suffix}`,
        fullName: `Sentetik Öğrenci ${suffix}`,
      };
    });
    const studentRows = students.map((student) => ({
      table: 'students',
      id: student.id,
      organization_id: 'staging-org',
      user_id: student.userId,
      student_number: student.studentNumber,
      is_active: true,
    }));
    const userRows = students.map((student) => ({
      table: 'users',
      id: student.userId,
      organization_id: 'staging-org',
      display_name: student.fullName,
      is_active: true,
    }));
    const client = mockSupabase([...studentRows, ...userRows, ...excelFixtures().filter((row) => row.table === 'subjects')]);
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');

    const rows = students.map((student, index) => ({
      rowNumber: index + 2,
      studentNumber: student.studentNumber,
      studentName: student.fullName,
      className: '8-A',
      subjects: {
        turkish: {correct: 12, incorrect: 1, questionCount: 20},
        social: {correct: 8, incorrect: 1, questionCount: 10},
        religion: {correct: 8, incorrect: 1, questionCount: 10},
        english: {correct: 8, incorrect: 1, questionCount: 10},
        math: {correct: 12, incorrect: 1, questionCount: 20},
        science: {correct: 12, incorrect: 1, questionCount: 20},
      },
    }));
    const input = {title: 'Sentetik 18 Öğrencili Deneme', examDate: '2026-11-25', rows};
    const preview = await previewExamResultExcel('admin-user-1', input);

    expect(preview).toMatchObject({matchedCount: 18, pendingCount: 0});
    expect(preview.rows.map((row) => row.matchedStudentId)).toEqual(students.map((student) => student.id));

    const mismatchedRows = rows.map((row, index) => index === 0
      ? {...row, studentName: 'Başka Bir İsim'}
      : index === 1 ? {...row, studentNumber: 'SYN-WRONG'} : row);
    const mismatchPreview = await previewExamResultExcel('admin-user-1', {
      ...input,
      rows: mismatchedRows,
    });
    expect(mismatchPreview).toMatchObject({matchedCount: 16, pendingCount: 2});
    expect(mismatchPreview.rows[0]).not.toHaveProperty('matchedStudentId');
    expect(mismatchPreview.rows[1]).not.toHaveProperty('matchedStudentId');

    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 18, pendingCount: 0},
      error: null,
    }));
    const summary = await processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    });
    expect(summary).toMatchObject({matchedCount: 18, pendingCount: 0});
    expect(client.rpc).toHaveBeenCalledTimes(1);
    const saveArgs = client.rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(saveArgs.p_rows).toEqual(expect.arrayContaining(students.map((student) =>
      expect.objectContaining({student_id: student.id, student_number: student.studentNumber}),
    )));

    client.rpc.mockResolvedValue({data: null, error: {code: '23505'}});
    await expect(processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
    const secondUploadInput = {...input, fileName: 'renamed-synthetic-exam.xlsx'};
    const secondUploadPreview = await previewExamResultExcel('admin-user-1', secondUploadInput);
    expect(secondUploadPreview.previewToken).not.toBe(preview.previewToken);
    client.rpc.mockResolvedValue({data: null, error: {code: '23505'}});
    await expect(processExamResultExcel('admin-user-1', {
      ...secondUploadInput,
      previewToken: secondUploadPreview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
    expect(client.rpc).toHaveBeenCalledTimes(3);
    const newPreviewSaveArgs = client.rpc.mock.calls[2]?.[1] as Record<string, unknown>;
    expect(newPreviewSaveArgs.p_pdf_sha256).toBe(saveArgs.p_pdf_sha256);
  });

  it('integrates a synthetic OKULİSTİK workbook with preview, exact matching, and shared persistence', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string; studentName: string}) =>
      row.studentNumber === '1001' && row.studentName === 'Ayşe Yılmaz' ? 'student-1' : undefined);
    const client = mockSupabase(excelFixtures());
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 0},
      error: null,
    }));
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const rows = await syntheticHbsWorkbook();
    const input = {title: 'Sentetik HBS', examDate: '2026-11-18', rows};
    const preview = await previewExamResultExcel('admin-user-1', input);

    expect(preview.rows[0]).toMatchObject({
      studentNumber: '1001',
      studentName: 'Ayşe Yılmaz',
      className: '8-A',
      matchedStudentId: 'student-1',
      subjects: {
        turkish: {correct: 12, incorrect: 1},
        science: {correct: 17, incorrect: 6},
      },
    });
    const summary = await processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    });

    expect(summary.matchedCount).toBe(1);
    expect(client.rpc).toHaveBeenCalledWith('create_exam_result_import_once', expect.objectContaining({
      p_rows: [expect.objectContaining({
        student_label: '1001 Ayşe Yılmaz · 8-A',
        student_id: 'student-1',
        subject_scores: expect.arrayContaining([
          {subject_id: 'turkish', subject_name: 'Türkçe', correct: 12, incorrect: 1},
          {subject_id: 'science', subject_name: 'Fen Bilimleri', correct: 17, incorrect: 6},
        ]),
      })],
    }));
  });

  it('saves the original 18-row Tarhan360 fixture against distinct active Social Studies and Revolution History subjects', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {matchExamStudent} = await vi.importActual<typeof import('./examResultsPdf.js')>('./examResultsPdf.js');
    matchExamStudentMock.mockImplementation(matchExamStudent);
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const file = await readFile(new URL('../../tests/fixtures/Tarhan360_Anonim_Test.xlsx', import.meta.url));
    const buffer = new ArrayBuffer(file.byteLength);
    new Uint8Array(buffer).set(file);
    const rows = (await parseOkulistikExcel(buffer)).rows;
    expect(rows).toHaveLength(18);
    expect(rows.every((row) => row.socialSubjectVariant === 'revolutionHistory')).toBe(true);

    const students = rows.map((row) => ({
      id: `student-${row.studentNumber}`,
      userId: `user-${row.studentNumber}`,
      studentNumber: row.studentNumber,
      fullName: row.studentName,
    }));
    const studentRows = students.map((student) => ({
      table: 'students',
      id: student.id,
      organization_id: 'staging-org',
      user_id: student.userId,
      student_number: student.studentNumber,
      is_active: true,
    }));
    const userRows = students.map((student) => ({
      table: 'users',
      id: student.userId,
      organization_id: 'staging-org',
      display_name: student.fullName,
      is_active: true,
    }));
    const subjectRows = [
      ...excelFixtures().filter((row) => row.table === 'subjects' && row.id !== 'social'),
      {table: 'subjects', id: 'social-studies', organization_id: 'staging-org', name: 'Sosyal Bilgiler', code: 'SOS', is_active: true},
      {table: 'subjects', id: 'revolution-history', organization_id: 'staging-org', name: 'T.C. İnkılap Tarihi ve Atatürkçülük', code: 'INK', is_active: true},
    ];
    const client = mockSupabase([...studentRows, ...userRows, ...subjectRows]);
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 18, pendingCount: 0},
      error: null,
    }));

    const revolutionInput = {title: 'Sentetik İnkılap denemesi', examDate: '2026-11-18', rows};
    const revolutionPreview = await previewExamResultExcel('admin-user-1', revolutionInput);
    expect(revolutionPreview).toMatchObject({matchedCount: 18, pendingCount: 0});
    expect(revolutionPreview.rows).toHaveLength(18);
    await processExamResultExcel('admin-user-1', {
      ...revolutionInput,
      previewToken: revolutionPreview.previewToken,
    });

    const revolutionSaveArgs = client.rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    const revolutionSaveRows = revolutionSaveArgs.p_rows as Array<{subject_scores: Array<Record<string, unknown>>}>;
    expect(revolutionSaveRows).toHaveLength(18);
    expect(revolutionSaveRows.every((row) => row.subject_scores.length === 6
      && row.subject_scores.some((subject) => subject.subject_id === 'revolution-history')
      && !row.subject_scores.some((subject) => subject.subject_id === 'social-studies'))).toBe(true);

    const socialRows = rows.map((row) => ({...row, socialSubjectVariant: 'socialStudies' as const}));
    const socialInput = {title: 'Sentetik Sosyal Bilgiler denemesi', examDate: '2026-11-19', rows: socialRows};
    const socialPreview = await previewExamResultExcel('admin-user-1', socialInput);
    await processExamResultExcel('admin-user-1', {
      ...socialInput,
      previewToken: socialPreview.previewToken,
    });
    const socialSaveArgs = client.rpc.mock.calls[1]?.[1] as Record<string, unknown>;
    const socialSaveRows = socialSaveArgs.p_rows as Array<{subject_scores: Array<Record<string, unknown>>}>;
    expect(socialSaveRows).toHaveLength(18);
    expect(socialSaveRows.every((row) => row.subject_scores.length === 6
      && row.subject_scores.some((subject) => subject.subject_id === 'social-studies')
      && !row.subject_scores.some((subject) => subject.subject_id === 'revolution-history'))).toBe(true);

    const ambiguousRows = rows.map(({socialSubjectVariant: _variant, ...row}) => row);
    await expect(previewExamResultExcel('admin-user-1', {
      title: 'Ambiguous source subject',
      examDate: '2026-11-20',
      rows: ambiguousRows,
    })).rejects.toMatchObject({statusCode: 400});
    expect(client.rpc).toHaveBeenCalledTimes(2);
  });

  it('saves only the confirmed preview into the shared import RPC and prevents duplicate imports', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string; studentName: string}) =>
      row.studentNumber === '1001' && row.studentName === 'Ayşe Yılmaz' ? 'student-1' : undefined);
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const input = {
      title: 'Sentetik deneme',
      examDate: '2026-11-18',
      rows: syntheticExcelRows(),
    };
    const preview = await previewExamResultExcel('admin-user-1', input);
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 1},
      error: null,
    }));

    const summary = await processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    });

    expect(summary).toMatchObject({matchedCount: 1, pendingCount: 1});
    expect(client.rpc).toHaveBeenCalledWith('create_exam_result_import_once', expect.objectContaining({
      p_organization_id: 'staging-org',
      p_title: 'Sentetik deneme',
      p_pdf_path: `${summary.importId}.pdf`,
      p_pdf_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      p_preview_token_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      p_preview_token_expires_at: expect.any(String),
      p_rows: expect.arrayContaining([
        expect.objectContaining({
          import_source: {kind: 'EXCEL'},
          student_label: '1001 Ayşe Yılmaz · 8-A',
          student_number: '1001',
          student_id: 'student-1',
          subject_scores: expect.arrayContaining([
            {subject_id: 'turkish', subject_name: 'Türkçe', correct: 12, incorrect: 1},
          ]),
        }),
        expect.objectContaining({student_id: null, student_number: '9999'}),
      ]),
    }));

    client.rpc.mockResolvedValue({data: null, error: {code: '23505'}});
    await expect(processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('atomically guards concurrent saves from the same signed preview token', async () => {
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string}) =>
      row.studentNumber === '1001' ? 'student-1' : undefined);
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const input = {
      title: 'Sentetik deneme',
      examDate: '2026-11-18',
      rows: syntheticExcelRows(),
    };
    const preview = await previewExamResultExcel('admin-user-1', input);
    let attempts = 0;
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => {
      attempts += 1;
      if (attempts === 1) {
        return {data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 1}, error: null};
      }
      return {data: null, error: {code: '23505'}};
    });

    const results = await Promise.allSettled([
      processExamResultExcel('admin-user-1', {...input, previewToken: preview.previewToken}),
      processExamResultExcel('admin-user-1', {...input, previewToken: preview.previewToken}),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(results.find(result => result.status === 'rejected')).toMatchObject({
      reason: {statusCode: 409},
    });
    expect(client.rpc.mock.calls.map(([name]) => name)).toEqual([
      'create_exam_result_import_once', 'create_exam_result_import_once',
    ]);
    expect(client.rpc).toHaveBeenCalledTimes(2);
    const firstArgs = client.rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    const secondArgs = client.rpc.mock.calls[1]?.[1] as Record<string, unknown>;
    expect(firstArgs.p_preview_token_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(secondArgs.p_preview_token_sha256).toBe(firstArgs.p_preview_token_sha256);
  });

  it('signs and persists only submitted subjects when an Excel student missed a session', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1', organizationId: 'staging-org', role: 'ADMIN', isActive: true,
    });
    matchExamStudentMock.mockReturnValue('student-1');
    const client = mockSupabase(excelFixtures());
    client.rpc.mockImplementation(async (_name: string, args: Record<string, unknown>) => ({
      data: {importId: args.p_import_id, matchedCount: 1, pendingCount: 0},
      error: null,
    }));
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const row = {
      ...syntheticExcelRows()[0],
      subjects: {
        math: {correct: 0, incorrect: 8, questionCount: 20},
        science: {correct: 8, incorrect: 12, questionCount: 20},
      },
    };
    const input = {title: 'Sayısal deneme', examDate: '2026-11-18', rows: [row]};
    const preview = await previewExamResultExcel('admin-user-1', input);
    expect(preview.rows[0].subjects).toEqual(row.subjects);
    expect(preview.subjectQuestionCounts).toEqual({math: 20, science: 20});
    expect(client.rpc).not.toHaveBeenCalled();

    await expect(processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
      rows: [{...row, subjects: {...row.subjects, turkish: {correct: 0, incorrect: 0}}}],
    })).rejects.toMatchObject({statusCode: 409});
    expect(client.rpc).not.toHaveBeenCalled();

    const revised = await revalidateExamResultExcelPreview('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
      originalRows: input.rows,
      rows: [{
        ...preview.rows[0],
        subjects: {...row.subjects, science: {...row.subjects.science, incorrect: 11}},
        correctionReason: 'Sentetik soru düzeltmesi',
      }],
    });
    expect(revised.rows[0].correctedFields).toEqual(['science.incorrect']);
    await processExamResultExcel('admin-user-1', {
      ...input,
      rows: revised.rows,
      previewToken: revised.previewToken,
    });
    expect(client.rpc).toHaveBeenCalledWith('create_exam_result_import_once', expect.objectContaining({
      p_rows: [expect.objectContaining({
        student_id: 'student-1',
        subject_scores: [
          {subject_id: 'math', subject_name: 'Matematik', correct: 0, incorrect: 8, question_count: 20},
          {subject_id: 'science', subject_name: 'Fen Bilimleri', correct: 8, incorrect: 11, question_count: 20},
        ],
      })],
    }));
  });

  it('rejects changed Excel data and duplicate student numbers before persistence', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase(excelFixtures());
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-excel-preview-secret-that-is-long-enough');
    const input = {
      title: 'Sentetik deneme',
      examDate: '2026-11-18',
      rows: syntheticExcelRows(),
    };
    const preview = await previewExamResultExcel('admin-user-1', input);
    const changedRows = syntheticExcelRows();
    changedRows[0].subjects.turkish.correct += 1;

    await expect(processExamResultExcel('admin-user-1', {
      ...input,
      rows: changedRows,
      previewToken: preview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
    matchExamStudentMock.mockReturnValue('student-1');
    await expect(processExamResultExcel('admin-user-1', {
      ...input,
      previewToken: preview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
    await expect(previewExamResultExcel('admin-user-1', {
      ...input,
      rows: [syntheticExcelRows()[0], {...syntheticExcelRows()[0], rowNumber: 4}],
    })).rejects.toMatchObject({statusCode: 400});
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('derives Excel correction audit fields on the server even when the client clears correction flags', async () => {
    const {preview, input} = await createSyntheticExcelPreview();
    const rows = preview.rows.map((row, index) => index === 0 ? {
      ...row,
      studentName: 'Düzeltilmiş sentetik ad',
      manuallyCorrected: false,
      correctedFields: ['forged-client-field'],
      correctionReason: 'Kaynak listeyle karşılaştırıldı',
    } : row);

    const revalidated = await revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: input.title,
      examDate: input.examDate,
      originalRows: input.rows,
      rows,
    });

    expect(revalidated.rows[0]).toMatchObject({
      manuallyCorrected: true,
      correctedFields: ['studentName'],
      correctionReason: 'Kaynak listeyle karşılaştırıldı',
    });
    expect(revalidated.rows[1]).not.toHaveProperty('manuallyCorrected');
    expect(revalidated.rows[1]).not.toHaveProperty('correctedFields');
  });

  it('rejects changed Excel rows without a correction reason', async () => {
    const {preview, input} = await createSyntheticExcelPreview();
    const rows = preview.rows.map((row, index) => index === 0
      ? {...row, studentName: 'Değiştirilmiş isim', manuallyCorrected: false}
      : row);

    await expect(revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: input.title,
      examDate: input.examDate,
      originalRows: input.rows,
      rows,
    })).rejects.toMatchObject({statusCode: 400});
  });

  it('rejects duplicate Excel source row identities during revalidation', async () => {
    const {preview, input} = await createSyntheticExcelPreview();
    const rows = [
      preview.rows[0],
      {...preview.rows[1], rowNumber: preview.rows[0].rowNumber},
    ];

    await expect(revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: input.title,
      examDate: input.examDate,
      originalRows: input.rows,
      rows,
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('rejects an original Excel baseline whose case changed after the token was issued', async () => {
    const {preview, input} = await createSyntheticExcelPreview();
    const tamperedOriginalRows = input.rows.map((row, index) => index === 0
      ? {...row, studentName: row.studentName.toLocaleUpperCase('tr-TR')}
      : row);

    await expect(revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: input.title,
      examDate: input.examDate,
      originalRows: tamperedOriginalRows,
      rows: preview.rows,
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('revalidates unchanged Excel rows without creating a manual correction audit', async () => {
    const {preview, input} = await createSyntheticExcelPreview();

    const revalidated = await revalidateExamResultExcelPreview('admin-user-1', {
      previewToken: preview.previewToken,
      title: input.title,
      examDate: input.examDate,
      originalRows: input.rows,
      rows: preview.rows,
    });

    expect(revalidated.rows).toHaveLength(preview.rows.length);
    for (const row of revalidated.rows) {
      expect(row).not.toHaveProperty('manuallyCorrected');
      expect(row).not.toHaveProperty('correctedFields');
      expect(row).not.toHaveProperty('correctionReason');
    }
  });

  it('limits the pending-student review queue to organization admins', async () => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));
    getSupabaseServerClientMock.mockReset();

    await expect(listExamResultReviewRows('teacher-user-1')).rejects.toThrow('ADMIN role required.');
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it.each([false, true])('falls back to base review columns without losing filters (portal %s)', async (portal) => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('SCHOOL_PORTAL_PRODUCTION', '0');
    vi.stubEnv('TEACHER_SCHOOL_PORTAL_PREVIEW', portal ? '1' : '0');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const selectedColumns: string[] = [];
    const filters: Record<string, unknown>[] = [];
    const from = vi.fn(() => {
      let columns = '';
      const builder = {
        select: vi.fn((value: string) => {
          columns = value;
          selectedColumns.push(value);
          filters.push({});
          return builder;
        }),
        eq: vi.fn((key: string, value: unknown) => {
          filters[filters.length - 1][key] = value;
          return builder;
        }),
        order: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        then: (resolve: (value: {data: unknown; error: unknown}) => unknown) =>
          Promise.resolve(columns.includes('corrected_by')
            ? {
              data: null,
              error: {
                code: 'PGRST204',
                message: "Could not find the 'corrected_by' column in the schema cache",
              },
            }
            : {
              data: [{
                id: '00000000-0000-4000-8000-000000000010',
                import_id: '00000000-0000-4000-8000-000000000001',
                organization_id: 'staging-org',
                title: 'Sentetik deneme',
                exam_date: '2026-11-18',
                student_label: 'Sentetik öğrenci',
                subject_scores: [{
                  subject_id: 'math',
                  subject_name: 'Matematik',
                  correct: 16,
                  incorrect: 4,
                }],
                created_at: '2026-11-18T10:00:00.000Z',
              }],
              error: null,
            }).then(resolve),
      };
      return builder;
    });
    getSupabaseServerClientMock.mockReturnValue({from});

    await expect(listExamResultReviewRows('admin-user-1')).resolves.toEqual([{
      id: '00000000-0000-4000-8000-000000000010',
      importId: '00000000-0000-4000-8000-000000000001',
      title: 'Sentetik deneme',
      examDate: '2026-11-18',
      studentLabel: 'Sentetik öğrenci',
      subjects: [{
        subjectId: 'math',
        subjectName: 'Matematik',
        correct: 16,
        incorrect: 4,
      }],
    }]);
    expect(from).toHaveBeenCalledWith('exam_result_import_rows');
    expect(selectedColumns).toHaveLength(2);
    const scope = {
      organization_id: 'staging-org',
      status: 'NEEDS_REVIEW',
      ...(portal ? {education_level: 'MIDDLE_SCHOOL'} : {}),
    };
    expect(filters).toEqual([scope, scope]);
    expect(selectedColumns[0]).toContain('corrected_by');
    expect(selectedColumns[1]).not.toContain('corrected_by');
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
        import_id: '00000000-0000-4000-8000-000000000001',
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

describe('exam result metadata authorization and organization isolation', () => {
  const importId = '00000000-0000-4000-8000-000000000001';

  it('lists only the authenticated institute administrator organization imports', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const queries: MockQuery[] = [];
    const {from} = mockSupabase([
      {
        table: 'exam_result_imports',
        id: importId,
        organization_id: 'staging-org',
        title: 'Staging denemesi',
        exam_date: '2026-11-18',
        created_at: '2026-11-18T12:00:00.000Z',
      },
      {
        table: 'exam_result_imports',
        id: '00000000-0000-4000-8000-000000000002',
        organization_id: 'other-org',
        title: 'Başka kurum denemesi',
        exam_date: '2026-11-19',
        created_at: '2026-11-19T12:00:00.000Z',
      },
      {
        table: 'student_exam_results',
        id: 'result-1',
        import_id: importId,
        organization_id: 'staging-org',
      },
      {
        table: 'student_exam_results',
        id: 'result-foreign',
        import_id: importId,
        organization_id: 'other-org',
      },
    ], queries);

    await expect(listExamResultImports('admin-user-1')).resolves.toEqual([{
      importId,
      title: 'Staging denemesi',
      examDate: '2026-11-18',
      uploadedAt: '2026-11-18T12:00:00.000Z',
      registeredStudentCount: 1,
    }]);
    expect(from).toHaveBeenCalledWith('exam_result_imports');
    expect(queries[0].filters).toContainEqual(['organization_id', 'staging-org', 'eq']);
    expect(queries[1].filters).toContainEqual(['organization_id', 'staging-org', 'eq']);
    expect(queries[1].filters).toContainEqual(['import_id', [importId], 'in']);
  });

  it('updates only import metadata using the authenticated admin organization and writes through the atomic RPC', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase([]);
    client.rpc.mockResolvedValue({
      data: {importId, title: 'Düzenlenmiş deneme', examDate: '2026-11-20'},
      error: null,
    });

    await expect(updateExamResultImportMetadata('admin-user-1', {
      importId,
      title: 'Düzenlenmiş deneme',
      examDate: '2026-11-20',
    })).resolves.toEqual({
      importId,
      title: 'Düzenlenmiş deneme',
      examDate: '2026-11-20',
    });
    expect(client.rpc).toHaveBeenCalledWith('update_exam_result_import_metadata', {
      p_import_id: importId,
      p_organization_id: 'staging-org',
      p_actor_id: 'admin-user-1',
      p_title: 'Düzenlenmiş deneme',
      p_exam_date: '2026-11-20',
    });
  });

  it.each(['teacher-user', 'student-user'])('rejects non-admin actor %s before database mutation', async (actorId) => {
    requireSupabaseAdminActorMock.mockRejectedValue(new Error('ADMIN role required.'));

    await expect(updateExamResultImportMetadata(actorId, {
      importId,
      title: 'Yetkisiz değişiklik',
      examDate: '2026-11-20',
    })).rejects.toThrow('ADMIN role required.');
    expect(getSupabaseServerClientMock).not.toHaveBeenCalled();
  });

  it('returns not-found for an import outside the actor organization', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase([]);
    client.rpc.mockResolvedValue({data: null, error: {code: 'P0002'}});

    await expect(updateExamResultImportMetadata('admin-user-1', {
      importId,
      title: 'Başka kurum kaydı',
      examDate: '2026-11-20',
    })).rejects.toMatchObject({statusCode: 404});
    expect(client.rpc).toHaveBeenCalledWith('update_exam_result_import_metadata', expect.objectContaining({
      p_organization_id: 'staging-org',
    }));
  });

  it('rejects invalid metadata without calling the database', async () => {
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-user-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase([]);

    await expect(updateExamResultImportMetadata('admin-user-1', {
      importId,
      title: '   ',
      examDate: '2026-02-30',
    })).rejects.toMatchObject({statusCode: 400});
    expect(client.rpc).not.toHaveBeenCalled();
  });
});

describe('exam result PDF preview (read-only)', () => {
  function previewPdfFixtures() {
    return [
      {table: 'students', id: 'student-1', organization_id: 'staging-org', user_id: 'user-1', student_number: '1001', is_active: true},
      {table: 'users', id: 'user-1', organization_id: 'staging-org', display_name: 'Öğrenci A', is_active: true},
      {table: 'subjects', id: 'turkish', organization_id: 'staging-org', name: 'Türkçe', code: 'TUR', is_active: true},
      {table: 'subjects', id: 'social', organization_id: 'staging-org', name: 'Sosyal Bilgiler', code: 'SOS', is_active: true},
      {table: 'subjects', id: 'religion', organization_id: 'staging-org', name: 'Din Kültürü ve Ahlak Bilgisi', code: 'DIN', is_active: true},
      {table: 'subjects', id: 'english', organization_id: 'staging-org', name: 'İngilizce', code: 'ING', is_active: true},
      {table: 'subjects', id: 'math', organization_id: 'staging-org', name: 'Matematik', code: 'MAT', is_active: true},
      {table: 'subjects', id: 'science', organization_id: 'staging-org', name: 'Fen Bilimleri', code: 'FEN', is_active: true},
    ];
  }

  const syntheticPdfRows = [
    {
      studentLabel: '1001 Öğrenci A',
      studentName: 'Öğrenci A',
      studentNumber: '1001',
      subjects: [
        {subjectId: 'turkish', subjectName: 'Türkçe', correct: 12, incorrect: 1},
        {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 8, incorrect: 2},
        {subjectId: 'religion', subjectName: 'Din Kültürü ve Ahlak Bilgisi', correct: 9, incorrect: 1},
        {subjectId: 'english', subjectName: 'İngilizce', correct: 8, incorrect: 2},
        {subjectId: 'math', subjectName: 'Matematik', correct: 7, incorrect: 3},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 6, incorrect: 4},
      ],
    },
    {
      studentLabel: '9999 Öğrenci B',
      studentName: 'Öğrenci B',
      studentNumber: '9999',
      subjects: [
        {subjectId: 'turkish', subjectName: 'Türkçe', correct: 11, incorrect: 2},
        {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 9, incorrect: 1},
        {subjectId: 'religion', subjectName: 'Din Kültürü ve Ahlak Bilgisi', correct: 8, incorrect: 2},
        {subjectId: 'english', subjectName: 'İngilizce', correct: 7, incorrect: 3},
        {subjectId: 'math', subjectName: 'Matematik', correct: 6, incorrect: 4},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 5, incorrect: 5},
      ],
    },
  ];

  const createSyntheticPdfPreview = async (title = 'Sentetik PDF', examDate = '2026-11-22', pdfSha256 = 'a'.repeat(64)) => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const client = mockSupabase(previewPdfFixtures(), []);
    parseExamResultsPdfPagesMock.mockReturnValue({
      rows: syntheticPdfRows.map((row) => ({
        ...row,
        subjects: row.subjects.map((subject) => ({...subject, questionCount: 20})),
      })),
      detectedExamName: 'Sentetik PDF',
      detectedExamDate: '2026-11-22',
    });
    detectPdfMetadataMock.mockReturnValue({});
    matchExamStudentMock.mockReturnValue(undefined);
    const preview = await previewExamResultPdf('admin-1', {
      title,
      examDate,
      pages: [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}],
      pdfSha256,
    });
    return {preview, ...client};
  };

  const pdfImportId = 'e0d9b6b9-59b2-4efb-8b12-9e35329aee11';
  const fixtureDigest = createHash('sha256').update('%PDF-staging-fixture').digest('hex');

  it.each([
    ['Düzeltilen ad', '2026-11-22'],
    ['Sentetik PDF', '2026-11-23'],
    ['İki değişiklik', '2026-11-24'],
    ['Sentetik PDF', '2026-11-22'],
  ])('075 saves the previewed PDF title and date: %s, %s', async (title, examDate) => {
    const {preview, rpc} = await createSyntheticPdfPreview(title, examDate, fixtureDigest);
    extractExamPdfPagesMock.mockResolvedValue([]);
    rpc.mockResolvedValue({data: {importId: pdfImportId, matchedCount: 0, pendingCount: 1}, error: null});
    await processExamResultPdf('admin-1', {importId: pdfImportId, title, examDate, previewToken: preview.previewToken});
    expect(rpc).toHaveBeenCalledExactlyOnceWith('create_exam_result_import_once', expect.objectContaining({
      p_title: title,
      p_exam_date: examDate,
      p_rows: expect.arrayContaining([expect.objectContaining({import_source: {kind: 'PDF', sha256: fixtureDigest}})]),
    }));
  });

  it.each([
    ['Önizlenmeyen ad', '2026-11-22', fixtureDigest],
    ['Sentetik PDF', '2026-11-23', fixtureDigest],
    ['Sentetik PDF', '2026-11-22', 'b'.repeat(64)],
  ])('075 rejects stale PDF metadata or a replaced file before saving (%s, %s)', async (title, examDate, digest) => {
    const {preview, rpc} = await createSyntheticPdfPreview('Sentetik PDF', '2026-11-22', digest);
    extractExamPdfPagesMock.mockResolvedValue([]);
    await expect(processExamResultPdf('admin-1', {
      importId: pdfImportId, title, examDate, previewToken: preview.previewToken,
    })).rejects.toMatchObject({statusCode: 409});
    expect(rpc).not.toHaveBeenCalled();
  });

  it('önizleme üretir, eşleşme/uyarı döndürür ve Storage/DB yazımı yapmaz', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {from, rpc, storage, createSignedUploadUrl, download, remove} = mockSupabase(previewPdfFixtures(), []);
    parseExamResultsPdfPagesMock.mockReturnValue({
      rows: syntheticPdfRows,
      detectedExamName: '26-27 OKULİSTİK HBS HBS 7-8',
      detectedExamDate: '2026-09-16',
    });
    detectPdfMetadataMock.mockReturnValue({detectedExamName: '26-27 OKULİSTİK HBS HBS 7-8', detectedExamDate: '2026-09-16'});
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string}) =>
      row.studentNumber === '1001' ? 'student-1' : undefined);

    const pages = [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}];
    const result = await previewExamResultPdf('admin-1', {pages});

    expect(result.detectedExamName).toBe('26-27 OKULİSTİK HBS HBS 7-8');
    expect(result.detectedExamDate).toBe('2026-09-16');
    expect(result.rows).toHaveLength(2);
    expect(result.matchedCount).toBe(1);
    expect(result.pendingCount).toBe(1);
    expect(result.rows[0]).toMatchObject({
      index: 1,
      studentNumber: '1001',
      studentName: 'Öğrenci A',
      matchedStudentId: 'student-1',
      matchedStudentName: 'Öğrenci A',
    });
    expect(result.rows[0].subjects).toHaveLength(6);
    expect(result.rows[0].subjects[0]).toMatchObject({subjectId: 'turkish', correct: 12, incorrect: 1});
    expect(result.rows[1].matchedStudentId).toBeUndefined();
    expect(result.rows[1].warning).toContain('eşleştirilemedi');

    expect(rpc).not.toHaveBeenCalled();
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    const calledTables = from.mock.calls.map(([table]: [string]) => table).sort();
    expect(calledTables).toEqual(['students', 'subjects', 'users']);
  });

  it('geçersiz veya aşırı büyük önizleme verisini reddeder ve yazma yapmaz', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {rpc, createSignedUploadUrl, download, remove} = mockSupabase(previewPdfFixtures(), []);

    await expect(previewExamResultPdf('admin-1', {pages: []})).rejects.toMatchObject({statusCode: 400});
    await expect(previewExamResultPdf('admin-1', {pages: Array.from({length: 21}, () => ({items: [{text: 'x', x: 1, y: 1, width: 1}]}))})).rejects.toMatchObject({statusCode: 400});
    await expect(previewExamResultPdf('admin-1', {pages: [{items: [{text: 'x', x: 'bad', y: 1, width: 1}]}]})).rejects.toMatchObject({statusCode: 400});
    await expect(previewExamResultPdf('admin-1', {pages: [{items: 'bad'}]})).rejects.toMatchObject({statusCode: 400});

    expect(parseExamResultsPdfPagesMock).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('D+Y soru sınırını aşan ayrıştırma verisini gerçek doğrulamayla reddeder ve yazma yapmaz', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    const {rpc, createSignedUploadUrl, download, remove} = mockSupabase(previewPdfFixtures(), []);
    const {parseExamResultsPdfPages: realParseExamResultsPdfPages} = await vi.importActual<typeof import('./examResultsPdf.js')>('./examResultsPdf.js');
    parseExamResultsPdfPagesMock.mockImplementation(realParseExamResultsPdfPages);
    detectPdfMetadataMock.mockReturnValue({});
    parseExamResultsPdfPagesMock.mockReturnValueOnce({
      rows: [
        {
          studentLabel: '1001 Öğrenci A',
          studentName: 'Öğrenci A',
          studentNumber: '1001',
          subjects: [
            {subjectId: 'turkish', subjectName: 'Türkçe', correct: 12, incorrect: 1},
            {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 10, incorrect: 2},
            {subjectId: 'religion', subjectName: 'Din Kültürü ve Ahlak Bilgisi', correct: 9, incorrect: 1},
            {subjectId: 'english', subjectName: 'İngilizce', correct: 8, incorrect: 2},
            {subjectId: 'math', subjectName: 'Matematik', correct: 7, incorrect: 3},
            {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 6, incorrect: 4},
          ],
        },
      ],
    });

    const pages = [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}];
    await expect(previewExamResultPdf('admin-1', {pages})).rejects.toMatchObject({statusCode: 400});

    expect(rpc).not.toHaveBeenCalled();
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('aynı dosyaya ait olmayan PDF düzeltilmiş tokenını reddeder', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    mockSupabase(previewPdfFixtures(), []);
    parseExamResultsPdfPagesMock.mockReturnValue({
      rows: syntheticPdfRows,
      detectedExamName: 'Sentetik PDF',
      detectedExamDate: '2026-11-22',
    });
    detectPdfMetadataMock.mockReturnValue({});
    matchExamStudentMock.mockImplementation((row: {studentNumber?: string}) =>
      row.studentNumber === '1001' ? 'student-1' : undefined);
    const hashA = 'a'.repeat(64);
    const hashB = 'b'.repeat(64);
    const preview = await previewExamResultPdf('admin-1', {
      pages: [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}],
      pdfSha256: hashA,
    });
    const rows = preview.rows.map((row) => ({
      ...row,
      subjects: row.subjects.map((subject) => ({...subject, questionCount: 20})),
    }));
    await expect(revalidateExamResultPdfPreview('admin-1', {
      importId: '00000000-0000-4000-8000-000000000123',
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: hashB,
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('PDF tokenını farklı upload importId ile yeniden imzalarken aynı replay anahtarını korur', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    mockSupabase(previewPdfFixtures(), []);
    parseExamResultsPdfPagesMock.mockReturnValue({
      rows: syntheticPdfRows,
      detectedExamName: 'Sentetik PDF',
      detectedExamDate: '2026-11-22',
    });
    detectPdfMetadataMock.mockReturnValue({});
    matchExamStudentMock.mockReturnValue(undefined);
    const preview = await previewExamResultPdf('admin-1', {
      pages: [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}],
      pdfSha256: 'a'.repeat(64),
    });
    const corrected = await revalidateExamResultPdfPreview('admin-1', {
      importId: '00000000-0000-4000-8000-000000000124',
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      pdfSha256: 'a'.repeat(64),
      originalRows: preview.rows,
      rows: preview.rows.map((row) => ({
        ...row,
        subjects: row.subjects.map((subject) => ({...subject, questionCount: 20})),
        correctionReason: 'Soru sayısı doğrulandı',
      })),
    });
    const decodeClaims = (token?: string) =>
      JSON.parse(Buffer.from(token!.split('.')[0], 'base64url').toString('utf8')) as {
        importId: string;
        replayKey: string;
      };

    expect(decodeClaims(corrected.previewToken).importId).toBe('00000000-0000-4000-8000-000000000124');
    expect(decodeClaims(corrected.previewToken).replayKey).toBe(decodeClaims(preview.previewToken).replayKey);
  });

  it('aynı öğrencinin aynı içe aktarmada iki PDF satırına atanmasını reddeder', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_TARGET_ENV', 'preview');
    vi.stubEnv('AUTH_SESSION_SECRET', 'synthetic-pdf-preview-secret-that-is-long-enough');
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'staging-org',
      role: 'ADMIN',
      isActive: true,
    });
    mockSupabase(previewPdfFixtures(), []);
    parseExamResultsPdfPagesMock.mockReturnValue({
      rows: syntheticPdfRows,
      detectedExamName: 'Sentetik PDF',
      detectedExamDate: '2026-11-22',
    });
    detectPdfMetadataMock.mockReturnValue({});
    matchExamStudentMock.mockImplementation(() => undefined);
    const preview = await previewExamResultPdf('admin-1', {
      pages: [{items: [{text: 'SYNTHETIC', x: 10, y: 20, width: 30}]}],
      pdfSha256: 'a'.repeat(64),
    });
    const rows = preview.rows.map((row) => ({
      ...row,
      matchedStudentId: 'student-1',
      matchedStudentName: 'Öğrenci A',
      manuallyCorrected: true,
      correctionReason: 'Öğrenci eşleştirmesi düzeltildi',
      correctedFields: ['matchedStudentId'],
      subjects: row.subjects.map((subject) => ({...subject, questionCount: 20})),
    }));
    await expect(revalidateExamResultPdfPreview('admin-1', {
      importId: '00000000-0000-4000-8000-000000000123',
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: 'a'.repeat(64),
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('rejects duplicate PDF source row identities during revalidation', async () => {
    const {preview} = await createSyntheticPdfPreview();
    const rows = [
      preview.rows[0],
      {...preview.rows[1], index: preview.rows[0].index},
    ];

    await expect(revalidateExamResultPdfPreview('admin-1', {
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: 'a'.repeat(64),
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('rejects tampered PDF originalRows before issuing a corrected preview token', async () => {
    const {preview, rpc, createSignedUploadUrl, download, remove} = await createSyntheticPdfPreview();
    const tamperedOriginalRows = preview.rows.map((row, index) => index === 0
      ? {...row, studentNumber: '8888'}
      : row);

    await expect(revalidateExamResultPdfPreview('admin-1', {
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: tamperedOriginalRows,
      rows: preview.rows,
      pdfSha256: 'a'.repeat(64),
    })).rejects.toMatchObject({
      statusCode: 409,
      message: 'Orijinal PDF satırları imzalı önizlemeyle eşleşmiyor.',
    });

    expect(rpc).not.toHaveBeenCalled();
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('rejects a PDF subject identity that was not in the signed original rows', async () => {
    const {preview} = await createSyntheticPdfPreview();
    const rows = preview.rows.map((row, rowIndex) => rowIndex === 0 ? {
      ...row,
      subjects: row.subjects.map((subject, subjectIndex) => subjectIndex === 0
        ? {...subject, subjectId: 'invented-subject', subjectName: 'Uydurma Ders'}
        : subject),
    } : row);

    await expect(revalidateExamResultPdfPreview('admin-1', {
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: 'a'.repeat(64),
    })).rejects.toMatchObject({statusCode: 409});
  });

  it('derives PDF correction fields on the server when client audit flags are cleared', async () => {
    const {preview} = await createSyntheticPdfPreview();
    const rows = preview.rows.map((row, index) => index === 0 ? {
      ...row,
      studentName: 'Düzeltilmiş sentetik PDF adı',
      manuallyCorrected: false,
      correctedFields: ['forged-client-field'],
      correctionReason: 'PDF satırıyla karşılaştırıldı',
    } : row);

    const revalidated = await revalidateExamResultPdfPreview('admin-1', {
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: 'a'.repeat(64),
    });

    expect(revalidated.rows[0]).toMatchObject({
      manuallyCorrected: true,
      correctedFields: ['studentName'],
      correctionReason: 'PDF satırıyla karşılaştırıldı',
    });
    expect(revalidated.rows[1]).not.toHaveProperty('manuallyCorrected');
  });

  it('rejects changed PDF rows without a correction reason', async () => {
    const {preview} = await createSyntheticPdfPreview();
    const rows = preview.rows.map((row, index) => index === 0
      ? {...row, studentName: 'Değiştirilmiş isim', manuallyCorrected: false}
      : row);

    await expect(revalidateExamResultPdfPreview('admin-1', {
      previewToken: preview.previewToken,
      title: 'Sentetik PDF',
      examDate: '2026-11-22',
      originalRows: preview.rows,
      rows,
      pdfSha256: 'a'.repeat(64),
    })).rejects.toMatchObject({statusCode: 400});
  });
});


describe('227 exam candidate context and unambiguous imports',()=>{
 const actor={id:'admin-user-1',organizationId:'staging-org',role:'ADMIN' as const,isActive:true as const};
 it('returns only active scoped candidates with verified class labels and masked numbers even after the first page',async()=>{
  requireSupabaseAdminActorMock.mockResolvedValue(actor);
  const profiles=Array.from({length:501},(_,index)=>({
   table:'students',id:'p'+index,organization_id:actor.organizationId,user_id:'u'+index,is_active:true,
   class_id:index===1?'c-b':index===2?'foreign-class':'c-a',
   student_number:index===0?'SENTETIK-1001':index===500?'SENTETIK-1002':'SENTETIK-'+(2000+index),
  }));
  const names=profiles.map((profile,index)=>({table:'users',id:profile.user_id,organization_id:actor.organizationId,is_active:true,
   display_name:[0,1,500].includes(index)?'Deneme Adaş':'Sentetik '+index}));
  const classes=[
   {table:'classes',id:'c-a',organization_id:actor.organizationId,education_level:'MIDDLE_SCHOOL',name:'8-A',grade_level:8,is_active:true},
   {table:'classes',id:'c-b',organization_id:actor.organizationId,education_level:'MIDDLE_SCHOOL',name:'8-B',grade_level:8,is_active:true},
   {table:'classes',id:'foreign-class',organization_id:'other-org',education_level:'MIDDLE_SCHOOL',name:'Yetkisiz Şube',grade_level:8,is_active:true},
  ];
  const queries:MockQuery[]=[];
  const client=mockSupabase([...profiles,...names,...classes,
   {...profiles[0],id:'other-level',education_level:'HIGH_SCHOOL'},
   {...profiles[0],id:'other-org',organization_id:'other-org'},
   {...profiles[0],id:'inactive',is_active:false}],queries);
  const options=await withAssessmentRequest({actor,level:'MIDDLE_SCHOOL'},()=>listExamResultCandidates(actor.id));
  const byId=new Map(options.map(x=>[x.id,x]));
  expect(options).toHaveLength(501);
  expect(byId.get('p0')).toMatchObject({label:'Deneme Adaş · 8. sınıf · 8-A · Okul no: ••01',ambiguous:false});
  expect(byId.get('p500')).toMatchObject({label:'Deneme Adaş · 8. sınıf · 8-A · Okul no: ••02',ambiguous:false});
  expect(byId.get('p1')).toMatchObject({label:'Deneme Adaş · 8. sınıf · 8-B',ambiguous:false});
  expect(byId.get('p2')?.label).toContain('Sınıf/şube doğrulanamadı');
  expect(JSON.stringify(options)).not.toContain('SENTETIK-');
  expect(JSON.stringify(options)).not.toContain('Yetkisiz Şube');
  expect(queries.filter(q=>q.table==='students').map(q=>q.start)).toEqual([0,500]);
  expect(queries.filter(q=>q.table==='classes').every(q=>q.filters.some(f=>f[0]==='organization_id'&&f[1]===actor.organizationId)
   &&q.filters.some(f=>f[0]==='education_level'&&f[1]==='MIDDLE_SCHOOL')&&q.filters.some(f=>f[0]==='is_active'&&f[1]===true))).toBe(true);
  expect(client.rpc).not.toHaveBeenCalled();
 });
 it('keeps a duplicate name and duplicate school number in review instead of saving a student result',async()=>{
  requireSupabaseAdminActorMock.mockResolvedValue(actor);
  const {matchExamStudent}=await vi.importActual<typeof import('./examResultsPdf.js')>('./examResultsPdf.js');
  matchExamStudentMock.mockImplementation(matchExamStudent);
  const client=mockSupabase([...excelFixtures(),
   {table:'students',id:'student-2',organization_id:actor.organizationId,user_id:'user-2',student_number:'1001',is_active:true},
   {table:'users',id:'user-2',organization_id:actor.organizationId,display_name:'Ayşe Yılmaz',is_active:true}]);
  vi.stubEnv('AUTH_SESSION_SECRET','synthetic-duplicate-preview-secret-for-testing-only');
  const input={title:'Adaş sentetik sınav',examDate:'2026-11-18',rows:[syntheticExcelRows()[0]]};
  const preview=await previewExamResultExcel(actor.id,input);
  expect(preview).toMatchObject({matchedCount:0,pendingCount:1});
  expect(preview.rows[0]).not.toHaveProperty('matchedStudentId');
  expect(client.rpc).not.toHaveBeenCalled();
  client.rpc.mockImplementation(async(_name:string,args:Record<string,unknown>)=>({data:{importId:args.p_import_id,matchedCount:0,pendingCount:1},error:null}));
  const result=await processExamResultExcel(actor.id,{...input,previewToken:preview.previewToken});
  expect(result).toMatchObject({matchedCount:0,pendingCount:1});
  const args=client.rpc.mock.calls[0]?.[1] as Record<string,unknown>;
  expect(args.p_rows).toEqual([expect.objectContaining({student_id:null,student_number:'1001'})]);
 });
});
