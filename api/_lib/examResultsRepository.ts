import {lgsPortalScope} from './lgsTeacherScope.js';
import {lgsTeacherScope} from './lgsTeacherScope.js';
import {isTeacherPortalPreviewEnabled} from './teacherPortalPreview.js';
import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import type {
  ExamResultRankings,
  ExamResultExcelPreview,
  ExamResultExcelPreviewRow,
  ExamResultPdfPreview,
  ExamResultPdfPreviewRow,
  ExamSocialSubjectVariant,
  ExamSubjectKey,
  ParsedExamExcelRow,
  StudentExamResult,
  StudentExamResultSubject,
} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient, validateStagingSupabaseConfiguration} from './supabase.js';
import {ExamResultsRequestError} from './examResultsErrors.js';
import {isExamResultsFeatureEnabled} from './examResultsFeatureFlag.js';
import {assessmentRequest} from './assessmentRequest.js';
import {assessmentRpc} from './assessmentRpc.js';
import type {EducationLevel} from '../../src/utils/educationLevel.js';
import {getExamSocialSubjectVariant, getExamSubjectKey} from '../../src/utils/examResultSubjects.js';
import {calculateExamResultMetrics} from '../../src/utils/examResultMetrics.js';
import {buildExamStudentOptions} from '../../src/utils/examStudentOptions.js';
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
export {isExamResultsFeatureEnabled} from './examResultsFeatureFlag.js';

// The legacy LGS workflow is scoped only when the new school portal is enabled.
function middleSchoolOnly<T>(query:T):T {
 // Supabase's fluent PostgREST builder returns itself; avoid recursive generic constraints.
 return isTeacherPortalPreviewEnabled()?(query as unknown as {eq:(column:string,value:string)=>T}).eq('education_level','MIDDLE_SCHOOL'):query;
}
async function requireMiddleSchoolRecord(table:'exam_result_imports'|'exam_result_import_rows',organizationId:string,id:string){
 if(!isTeacherPortalPreviewEnabled())return;
 const {data,error}=await getSupabaseServerClient().from(table).select('id').eq('organization_id',organizationId).eq('education_level','MIDDLE_SCHOOL').eq('id',id).maybeSingle();
 if(error||!data||data.id!==id)throw new ExamResultsRequestError('Ortaokul sınav kaydı bulunamadı.',404);
}
const STORAGE_BUCKET = 'exam-result-pdfs';
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_EXCEL_ROWS = 1000;
const EXCEL_PREVIEW_TTL_MS = 15 * 60 * 1000;
const EXAM_SUBJECT_KEYS: ExamSubjectKey[] = ['turkish', 'social', 'religion', 'english', 'math', 'science'];
const RESULT_COLUMNS_BASE = 'id,organization_id,student_id,import_id,title,exam_date,subject_scores,created_at';
const RESULT_COLUMNS_EXTENDED = `${RESULT_COLUMNS_BASE},corrected_by,corrected_at,manual_correction`;
const REVIEW_ROW_COLUMNS_BASE = 'id,import_id,organization_id,title,exam_date,student_label,subject_scores,created_at';
const REVIEW_ROW_COLUMNS_EXTENDED = `${REVIEW_ROW_COLUMNS_BASE},corrected_by,corrected_at,manual_correction`;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function ensureManualCorrectionSchemaAvailable(): Promise<void> {
  const client = getSupabaseServerClient();
  const {error} = await middleSchoolOnly(client
    .from('exam_result_import_rows')
    .select('id,manual_correction,corrected_by,corrected_at'))
    .limit(1);
  if (isMissingColumnError(error)) {
    throw new ExamResultsRequestError(
      'Manuel düzeltme migration’ı henüz uygulanmadığı için düzeltmeli kayıt güvenli biçimde kapalıdır.',
      503,
    );
  }
  if (error) throw new Error('Exam result manual-correction schema check failed.');
  const {error: tokenTableError} = await client
    .from('exam_result_preview_token_uses')
    .select('token_sha256')
    .limit(1);
  if (isRecord(tokenTableError)
    && (tokenTableError.code === '42P01' || tokenTableError.code === 'PGRST205')) {
    throw new ExamResultsRequestError('Önizleme tekrar-kullanım koruması için migration gerekli; kayıt kapalıdır.', 503);
  }
  if (tokenTableError) throw new Error('Exam result preview-token schema check failed.');
}

function isMissingColumnError(error: unknown): boolean {
  if (!isRecord(error)) return false;
  return error.code === '42703'
    || error.code === 'PGRST204'
    || (typeof error.message === 'string' && /column .* does not exist/i.test(error.message));
}

async function selectWithColumnFallback<T>(
  run: (columns: string) => PromiseLike<{data: T; error: unknown}>,
  extendedColumns: string,
  baseColumns: string,
): Promise<T> {
  const extended = await run(extendedColumns);
  if (!extended.error) return extended.data;
  if (!isMissingColumnError(extended.error)) {
    throw extended.error;
  }
  const base = await run(baseColumns);
  if (base.error) throw base.error;
  return base.data;
}
const KNOWN_SUBJECT_QUESTION_COUNTS: Record<ExamSubjectKey, number> = {
  turkish: 20,
  social: 10,
  religion: 10,
  english: 10,
  math: 20,
  science: 20,
};

type Row = Record<string, unknown>;

export type ExamResultImportSummary = {
  importId: string;
  matchedCount: number;
  pendingCount: number;
};

export type ExamResultImportMetadata = {
  importId: string;
  title: string;
  examDate: string;
  uploadedAt?: string;
  registeredStudentCount?: number;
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

function optionalText(value: unknown, label: string, maxLength: number): string | undefined {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return undefined;
  return requiredText(value, label, maxLength);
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

function parseOptionalExamDate(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return parseExamDate(value);
}

function parseOptionalQuestionCount(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > 200) {
    throw new ExamResultsRequestError('Ders soru sayısı geçerli bir pozitif tam sayı olmalıdır.', 400);
  }
  return value as number;
}

function defaultQuestionCountForKey(key: ExamSubjectKey): number {
  return KNOWN_SUBJECT_QUESTION_COUNTS[key] ?? 20;
}

function validateSubjectScore(
  label: string,
  correct: number,
  incorrect: number,
  questionCount: number | undefined,
): void {
  if (!Number.isSafeInteger(correct) || !Number.isSafeInteger(incorrect) || correct < 0 || incorrect < 0 || correct > 1000 || incorrect > 1000) {
    throw new ExamResultsRequestError(`${label} için doğru/yanlış sayıları geçersiz.`, 400);
  }
  if (questionCount !== undefined) {
    if (!Number.isSafeInteger(questionCount) || questionCount < 1 || questionCount > 200) {
      throw new ExamResultsRequestError(`${label} için soru sayısı geçersiz.`, 400);
    }
    if (correct + incorrect > questionCount) {
      throw new ExamResultsRequestError(`${label} için doğru ve yanlış toplamı soru sayısını aşamaz.`, 400);
    }
  }
}

function normalizeScoreEntry(
  label: string,
  scores: unknown,
  fallbackQuestionCount?: number,
): {correct: number; incorrect: number; questionCount?: number} {
  if (!isRecord(scores)) {
    throw new ExamResultsRequestError(`${label} için doğru/yanlış sayıları geçersiz.`, 400);
  }
  const correct = scores.correct as number;
  const incorrect = scores.incorrect as number;
  const questionCount = parseOptionalQuestionCount(scores.questionCount) ?? fallbackQuestionCount;
  validateSubjectScore(label, correct, incorrect, questionCount);
  return {
    correct,
    incorrect,
    ...(questionCount ? {questionCount} : {}),
  };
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
    const className = optionalText(entry.className, 'Sınıf', 100);
    let socialSubjectVariant: ExamSocialSubjectVariant | undefined;
    if (entry.socialSubjectVariant !== undefined) {
      if (entry.socialSubjectVariant === 'socialStudies' || entry.socialSubjectVariant === 'revolutionHistory') {
        socialSubjectVariant = entry.socialSubjectVariant;
      } else {
        throw new ExamResultsRequestError('Excel’de Sosyal Bilgiler / İnkılap Tarihi ders başlığı geçersiz.', 400);
      }
    }
    const normalizedNumber = studentNumber.toLocaleUpperCase('tr-TR');
    if (seenNumbers.has(normalizedNumber)) {
      throw new ExamResultsRequestError(`${studentNumber} öğrenci numarası Excel’de birden fazla kez bulunuyor.`, 400);
    }
    seenNumbers.add(normalizedNumber);

    const keys = Object.keys(entry.subjects);
    if (!keys.length || keys.some((key) => !EXAM_SUBJECT_KEYS.includes(key as ExamSubjectKey))) {
      throw new ExamResultsRequestError('Excel satırında en az bir desteklenen dersin doğru/yanlış sonucu bulunmalıdır.', 400);
    }
    const subjects: ParsedExamExcelRow['subjects'] = {};
    for (const key of keys as ExamSubjectKey[]) {
      subjects[key] = normalizeScoreEntry(`${studentNumber} / ${key}`, entry.subjects[key]);
    }
    return {
      rowNumber: rowNumber as number,
      studentNumber,
      studentName,
      ...(className ? {className} : {}),
      ...(socialSubjectVariant ? {socialSubjectVariant} : {}),
      subjects,
    };
  });
}

function parseEditableExcelPreviewRows(value: unknown): ExamResultExcelPreviewRow[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_EXCEL_ROWS) {
    throw new ExamResultsRequestError('Önizlemede 1 ile 1000 arasında öğrenci satırı bulunmalıdır.', 400);
  }
  const seenNumbers = new Set<string>();
  return value.map((entry, index) => {
    if (!isRecord(entry) || !isRecord(entry.subjects)) {
      throw new ExamResultsRequestError(`${index + 1}. önizleme satırı geçerli değil.`, 400);
    }
    const base = parseExcelRows([entry])[0];
    const normalizedNumber = base.studentNumber.toLocaleUpperCase('tr-TR');
    if (seenNumbers.has(normalizedNumber)) {
      throw new ExamResultsRequestError(`${base.studentNumber} öğrenci numarası birden fazla kez bulunuyor.`, 400);
    }
    seenNumbers.add(normalizedNumber);
    const excluded = entry.excluded === true;
    const matchedStudentId = typeof entry.matchedStudentId === 'string' && entry.matchedStudentId.trim()
      ? entry.matchedStudentId.trim().slice(0, 100) : undefined;
    const matchedStudentName = typeof entry.matchedStudentName === 'string' && entry.matchedStudentName.trim()
      ? entry.matchedStudentName.trim().slice(0, 200) : undefined;
    const manuallyCorrected = entry.manuallyCorrected === true;
    const correctedFields = Array.isArray(entry.correctedFields)
      ? entry.correctedFields.filter((f): f is string => typeof f === 'string').slice(0, 50)
      : undefined;
    const correctionReason = typeof entry.correctionReason === 'string' && entry.correctionReason.trim()
      ? entry.correctionReason.trim().slice(0, 500)
      : undefined;
    const warning = typeof entry.warning === 'string' && entry.warning.trim() ? entry.warning.trim().slice(0, 300) : undefined;
    return {
      ...base,
      ...(excluded ? {excluded: true} : {}),
      ...(matchedStudentId ? {matchedStudentId} : {}),
      ...(matchedStudentName ? {matchedStudentName} : {}),
      ...(manuallyCorrected ? {manuallyCorrected: true} : {}),
      ...(correctedFields?.length ? {correctedFields} : {}),
      ...(correctionReason ? {correctionReason} : {}),
      ...(warning ? {warning} : {}),
    };
  });
}

function excelSourceRowId(row: ExamResultExcelPreviewRow | ParsedExamExcelRow): string {
  return `excel-row-${row.rowNumber}`;
}

function assertExactSourceRowIds(
  expectedSourceRowIds: string[] | undefined,
  originalSourceRowIds: string[],
  revisedSourceRowIds: string[],
  message: string,
): void {
  const expected = expectedSourceRowIds ?? [];
  const expectedSet = new Set(expected);
  const originalSet = new Set(originalSourceRowIds);
  const revisedSet = new Set(revisedSourceRowIds);
  if (expected.length === 0
    || expectedSet.size !== expected.length
    || originalSet.size !== originalSourceRowIds.length
    || revisedSet.size !== revisedSourceRowIds.length
    || expected.length !== originalSourceRowIds.length
    || expected.length !== revisedSourceRowIds.length
    || originalSourceRowIds.some((id) => !expectedSet.has(id))
    || revisedSourceRowIds.some((id) => !expectedSet.has(id))) {
    throw new ExamResultsRequestError(message, 409);
  }
}

function excelChangedFields(
  original: ExamResultExcelPreviewRow,
  revised: ExamResultExcelPreviewRow,
): string[] {
  const fields: string[] = [];
  if (original.studentNumber !== revised.studentNumber) fields.push('studentNumber');
  if (original.studentName !== revised.studentName) fields.push('studentName');
  if (original.className !== revised.className) fields.push('className');
  if ((original.matchedStudentId ?? null) !== (revised.matchedStudentId ?? null)) fields.push('matchedStudentId');
  if ((original.excluded === true) !== (revised.excluded === true)) fields.push('excluded');
  for (const key of EXAM_SUBJECT_KEYS) {
    const before = original.subjects[key];
    const after = revised.subjects[key];
    if (before?.correct !== after?.correct) fields.push(`${key}.correct`);
    if (before?.incorrect !== after?.incorrect) fields.push(`${key}.incorrect`);
    if (before?.questionCount !== after?.questionCount) fields.push(`${key}.questionCount`);
  }
  return fields.sort();
}

function canonicalExcelContentHash(
  title: string,
  examDate: string,
  rows: ParsedExamExcelRow[],
): string {
  const canonicalRows = rows.map((row) => ({
    rowNumber: row.rowNumber,
    studentNumber: row.studentNumber,
    studentName: row.studentName,
    className: row.className,
    socialSubjectVariant: row.socialSubjectVariant ?? null,
    subjects: EXAM_SUBJECT_KEYS.map((key) => [
      key,
      row.subjects[key]?.correct ?? null,
      row.subjects[key]?.incorrect ?? null,
      row.subjects[key]?.questionCount ?? null,
    ]),
  })).sort((left, right) => left.rowNumber - right.rowNumber);
  return createHash('sha256')
    .update(JSON.stringify({title, examDate, rows: canonicalRows}))
    .digest('hex');
}

function canonicalExcelCorrectedPreviewHash(
  title: string,
  examDate: string,
  rows: ExamResultExcelPreviewRow[],
): string {
  const canonicalRows = rows.map((row) => ({
    rowNumber: row.rowNumber,
    studentNumber: row.studentNumber,
    studentName: row.studentName,
    className: row.className,
    socialSubjectVariant: row.socialSubjectVariant ?? null,
    excluded: row.excluded === true,
    matchedStudentId: row.matchedStudentId ?? null,
    manuallyCorrected: row.manuallyCorrected === true,
    correctedFields: Array.isArray(row.correctedFields) ? [...row.correctedFields].sort() : [],
    correctionReason: row.correctionReason ?? '',
    subjects: EXAM_SUBJECT_KEYS.map((key) => [
      key,
      row.subjects[key]?.correct ?? null,
      row.subjects[key]?.incorrect ?? null,
      row.subjects[key]?.questionCount ?? null,
    ]),
  })).sort((left, right) => left.rowNumber - right.rowNumber);
  return createHash('sha256')
    .update(JSON.stringify({title, examDate, rows: canonicalRows, corrected: true}))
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
      questionCount: (subject as {questionCount?: number}).questionCount ?? null,
    })).sort((left, right) => left.subjectId.localeCompare(right.subjectId)),
  })).sort((left, right) =>
    (left.studentNumber ?? '').localeCompare(right.studentNumber ?? '', 'tr')
    || left.studentName.localeCompare(right.studentName, 'tr'));
  return createHash('sha256')
    .update(JSON.stringify({title: normalize(title), examDate, rows: canonicalRows}))
    .digest('hex');
}

type ExcelSubjectMappings = {
  byKey: Map<Exclude<ExamSubjectKey, 'social'>, ExamPdfSubject>;
  socialByVariant: Map<ExamSocialSubjectVariant, ExamPdfSubject>;
};

function subjectForExcelRow(
  key: ExamSubjectKey,
  row: Pick<ParsedExamExcelRow, 'studentNumber' | 'socialSubjectVariant'>,
  subjects: ExcelSubjectMappings,
): ExamPdfSubject {
  if (key !== 'social') {
    const subject = subjects.byKey.get(key);
    if (!subject) throw new Error('Excel subject mapping disappeared.');
    return subject;
  }
  if (subjects.socialByVariant.size === 1) {
    const subject = subjects.socialByVariant.values().next().value;
    if (!subject) throw new Error('Excel social subject mapping disappeared.');
    return subject;
  }
  if (!row.socialSubjectVariant) {
    throw new ExamResultsRequestError(
      `${row.studentNumber} için Excel başlığında Sosyal Bilgiler veya İnkılap Tarihi ayrımı bulunamadı.`,
      400,
    );
  }
  const subject = subjects.socialByVariant.get(row.socialSubjectVariant);
  if (!subject) {
    const label = row.socialSubjectVariant === 'socialStudies' ? 'Sosyal Bilgiler' : 'İnkılap Tarihi';
    throw new ExamResultsRequestError(`Kurumda etkin ${label} dersi bulunamadı.`, 400);
  }
  return subject;
}

function excelMappingHash(
  previewRows: ExamResultExcelPreviewRow[],
  subjects: ExcelSubjectMappings,
): string {
  const matches = previewRows.map((row) => ({
    studentNumber: row.studentNumber.toLocaleUpperCase('tr-TR'),
    studentId: row.matchedStudentId ?? null,
    excluded: row.excluded === true,
  })).sort((left, right) => left.studentNumber.localeCompare(right.studentNumber, 'tr'));
  const subjectIds = EXAM_SUBJECT_KEYS
    .filter((key) => key !== 'social')
    .map((key) => [key, subjects.byKey.get(key)?.id ?? null]);
  const socialSubjectIds = [...subjects.socialByVariant.entries()]
    .map(([variant, subject]) => [variant, subject.id])
    .sort(([left], [right]) => String(left).localeCompare(String(right)));
  const rowSubjectIds = previewRows
    .map((row) => [row.rowNumber, row.subjects.social ? subjectForExcelRow('social', row, subjects).id : null])
    .sort(([left], [right]) => Number(left) - Number(right));
  return createHash('sha256')
    .update(JSON.stringify({matches, subjectIds, socialSubjectIds, rowSubjectIds}))
    .digest('hex');
}

type ExcelPreviewClaims = {
  importId: string;
  organizationId: string;
  actorId: string;
  educationLevel?: EducationLevel;
  title: string;
  examDate: string;
  contentHash: string;
  mappingHash: string;
  replayKey: string;
  expiresAt: number;
  corrected?: boolean;
  sourceRowIds?: string[];
};

type PdfPreviewClaims = {
  importId: string;
  organizationId: string;
  actorId: string;
  educationLevel?: EducationLevel;
  title: string;
  examDate: string;
  contentHash: string;
  replayKey: string;
  expiresAt: number;
  corrected?: boolean;
  sourcePdfSha256?: string;
  sourceRowIds?: string[];
};

function excelPreviewSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET?.trim();
  if (!secret) {
    throw new ExamResultsRequestError('Excel önizleme güvenlik anahtarı yapılandırılmadı.', 503);
  }
  return secret;
}

function examLevel(): EducationLevel {
  return assessmentRequest()?.level ?? 'MIDDLE_SCHOOL';
}

function pdfObjectPath(actor: SupabaseActor, id: string): string {
  if (examLevel() === 'MIDDLE_SCHOOL') return id + '.pdf';
  const owner = createHash('md5').update(actor.organizationId + ':' + actor.id).digest('hex');
  return `high-school/${owner}/${id}.pdf`;
}

function createExcelPreviewToken(claims: ExcelPreviewClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', excelPreviewSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function decodeAndVerifyExcelPreviewToken(
  value: unknown,
  actor: SupabaseActor,
  expectedMetadata?: {title: string; examDate: string},
): ExcelPreviewClaims {
  const token = requiredText(value, 'Excel önizlemesi', 32768);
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
    || (claims.educationLevel ?? 'MIDDLE_SCHOOL') !== examLevel()
    || typeof claims.title !== 'string'
    || typeof claims.examDate !== 'string'
    || (expectedMetadata !== undefined && (
      claims.title !== expectedMetadata.title
      || claims.examDate !== expectedMetadata.examDate
    ))
    || typeof claims.contentHash !== 'string'
    || typeof claims.mappingHash !== 'string'
    || typeof claims.replayKey !== 'string'
    || !UUID_PATTERN.test(claims.replayKey)
    || !Number.isSafeInteger(claims.expiresAt)) {
    throw new ExamResultsRequestError('Excel önizlemesi bu kullanıcı veya deneme için geçerli değil.', 409);
  }
  if ((claims.expiresAt as number) <= Date.now()) {
    throw new ExamResultsRequestError('Excel önizlemesinin süresi doldu; dosyayı yeniden önizleyin.', 409);
  }
  return claims as ExcelPreviewClaims;
}

function verifyExcelPreviewToken(
  value: unknown,
  actor: SupabaseActor,
  title: string,
  examDate: string,
  rows: ParsedExamExcelRow[] | ExamResultExcelPreviewRow[],
): {importId: string; mappingHash: string; corrected: boolean} {
  const claims = decodeAndVerifyExcelPreviewToken(value, actor, {title, examDate});
  const expectedHash = claims.corrected
    ? canonicalExcelCorrectedPreviewHash(title, examDate, rows as ExamResultExcelPreviewRow[])
    : canonicalExcelContentHash(title, examDate, rows as ParsedExamExcelRow[]);
  if (claims.contentHash !== expectedHash) {
    throw new ExamResultsRequestError('Excel içeriği önizlemeden sonra değişti; dosyayı yeniden önizleyin.', 409);
  }
  return {importId: claims.importId, mappingHash: claims.mappingHash, corrected: claims.corrected === true};
}

function pdfSourceRowId(row: ExamResultPdfPreviewRow): string {
  return `pdf-row-${row.index}`;
}

function pdfChangedFields(
  original: ExamResultPdfPreviewRow,
  revised: ExamResultPdfPreviewRow,
): string[] {
  const fields: string[] = [];
  if (original.studentLabel !== revised.studentLabel) fields.push('studentLabel');
  if (original.studentName !== revised.studentName) fields.push('studentName');
  if ((original.studentNumber ?? null) !== (revised.studentNumber ?? null)) fields.push('studentNumber');
  if ((original.matchedStudentId ?? null) !== (revised.matchedStudentId ?? null)) fields.push('matchedStudentId');
  if ((original.excluded === true) !== (revised.excluded === true)) fields.push('excluded');
  const originalSubjects = new Map(original.subjects.map((subject) => [subject.subjectId, subject]));
  for (const subject of revised.subjects) {
    const before = originalSubjects.get(subject.subjectId);
    if (!before) continue;
    if (before.correct !== subject.correct) fields.push(`${subject.subjectId}.correct`);
    if (before.incorrect !== subject.incorrect) fields.push(`${subject.subjectId}.incorrect`);
    if ((before.questionCount ?? null) !== (subject.questionCount ?? null)) fields.push(`${subject.subjectId}.questionCount`);
  }
  return fields.sort();
}

function assertPdfSubjectsBelongToOrganization(
  rows: ExamResultPdfPreviewRow[],
  activeSubjects: ExamPdfSubject[],
): void {
  const subjectsById = new Map(activeSubjects.map((subject) => [subject.id, subject]));
  for (const row of rows) {
    const seenSubjectIds = new Set<string>();
    for (const subject of row.subjects) {
      const activeSubject = subjectsById.get(subject.subjectId);
      if (seenSubjectIds.has(subject.subjectId)
        || !activeSubject
        || activeSubject.name !== subject.subjectName) {
        throw new ExamResultsRequestError(`${row.studentLabel} satırındaki ders eşleştirmesi kurumun etkin dersleriyle uyuşmuyor.`, 409);
      }
      seenSubjectIds.add(subject.subjectId);
    }
  }
}

function canonicalPdfPreviewHash(title: string, examDate: string, rows: ExamResultPdfPreviewRow[]): string {
  const canonicalRows = rows.map((row) => ({
    index: row.index,
    sourceRowId: pdfSourceRowId(row),
    studentNumber: row.studentNumber ?? null,
    studentName: row.studentName,
    studentLabel: row.studentLabel,
    matchedStudentId: row.matchedStudentId ?? null,
    excluded: row.excluded === true,
    manuallyCorrected: row.manuallyCorrected === true,
    correctedFields: Array.isArray(row.correctedFields) ? [...row.correctedFields].sort() : [],
    correctionReason: row.correctionReason ?? '',
    subjects: row.subjects.map((s) => [s.subjectId, s.subjectName, s.correct, s.incorrect, s.questionCount ?? null]),
  }));
  return createHash('sha256').update(JSON.stringify({title, examDate, rows: canonicalRows, pdf: true})).digest('hex');
}

function createPdfPreviewToken(claims: PdfPreviewClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', excelPreviewSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function decodeAndVerifyPdfPreviewToken(
  value: unknown,
  actor: SupabaseActor,
  title: string,
  examDate: string,
): PdfPreviewClaims {
  const token = requiredText(value, 'PDF önizlemesi', 32768);
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    throw new ExamResultsRequestError('PDF önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  const expectedSignature = createHmac('sha256', excelPreviewSecret()).update(parts[0]).digest();
  const receivedSignature = Buffer.from(parts[1], 'base64url');
  if (receivedSignature.length !== expectedSignature.length || !timingSafeEqual(receivedSignature, expectedSignature)) {
    throw new ExamResultsRequestError('PDF önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    throw new ExamResultsRequestError('PDF önizlemesi geçersiz; dosyayı yeniden önizleyin.', 400);
  }
  if (!isRecord(claims)
    || typeof claims.importId !== 'string'
    || !UUID_PATTERN.test(claims.importId)
    || claims.organizationId !== actor.organizationId
    || claims.actorId !== actor.id
    || (claims.educationLevel ?? 'MIDDLE_SCHOOL') !== examLevel()
    || claims.title !== title
    || claims.examDate !== examDate
    || typeof claims.contentHash !== 'string'
    || typeof claims.replayKey !== 'string'
    || !UUID_PATTERN.test(claims.replayKey)
    || !Number.isSafeInteger(claims.expiresAt)) {
    throw new ExamResultsRequestError('PDF önizlemesi bu kullanıcı veya deneme için geçerli değil.', 409);
  }
  if (claims.corrected === true) {
    if (typeof claims.sourcePdfSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(claims.sourcePdfSha256)) {
      throw new ExamResultsRequestError('Düzeltilmiş PDF önizlemesi kaynak dosya doğrulaması içermiyor; dosyayı yeniden önizleyin.', 409);
    }
    if (!Array.isArray(claims.sourceRowIds) || claims.sourceRowIds.length < 1) {
      throw new ExamResultsRequestError('Düzeltilmiş PDF önizlemesi kaynak satır kimlikleri içermiyor; dosyayı yeniden önizleyin.', 409);
    }
  }
  if ((claims.expiresAt as number) <= Date.now()) {
    throw new ExamResultsRequestError('PDF önizlemesinin süresi doldu; dosyayı yeniden önizleyin.', 409);
  }
  return claims as PdfPreviewClaims;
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
    const questionCount = subject.question_count;
    return {
      subjectId: subject.subject_id,
      subjectName: subject.subject_name,
      correct: subject.correct as number,
      incorrect: subject.incorrect as number,
      ...(Number.isSafeInteger(questionCount) && (questionCount as number) > 0 ? {questionCount: questionCount as number} : {}),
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
  const {data, error} = await middleSchoolOnly(getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,is_active,class_id'))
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
  const {data, error} = await (isTeacherPortalPreviewEnabled() ? middleSchoolOnly : lgsPortalScope)(getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,is_active'))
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
  const {data: teacher, error: teacherError} = await lgsTeacherScope(supabase
    .from('teachers')
    .select('id,organization_id,is_active,branch_subject_id'))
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

type DirectoryExamStudent=ExamStudentMatchCandidate & {classId?:string};
async function activeOrganizationStudents(
  organizationId: string,
): Promise<DirectoryExamStudent[]> {
  const supabase = getSupabaseServerClient();
  // Do not treat a truncated roster as a unique name/number match.
  const profiles: unknown[]=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('students')
      .select('id,organization_id,user_id,student_number,is_active,class_id')
      .eq('education_level',examLevel()).eq('organization_id',organizationId).eq('is_active',true)
      .order('id',{ascending:true}).range(offset,offset+499);
    if(error||!Array.isArray(data))throw new Error('Exam result student directory lookup failed.');
    profiles.push(...data);
    if(data.length<500)break;
  }
  const validProfiles = profiles.flatMap((profile): Array<{
    id: string;
    userId: string;
    studentNumber?: string;
    classId?: string;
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
      ...(typeof profile.class_id==='string'&&profile.class_id.trim()?{classId:profile.class_id}:{}),
      ...(typeof profile.student_number === 'string' && profile.student_number.trim()
        ? {studentNumber: profile.student_number.trim()}
        : {}),
    }];
  });
  const userIds = [...new Set(validProfiles.map((profile) => profile.userId))];
  if (!userIds.length) return [];
  const names = new Map<string, string>();
  for(let offset=0;offset<userIds.length;offset+=200){
    const {data:users,error}=await supabase.from('users')
      .select('id,organization_id,display_name,is_active').eq('organization_id',organizationId)
      .eq('is_active',true).in('id',userIds.slice(offset,offset+200));
    if(error||!Array.isArray(users))throw new Error('Exam result student names lookup failed.');
    for(const user of users){
      if(isRecord(user)&&typeof user.id==='string'&&user.organization_id===organizationId
        &&user.is_active===true&&typeof user.display_name==='string')names.set(user.id,user.display_name);
    }
  }
  return validProfiles.flatMap((profile) => {
    const fullName = names.get(profile.userId);
    if (!fullName) return [];
    return [{id: profile.id, fullName, ...(profile.studentNumber ? {studentNumber: profile.studentNumber} : {}), ...(profile.classId?{classId:profile.classId}:{})}];
  });
}

async function activeOrganizationSubjects(organizationId: string): Promise<ExamPdfSubject[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('subjects')
    .select('id,organization_id,name,code,is_active')
    .eq('education_level', examLevel())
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

export async function listExamResultCandidates(sessionUserId: string) {
  requireStagingPreview();
  if (!assessmentRequest()) throw new ExamResultsRequestError('Kademe öğrenci listesi bu ortamda kapalı.', 404);
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const students=await activeOrganizationStudents(actor.organizationId);
  const classIds=[...new Set(students.flatMap(student=>student.classId?[student.classId]:[]))];
  const classById=new Map<string,{name:string;gradeLevel:number}>();
  for(let offset=0;offset<classIds.length;offset+=200){
    const level=examLevel();
    const {data,error}=await getSupabaseServerClient().from('classes')
      .select('id,organization_id,education_level,name,grade_level,is_active')
      .eq('organization_id',actor.organizationId).eq('education_level',level).eq('is_active',true).in('id',classIds.slice(offset,offset+200));
    if(error||!Array.isArray(data))throw new Error('Exam candidate class lookup failed.');
    for(const row of data){
      if(!isRecord(row)||typeof row.id!=='string'||!classIds.includes(row.id)||row.organization_id!==actor.organizationId
        ||row.education_level!==level||row.is_active!==true||typeof row.name!=='string'||!row.name.trim()
        ||typeof row.grade_level!=='number'||!Number.isInteger(row.grade_level)
        ||(level==='MIDDLE_SCHOOL'?(row.grade_level<5||row.grade_level>8):(row.grade_level<9||row.grade_level>12)))continue;
      classById.set(row.id,{name:row.name,gradeLevel:row.grade_level});
    }
  }
  // Only labels are returned. The complete school number is never added to this response.
  return buildExamStudentOptions(students.map(student=>{
    const studentClass=student.classId?classById.get(student.classId):undefined;
    return {id:student.id,name:student.fullName,className:studentClass?.name,gradeLevel:studentClass?.gradeLevel,studentNumber:student.studentNumber};
  }));
}

function mapExcelSubjectKeys(subjects: ExamPdfSubject[]): ExcelSubjectMappings {
  const byKey = new Map<Exclude<ExamSubjectKey, 'social'>, ExamPdfSubject>();
  const socialByVariant = new Map<ExamSocialSubjectVariant, ExamPdfSubject>();
  for (const subject of subjects) {
    const key = getExamSubjectKey(subject.code, subject.name);
    if (!key) continue;
    if (key === 'social') {
      const variant = getExamSocialSubjectVariant(subject.code, subject.name);
      if (!variant || socialByVariant.has(variant)) {
        throw new ExamResultsRequestError('Kurumdaki Sosyal Bilgiler / İnkılap Tarihi ders eşleştirmesi belirsiz.', 400);
      }
      socialByVariant.set(variant, subject);
      continue;
    }
    if (byKey.has(key)) {
      throw new ExamResultsRequestError('Kurumdaki altı dersin eşleştirmesi belirsiz.', 400);
    }
    byKey.set(key, subject);
  }
  if (EXAM_SUBJECT_KEYS.some((key) => key !== 'social' && !byKey.has(key)) || socialByVariant.size === 0) {
    throw new ExamResultsRequestError('Kurumda Excel aktarımı için gereken altı etkin ders bulunamadı.', 400);
  }
  return {byKey, socialByVariant};
}

function ensureQuestionCountsResolvable(row: ParsedExamExcelRow): void {
  for (const key of EXAM_SUBJECT_KEYS) {
    const s = row.subjects[key];
    if (!s) continue;
    const questionCount = s.questionCount ?? defaultQuestionCountForKey(key);
    if (!questionCount) {
      throw new ExamResultsRequestError(`${row.studentNumber} için ${key} dersinin soru sayısı doğrulanmalıdır.`, 400);
    }
  }
}

function prepareExcelRows(
  rows: ParsedExamExcelRow[],
  students: ExamStudentMatchCandidate[],
  subjects: ExcelSubjectMappings,
): {
  previewRows: ExamResultExcelPreviewRow[];
} {
  const studentsById = new Map(students.map((student) => [student.id, student]));
  const previewRows: ExamResultExcelPreviewRow[] = rows.map((row) => {
    const studentId = matchExamStudent(row, students);
    if (studentId && !studentsById.has(studentId)) {
      throw new Error('Exam result student match returned an unknown student.');
    }
    const matchedStudent = studentId ? studentsById.get(studentId) : undefined;
    return {
      ...row,
      ...(matchedStudent ? {matchedStudentId: matchedStudent.id, matchedStudentName: matchedStudent.fullName} : {}),
    };
  });
  return {previewRows};
}

function buildExcelSavePayload(
  rows: ExamResultExcelPreviewRow[],
  students: ExamStudentMatchCandidate[],
  subjects: ExcelSubjectMappings,
  actorId: string,
  requireVerifiedQuestionCounts = false,
): {
  previewRows: ExamResultExcelPreviewRow[];
  databaseRows: Array<Record<string, unknown>>;
  canonicalRows: ParsedExamPdfRow[];
  matchedCount: number;
  pendingCount: number;
  excludedCount: number;
  hasManualCorrections: boolean;
} {
  const studentsById = new Map(students.map((student) => [student.id, student]));
  const previewRows: ExamResultExcelPreviewRow[] = [];
  const databaseRows: Array<Record<string, unknown>> = [];
  const canonicalRows: ParsedExamPdfRow[] = [];
  let matchedCount = 0;
  let pendingCount = 0;
  let excludedCount = 0;
  let hasManualCorrections = false;
  const seenMatchedStudentIds = new Set<string>();

  for (const rawRow of rows) {
    const row = {...rawRow};
    const resultSubjects = EXAM_SUBJECT_KEYS.flatMap((key) => {
      const score = row.subjects[key];
      if (!score) return [];
      if (requireVerifiedQuestionCounts && !row.excluded && score.questionCount === undefined) {
        throw new ExamResultsRequestError(`${row.studentNumber} için ${key} dersinin soru sayısı yönetici tarafından doğrulanmalıdır.`, 400);
      }
      validateSubjectScore(`${row.studentNumber} / ${key}`, score.correct, score.incorrect, score.questionCount);
      const subject = subjectForExcelRow(key, row, subjects);
      return [{subjectId: subject.id, subjectName: subject.name, ...score}];
    });
    if ((row.manuallyCorrected || row.excluded) && !row.correctionReason?.trim()) {
      throw new ExamResultsRequestError(`${row.studentNumber} satırı için düzeltme nedeni zorunludur.`, 400);
    }

    let matchedStudentId = row.matchedStudentId;
    if (matchedStudentId) {
      const matched = studentsById.get(matchedStudentId);
      if (!matched) {
        throw new ExamResultsRequestError(`${row.studentNumber} satırındaki öğrenci eşleştirmesi bu kurumda geçerli değil.`, 400);
      }
      row.matchedStudentName = matched.fullName;
    } else {
      row.matchedStudentName = undefined;
    }

    const studentLabel = `${row.studentNumber} ${row.studentName}${row.className ? ` · ${row.className}` : ''}`.slice(0, 300);
    const databaseResultSubjects = resultSubjects.map((subject) => ({
      subject_id: subject.subjectId,
      subject_name: subject.subjectName,
      correct: subject.correct,
      incorrect: subject.incorrect,
      ...(subject.questionCount ? {question_count: subject.questionCount} : {}),
    }));
    const normalizedPreview: ExamResultExcelPreviewRow = {
      ...row,
      ...(row.excluded ? {excluded: true} : {}),
      ...(matchedStudentId ? {matchedStudentId, matchedStudentName: row.matchedStudentName} : {}),
      ...(row.manuallyCorrected ? {manuallyCorrected: true, correctedFields: row.correctedFields} : {}),
      ...(row.correctionReason ? {correctionReason: row.correctionReason} : {}),
    };
    previewRows.push(normalizedPreview);

    if (row.excluded) {
      excludedCount += 1;
      databaseRows.push({
        student_label: studentLabel,
        student_number: row.studentNumber,
        student_id: null,
        subject_scores: databaseResultSubjects,
        excluded: true,
        manually_corrected: true,
        corrected_by: actorId,
        corrected_at: new Date().toISOString(),
        manual_correction: {
          source: 'EXCEL',
          correctedFields: row.correctedFields ?? ['excluded'],
          correctionReason: row.correctionReason ?? null,
          excluded: true,
        },
      });
      continue;
    }

    if (matchedStudentId) {
      if (seenMatchedStudentIds.has(matchedStudentId)) {
        throw new ExamResultsRequestError('Aynı öğrenci bir içe aktarmada birden fazla sonuç satırına eşleştirilemez.', 409);
      }
      seenMatchedStudentIds.add(matchedStudentId);
      matchedCount += 1;
    } else {
      pendingCount += 1;
    }

    canonicalRows.push({
      studentLabel,
      studentName: row.studentName,
      studentNumber: row.studentNumber,
      subjects: resultSubjects.map((s) => ({subjectId: s.subjectId, subjectName: s.subjectName, correct: s.correct, incorrect: s.incorrect})),
    });

    const manualCorrection = row.manuallyCorrected
      ? {
          manuallyCorrected: true,
          source: 'EXCEL',
          sourceRowId: row.rowNumber,
          correctionReason: row.correctionReason ?? null,
          fields: Array.isArray(row.correctedFields) ? row.correctedFields : [],
        }
      : null;
    if (manualCorrection) hasManualCorrections = true;

    databaseRows.push({
      student_label: studentLabel,
      student_number: row.studentNumber,
      student_id: matchedStudentId ?? null,
      subject_scores: databaseResultSubjects,
      ...(manualCorrection ? {
        manually_corrected: true,
        corrected_by: actorId,
        corrected_at: new Date().toISOString(),
        manual_correction: manualCorrection,
      } : {}),
    });
  }

  return {previewRows, databaseRows, canonicalRows, matchedCount, pendingCount, excludedCount, hasManualCorrections};
}

async function saveExamResultImport(input: {
  importId: string;
  organizationId: string;
  title: string;
  examDate: string;
  pdfPath: string;
  source: {kind: 'EXCEL'} | {kind: 'PDF'; sha256: string};
  contentSha256: string;
  createdBy: string;
  rows: Array<Record<string, unknown>>;
  duplicateError: string;
  previewReplayKey?: string;
  previewExpiresAt?: number;
}): Promise<ExamResultImportSummary> {
  if (input.rows.length < 1) {
    throw new ExamResultsRequestError('Kaydedilecek en az bir öğrenci satırı olmalıdır; hariç tutulan satırlar öğrenci sonucu oluşturmaz.', 400);
  }
  if (input.previewReplayKey) await ensureManualCorrectionSchemaAvailable();
  const rpcName = input.previewReplayKey ? 'create_exam_result_import_once' : 'create_exam_result_import';
  const rpcArgs: Record<string, unknown> = {
    p_import_id: input.importId,
    p_organization_id: input.organizationId,
    p_title: input.title,
    p_exam_date: input.examDate,
    p_pdf_path: input.pdfPath,
    p_pdf_sha256: input.contentSha256,
    p_created_by: input.createdBy,
    // All RPC paths forward p_rows. Only the server sets this batch-level field.
    p_rows: [{...input.rows[0], import_source: input.source}, ...input.rows.slice(1)],
  };
  if (input.previewReplayKey) {
    if (!input.previewExpiresAt || input.previewExpiresAt <= Date.now()) {
      throw new ExamResultsRequestError('İmzalı önizlemenin süresi doldu; yeniden önizleyin.', 409);
    }
    rpcArgs.p_preview_token_sha256 = createHash('sha256').update(input.previewReplayKey).digest('hex');
    rpcArgs.p_preview_token_expires_at = new Date(input.previewExpiresAt).toISOString();
  }
  const {data, error} = await assessmentRpc(input.previewReplayKey ? 'exam-import-once' : 'exam-import', rpcName, rpcArgs);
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

function excelPreviewCounts(rows: ExamResultExcelPreviewRow[]) {
  const included = rows.filter((row) => !row.excluded);
  return {
    matchedCount: included.filter((row) => row.matchedStudentId).length,
    pendingCount: included.filter((row) => !row.matchedStudentId).length,
    excludedCount: rows.length - included.length,
  };
}

function subjectQuestionCountsFromRows(rows: ExamResultExcelPreviewRow[]): Partial<Record<ExamSubjectKey, number>> {
  const counts: Partial<Record<ExamSubjectKey, number>> = {};
  for (const key of EXAM_SUBJECT_KEYS) {
    const firstScore = rows.find((row) => row.subjects[key])?.subjects[key];
    if (!firstScore) continue;
    const qc = firstScore.questionCount ?? defaultQuestionCountForKey(key);
    if (qc) counts[key] = qc;
  }
  return counts;
}

export async function previewExamResultExcel(
  sessionUserId: string,
  input: {title: unknown; examDate: unknown; rows: unknown},
): Promise<ExamResultExcelPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const title = optionalText(input.title, 'Deneme adı', 120) ?? '';
  const examDate = parseOptionalExamDate(input.examDate) ?? '';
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
    ...(assessmentRequest() ? {educationLevel: examLevel()} : {}),
    title,
    examDate,
    contentHash: canonicalExcelContentHash(title, examDate, rows),
    mappingHash: excelMappingHash(previewRows, mappedSubjects),
    replayKey: randomUUID(),
    expiresAt: Date.now() + EXCEL_PREVIEW_TTL_MS,
    sourceRowIds: rows.map(excelSourceRowId),
  };
  assertExactSourceRowIds(
    claims.sourceRowIds,
    claims.sourceRowIds,
    claims.sourceRowIds,
    'Excel kaynak satır kimlikleri benzersiz olmalıdır.',
  );
  const counts = excelPreviewCounts(previewRows);
  return {
    previewToken: createExcelPreviewToken(claims),
    rows: previewRows,
    ...counts,
    subjectQuestionCounts: subjectQuestionCountsFromRows(previewRows),
    corrected: false,
  };
}

export async function revalidateExamResultExcelPreview(
  sessionUserId: string,
  input: {previewToken: unknown; title: unknown; examDate: unknown; rows: unknown; originalRows: unknown},
): Promise<ExamResultExcelPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const title = optionalText(input.title, 'Deneme adı', 120) ?? '';
  const examDate = parseOptionalExamDate(input.examDate) ?? '';
  const claims = decodeAndVerifyExcelPreviewToken(input.previewToken, actor);
  const rows = parseEditableExcelPreviewRows(input.rows);
  const [students, activeSubjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  const mappedSubjects = mapExcelSubjectKeys(activeSubjects);
  let originalParsedRows: ParsedExamExcelRow[] | undefined;
  let originalRows: ExamResultExcelPreviewRow[];
  if (claims.corrected) {
    originalRows = parseEditableExcelPreviewRows(input.originalRows);
    if (claims.contentHash !== canonicalExcelCorrectedPreviewHash(claims.title, claims.examDate, originalRows)
      || claims.mappingHash !== excelMappingHash(originalRows, mappedSubjects)) {
      throw new ExamResultsRequestError('Orijinal Excel önizlemesi imzalı içerikle eşleşmiyor.', 409);
    }
  } else {
    originalParsedRows = parseExcelRows(input.originalRows);
    if (claims.contentHash !== canonicalExcelContentHash(claims.title, claims.examDate, originalParsedRows)) {
      throw new ExamResultsRequestError('Orijinal Excel satırları imzalı önizlemeyle eşleşmiyor.', 409);
    }
    originalRows = prepareExcelRows(originalParsedRows, students, mappedSubjects).previewRows;
    if (claims.mappingHash !== excelMappingHash(originalRows, mappedSubjects)) {
      throw new ExamResultsRequestError('Orijinal Excel eşleştirmeleri imzalı önizlemeyle eşleşmiyor.', 409);
    }
  }
  assertExactSourceRowIds(
    claims.sourceRowIds,
    originalRows.map(excelSourceRowId),
    rows.map(excelSourceRowId),
    'Düzeltilmiş Excel satırları orijinal önizleme satırlarıyla eşleşmiyor.',
  );
  const originalRowsById = new Map(originalRows.map((row) => [excelSourceRowId(row), row]));
  const auditedRows = rows.map((row) => {
    const original = originalRowsById.get(excelSourceRowId(row));
    if (!original) throw new ExamResultsRequestError('Excel kaynak satırı bulunamadı.', 409);
    const changedFields = excelChangedFields(original, row);
    const previousFields = original.manuallyCorrected ? original.correctedFields ?? [] : [];
    const correctedFields = [...new Set([...previousFields, ...changedFields])].sort();
    const manuallyCorrected = correctedFields.length > 0 || original.manuallyCorrected === true;
    const correctionReason = changedFields.length > 0 ? row.correctionReason : original.correctionReason;
    if ((manuallyCorrected || row.excluded) && !correctionReason?.trim()) {
      throw new ExamResultsRequestError(`${row.studentNumber} satırı için düzeltme nedeni zorunludur.`, 400);
    }
    const {manuallyCorrected: _manual, correctedFields: _fields, correctionReason: _reason, ...result} = row;
    return {
      ...result,
      ...(manuallyCorrected ? {manuallyCorrected: true, correctedFields} : {}),
      ...(correctionReason ? {correctionReason} : {}),
    };
  });
  // Rebind unchanged source rows without converting them to manual corrections.
  if (originalParsedRows && auditedRows.every((row) => !row.manuallyCorrected && !row.excluded)) {
    buildExcelSavePayload(originalRows, students, mappedSubjects, actor.id);
    return {
      previewToken: createExcelPreviewToken({
        ...claims,
        title,
        examDate,
        contentHash: canonicalExcelContentHash(title, examDate, originalParsedRows),
      }),
      rows: originalRows,
      ...excelPreviewCounts(originalRows),
      subjectQuestionCounts: subjectQuestionCountsFromRows(originalRows),
      corrected: false,
    };
  }
  const prepared = buildExcelSavePayload(auditedRows, students, mappedSubjects, actor.id, true);
  const correctedClaims: ExcelPreviewClaims = {
    importId: claims.importId,
    organizationId: actor.organizationId,
    actorId: actor.id,
    ...(assessmentRequest() ? {educationLevel: examLevel()} : {}),
    title,
    examDate,
    contentHash: canonicalExcelCorrectedPreviewHash(title, examDate, prepared.previewRows),
    mappingHash: excelMappingHash(prepared.previewRows, mappedSubjects),
    replayKey: claims.replayKey,
    expiresAt: Date.now() + EXCEL_PREVIEW_TTL_MS,
    corrected: true,
    sourceRowIds: claims.sourceRowIds ?? originalRows.map(excelSourceRowId),
  };
  return {
    previewToken: createExcelPreviewToken(correctedClaims),
    rows: prepared.previewRows,
    matchedCount: prepared.matchedCount,
    pendingCount: prepared.pendingCount,
    excludedCount: prepared.excludedCount,
    subjectQuestionCounts: subjectQuestionCountsFromRows(prepared.previewRows),
    corrected: true,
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
  const claims = decodeAndVerifyExcelPreviewToken(input.previewToken, actor, {title, examDate});

  let previewRows: ExamResultExcelPreviewRow[];
  if (claims.corrected) {
    previewRows = parseEditableExcelPreviewRows(input.rows);
    assertExactSourceRowIds(
      claims.sourceRowIds,
      claims.sourceRowIds ?? [],
      previewRows.map(excelSourceRowId),
      'Düzeltilmiş Excel satırları orijinal önizleme satırlarıyla eşleşmiyor.',
    );
    if (claims.contentHash !== canonicalExcelCorrectedPreviewHash(title, examDate, previewRows)) {
      throw new ExamResultsRequestError('Düzeltilmiş Excel önizlemesi sunucu doğrulamasını geçemedi; yeniden önizleyin.', 409);
    }
  } else {
    const rows = parseExcelRows(input.rows);
    if (claims.contentHash !== canonicalExcelContentHash(title, examDate, rows)) {
      throw new ExamResultsRequestError('Excel içeriği önizlemeden sonra değişti; dosyayı yeniden önizleyin.', 409);
    }
    const [students, activeSubjects] = await Promise.all([
      activeOrganizationStudents(actor.organizationId),
      activeOrganizationSubjects(actor.organizationId),
    ]);
    const mappedSubjects = mapExcelSubjectKeys(activeSubjects);
    const prepared = prepareExcelRows(rows, students, mappedSubjects);
    if (excelMappingHash(prepared.previewRows, mappedSubjects) !== claims.mappingHash) {
      throw new ExamResultsRequestError('Öğrenci eşleşmeleri değişti; Excel dosyasını yeniden önizleyin.', 409);
    }
    // original flow remains compatible: persist using current auto-matched state
    const savePayload = buildExcelSavePayload(prepared.previewRows, students, mappedSubjects, actor.id);
    return saveExamResultImport({
      importId: claims.importId,
      organizationId: actor.organizationId,
      title,
      examDate,
      pdfPath: pdfObjectPath(actor, claims.importId),
      source: {kind: 'EXCEL'},
      contentSha256: canonicalExamResultHash(title, examDate, savePayload.canonicalRows),
      createdBy: actor.id,
      rows: savePayload.databaseRows,
      duplicateError: 'Bu sınav sonuçları daha önce içe aktarılmış.',
      previewReplayKey: claims.replayKey,
      previewExpiresAt: claims.expiresAt,
    });
  }

  const [students, activeSubjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  const mappedSubjects = mapExcelSubjectKeys(activeSubjects);
  const savePayload = buildExcelSavePayload(previewRows, students, mappedSubjects, actor.id, true);
  if (excelMappingHash(savePayload.previewRows, mappedSubjects) !== claims.mappingHash) {
    throw new ExamResultsRequestError('Düzeltilmiş önizleme eşleştirmesi doğrulanamadı; yeniden önizleyin.', 409);
  }
  return saveExamResultImport({
    importId: claims.importId,
    organizationId: actor.organizationId,
    title,
    examDate,
    pdfPath: pdfObjectPath(actor, claims.importId),
    source: {kind: 'EXCEL'},
    contentSha256: canonicalExamResultHash(title, examDate, savePayload.canonicalRows),
    createdBy: actor.id,
    rows: savePayload.databaseRows,
    duplicateError: 'Bu sınav sonuçları daha önce içe aktarılmış.',
    previewReplayKey: claims.replayKey,
    previewExpiresAt: claims.expiresAt,
  });
}

export async function listExamResultImports(
  sessionUserId: string,
): Promise<ExamResultImportMetadata[]> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const imports: Array<ExamResultImportMetadata & {uploadedAt: string}> = [];

  for (let offset = 0; ; offset += 500) {
    const {data, error} = await middleSchoolOnly(getSupabaseServerClient()
      .from('exam_result_imports')
      .select('id,organization_id,title,exam_date,created_at'))
      .eq('organization_id', actor.organizationId)
      .order('exam_date', {ascending: false})
      .order('created_at', {ascending: false})
      .range(offset, offset + 499);

    if (error) throw new Error('Exam result imports read failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid exam result import list.');

    for (const value of data) {
      if (!isRecord(value)
        || typeof value.id !== 'string'
        || value.organization_id !== actor.organizationId
        || typeof value.title !== 'string'
        || typeof value.exam_date !== 'string'
        || typeof value.created_at !== 'string') {
        throw new Error('Supabase returned invalid exam result import metadata.');
      }
      imports.push({
        importId: value.id,
        title: value.title,
        examDate: value.exam_date,
        uploadedAt: value.created_at,
        registeredStudentCount: 0,
      });
    }

    if (data.length < 500) break;
  }

  const studentCounts = new Map<string, number>();
  const importIds = imports.map((examImport) => examImport.importId);
  for (let importOffset = 0; importOffset < importIds.length; importOffset += 500) {
    const batch = importIds.slice(importOffset, importOffset + 500);
    for (let offset = 0; ; offset += 1000) {
      const {data, error} = await middleSchoolOnly(getSupabaseServerClient()
        .from('student_exam_results')
        .select('import_id,organization_id'))
        .eq('organization_id', actor.organizationId)
        .in('import_id', batch)
        .range(offset, offset + 999);

      if (error) throw new Error('Exam result import student counts read failed.');
      if (!Array.isArray(data)) throw new Error('Supabase returned invalid exam result import student counts.');
      for (const value of data) {
        if (!isRecord(value)
          || value.organization_id !== actor.organizationId
          || typeof value.import_id !== 'string'
          || !batch.includes(value.import_id)) {
          throw new Error('Supabase returned invalid exam result import student count row.');
        }
        studentCounts.set(value.import_id, (studentCounts.get(value.import_id) ?? 0) + 1);
      }
      if (data.length < 1000) break;
    }
  }

  return imports.map((examImport) => ({
    ...examImport,
    registeredStudentCount: studentCounts.get(examImport.importId) ?? 0,
  }));
}

export async function updateExamResultImportMetadata(
  sessionUserId: string,
  input: {importId: unknown; title: unknown; examDate: unknown},
): Promise<ExamResultImportMetadata> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const importId = requiredText(input.importId, 'Deneme', 36);
  if (!UUID_PATTERN.test(importId)) {
    throw new ExamResultsRequestError('Deneme seçimi geçersiz.', 400);
  }
  const title = requiredText(input.title, 'Deneme adı', 120);
  const examDate = parseExamDate(input.examDate);
  await requireMiddleSchoolRecord('exam_result_imports',actor.organizationId,importId);
  const {data, error} = await assessmentRpc('exam-metadata', 'update_exam_result_import_metadata', {
    p_import_id: importId,
    p_organization_id: actor.organizationId,
    p_actor_id: actor.id,
    p_title: title,
    p_exam_date: examDate,
  });

  if (error) {
    const code = isRecord(error) ? error.code : undefined;
    if (code === 'P0002') {
      throw new ExamResultsRequestError('Deneme kuruma ait değil veya bulunamadı.', 404);
    }
    if (code === '42501') {
      throw new ExamResultsRequestError('Bu işlem için kurum yöneticisi yetkisi gerekir.', 403);
    }
    if (code === '23505') {
      throw new ExamResultsRequestError('Bu öğrenci için aynı ad ve tarihte bir deneme zaten kayıtlı.', 409);
    }
    if (code === '22023') {
      throw new ExamResultsRequestError('Deneme bilgileri geçerli değil.', 400);
    }
    console.error('EXAM_RESULT_METADATA_UPDATE_FAILED', {code});
    throw new ExamResultsRequestError('Deneme bilgileri güncellenemedi.', 502);
  }

  if (!isRecord(data)
    || data.importId !== importId
    || data.title !== title
    || data.examDate !== examDate) {
    throw new Error('Supabase returned invalid updated exam result metadata.');
  }
  return {importId, title, examDate};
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
  let data: unknown;
  try {
    data = await selectWithColumnFallback(
      (columns) => middleSchoolOnly(getSupabaseServerClient()
        .from('student_exam_results')
        .select(columns))
        .eq('organization_id', actor.organizationId)
        .eq('student_id', studentId)
        .order('exam_date', {ascending: false})
        .order('created_at', {ascending: false})
        .limit(100),
      RESULT_COLUMNS_EXTENDED,
      RESULT_COLUMNS_BASE,
    );
  } catch (error) {
    if (error instanceof ExamResultsRequestError) throw error;
    throw new Error('Exam results read failed.');
  }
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
  let resultRows: unknown;
  try {
    resultRows = await selectWithColumnFallback(
      (columns) => middleSchoolOnly(supabase
        .from('student_exam_results')
        .select(columns))
        .eq('organization_id', actor.organizationId)
        .eq('import_id', importId)
        .limit(1000),
      RESULT_COLUMNS_EXTENDED,
      RESULT_COLUMNS_BASE,
    );
  } catch (error) {
    if (error instanceof ExamResultsRequestError) throw error;
    throw new Error('Exam result ranking cohort read failed.');
  }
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
  const {data: profiles, error: profileError} = await middleSchoolOnly(supabase
    .from('students')
    .select('id,class_id'))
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
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const importId = randomUUID();
  const pdfPath = pdfObjectPath(actor, importId);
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

function parseEditablePdfPreviewRows(value: unknown): ExamResultPdfPreviewRow[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 1000) {
    throw new ExamResultsRequestError('PDF satırları geçersiz veya izin verilen sınırı aşıyor.', 400);
  }
  return value.map((entry, index) => {
    if (!isRecord(entry)) throw new ExamResultsRequestError(`PDF satırı ${index + 1} geçersiz.`, 400);
    if (!Array.isArray(entry.subjects) || entry.subjects.length === 0 || entry.subjects.length > 30) {
      throw new ExamResultsRequestError(`PDF satırı ${index + 1} dersleri geçersiz.`, 400);
    }
    const subjects = entry.subjects.map((subjectValue) => {
      if (!isRecord(subjectValue)) throw new ExamResultsRequestError(`PDF satırı ${index + 1} ders verisi geçersiz.`, 400);
      const subjectId = requiredText(subjectValue.subjectId, 'Ders kimliği', 120);
      const subjectName = requiredText(subjectValue.subjectName, 'Ders adı', 120);
      const correctNum = (() => {
        const n = typeof subjectValue.correct === 'number' ? subjectValue.correct : Number(subjectValue.correct);
        if (!Number.isSafeInteger(n) || n < 0 || n > 200) throw new ExamResultsRequestError(`${subjectName} doğru değeri geçersiz.`, 400);
        return n;
      })();
      const incorrectNum = (() => {
        const n = typeof subjectValue.incorrect === 'number' ? subjectValue.incorrect : Number(subjectValue.incorrect);
        if (!Number.isSafeInteger(n) || n < 0 || n > 200) throw new ExamResultsRequestError(`${subjectName} yanlış değeri geçersiz.`, 400);
        return n;
      })();
      const questionCount = parseOptionalQuestionCount(subjectValue.questionCount);
      const limit = questionCount;
      if (limit !== undefined && correctNum + incorrectNum > limit) {
        throw new ExamResultsRequestError(`${subjectName} için doğru + yanlış soru sayısını aşamaz.`, 400);
      }
      return {subjectId, subjectName, correct: correctNum, incorrect: incorrectNum, ...(questionCount ? {questionCount} : {})};
    });
    const rowIndex = Number.isSafeInteger(entry.index) ? (entry.index as number) : index + 1;
    const studentLabel = requiredText(entry.studentLabel ?? entry.studentName ?? `Satır ${rowIndex}`, 'Öğrenci etiketi', 300);
    const studentName = requiredText(entry.studentName ?? studentLabel, 'Öğrenci adı', 300);
    const studentNumber = typeof entry.studentNumber === 'string' && entry.studentNumber.trim()
      ? entry.studentNumber.trim().toLocaleUpperCase('tr-TR')
      : undefined;
    const matchedStudentId = typeof entry.matchedStudentId === 'string' && entry.matchedStudentId.trim()
      ? entry.matchedStudentId.trim().slice(0, 100) : undefined;
    const matchedStudentName = typeof entry.matchedStudentName === 'string' ? entry.matchedStudentName.trim().slice(0, 300) : undefined;
    const excluded = entry.excluded === true;
    const manuallyCorrected = entry.manuallyCorrected === true;
    const correctedFields = Array.isArray(entry.correctedFields)
      ? entry.correctedFields.filter((f): f is string => typeof f === 'string').slice(0, 50)
      : undefined;
    const correctionReason = typeof entry.correctionReason === 'string' && entry.correctionReason.trim()
      ? entry.correctionReason.trim().slice(0, 500)
      : undefined;
    const warning = typeof entry.warning === 'string' ? entry.warning.slice(0, 500) : undefined;
    return {
      index: rowIndex,
      studentLabel,
      studentName,
      ...(studentNumber ? {studentNumber} : {}),
      subjects,
      ...(matchedStudentId ? {matchedStudentId} : {}),
      ...(matchedStudentName ? {matchedStudentName} : {}),
      ...(excluded ? {excluded: true} : {}),
      ...(manuallyCorrected ? {manuallyCorrected: true, correctedFields} : {}),
      ...(correctionReason ? {correctionReason} : {}),
      ...(warning ? {warning} : {}),
    } satisfies ExamResultPdfPreviewRow;
  });
}

function pdfPreviewCounts(rows: ExamResultPdfPreviewRow[]) {
  const included = rows.filter((row) => !row.excluded);
  return {
    matchedCount: included.filter((row) => row.matchedStudentId).length,
    pendingCount: included.filter((row) => !row.matchedStudentId).length,
    excludedCount: rows.length - included.length,
  };
}

export async function previewExamResultPdf(
  sessionUserId: string,
  input: {title?: unknown; examDate?: unknown; pages: unknown; importId?: unknown; pdfSha256?: unknown},
): Promise<ExamResultPdfPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const providedTitle = optionalPreviewText(input.title, 'Deneme adı', 120);
  let providedExamDate: string | undefined;
  if (input.examDate !== undefined && input.examDate !== null && input.examDate !== '') {
    providedExamDate = parseExamDate(input.examDate);
  }
  const importId = typeof input.importId === 'string' && UUID_PATTERN.test(input.importId) ? input.importId : randomUUID();
  const sourcePdfSha256 = typeof input.pdfSha256 === 'string' ? input.pdfSha256.trim().toLowerCase() : undefined;
  if (sourcePdfSha256 && !/^[0-9a-f]{64}$/.test(sourcePdfSha256)) {
    throw new ExamResultsRequestError('PDF kaynak dosya özeti geçerli değil.', 400);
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
      subjects: row.subjects.map((subject) => {
        const qc = (subject as {questionCount?: number}).questionCount;
        return {
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          correct: subject.correct,
          incorrect: subject.incorrect,
          ...(qc ? {questionCount: qc} : {}),
        };
      }),
      ...(matchedStudent ? {matchedStudentId: matchedStudent.id, matchedStudentName: matchedStudent.fullName} : {}),
      ...(warning ? {warning} : {}),
    };
  });

  const detectedExamName = parsedDocument.detectedExamName || metadata.detectedExamName;
  const detectedExamDate = parsedDocument.detectedExamDate || metadata.detectedExamDate;
  const title = providedTitle || detectedExamName || 'PDF Deneme';
  const examDate = providedExamDate || detectedExamDate || '1970-01-01';
  const claims: PdfPreviewClaims = {
    importId,
    organizationId: actor.organizationId,
    actorId: actor.id,
    ...(assessmentRequest() ? {educationLevel: examLevel()} : {}),
    title: title.slice(0, 120),
    examDate,
    contentHash: canonicalPdfPreviewHash(title.slice(0, 120), examDate, rows),
    replayKey: randomUUID(),
    expiresAt: Date.now() + EXCEL_PREVIEW_TTL_MS,
    ...(sourcePdfSha256 ? {sourcePdfSha256} : {}),
    sourceRowIds: rows.map(pdfSourceRowId),
  };
  const counts = pdfPreviewCounts(rows);
  return {
    previewToken: createPdfPreviewToken(claims),
    ...(detectedExamName ? {detectedExamName} : {}),
    ...(detectedExamDate ? {detectedExamDate} : {}),
    rows,
    ...counts,
  };
}

export async function revalidateExamResultPdfPreview(
  sessionUserId: string,
  input: {importId?: unknown; previewToken: unknown; title: unknown; examDate: unknown; rows: unknown; pdfSha256?: unknown; originalRows?: unknown},
): Promise<ExamResultPdfPreview> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const title = requiredText(input.title, 'Deneme adı', 120);
  const examDate = parseExamDate(input.examDate);
  const baseClaims = decodeAndVerifyPdfPreviewToken(input.previewToken, actor, title, examDate);
  const providedPdfSha256 = typeof input.pdfSha256 === 'string' ? input.pdfSha256.trim().toLowerCase() : undefined;
  if (providedPdfSha256) {
    if (!/^[0-9a-f]{64}$/.test(providedPdfSha256)) {
      throw new ExamResultsRequestError('PDF kaynak dosya özeti geçerli değil.', 400);
    }
    if (baseClaims.sourcePdfSha256 && baseClaims.sourcePdfSha256 !== providedPdfSha256) {
      throw new ExamResultsRequestError('Farklı PDF dosyasına ait düzeltme önizlemesi kullanıldı.', 409);
    }
  }
  // Allow rebinding corrected preview to a concrete upload importId at save time (same actor/org/title/date/rows).
  const importId = typeof input.importId === 'string' && UUID_PATTERN.test(input.importId) ? input.importId : baseClaims.importId;
  const originalRows = parseEditablePdfPreviewRows(input.originalRows);
  const rows = parseEditablePdfPreviewRows(input.rows);
  if (baseClaims.contentHash !== canonicalPdfPreviewHash(title, examDate, originalRows)) {
    throw new ExamResultsRequestError('Orijinal PDF satırları imzalı önizlemeyle eşleşmiyor.', 409);
  }
  assertExactSourceRowIds(
    baseClaims.sourceRowIds,
    originalRows.map(pdfSourceRowId),
    rows.map(pdfSourceRowId),
    'Düzeltilmiş PDF satırları orijinal önizleme satırlarıyla eşleşmiyor.',
  );
  const [students, activeSubjects] = await Promise.all([
    activeOrganizationStudents(actor.organizationId),
    activeOrganizationSubjects(actor.organizationId),
  ]);
  assertPdfSubjectsBelongToOrganization(originalRows, activeSubjects);
  assertPdfSubjectsBelongToOrganization(rows, activeSubjects);
  const originalRowsById = new Map(originalRows.map((row) => [pdfSourceRowId(row), row]));
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const activeSubjectsById = new Map(activeSubjects.map((subject) => [subject.id, subject]));
  const seenMatchedStudentIds = new Set<string>();
  const normalizedRows = rows.map((row) => {
    const original = originalRowsById.get(pdfSourceRowId(row));
    if (!original) throw new ExamResultsRequestError('PDF kaynak satırı bulunamadı.', 409);
    const originalSubjectIds = new Set(original.subjects.map((subject) => subject.subjectId));
    const revisedSubjectIds = new Set(row.subjects.map((subject) => subject.subjectId));
    if (originalSubjectIds.size !== original.subjects.length
      || revisedSubjectIds.size !== row.subjects.length
      || originalSubjectIds.size !== revisedSubjectIds.size
      || [...originalSubjectIds].some((id) => !revisedSubjectIds.has(id))) {
      throw new ExamResultsRequestError(`${row.studentLabel} satırındaki dersler orijinal PDF önizlemesiyle uyuşmuyor.`, 409);
    }
    if (row.matchedStudentId && !studentsById.has(row.matchedStudentId)) {
      throw new ExamResultsRequestError(`${row.studentLabel} satırındaki öğrenci eşleştirmesi bu kurumda geçerli değil.`, 400);
    }
    if (row.matchedStudentId) {
      if (seenMatchedStudentIds.has(row.matchedStudentId)) {
        throw new ExamResultsRequestError('Aynı öğrenci bir içe aktarmada birden fazla PDF satırına eşleştirilemez.', 409);
      }
      seenMatchedStudentIds.add(row.matchedStudentId);
    }
    if ((row.manuallyCorrected || row.excluded) && !row.correctionReason?.trim()) {
      throw new ExamResultsRequestError(`${row.studentLabel} satırı için düzeltme nedeni zorunludur.`, 400);
    }
    const changedFields = pdfChangedFields(original, row);
    const previousFields = original.manuallyCorrected ? original.correctedFields ?? [] : [];
    const correctedFields = [...new Set([...previousFields, ...changedFields])].sort();
    const manuallyCorrected = correctedFields.length > 0 || original.manuallyCorrected === true;
    const correctionReason = changedFields.length > 0 ? row.correctionReason : original.correctionReason;
    if ((manuallyCorrected || row.excluded) && !correctionReason?.trim()) {
      throw new ExamResultsRequestError(`${row.studentLabel} satırı için düzeltme nedeni zorunludur.`, 400);
    }
    const matched = row.matchedStudentId ? studentsById.get(row.matchedStudentId) : undefined;
    if (!row.excluded) {
      for (const subject of row.subjects) {
        if (subject.questionCount === undefined) {
          throw new ExamResultsRequestError(`${row.studentLabel} satırında ${subject.subjectName} soru sayısı doğrulanmalıdır.`, 400);
        }
      }
    }
    for (const subject of row.subjects) {
      const limit = subject.questionCount;
      if (limit !== undefined && subject.correct + subject.incorrect > limit) {
        throw new ExamResultsRequestError(`${subject.subjectName} için doğru + yanlış soru sayısını aşamaz.`, 400);
      }
    }
    const subjects = row.subjects.map((subject) => {
      const activeSubject = activeSubjectsById.get(subject.subjectId);
      if (!activeSubject) {
        throw new ExamResultsRequestError(`${row.studentLabel} satırındaki ders kurumda etkin değil.`, 409);
      }
      return {...subject, subjectName: activeSubject.name};
    });
    return {
      ...row,
      subjects,
      ...(matched ? {matchedStudentName: matched.fullName} : row.matchedStudentId ? {} : {matchedStudentName: undefined}),
      ...(manuallyCorrected ? {manuallyCorrected: true, correctedFields} : {}),
      ...(correctionReason ? {correctionReason} : {}),
    };
  });
  const claims: PdfPreviewClaims = {
    importId,
    organizationId: actor.organizationId,
    actorId: actor.id,
    ...(assessmentRequest() ? {educationLevel: examLevel()} : {}),
    title,
    examDate,
    contentHash: canonicalPdfPreviewHash(title, examDate, normalizedRows),
    replayKey: baseClaims.replayKey,
    expiresAt: Date.now() + EXCEL_PREVIEW_TTL_MS,
    corrected: true,
    ...(providedPdfSha256 ? {sourcePdfSha256: providedPdfSha256} : baseClaims.sourcePdfSha256 ? {sourcePdfSha256: baseClaims.sourcePdfSha256} : {}),
    sourceRowIds: baseClaims.sourceRowIds ?? normalizedRows.map(pdfSourceRowId),
  };
  const counts = pdfPreviewCounts(normalizedRows);
  return {
    previewToken: createPdfPreviewToken(claims),
    rows: normalizedRows,
    ...counts,
  };
}

export async function processExamResultPdf(
  sessionUserId: string,
  input: {importId: unknown; title: unknown; examDate: unknown; previewToken?: unknown; rows?: unknown; pdfSha256?: unknown},
): Promise<ExamResultImportSummary> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const importId = requiredText(input.importId, 'Yükleme kimliği', 36);
  if (!UUID_PATTERN.test(importId)) {
    throw new ExamResultsRequestError('Yükleme kimliği geçerli değil.', 400);
  }
  const providedTitle = typeof input.title === 'string' ? input.title.trim() : '';
  const providedExamDate = typeof input.examDate === 'string' ? input.examDate.trim() : '';
  const pdfPath = pdfObjectPath(actor, importId);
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
    const actualPdfSha256 = createHash('sha256').update(bytes).digest('hex');

    // Corrected, server-revalidated preview flow (signed token binds actor/org/import/title/date and corrected rows)
    if (input.previewToken !== undefined && input.previewToken !== null && input.rows !== undefined) {
      const resolvedTitle = requiredText(providedTitle || undefined, 'Deneme adı', 120);
      const resolvedExamDate = parseExamDate(providedExamDate || undefined);
      const claims = decodeAndVerifyPdfPreviewToken(input.previewToken, actor, resolvedTitle, resolvedExamDate);
      if (claims.importId !== importId) {
        throw new ExamResultsRequestError('PDF önizlemesi bu yükleme için geçerli değil.', 409);
      }
      if (!claims.corrected) {
        throw new ExamResultsRequestError('Düzeltilmiş PDF kaydı için doğrulanmış önizleme gerekli.', 409);
      }
      if (typeof input.pdfSha256 === 'string'
        && input.pdfSha256.trim().toLowerCase() !== actualPdfSha256) {
        throw new ExamResultsRequestError('PDF dosyası önizleme kaynağıyla eşleşmiyor.', 409);
      }
      if (claims.sourcePdfSha256 !== actualPdfSha256) {
        throw new ExamResultsRequestError('Farklı PDF dosyasına ait düzeltilmiş satır kaydedilemez.', 409);
      }
      const correctedRows = parseEditablePdfPreviewRows(input.rows);
      if (claims.contentHash !== canonicalPdfPreviewHash(resolvedTitle, resolvedExamDate, correctedRows)) {
        throw new ExamResultsRequestError('Düzeltilmiş PDF önizlemesi sunucu doğrulamasını geçemedi; yeniden önizleyin.', 409);
      }
      const students = await activeOrganizationStudents(actor.organizationId);
      const studentsById = new Map(students.map((student) => [student.id, student]));
      const databaseRows: Array<Record<string, unknown>> = [];
      const canonicalRows: ParsedExamPdfRow[] = [];
      const seenMatchedStudentIds = new Set<string>();
      const submittedSourceRowIds = correctedRows.map(pdfSourceRowId);
      assertExactSourceRowIds(
        claims.sourceRowIds,
        claims.sourceRowIds ?? [],
        submittedSourceRowIds,
        'Düzeltilmiş satırlar orijinal PDF satırlarıyla eşleşmiyor.',
      );
      for (const row of correctedRows) {
        if (row.excluded) {
          databaseRows.push({
            student_label: row.studentLabel.slice(0, 300),
            student_number: row.studentNumber ?? null,
            student_id: null,
            subject_scores: row.subjects.map((subject) => ({
              subject_id: subject.subjectId,
              subject_name: subject.subjectName,
              correct: subject.correct,
              incorrect: subject.incorrect,
              ...(subject.questionCount ? {question_count: subject.questionCount} : {}),
            })),
            excluded: true,
            manually_corrected: true,
            corrected_by: actor.id,
            corrected_at: new Date().toISOString(),
            manual_correction: {
              source: 'PDF',
              sourceRowId: pdfSourceRowId(row),
              sourcePdfSha256: actualPdfSha256,
              correctedFields: row.correctedFields ?? ['excluded'],
              correctionReason: row.correctionReason ?? null,
              excluded: true,
            },
          });
          continue;
        }
        if (row.matchedStudentId && !studentsById.has(row.matchedStudentId)) {
          throw new ExamResultsRequestError(`${row.studentLabel} satırındaki öğrenci eşleştirmesi bu kurumda geçerli değil.`, 400);
        }
        if (row.matchedStudentId) {
          if (seenMatchedStudentIds.has(row.matchedStudentId)) {
            throw new ExamResultsRequestError('Aynı öğrenci bir içe aktarmada birden fazla PDF satırına eşleştirilemez.', 409);
          }
          seenMatchedStudentIds.add(row.matchedStudentId);
        }
        if ((row.manuallyCorrected || row.excluded) && !row.correctionReason?.trim()) {
          throw new ExamResultsRequestError(`${row.studentLabel} satırı için düzeltme nedeni zorunludur.`, 400);
        }
        for (const subject of row.subjects) {
          if (subject.questionCount === undefined) {
            throw new ExamResultsRequestError(`${row.studentLabel} satırında ${subject.subjectName} soru sayısı doğrulanmalıdır.`, 400);
          }
        }
        for (const subject of row.subjects) {
          const limit = subject.questionCount;
          if (limit !== undefined && subject.correct + subject.incorrect > limit) {
            throw new ExamResultsRequestError(`${subject.subjectName} için doğru + yanlış soru sayısını aşamaz.`, 400);
          }
        }
        const manualCorrection = row.manuallyCorrected
          ? {
              manuallyCorrected: true,
              source: 'PDF',
              sourceRowId: pdfSourceRowId(row),
              sourcePdfSha256: actualPdfSha256,
              fields: Array.isArray(row.correctedFields) ? row.correctedFields : [],
              correctionReason: row.correctionReason ?? null,
            }
          : null;
        const matchedStudent = row.matchedStudentId ? studentsById.get(row.matchedStudentId) : undefined;
        databaseRows.push({
          student_label: row.studentLabel.slice(0, 300),
          student_number: row.studentNumber ?? (matchedStudent?.studentNumber ?? null),
          student_id: row.matchedStudentId ?? null,
          subject_scores: row.subjects.map((subject) => ({
            subject_id: subject.subjectId,
            subject_name: subject.subjectName,
            correct: subject.correct,
            incorrect: subject.incorrect,
            ...(subject.questionCount ? {question_count: subject.questionCount} : {}),
          })),
          ...(manualCorrection ? {
            manually_corrected: true,
            corrected_by: actor.id,
            corrected_at: new Date().toISOString(),
            manual_correction: manualCorrection,
          } : {}),
        });
        canonicalRows.push({
          studentLabel: row.studentLabel,
          studentName: row.studentName,
          ...(row.studentNumber ? {studentNumber: row.studentNumber} : {}),
          subjects: row.subjects.map((s) => ({subjectId: s.subjectId, subjectName: s.subjectName, correct: s.correct, incorrect: s.incorrect})),
        });
      }
      const resultSha256 = canonicalExamResultHash(resolvedTitle, resolvedExamDate, canonicalRows);
      const summary = await saveExamResultImport({
        importId,
        organizationId: actor.organizationId,
        title: resolvedTitle,
        examDate: resolvedExamDate,
        pdfPath,
        source: {kind: 'PDF', sha256: actualPdfSha256},
        contentSha256: resultSha256,
        createdBy: actor.id,
        rows: databaseRows,
        duplicateError: 'Bu PDF veya deneme sonuçları daha önce yüklenmiş.',
        previewReplayKey: claims.replayKey,
        previewExpiresAt: claims.expiresAt,
      });
      stored = true;
      return summary;
    }

    // Original secure flow: re-parse from uploaded storage
    const [pages, students, subjects] = await Promise.all([
      extractExamPdfPages(bytes.slice()),
      activeOrganizationStudents(actor.organizationId),
      activeOrganizationSubjects(actor.organizationId),
    ]);
    const parsedDocument = parseExamResultsPdfPages(pages, subjects);
    assertParsedPdfRowSubjectLimits(parsedDocument.rows);
    const parsedRows: ParsedExamPdfRow[] = parsedDocument.rows;
    // Match the edited fields signed at preview. Keep document precedence for legacy imports without a preview.
    const hasPreview = input.previewToken !== undefined && input.previewToken !== null;
    const resolvedTitle = requiredText(
      hasPreview ? providedTitle || parsedDocument.detectedExamName : parsedDocument.detectedExamName || providedTitle,
      'Deneme adı',
      120,
    );
    const resolvedExamDate = parseExamDate(
      hasPreview ? providedExamDate || parsedDocument.detectedExamDate : parsedDocument.detectedExamDate || providedExamDate,
    );
    const previewClaims = hasPreview
      ? decodeAndVerifyPdfPreviewToken(input.previewToken, actor, resolvedTitle, resolvedExamDate)
      : undefined;
    if (previewClaims?.corrected) {
      throw new ExamResultsRequestError('Düzeltilmiş PDF kaydı için doğrulanmış satırlar gereklidir.', 409);
    }
    if (previewClaims && previewClaims.sourcePdfSha256 !== actualPdfSha256) {
      throw new ExamResultsRequestError('Yüklenen PDF önizleme kaynağıyla eşleşmiyor.', 409);
    }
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
      source: {kind: 'PDF', sha256: actualPdfSha256},
      contentSha256: resultSha256,
      createdBy: actor.id,
      rows,
      duplicateError: 'Bu PDF veya deneme sonuçları daha önce yüklenmiş.',
      ...(previewClaims ? {
        previewReplayKey: previewClaims.replayKey,
        previewExpiresAt: previewClaims.expiresAt,
      } : {}),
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
    import_id: value.import_id,
    organization_id: value.organization_id,
    student_id: 'pending',
    title: value.title,
    exam_date: value.exam_date,
    subject_scores: value.subject_scores,
    created_at: value.created_at,
  }, value.organization_id as string, 'pending');
  const manuallyCorrected = value.corrected_by != null || value.manual_correction != null;
  return {
    id: value.id,
    importId: value.import_id,
    title: result.title,
    examDate: result.examDate,
    studentLabel: value.student_label,
    subjects: result.subjects,
    ...(manuallyCorrected ? {manuallyCorrected: true} : {}),
  };
}

export async function listExamResultReviewRows(sessionUserId: string): Promise<ExamResultReviewRow[]> {
  requireStagingPreview();
  const actor = await requireSupabaseAdminActor(sessionUserId);
  let data: unknown;
  try {
    data = await selectWithColumnFallback(
      (columns) => middleSchoolOnly(getSupabaseServerClient()
        .from('exam_result_import_rows')
        .select(columns))
        .eq('organization_id', actor.organizationId)
        .eq('status', 'NEEDS_REVIEW')
        .order('created_at', {ascending: true})
        .limit(500),
      REVIEW_ROW_COLUMNS_EXTENDED,
      REVIEW_ROW_COLUMNS_BASE,
    );
  } catch (error) {
    if (error instanceof ExamResultsRequestError) throw error;
    throw new Error('Exam result review queue lookup failed.');
  }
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
  await requireMiddleSchoolRecord('exam_result_import_rows',actor.organizationId,pendingRowId);
  await activeStudentForOrganization(actor.organizationId, selectedStudentId);
  const {data: resultId, error} = await assessmentRpc('exam-approve', 'approve_exam_result_import_row', {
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
  let data: unknown;
  try {
    data = await selectWithColumnFallback(
      (columns) => middleSchoolOnly(getSupabaseServerClient()
        .from('student_exam_results')
        .select(columns))
        .eq('organization_id', actor.organizationId)
        .eq('student_id', selectedStudentId)
        .eq('id', resultId)
        .single(),
      RESULT_COLUMNS_EXTENDED,
      RESULT_COLUMNS_BASE,
    );
  } catch (error) {
    if (error instanceof ExamResultsRequestError) throw error;
    throw new Error('Approved exam result lookup failed.');
  }
  if (!data) throw new Error('Approved exam result lookup failed.');
  return mapExamResult(data, actor.organizationId, selectedStudentId);
}

