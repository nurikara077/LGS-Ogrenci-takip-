import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import type {
  ExamResultRankings,
  ExamResultExcelPreview,
  ExamResultExcelPreviewRow,
  ExamResultPdfPreview,
  ExamResultPdfPreviewRow,
  ExamSubjectKey,
  ParsedExamExcelRow,
  StudentExamResult,
  StudentExamResultSubject,
} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient, validateStagingSupabaseConfiguration} from './supabase.js';
import {ExamResultsRequestError} from './examResultsErrors.js';
import {getExamSubjectKey} from '../../src/utils/examResultSubjects.js';
import {calculateExamResultMetrics} from '../../src/utils/examResultMetrics.js';
import {
  DEFAULT_HBS_SUBJECT_QUESTION_COUNTS,
  detectPdfMetadata,
  extractExamPdfPages,
  matchExamStudent,
  parseExamResultsPdfPages,
  type ExamPdfPage,
  type ExamPdfSubject,
  type ExamPdfTextItem,
  type ExamStudentMatchCandidate,
  type ParsedExamPdfRow,
} from './examResultsPdf.js';

export {ExamResultsRequestError} from './examResultsErrors.js';

const STORAGE_BUCKET = 'exam-result-pdfs';
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_EXCEL_ROWS = 1000;
const EXCEL_PREVIEW_TTL_MS = 15 * 60 * 1000;
const EXAM_SUBJECT_KEYS: ExamSubjectKey[] = ['turkish', 'social', 'religion', 'english', 'math', 'science'];
const RESULT_COLUMNS = 'id,organization_id,student_id,import_id,title,exam_date,subject_scores,created_at';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;

export type ExamResultImportSummary = {
  importId: string;
  matchedCount: number;
  pendingCount: number;
};

export type ExamResultReviewRow = {
  id: string;
  importId: string;
  title: string;
  examDate: string;
  studentLabel: string;
  subjects: StudentExamResultSubject[];
};

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isEnabledFlag(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

export function isExamResultsFeatureEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' && !process.env.VERCEL) return true;

  const isStagingPreview =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV'
    && process.env.VERCEL_ENV === 'preview'
    && process.env.VERCEL_TARGET_ENV === 'preview';
  if (isStagingPreview) {
    try {
      validateStagingSupabaseConfiguration();
    } catch {
      return false;
    }
    return true;
  }

  const productionEnabled = isEnabledFlag(process.env.EXAM_RESULTS_PRODUCTION_ENABLED);
  const isProductionRuntime =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k'
    && process.env.VERCEL_ENV === 'production'
    && process.env.VERCEL_TARGET_ENV === 'production';
  if (productionEnabled && isProductionRuntime) {
    const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF?.trim();
    const supabaseUrl = process.env.SUPABASE_URL?.trim().toLowerCase();
    if (
      expectedRef === 'fzzjcwphfrzzrxdqkyvr'
      || (expectedRef === 'hvejtiqncpupcmuudfgj' && supabaseUrl?.includes('fzzjcwphfrzzrxdqkyvr'))
      || supabaseUrl?.includes('fzzjcwphfrzzrxdqkyvr')
    ) {
      return false;
    }
    return true;
  }

  return false;
}

function requireStagingPreview(): void {
  if (isExamResultsFeatureEnabled()) return;

  if (process.env.NODE_ENV === 'test' && !process.env.VERCEL) return;

  const isStagingPreview =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV'
    && process.env.VERCEL_ENV === 'preview'
    && process.env.VERCEL_TARGET_ENV === 'preview';
  if (isStagingPreview) {
    let stagingError = 'Veritabanı yapılandırması doğrulanamadı.';
    try {
      validateStagingSupabaseConfiguration();
    } catch (error) {
      if (error instanceof Error && error.message) stagingError = error.message;
    }
    throw new ExamResultsRequestError(stagingError, 503);
  }

  const isProductionRuntime =
    process.env.VERCEL === '1'
    && process.env.VERCEL_PROJECT_ID === 'prj_lsUGCEE3ehPPMhGtv5b24Q19Yc9k'
    && (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_TARGET_ENV === 'production');
  const productionEnabled = process.env.EXAM_RESULTS_PRODUCTION_ENABLED === 'true' || process.env.EXAM_RESULTS_PRODUCTION_ENABLED === '1';
  const supabaseUrl = process.env.SUPABASE_URL?.trim().toLowerCase() || '';
  const supabaseRef = process.env.SUPABASE_PROJECT_REF?.trim().toLowerCase() || process.env.EXPECTED_SUPABASE_PROJECT_REF?.trim().toLowerCase() || '';
  if (isProductionRuntime && productionEnabled && (supabaseUrl.includes('fzzjcwphfrzzrxdqkyvr') || supabaseRef === 'fzzjcwphfrzzrxdqkyvr')) {
    throw new ExamResultsRequestError('Veritabanı yapılandırması doğrulanamadı.', 503);
  }

  throw new ExamResultsRequestError('Deneme sonuçları şu anda kullanılamıyor.', 503);
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
    throw new ExamResultsRequestError(`${label} geçerli olmalıdır.`, 400);
  }
  return value.trim();
}

function parseExamDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ExamResultsRequestError('Deneme tarihi geçerli olmalıdır.', 400);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ExamResultsRequestError('Deneme tarihi geçerli olmalıdır.', 400);
  }
  return value;
}

function parseExcelRows(value: unknown): ParsedExamExcelRow[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_EXCEL_ROWS) {
    throw new ExamResultsRequestError('Excel’de 1 ile 1000 arasında öğrenci satırı bulunmalıdır.', 400);
  }
  const seenNumbers = new Set<string>();
  return value.map((entry, index) => {
    if (!isRecord(entry) || !isRecord(entry.subjects)) {
      throw new ExamResultsRequestError(`${index + 1}. Excel satırı geçerli değil.`, 400);
    }
    const rowNumber = entry.rowNumber;
    if (!Number.isSafeInteger(rowNumber) || (rowNumber as number) < 1 || (rowNumber as number) > 5000) {
      throw new ExamResultsRequestError(`${index + 1}. Excel satırının konumu geçersiz.`, 400);
    }
    const studentNumber = requiredText(entry.studentNumber, 'Öğrenci numarası', 50);
    const studentName = requiredText(entry.studentName, 'Öğrenci adı-soyadı', 200);
    const className = requiredText(entry.className, 'Sınıf', 100);
    const normalizedNumber = studentNumber.toLocaleUpperCase('tr-TR');
    if (seenNumbers.has(normalizedNumber)) {
      throw new ExamResultsRequestError(`${studentNumber} öğrenci numarası Excel’de birden fazla kez bulunuyor.`, 400);
    }
    seenNumbers.add(normalizedNumber);

    const keys = Object.keys(entry.subjects);
    if (keys.length !== EXAM_SUBJECT_KEYS.length
      || keys.some((key) => !EXAM_SUBJECT_KEYS.includes(key as ExamSubjectKey))) {
      throw new ExamResultsRequestError('Excel’de altı dersin doğru/yanlış sayıları bulunmalıdır.', 400);
    }
    const subjects = {} as ParsedExamExcelRow['subjects'];
    for (const key of EXAM_SUBJECT_KEYS) {
      const scores = entry.subjects[key];
      if (!isRecord(scores)
        || !Number.isSafeInteger(scores.correct)
        || !Number.isSafeInteger(scores.incorrect)
        || (scores.correct as number) < 0
        || (scores.incorrect as number) < 0
        || (scores.correct as number) > 1000
        || (scores.incorrect as number) > 1000) {
        throw new ExamResultsRequestError(`${studentNumber} için ${key} doğru/yanlış sayıları geçersiz.`, 400);
      }
      subjects[key] = {correct: scores.correct as number, incorrect: scores.incorrect as number};
    }
    return {rowNumber: rowNumber as number, studentNumber, studentName, className, subjects};
  });
}

function canonicalExcelContentHash(
  title: string,
  examDate: string,
  rows: ParsedExamExcelRow[],
): string {
  const canonicalRows = rows.map((row) => ({
    rowNumber: row.rowNumber,
    studentNumber: row.studentNumber.toLocaleUpperCase('tr-TR'),
    studentName: row.studentName.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim(),
    className: row.className.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim(),
    subjects: EXAM_SUBJECT_KEYS.map((key) => [key, row.subjects[key].correct, row.subjects[key].incorrect]),
  })).sort((left, right) => left.studentNumber.localeCompare(right.studentNumber, 'tr'));
  return createHash('sha256')
    .update(JSON.stringify({title: title.toLocaleLowerCase('tr-TR').trim(), examDate, rows: canonicalRows}))
    .digest('hex');
}

function canonicalExamResultHash(
  title: string,
  examDate: string,
  rows: Array<Pick<ParsedExamPdfRow, 'studentName' | 'studentNumber' | 'subjects'>>,
): string {
  const normalize = (value: string) => value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  const canonicalRows = rows.map((row) => ({
    studentNumber: row.studentNumber?.trim().toLocaleUpperCase('tr-TR') ?? null,
    studentName: normalize(row.studentName),
    subjects: row.subjects.map((subject) => ({
      subjectId: subject.subjectId,
      correct: subject.correct,
      incorrect: subject.incorrect,
    })).sort((left, right) => left.subjectId.localeCompare(right.subjectId)),
  })).sort((left, right) =>
    (left.studentNumber ?? '').localeCompare(right.studentNumber ?? '', 'tr')
    || left.studentName.localeCompare(right.studentName, 'tr'));
  return createHash('sha256')
    .update(JSON.stringify({title: normalize(title), examDate, rows: canonicalRows}))
    .digest('hex');
}

function excelMappingHash(
  previewRows: ExamResultExcelPreviewRow[],
  subjects: Map<ExamSubjectKey, ExamPdfSubject>,
): string {
  const matches = previewRows.map((row) => ({
    studentNumber: row.studentNumber.toLocaleUpperCase('tr-TR'),
    studentId: row.matchedStudentId ?? null,
  })).sort((left, right) => left.studentNumber.localeCompare(right.studentNumber, 'tr'));
  const subjectIds = EXAM_SUBJECT_KEYS.map((key) => [key, subjects.get(key)?.id ?? null]);
  return createHash('sha256').update(JSON.stringify({matches, subjectIds})).digest('hex');
}

type ExcelPreviewClaims = {
  importId: string;
  organizationId: string;
  actorId: string;
  title: string;
  examDate: string;
  contentHash: string;
  mappingHash: string;
  expiresAt: number;
};

function excelPreviewSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET?.trim();
  if (!secret) {
    throw new ExamResultsRequestError('Excel önizleme güvenlik anahtarı yapılandırılmadı.', 503);
  }
  return secret;
}

function createExcelPreviewToken(claims: ExcelPreviewClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', excelPreviewSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyExcelPreviewToken(
  value: unknown,
  actor: SupabaseActor,
  title: string,
  examDate: string,
  rows: ParsedExamExcelRow[],
): {importId: string; mappingHash: string} {
  const token = requiredText(value, 'Excel önizlemesi', 4096);
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    throw new ExamResultsRequestError('Excel önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  const expectedSignature = createHmac('sha256', excelPreviewSecret()).update(parts[0]).digest();
  const receivedSignature = Buffer.from(parts[1], 'base64url');
  if (receivedSignature.length !== expectedSignature.length
    || !timingSafeEqual(receivedSignature, expectedSignature)) {
    throw new ExamResultsRequestError('Excel önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    throw new ExamResultsRequestError('Excel önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  if (!isRecord(claims)
    || typeof claims.importId !== 'string'
    || !UUID_PATTERN.test(claims.importId)
    || claims.organizationId !== actor.organizationId
    || claims.actorId !== actor.id
    || claims.title !== title
    || claims.examDate !== examDate
    || typeof claims.contentHash !== 'string'
    || typeof claims.mappingHash !== 'string'
    || !Number.isSafeInteger(claims.expiresAt)) {
    throw new ExamResultsRequestError('Excel önizlemesi bu kullanıcı veya deneme için geçerli değil.', 409);
  }
  if ((claims.expiresAt as number) <= Date.now()) {
    throw new ExamResultsRequestError('Excel önizlemesinin süresi doldu; dosyayı yeniden önizleyin.', 409);
  }
  if (claims.contentHash !== canonicalExcelContentHash(title, examDate, rows)) {
    throw new ExamResultsRequestError('Excel içeriği önizlemeden sonra değişti; dosyayı yeniden önizleyin.', 409);
  }
  return {importId: claims.importId, mappingHash: claims.mappingHash};
}

function mapExamResult(value: unknown, organizationId: string, studentId: string): StudentExamResult {
  if (!isRecord(value)
    || value.organization_id !== organizationId
    || value.student_id !== studentId
    || typeof value.id !== 'string'
    || typeof value.import_id !== 'string'
    || typeof value.title !== 'string'
    || typeof value.exam_date !== 'string'
    || typeof value.created_at !== 'string'
    || !Array.isArray(value.subject_scores)) {
    throw new Error('Supabase returned an invalid exam result.');
  }
  const subjects = value.subject_scores.map((subject): StudentExamResultSubject => {
    if (!isRecord(subject)
      || typeof subject.subject_id !== 'string'
      || typeof subject.subject_name !== 'string'
      || !Number.isSafeInteger(subject.correct)
      || !Number.isSafeInteger(subject.incorrect)
      || (subject.correct as number) < 0
      || (subject.incorrect as number) < 0) {
      throw new Error('Supabase returned an invalid exam result subject score.');
    }
    return {
      subjectId: subject.subject_id,
      subjectName: subject.subject_name,
      correct: subject.correct as number,
      incorrect: subject.incorrect as number,
    };
  });
  return {
    id: value.id,
    importId: value.import_id,
    title: value.title,
    examDate: value.exam_date,
    subjects,
    createdAt: value.created_at,
  };
}

async function activeStudentForOrganization(
  organizationId: string,
  studentId: string,
): Promise<string | undefined> {
  const {data, error} = await getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,is_active,class_id')
    .eq('id', studentId)
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Exam result student lookup failed.');
  if (!isRecord(data) || data.id !== studentId
    || data.organization_id !== organizationId || data.is_active !== true) {
    throw new ExamResultsRequestError('Öğrenci kurumda bulunamadı.', 404);
  }
  return typeof data.class_id === 'string' ? data.class_id : undefined;
}

async function activeStudentForActor(actor: SupabaseActor): Promise<string | undefined> {
  const {data, error} = await getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,is_active')
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Exam result student profile lookup failed.');
  if (!isRecord(data) || typeof data.id !== 'string'
    || data.organization_id !== actor.organizationId
    || data.user_id !== actor.id || data.is_active !== true) return undefined;
  return data.id;
}

async function verifyTeacherStudentAccess(
  actor: SupabaseActor,
  studentId: string,
  classId?: string,
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const {data: teacher, error: teacherError} = await supabase
    .from('teachers')
    .select('id,organization_id,is_active,branch_subject_id')
    .eq('user_id', actor.id)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (teacherError) throw new Error('Exam result teacher profile lookup failed.');
  if (!isRecord(teacher) || typeof teacher.id !== 'string'
    || teacher.organization_id !== actor.organizationId || teacher.is_active !== true) {
    throw new ExamResultsRequestError('Etkin öğretmen profili bulunamadı.', 403);
  }
  const {data: relation, error: relationError} = await supabase
    .from('teacher_student_relations')
    .select('id,organization_id,teacher_id,student_id,is_active')
    .eq('organization_id', actor.organizationId)
    .eq('teacher_id', teacher.id)
    .eq('student_id', studentId)
    .eq('is_active', true)
    .maybeSingle();
  if (relationError) throw new Error('Exam result teacher-student authorization lookup failed.');
  if (isRecord(relation) && relation.organization_id === actor.organizationId
    && relation.teacher_id === teacher.id && relation.student_id === studentId
    && relation.is_active === true) return;

  if (classId && typeof teacher.branch_subject_id === 'string') {
    const {data: classRelation, error: classRelationError} = await supabase
      .from('teacher_class_relations')
      .select('id,organization_id,teacher_id,class_id,subject_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('teacher_id', teacher.id)
      .eq('class_id', classId)
      .eq('subject_id', teacher.branch_subject_id)
      .eq('is_active', true)
      .maybeSingle();
    if (classRelationError) throw new Error('Exam result class assignment lookup failed.');
    if (isRecord(classRelation) && classRelation.organization_id === actor.organizationId
      && classRelation.teacher_id === teacher.id && classRelation.class_id === classId
      && classRelation.subject_id === teacher.branch_subject_id && classRelation.is_active === true) {
      const {data: activeClass, error: classError} = await supabase
        .from('classes')
        .select('id,organization_id,is_active')
        .eq('id', classId)
        .eq('organization_id', actor.organizationId)
        .eq('is_active', true)
        .maybeSingle();
      if (classError) throw new Error('Exam result class lookup failed.');
      if (isRecord(activeClass) && activeClass.id === classId
        && activeClass.organization_id === actor.organizationId && activeClass.is_active === true) return;
    }
  }
  throw new ExamResultsRequestError('Bu öğrencinin sonuçlarına erişim yetkiniz yok.', 403);
}

async function activeOrganizationStudents(
  organizationId: string,
): Promise<ExamStudentMatchCandidate[]> {
  const supabase = getSupabaseServerClient();
  const {data: profiles, error: profileError} = await supabase
    .from('students')
    .select('id,organization_id,user_id,student_number,is_active')
    .eq('organization_id', organizationId)
    .eq('is_active', true);
  if (profileError || !Array.isArray(profiles)) throw new Error('Exam result student directory lookup failed.');
  const validProfiles = profiles.flatMap((profile): Array<{
    id: string;
    userId: string;
    studentNumber?: string;
  }> => {
    if (!isRecord(profile)
      || profile.organization_id !== organizationId
      || profile.is_active !== true
      || typeof profile.id !== 'string'
      || typeof profile.user_id !== 'string'
      || (profile.student_number != null && typeof profile.student_number !== 'string')) return [];
    return [{
      id: profile.id,
      userId: profile.user_id,
      ...(typeof profile.student_number === 'string' && profile.student_number.trim()
        ? {studentNumber: profile.student_number.trim()}
        : {}),
    }];
  });
  const userIds = [...new Set(validProfiles.map((profile) => profile.userId))];
  if (!userIds.length) return [];
  const {data: users, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,display_name,is_active')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .in('id', userIds);
  if (userError || !Array.isArray(users)) throw new Error('Exam result student names lookup failed.');
  const names = new Map<string, string>();
  for (const user of users) {
    if (isRecord(user) && typeof user.id === 'string'
      && user.organization_id === organizationId
      && user.is_active === true
      && typeof user.display_name === 'string') {
      names.set(user.id, user.display_name);
    }
  }
  return validProfiles.flatMap((profile) => {
    const fullName = names.get(profile.userId);
    if (!fullName) return [];
    return [{id: profile.id, fullName, ...(profile.studentNumber ? {studentNumber: profile.studentNumber} : {})}];
  });
}

async function activeOrganizationSubjects(organizationId: string): Promise<ExamPdfSubject[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('subjects')
    .select('id,organization_id,name,code,is_active')
    .eq('organization_id', organizationId)
    .eq('is_active', true);
  if (error || !Array.isArray(data)) throw new Error('Exam result subject lookup failed.');
  return data.flatMap((value) => {
    if (!isRecord(value) || value.organization_id !== organizationId
      || value.is_active !== true
      || typeof value.id !== 'string'
      || typeof value.name !== 'string'
      || typeof value.code !== 'string') return [];
    return [{id: value.id, name: value.name, code: value.code}];
  });
}

function mapExcelSubjectKeys(subjects: ExamPdfSubject[]): Map<ExamSubjectKey, ExamPdfSubject> {
  const mapped = new Map<ExamSubjectKey, ExamPdfSubject>();
  for (const subject of subjects) {
    const key = getExamSubjectKey(subject.code, subject.name);
    if (!key) continue;
    if (mapped.has(key)) {
      throw new ExamResultsRequestError('Kurumdaki altı dersin eşleştirmesi belirsiz.', 400);
    }
    mapped.set(key, subject);
  }
  if (EXAM_SUBJECT_KEYS.some((key) => !mapped.has(key))) {
    throw new ExamResultsRequestError('Kurumda Excel aktarımı için gereken altı etkin ders bulunamadı.', 400);
  }
  return mapped;
}

function prepareExcelRows(
  rows: ParsedExamExcelRow[],
  students: ExamStudentMatchCandidate[],
  subjects: Map<ExamSubjectKey, ExamPdfSubject>,
): {
  previewRows: ExamResultExcelPreviewRow[];
  databaseRows: Array<Record<string, unknown>>;
  canonicalRows: ParsedExamPdfRow[];
} {
  const studentsById = new Map(students.map((student) => [student.id, student]));
  const previewRows: ExamResultExcelPreviewRow[] = [];
  const databaseRows: Array<Record<string, unknown>> = [];
  const canonicalRows: ParsedExamPdfRow[] = [];
  for (const row of rows) {
    const studentId = matchExamStudent(row, students);
    if (studentId && !studentsById.has(studentId)) {
      throw new Error('Exam result student match returned an unknown student.');
    }
    const matchedStudent = studentId ? studentsById.get(studentId) : undefined;
    const studentLabel = `${row.studentNumber} ${row.studentName} · ${row.className}`;
    previewRows.push({
      ...row,
      ...(matchedStudent ? {matchedStudentId: matchedStudent.id, matchedStudentName: matchedStudent.fullName} : {}),
    });
    const resultSubjects = EXAM_SUBJECT_KEYS.map((key) => {
      const subject = subjects.get(key);
      if (!subject) throw new Error('Excel subject mapping disappeared.');
      return {
        subjectId: subject.id,
        subjectName: subject.name,
        correct: row.subjects[key].correct,
        incorrect: row.subjects[key].incorrect,
      };
    });
    canonicalRows.push({
      studentLabel,
      studentName: row.studentName,
      studentNumber: row.studentNumber,
      subjects: resultSubjects,
    });
    databaseRows.push({
      student_label: studentLabel,
      student_number: row.studentNumber,
      student_id: studentId ?? null,
      subject_scores: resultSubjects.map((subject) => ({
        subject_id: subject.subjectId,
        subject_name: subject.subjectName,
        correct: subject.correct,
        incorrect: subject.incorrect,
      })),
    });
  }
  return {previewRows, databaseRows, canonicalRows};
}

async function saveExamResultImport(input: {
  importId: string;
  organizationId: string;
  title: string;
  examDate: string;
  pdfPath: string;
  contentSha256: string;
  createdBy: string;
  rows: Array<Record<string, unknown>>;
  duplicateError: string;
}): Promise<ExamResultImportSummary> {
  const {data, error} = await getSupabaseServerClient().rpc('create_exam_result_import', {
    p_import_id: input.importId,
    p_organization_id: input.organizationId,
    p_title: input.title,
    p_exam_date: input.examDate,
    p_pdf_path: input.pdfPath,
    p_pdf_sha256: input.contentSha256,
    p_created_by: input.createdBy,
    p_rows: input.rows,
  });
  if (error) {
    if (error.code === '23505') throw new ExamResultsRequestError(input.duplicateError, 409);
    console.error('EXAM_RESULT_IMPORT_CREATE_FAILED', {code: error.code});
    throw new ExamResultsRequestError('Deneme sonuçları kaydedilemedi.', 502);
  }
  if (!isRecord(data)
    || data.importId !== input.importId
    || !Number.isSafeInteger(data.matchedCount)
    || !Number.isSafeInteger(data.pendingCount)) {
    throw new Error('Supabase returned an invalid exam result import summary.');
  }
  return {
    importId: input.importId,
    matchedCount: data.matchedCount as number,
    pendingCount: data.pendingCount as number,
  };
}

export async function previewExamResultExcel(
  sessionUserId: string,
  input: {title: unknown; examDate: unknown; rows: unknown},
): Promise<ExamResultExcelPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const title = requiredText(input.title, 'Deneme adı', 120);
  const examDate = parseExamDate(input.examDate);
  const rows = parseExcelRows(input.rows);
  const [students, activeSubjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  const mappedSubjects = mapExcelSubjectKeys(activeSubjects);
  const {previewRows} = prepareExcelRows(rows, students, mappedSubjects);
  const claims: ExcelPreviewClaims = {
    importId: randomUUID(),
    organizationId: actor.organizationId,
    actorId: actor.id,
    title,
    examDate,
    contentHash: canonicalExcelContentHash(title, examDate, rows),
    mappingHash: excelMappingHash(previewRows, mappedSubjects),
    expiresAt: Date.now() + EXCEL_PREVIEW_TTL_MS,
  };
  return {
    previewToken: createExcelPreviewToken(claims),
    rows: previewRows,
    matchedCount: previewRows.filter((row) => row.matchedStudentId).length,
    pendingCount: previewRows.filter((row) => !row.matchedStudentId).length,
  };
}

export async function processExamResultExcel(
  sessionUserId: string,
  input: {previewToken: unknown; title: unknown; examDate: unknown; rows: unknown},
): Promise<ExamResultImportSummary> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const title = requiredText(input.title, 'Deneme adı', 120);
  const examDate = parseExamDate(input.examDate);
  const rows = parseExcelRows(input.rows);
  const verifiedPreview = verifyExcelPreviewToken(input.previewToken, actor, title, examDate, rows);
  const [students, activeSubjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  const mappedSubjects = mapExcelSubjectKeys(activeSubjects);
  const {databaseRows, previewRows, canonicalRows} = prepareExcelRows(rows, students, mappedSubjects);
  if (excelMappingHash(previewRows, mappedSubjects) !== verifiedPreview.mappingHash) {
    throw new ExamResultsRequestError('Öğrenci eşleşmeleri değişti; Excel dosyasını yeniden önizleyin.', 409);
  }
  // The existing import RPC requires an import-id-based PDF path; Excel bytes are not stored as a PDF.
  return saveExamResultImport({
    importId: verifiedPreview.importId,
    organizationId: actor.organizationId,
    title,
    examDate,
    pdfPath: `${verifiedPreview.importId}.pdf`,
    contentSha256: canonicalExamResultHash(title, examDate, canonicalRows),
    createdBy: actor.id,
    rows: databaseRows,
    duplicateError: 'Bu sınav sonuçları daha önce içe aktarılmış.',
  });
}

export async function listStudentExamResults(
  sessionUserId: string,
  requestedStudentId?: string,
): Promise<StudentExamResult[]> {
  requireStagingPreview();
  const actor = await requireSupabaseActor(sessionUserId);
  let studentId: string | undefined;

  if (actor.role === 'STUDENT') {
    studentId = await activeStudentForActor(actor);
  } else if (actor.role === 'TEACHER') {
    studentId = requiredText(requestedStudentId, 'Öğrenci', 100);
    const classId = await activeStudentForOrganization(actor.organizationId, studentId);
    await verifyTeacherStudentAccess(actor, studentId, classId);
  } else {
    if (!requestedStudentId) return [];
    studentId = requiredText(requestedStudentId, 'Öğrenci', 100);
    await activeStudentForOrganization(actor.organizationId, studentId);
  }

  if (!studentId) return [];
  const {data, error} = await getSupabaseServerClient()
    .from('student_exam_results')
    .select(RESULT_COLUMNS)
    .eq('organization_id', actor.organizationId)
    .eq('student_id', studentId)
    .order('exam_date', {ascending: false})
    .order('created_at', {ascending: false})
    .limit(100);
  if (error) throw new Error('Exam results read failed.');
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid exam result list.');
  return data.map((row) => mapExamResult(row, actor.organizationId, studentId));
}

export async function getStudentExamResultRankings(
  sessionUserId: string,
  requestedStudentId: unknown,
  requestedImportId: unknown,
): Promise<ExamResultRankings> {
  requireStagingPreview();
  const actor = await requireSupabaseActor(sessionUserId);
  let studentId: string | undefined;
  let classId: string | undefined;

  if (actor.role === 'STUDENT') {
    studentId = await activeStudentForActor(actor);
    if (studentId) classId = await activeStudentForOrganization(actor.organizationId, studentId);
  } else {
    studentId = requiredText(requestedStudentId, 'Öğrenci', 100);
    classId = await activeStudentForOrganization(actor.organizationId, studentId);
    if (actor.role === 'TEACHER') await verifyTeacherStudentAccess(actor, studentId, classId);
  }
  if (!studentId) throw new ExamResultsRequestError('Etkin öğrenci profili bulunamadı.', 404);

  const importId = requiredText(requestedImportId, 'Deneme', 36);
  if (!UUID_PATTERN.test(importId)) {
    throw new ExamResultsRequestError('Deneme seçimi geçersiz.', 400);
  }

  const supabase = getSupabaseServerClient();
  const {data: resultRows, error: resultError} = await supabase
    .from('student_exam_results')
    .select(RESULT_COLUMNS)
    .eq('organization_id', actor.organizationId)
    .eq('import_id', importId)
    .limit(1000);
  if (resultError) throw new Error('Exam result ranking cohort read failed.');
  if (!Array.isArray(resultRows)) throw new Error('Supabase returned an invalid exam result cohort.');

  const cohort = resultRows.map((row) => {
    if (!isRecord(row) || typeof row.student_id !== 'string') {
      throw new Error('Supabase returned an invalid exam result cohort member.');
    }
    return {
      studentId: row.student_id,
      result: mapExamResult(row, actor.organizationId, row.student_id),
    };
  });
  if (!cohort.some((member) => member.studentId === studentId)) {
    throw new ExamResultsRequestError('Bu sınav için öğrenci sonucu bulunamadı.', 404);
  }

  const studentIds = [...new Set(cohort.map((member) => member.studentId))];
  const {data: profiles, error: profileError} = await supabase
    .from('students')
    .select('id,class_id')
    .eq('organization_id', actor.organizationId)
    .in('id', studentIds);
  if (profileError) throw new Error('Exam result ranking student lookup failed.');
  if (!Array.isArray(profiles)) throw new Error('Supabase returned an invalid ranking student list.');

  const classIds = new Map<string, string>();
  for (const profile of profiles) {
    if (!isRecord(profile) || typeof profile.id !== 'string') {
      throw new Error('Supabase returned an invalid ranking student profile.');
    }
    if (typeof profile.class_id === 'string') classIds.set(profile.id, profile.class_id);
  }

  const rankedCohort = cohort.flatMap((member) => {
    const totalNet = calculateExamResultMetrics(member.result.subjects).totalNet;
    return totalNet === null ? [] : [{...member, totalNet}];
  });
  const target = rankedCohort.find((member) => member.studentId === studentId);
  const classCohort = classId
    ? rankedCohort.filter((member) => classIds.get(member.studentId) === classId)
    : [];
  const comparableClassCohort = classCohort.length > 1;
  const comparableInstitutionCohort = rankedCohort.length > 1;
  const classRank = target && classId && comparableClassCohort
    ? 1 + classCohort.filter((member) => member.totalNet > target.totalNet).length
    : null;
  const institutionRank = target && comparableInstitutionCohort
    ? 1 + rankedCohort.filter((member) => member.totalNet > target.totalNet).length
    : null;

  return {
    classRank,
    classParticipantCount: classCohort.length,
    institutionRank,
    institutionParticipantCount: rankedCohort.length,
    institutionPercentile: null,
  };
}

export async function createExamResultUpload(
  sessionUserId: string,
): Promise<{importId: string; uploadUrl: string}> {
  requireStagingPreview();
  await requireSupabaseAdminActor(sessionUserId);
  const importId = randomUUID();
  const pdfPath = `${importId}.pdf`;
  const {data, error} = await getSupabaseServerClient()
    .storage.from(STORAGE_BUCKET)
    .createSignedUploadUrl(pdfPath, {upsert: false});
  if (error || !data || typeof data.token !== 'string' || typeof data.signedUrl !== 'string') {
    throw new ExamResultsRequestError('PDF yükleme bağlantısı oluşturulamadı.', 502);
  }
  let uploadUrl: URL;
  try {
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    if (!supabaseUrl) throw new Error('Missing Supabase URL.');
    uploadUrl = new URL(data.signedUrl, `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/`);
    const expectedOrigin = new URL(supabaseUrl).origin;
    if (uploadUrl.origin !== expectedOrigin || !uploadUrl.pathname.includes('/storage/v1/object/upload/sign/')) {
      throw new Error('Unexpected signed upload URL.');
    }
  } catch {
    throw new ExamResultsRequestError('Staging PDF yükleme bağlantısı doğrulanamadı.', 502);
  }
  return {importId, uploadUrl: uploadUrl.toString()};
}

async function removeUploadedPdf(pdfPath: string): Promise<void> {
  const {error} = await getSupabaseServerClient().storage.from(STORAGE_BUCKET).remove([pdfPath]);
  if (error) {
    console.error('EXAM_RESULT_PDF_CLEANUP_FAILED', {code: error.name});
    throw new ExamResultsRequestError('Yüklenen PDF depolama alanından temizlenemedi.', 502);
  }
}

function optionalPreviewText(value: unknown, label: string, maxLength: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const text = requiredText(value, label, maxLength);
  return text || undefined;
}

function assertParsedPdfRowSubjectLimits(rows: ParsedExamPdfRow[]) {
  for (const row of rows) {
    for (const subject of row.subjects) {
      const limit = DEFAULT_HBS_SUBJECT_QUESTION_COUNTS[subject.subjectId];
      if (limit !== undefined && subject.correct + subject.incorrect > limit) {
        throw new ExamResultsRequestError(
          'PDF ayrıştırma sonucu ders soru sınırını aşıyor; dosya belirsiz olduğu için kaydedilemez veya önizlenemez.',
          400,
        );
      }
    }
  }
}

function parsePreviewPdfPages(value: unknown): ExamPdfPage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 20) {
    throw new ExamResultsRequestError('PDF önizleme verisi geçersiz veya izin verilen sayfa sınırını aşıyor.', 400);
  }
  let totalItems = 0;
  return value.map((pageValue, pageIndex) => {
    if (!isRecord(pageValue) || !Array.isArray(pageValue.items)) {
      throw new ExamResultsRequestError('PDF önizleme sayfa verisi geçersiz.', 400);
    }
    const items = pageValue.items.map((itemValue) => {
      if (!isRecord(itemValue) || typeof itemValue.text !== 'string') {
        throw new ExamResultsRequestError('PDF önizleme metin verisi geçersiz.', 400);
      }
      const text = itemValue.text.slice(0, 500);
      const x = Number(itemValue.x);
      const y = Number(itemValue.y);
      const width = Number(itemValue.width);
      const height = itemValue.height === undefined ? undefined : Number(itemValue.height);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width)
        || (height !== undefined && !Number.isFinite(height))) {
        throw new ExamResultsRequestError('PDF önizleme koordinat verisi geçersiz.', 400);
      }
      totalItems += 1;
      if (totalItems > 100000) {
        throw new ExamResultsRequestError('PDF önizleme verisi izin verilen boyut sınırını aşıyor.', 400);
      }
      const item: ExamPdfTextItem = {text, x, y, width};
      if (height !== undefined) item.height = height;
      return item;
    });
    return {items} satisfies ExamPdfPage;
  });
}

export async function previewExamResultPdf(
  sessionUserId: string,
  input: {title?: unknown; examDate?: unknown; pages: unknown},
): Promise<ExamResultPdfPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  optionalPreviewText(input.title, 'Deneme adı', 120);
  if (input.examDate !== undefined && input.examDate !== null && input.examDate !== '') {
    parseExamDate(input.examDate);
  }

  const pages = parsePreviewPdfPages(input.pages);
  const [students, subjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  const parsedDocument = parseExamResultsPdfPages(pages, subjects);
  const metadata = detectPdfMetadata(pages);
  assertParsedPdfRowSubjectLimits(parsedDocument.rows);
  if (parsedDocument.rows.length > 1000) {
    throw new ExamResultsRequestError('PDF’de izin verilen 1000 öğrenci sınırı aşılıyor.', 400);
  }

  const studentsById = new Map(students.map((student) => [student.id, student]));
  const rows: ExamResultPdfPreviewRow[] = parsedDocument.rows.map((row, index) => {
    const studentId = matchExamStudent(row, students);
    const matchedStudent = studentId ? studentsById.get(studentId) : undefined;
    if (studentId && !matchedStudent) {
      throw new Error('Exam result student match returned an unknown student.');
    }
    const warning = matchedStudent ? undefined : 'Öğrenci otomatik eşleştirilemedi; kaydetme sonrası yönetici onayı gerekir.';
    return {
      index: index + 1,
      studentLabel: row.studentLabel,
      studentName: row.studentName,
      ...(row.studentNumber ? {studentNumber: row.studentNumber} : {}),
      subjects: row.subjects.map((subject) => ({
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        correct: subject.correct,
        incorrect: subject.incorrect,
      })),
      ...(matchedStudent ? {matchedStudentId: matchedStudent.id, matchedStudentName: matchedStudent.fullName} : {}),
      ...(warning ? {warning} : {}),
    };
  });

  const matchedCount = rows.filter((row) => row.matchedStudentId).length;
  const pendingCount = rows.length - matchedCount;
  return {
    ...(parsedDocument.detectedExamName || metadata.detectedExamName ? {detectedExamName: parsedDocument.detectedExamName || metadata.detectedExamName} : {}),
    ...(parsedDocument.detectedExamDate || metadata.detectedExamDate ? {detectedExamDate: parsedDocument.detectedExamDate || metadata.detectedExamDate} : {}),
    rows,
    matchedCount,
    pendingCount,
  };
}

export async function processExamResultPdf(
  sessionUserId: string,
  input: {importId: unknown; title: unknown; examDate: unknown},
): Promise<ExamResultImportSummary> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const importId = requiredText(input.importId, 'Yükleme kimliği', 36);
  if (!UUID_PATTERN.test(importId)) {
    throw new ExamResultsRequestError('Yükleme kimliği geçerli değil.', 400);
  }
  const providedTitle = typeof input.title === 'string' ? input.title.trim() : '';
  const providedExamDate = typeof input.examDate === 'string' ? input.examDate.trim() : '';
  const pdfPath = `${importId}.pdf`;
  const storage = getSupabaseServerClient().storage.from(STORAGE_BUCKET);
  const {data: pdf, error: downloadError} = await storage.download(pdfPath);
  if (downloadError || !pdf) {
    throw new ExamResultsRequestError('Önce sınav PDF dosyasını yükleyin.', 400);
  }

  let stored = false;
  try {
    if (pdf.size === 0 || pdf.size > MAX_PDF_BYTES) {
      throw new ExamResultsRequestError('PDF boş veya 20 MB boyut sınırını aşıyor.', 400);
    }
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
      throw new ExamResultsRequestError('Yüklenen dosya geçerli bir PDF değil.', 400);
    }
    const [pages, students, subjects] = await Promise.all([
      extractExamPdfPages(bytes.slice()),
      activeOrganizationStudents(actor.organizationId),
      activeOrganizationSubjects(actor.organizationId),
    ]);
    const parsedDocument = parseExamResultsPdfPages(pages, subjects);
    assertParsedPdfRowSubjectLimits(parsedDocument.rows);
    const parsedRows: ParsedExamPdfRow[] = parsedDocument.rows;
    const resolvedTitle = requiredText(
      parsedDocument.detectedExamName || providedTitle || undefined,
      'Deneme adı',
      120,
    );
    const resolvedExamDate = parseExamDate(parsedDocument.detectedExamDate || providedExamDate || undefined);
    if (parsedRows.length > 1000) {
      throw new ExamResultsRequestError('PDF’de izin verilen 1000 öğrenci sınırı aşılıyor.', 400);
    }
    const resultSha256 = canonicalExamResultHash(resolvedTitle, resolvedExamDate, parsedRows);
    const studentsById = new Map<string, ExamStudentMatchCandidate>(
      students.map((student) => [student.id, student]),
    );
    const rows = parsedRows.map((row) => {
      const studentId = matchExamStudent(row, students);
      if (studentId && !studentsById.has(studentId)) {
        throw new Error('Exam result student match returned an unknown student.');
      }
      return {
        student_label: row.studentLabel,
        student_number: row.studentNumber ?? (studentId ? studentsById.get(studentId)?.studentNumber ?? null : null),
        student_id: studentId ?? null,
        subject_scores: row.subjects.map((subject) => ({
          subject_id: subject.subjectId,
          subject_name: subject.subjectName,
          correct: subject.correct,
          incorrect: subject.incorrect,
        })),
      };
    });
    const summary = await saveExamResultImport({
      importId,
      organizationId: actor.organizationId,
      title: resolvedTitle,
      examDate: resolvedExamDate,
      pdfPath,
      contentSha256: resultSha256,
      createdBy: actor.id,
      rows,
      duplicateError: 'Bu PDF veya deneme sonuçları daha önce yüklenmiş.',
    });
    stored = true;
    return summary;
  } catch (error) {
    if (!stored) await removeUploadedPdf(pdfPath);
    throw error;
  }
}

function mapReviewRow(value: unknown): ExamResultReviewRow {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.import_id !== 'string'
    || typeof value.title !== 'string'
    || typeof value.exam_date !== 'string'
    || typeof value.student_label !== 'string'
    || !Array.isArray(value.subject_scores)) {
    throw new Error('Supabase returned an invalid exam result review row.');
  }
  const result = mapExamResult({
    id: 'pending',
    organization_id: value.organization_id,
    student_id: 'pending',
    title: value.title,
    exam_date: value.exam_date,
    subject_scores: value.subject_scores,
    created_at: value.created_at,
  }, value.organization_id as string, 'pending');
  return {
    id: value.id,
    importId: value.import_id,
    title: result.title,
    examDate: result.examDate,
    studentLabel: value.student_label,
    subjects: result.subjects,
  };
}

export async function listExamResultReviewRows(sessionUserId: string): Promise<ExamResultReviewRow[]> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const {data, error} = await getSupabaseServerClient()
    .from('exam_result_import_rows')
    .select('id,import_id,organization_id,title,exam_date,student_label,subject_scores,created_at')
    .eq('organization_id', actor.organizationId)
    .eq('status', 'NEEDS_REVIEW')
    .order('created_at', {ascending: true})
    .limit(500);
  if (error) throw new Error('Exam result review queue lookup failed.');
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid exam result review queue.');
  return data.map(mapReviewRow);
}

export async function approveExamResultImportRow(
  sessionUserId: string,
  rowId: unknown,
  studentId: unknown,
): Promise<StudentExamResult> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const pendingRowId = requiredText(rowId, 'Sonuç satırı', 36);
  const selectedStudentId = requiredText(studentId, 'Öğrenci', 100);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pendingRowId)) {
    throw new ExamResultsRequestError('Sonuç satırı geçerli değil.', 400);
  }
  await activeStudentForOrganization(actor.organizationId, selectedStudentId);
  const {data: resultId, error} = await getSupabaseServerClient()
    .rpc('approve_exam_result_import_row', {
      p_row_id: pendingRowId,
      p_student_id: selectedStudentId,
      p_organization_id: actor.organizationId,
    });
  if (error) {
    if (error.code === '23505') {
      throw new ExamResultsRequestError('Bu öğrencinin aynı deneme sonucu zaten kayıtlı.', 409);
    }
    if (error.code === 'P0002') {
      throw new ExamResultsRequestError('Onay bekleyen sonuç bulunamadı.', 404);
    }
    console.error('EXAM_RESULT_REVIEW_APPROVAL_FAILED', {code: error.code});
    throw new ExamResultsRequestError('Eşleşmeyen sonuç kaydedilemedi.', 502);
  }
  if (typeof resultId !== 'string') throw new Error('Supabase returned an invalid approved exam result id.');
  const {data, error: resultError} = await getSupabaseServerClient()
    .from('student_exam_results')
    .select(RESULT_COLUMNS)
    .eq('organization_id', actor.organizationId)
    .eq('student_id', selectedStudentId)
    .eq('id', resultId)
    .single();
  if (resultError || !data) throw new Error('Approved exam result lookup failed.');
  return mapExamResult(data, actor.organizationId, selectedStudentId);
}
