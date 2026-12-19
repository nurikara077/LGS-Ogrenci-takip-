import {taskAllowsStudyPages} from './studyTaskPageScope.js';
import type {StudyRecord} from '../../src/types.js';
import {createSupabaseStudyRecordId, isSupabaseStudyRecordId} from '../../src/utils/studyRecordIds.js';
import {listAuthorizedStudentResourceAssignments} from './studentResourceAssignments.js';
import {getSupabaseServerClient} from './supabase.js';
import {legacyHomeworkSubmitEnabled, testHomeworkSchemaReady} from './testHomeworkFeature.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';
import {getAuthorizedTeacherStudentScope} from './supabaseTeacherStudentRelations.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';

const STUDY_RECORD_COLUMNS = [
  'id',
  'organization_id',
  'student_id',
  'resource_id',
  'task_id',
  'studied_on',
  'start_page',
  'end_page',
  'duration_minutes',
  'actual_question_count',
  'notes',
  'is_deleted',
  'deleted_at',
  'created_at',
  'updated_at',
].join(',');
const studyColumns = () => testHomeworkSchemaReady() ? STUDY_RECORD_COLUMNS + ',subject_id' : STUDY_RECORD_COLUMNS;
const PAGE_SIZE = 100;

type Row = Record<string, unknown>;
type StudyRecordRow = {
  id: string;
  subject_id?: string | null;
  organization_id: string;
  student_id: string;
  resource_id: string | null;
  task_id: string | null;
  studied_on: string;
  start_page: number | null;
  end_page: number | null;
  duration_minutes: number | null;
  actual_question_count: number;
  notes: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
};

export class SupabaseStudyRecordError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404,
  ) {
    super(message);
    this.name = 'SupabaseStudyRecordError';
  }
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isStudyRecordRow(value: unknown): value is StudyRecordRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.organization_id === 'string'
    && typeof value.student_id === 'string'
    && isNullableString(value.resource_id)
    && isNullableString(value.task_id)
    && typeof value.studied_on === 'string'
    && isNullableNumber(value.start_page)
    && isNullableNumber(value.end_page)
    && isNullableNumber(value.duration_minutes)
    && typeof value.actual_question_count === 'number'
    && isNullableString(value.notes)
    && typeof value.is_deleted === 'boolean'
    && isNullableString(value.deleted_at)
    && typeof value.created_at === 'string';
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new SupabaseStudyRecordError(`${name} is required.`, 400);
  }
  return value.trim();
}

function optionalText(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new SupabaseStudyRecordError(`${name} is invalid.`, 400);
  return value.trim() || null;
}

function dateOnly(value: unknown, name: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new SupabaseStudyRecordError(`${name} must be a YYYY-MM-DD calendar date.`, 400);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new SupabaseStudyRecordError(`${name} must be a valid YYYY-MM-DD calendar date.`, 400);
  }
  return value;
}

function optionalInteger(value: unknown, name: string, minimum: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum) {
    throw new SupabaseStudyRecordError(`${name} must be an integer greater than or equal to ${minimum}.`, 400);
  }
  return value;
}

export function mapRow(value: unknown): StudyRecord {
  if (!isStudyRecordRow(value)) {
    throw new Error('Supabase returned an invalid study record.');
  }
  const recordDate = dateOnly(value.studied_on, 'studied_on');
  return {
    id: value.id,
    dailyTaskId: value.task_id ?? undefined,
    studentId: value.student_id,
    ...(typeof value.subject_id === 'string' ? {subjectId: value.subject_id} : {}),
    resourceId: value.resource_id ?? undefined,
    recordDate,
    actualQuestionCount: value.actual_question_count,
    actualDurationMinutes: value.duration_minutes ?? 0,
    completedStartPage: value.start_page ?? undefined,
    completedEndPage: value.end_page ?? undefined,
    studentNotes: value.notes ?? undefined,
    isDeleted: value.is_deleted,
    deletedAt: value.deleted_at ?? undefined,
    createdAt: value.created_at,
  };
}

async function activeStudent(actor: SupabaseActor, studentId: string): Promise<Row> {
  let query = getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,class_id,is_active')
    .eq('id', studentId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true);
  if (actor.role === 'STUDENT') query = query.eq('user_id', actor.id);
  const {data, error} = await query.maybeSingle();
  if (error) throw new Error('Study record student lookup failed.');
  if (!isRecord(data) || data.id !== studentId || data.organization_id !== actor.organizationId
    || data.is_active !== true) {
    throw new SupabaseStudyRecordError('Student is not active in the actor organization.', 403);
  }
  return data;
}

async function teacherScope(actor: SupabaseActor): Promise<{teacherId: string; studentIds: Set<string>}> {
  const [relationScope, classRelations] = await Promise.all([
    getAuthorizedTeacherStudentScope(actor),
    teacherClassRelationsForTeacherRead(actor),
  ]);
  const teacher = relationScope.teacherProfile;
  if (!teacher) throw new SupabaseStudyRecordError('Active teacher profile was not found.', 403);
  const studentIds = new Set(
    relationScope.relations
      .filter((relation) => relation.isActive && relation.organizationId === actor.organizationId
        && relation.teacherId === teacher.id)
      .map((relation) => relation.studentId),
  );
  const classIds = [...new Set(classRelations
    .filter((relation) => relation.organizationId === actor.organizationId
      && relation.isActive !== false && relation.teacherId === teacher.id)
    .map((relation) => relation.classId))];
  if (classIds.length) {
    const {data, error} = await getSupabaseServerClient()
      .from('students')
      .select('id,organization_id,class_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('class_id', classIds);
    if (error) throw new Error('Study record teacher class scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher student scope.');
    for (const student of data) {
      if (isRecord(student) && typeof student.id === 'string'
        && student.organization_id === actor.organizationId) studentIds.add(student.id);
    }
  }
  return {teacherId: teacher.id, studentIds};
}

async function actorStudentIds(actor: SupabaseActor): Promise<Set<string> | undefined> {
  if (actor.role === 'ADMIN') return undefined;
  if (actor.role === 'STUDENT') {
    const {data, error} = await getSupabaseServerClient()
      .from('students')
      .select('id,organization_id,user_id,is_active')
      .eq('user_id', actor.id)
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .maybeSingle();
    if (error) throw new Error('Study record student scope lookup failed.');
    if (!isRecord(data) || typeof data.id !== 'string' || data.organization_id !== actor.organizationId
      || data.user_id !== actor.id || data.is_active !== true) {
      throw new SupabaseStudyRecordError('Active student profile was not found.', 403);
    }
    return new Set([data.id]);
  }
  return (await teacherScope(actor)).studentIds;
}

async function findRecord(actor: SupabaseActor, id: string): Promise<Row> {
  const {data, error} = await getSupabaseServerClient()
    .from('study_records')
    .select(studyColumns())
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .maybeSingle();
  if (error) throw new Error('Study record lookup failed.');
  if (!isRecord(data) || data.id !== id || data.organization_id !== actor.organizationId
    || data.is_deleted !== false) {
    throw new SupabaseStudyRecordError('Study record was not found in the actor organization.', 404);
  }
  return data;
}

async function authorizeTask(actor: SupabaseActor, taskId: string, studentId: string): Promise<Row> {
  const {data, error} = await getSupabaseServerClient()
    .from('tasks')
    .select('id,organization_id,student_id,teacher_id,resource_id,subject_id,start_page,end_page,verification_status,is_deleted,task_type')
    .eq('id', taskId)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .maybeSingle();
  if (error) throw new Error('Study record task lookup failed.');
  if (!isRecord(data) || data.id !== taskId || data.organization_id !== actor.organizationId
    || data.student_id !== studentId || data.is_deleted !== false) {
    throw new SupabaseStudyRecordError('Task is not available for this student in the actor organization.', 403);
  }
  if (actor.role === 'TEACHER') {
    const scope = await teacherScope(actor);
    if (data.teacher_id !== scope.teacherId || !scope.studentIds.has(studentId)) {
      throw new SupabaseStudyRecordError('Teacher is not authorized for this task.', 403);
    }
  }
  if (actor.role === 'STUDENT' && data.verification_status === 'VERIFIED') {
    throw new SupabaseStudyRecordError('Verified tasks cannot receive student study records.', 403);
  }
  return data;
}

async function validateResource(
  actor: SupabaseActor,
  resourceId: string,
  studentId: string,
  task?: Row,
  startPage?: number | null,
  endPage?: number | null,
): Promise<void> {
  const {data, error} = await getSupabaseServerClient()
    .from('resources')
    .select('id,organization_id,is_archived,is_deleted')
    .eq('id', resourceId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (error) throw new Error('Study record resource lookup failed.');
  if (!isRecord(data) || data.id !== resourceId || data.organization_id !== actor.organizationId
    || data.is_archived === true || data.is_deleted === true
    || (task && task.resource_id !== null && task.resource_id !== resourceId)) {
    throw new SupabaseStudyRecordError('Resource is not available for this student in the actor organization.', 403);
  }
  if (actor.role === 'STUDENT') {
    const assignments = await listAuthorizedStudentResourceAssignments(actor.id);
    if (!assignments.some((assignment) => assignment.organizationId === actor.organizationId
      && assignment.studentId === studentId && assignment.resourceId === resourceId
      && assignment.isActive) && !taskAllowsStudyPages(task, resourceId, studentId, startPage, endPage)) {
      throw new SupabaseStudyRecordError('Bu kitap size atanmamış veya seçilen sayfalar ödev kapsamının dışında. Öğretmeninizle iletişime geçin.', 403);
    }
  }
}

function validatePageRange(startPage: number | null, endPage: number | null): void {
  if (startPage !== null && endPage !== null && endPage < startPage) {
    throw new SupabaseStudyRecordError('endPage must be greater than or equal to startPage.', 400);
  }
}

function mapPatch(input: unknown): Row {
  if (!isRecord(input)) throw new SupabaseStudyRecordError('Study record updates are required.', 400);
  const allowed = new Set([
    'recordDate', 'actualQuestionCount', 'actualDurationMinutes',
    'completedStartPage', 'completedEndPage', 'studentNotes',
  ]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    throw new SupabaseStudyRecordError('Study record identity and ownership fields cannot be changed.', 400);
  }
  const patch: Row = {updated_at: new Date().toISOString()};
  if (Object.hasOwn(input, 'recordDate')) {
    const value = dateOnly(input.recordDate, 'recordDate');
    patch.studied_on = value;
  }
  if (Object.hasOwn(input, 'actualQuestionCount')) {
    const value = optionalInteger(input.actualQuestionCount, 'actualQuestionCount', 0);
    if (value === null) throw new SupabaseStudyRecordError('actualQuestionCount is required.', 400);
    patch.actual_question_count = value;
  }
  if (Object.hasOwn(input, 'actualDurationMinutes')) {
    const value = optionalInteger(input.actualDurationMinutes, 'actualDurationMinutes', 0);
    patch.duration_minutes = value;
  }
  for (const [field, column] of [
    ['completedStartPage', 'start_page'],
    ['completedEndPage', 'end_page'],
  ] as const) {
    if (Object.hasOwn(input, field)) {
      const value = optionalInteger(input[field], field, 1);
      patch[column] = value;
    }
  }
  if (Object.hasOwn(input, 'studentNotes')) {
    const value = optionalText(input.studentNotes, 'studentNotes');
    patch.notes = value;
  }
  return patch;
}

export async function listSupabaseStudyRecords(sessionUserId: string): Promise<StudyRecord[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const teacher = actor.role === 'TEACHER' ? await teacherScope(actor) : undefined;
  const scope = teacher?.studentIds ?? await actorStudentIds(actor);
  if (scope && scope.size === 0) return [];
  const records: StudyRecord[] = [];
  const supabase = getSupabaseServerClient();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from('study_records')
      .select(studyColumns())
      .eq('organization_id', actor.organizationId)
      .eq('is_deleted', false)
      .order('studied_on')
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (scope) query = query.in('student_id', [...scope]);
    const {data, error} = await query;
    if (error) throw new Error('Study records read failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid study record list.');
    const rawRows: unknown[] = data;
    let rows: Row[] = rawRows.filter(isRecord);
    if (actor.role === 'TEACHER') {
      const taskIds = [...new Set(rows.map((row) => row.task_id).filter((id): id is string => typeof id === 'string'))];
      const authorizedTasks = new Set<string>();
      if (taskIds.length) {
        const {data: tasks, error: taskError} = await supabase
          .from('tasks')
          .select('id')
          .eq('organization_id', actor.organizationId)
          .eq('teacher_id', teacher?.teacherId)
          .eq('is_deleted', false)
          .in('id', taskIds);
        if (taskError) throw new Error('Study record teacher task scope lookup failed.');
        if (!Array.isArray(tasks)) throw new Error('Supabase returned an invalid teacher task scope.');
        for (const task of tasks) {
          if (isRecord(task) && typeof task.id === 'string') authorizedTasks.add(task.id);
        }
      }
      rows = rows.filter((row) => scope?.has(String(row.student_id))
        && (row.task_id === null || authorizedTasks.has(String(row.task_id))));
    }
    records.push(...rows.map(mapRow));
    if (data.length < PAGE_SIZE) return records;
  }
}

export async function getSupabaseStudyRecord(
  sessionUserId: string,
  recordId: string,
): Promise<StudyRecord> {
  const actor = await requireSupabaseActor(sessionUserId);
  const id = requiredText(recordId, 'id');
  const row = await findRecord(actor, id);
  const scope = await actorStudentIds(actor);
  if (scope && !scope.has(String(row.student_id))) {
    throw new SupabaseStudyRecordError('Study record was not found in the actor scope.', 404);
  }
  if (actor.role === 'TEACHER' && typeof row.task_id === 'string') {
    await authorizeTask(actor, row.task_id, String(row.student_id));
  }
  return mapRow(row);
}

export async function createSupabaseStudyRecord(
  sessionUserId: string,
  input: unknown,
): Promise<StudyRecord> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'TEACHER') throw new SupabaseStudyRecordError('Teachers cannot create student study records.', 403);
  if (!isRecord(input)) throw new SupabaseStudyRecordError('Study record data is required.', 400);
  const studentId = actor.role === 'STUDENT'
    ? String((await actorStudentIds(actor))?.values().next().value ?? '')
    : requiredText(input.studentId, 'studentId');
  if (!studentId) throw new SupabaseStudyRecordError('Active student profile was not found.', 403);
  await activeStudent(actor, studentId);

  const taskId = optionalText(input.dailyTaskId ?? input.taskId, 'taskId');
  if (taskId && actor.role === 'STUDENT' && legacyHomeworkSubmitEnabled()) {
    throw new SupabaseStudyRecordError('Çalışmayı ödev teslimi üzerinden kaydedin.', 403);
  }
  const task = taskId ? await authorizeTask(actor, taskId, studentId) : undefined;
  if (task?.task_type === 'TEST_TARGET') throw new SupabaseStudyRecordError('Test kaydını test teslimi üzerinden girin.', 403);
  let resourceId = optionalText(input.resourceId, 'resourceId');
  if (!resourceId && task && typeof task.resource_id === 'string') resourceId = task.resource_id;


  const recordDate = dateOnly(input.recordDate, 'recordDate');
  const actualQuestionCount = optionalInteger(input.actualQuestionCount, 'actualQuestionCount', 0);
  if (actualQuestionCount === null) {
    throw new SupabaseStudyRecordError('actualQuestionCount is required.', 400);
  }
  const duration = optionalInteger(input.actualDurationMinutes, 'actualDurationMinutes', 0);
  const startPage = optionalInteger(input.completedStartPage, 'completedStartPage', 1);
  const endPage = optionalInteger(input.completedEndPage, 'completedEndPage', 1);
  validatePageRange(startPage, endPage);
  if (resourceId) await validateResource(actor, resourceId, studentId, task, startPage, endPage);
  let subjectId = typeof task?.subject_id === 'string' ? task.subject_id : null;
  if (!task && resourceId && testHomeworkSchemaReady()) {
    const {data, error} = await getSupabaseServerClient().from('resources').select('subject_id')
      .eq('organization_id', actor.organizationId).eq('id', resourceId).maybeSingle();
    if (error) throw new Error('Study record subject lookup failed.');
    subjectId = typeof data?.subject_id === 'string' ? data.subject_id : null;
  }
  const requestedId = optionalText(input.id, 'id');
  const id = requestedId && isSupabaseStudyRecordId(requestedId)
    ? requestedId
    : createSupabaseStudyRecordId();
  const {data, error} = await getSupabaseServerClient()
    .from('study_records')
    .insert({
      id,
      organization_id: actor.organizationId,
      student_id: studentId,
      resource_id: resourceId,
      task_id: taskId,
      ...(testHomeworkSchemaReady() ? {subject_id: subjectId} : {}),
      studied_on: recordDate,
      start_page: startPage,
      end_page: endPage,
      duration_minutes: duration,
      actual_question_count: actualQuestionCount,
      notes: optionalText(input.studentNotes, 'studentNotes'),
      is_deleted: false,
      deleted_at: null,
    })
    .select(studyColumns())
    .single();
  if (error) throw new Error('Study record creation failed.');
  const record = mapRow(data);
  return subjectId && !record.subjectId ? {...record, subjectId} : record;
}

export async function updateSupabaseStudyRecord(
  sessionUserId: string,
  recordId: string,
  input: unknown,
): Promise<StudyRecord> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'TEACHER') throw new SupabaseStudyRecordError('Teachers cannot update student study records.', 403);
  const id = requiredText(recordId, 'id');
  const current = await findRecord(actor, id);
  let authorizedTask: Row | undefined;
  if (actor.role === 'STUDENT') {
    const ownIds = await actorStudentIds(actor);
    if (!ownIds?.has(String(current.student_id))) {
      throw new SupabaseStudyRecordError('Study record was not found in the student scope.', 404);
    }
    if (typeof current.task_id === 'string') {
      const task = await authorizeTask(actor, current.task_id, String(current.student_id));
      authorizedTask = task;
      if (task.task_type === 'TEST_TARGET') throw new SupabaseStudyRecordError('Test kaydını test teslimi üzerinden düzenleyin.', 403);
      if (task.verification_status === 'VERIFIED') {
        throw new SupabaseStudyRecordError('Verified tasks lock their study records.', 403);
      }
    }
  }
  const patch = mapPatch(input);
  const startPage = Object.hasOwn(patch, 'start_page') ? patch.start_page as number | null : current.start_page as number | null;
  const endPage = Object.hasOwn(patch, 'end_page') ? patch.end_page as number | null : current.end_page as number | null;
  validatePageRange(startPage ?? null, endPage ?? null);
  const resourceId = typeof current.resource_id === 'string' ? current.resource_id : null;
  if (resourceId) await validateResource(actor, resourceId, String(current.student_id), authorizedTask, startPage, endPage);
  const {data, error} = await getSupabaseServerClient()
    .from('study_records')
    .update(patch)
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .select(studyColumns())
    .maybeSingle();
  if (error) throw new Error('Study record update failed.');
  if (!data) throw new SupabaseStudyRecordError('Study record was not found in the actor organization.', 404);
  return mapRow(data);
}

export async function softDeleteSupabaseStudyRecord(
  sessionUserId: string,
  recordId: string,
): Promise<void> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'TEACHER') throw new SupabaseStudyRecordError('Teachers cannot delete student study records.', 403);
  const id = requiredText(recordId, 'id');
  const current = await findRecord(actor, id);
  let authorizedTask: Row | undefined;
  if (actor.role === 'STUDENT') {
    const ownIds = await actorStudentIds(actor);
    if (!ownIds?.has(String(current.student_id))) {
      throw new SupabaseStudyRecordError('Study record was not found in the student scope.', 404);
    }
    if (typeof current.task_id === 'string') {
      const task = await authorizeTask(actor, current.task_id, String(current.student_id));
      if (task.task_type === 'TEST_TARGET') throw new SupabaseStudyRecordError('Test kaydını test teslimi üzerinden geri çekin.', 403);
      if (task.verification_status === 'VERIFIED') {
        throw new SupabaseStudyRecordError('Verified tasks lock their study records.', 403);
      }
    }
  }
  const {data, error} = await getSupabaseServerClient()
    .from('study_records')
    .update({is_deleted: true, deleted_at: new Date().toISOString(), updated_at: new Date().toISOString()})
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .select('id')
    .maybeSingle();
  if (error) throw new Error('Study record deletion failed.');
  if (!isRecord(data) || data.id !== id) {
    throw new SupabaseStudyRecordError('Study record was not found in the actor organization.', 404);
  }
}
