import type {DailyTask, TaskStatus, TaskType, VerificationStatus} from '../../src/types.js';
import {listClassResourceAssignments} from './classResourceAssignments.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {
  getAuthorizedTeacherStudentScope,
  type AuthorizedTeacherStudentScope,
} from './supabaseTeacherStudentRelations.js';
import {listAuthorizedStudentResourceAssignments} from './studentResourceAssignments.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';

const TASK_COLUMNS = [
  'id',
  'organization_id',
  'student_id',
  'teacher_id',
  'subject_id',
  'resource_id',
  'resource_topic_id',
  'weekly_plan_id',
  'title',
  'task_date',
  'start_page',
  'end_page',
  'due_date',
  'status',
  'task_type',
  'target_question_count',
  'target_duration_minutes',
  'is_completed',
  'student_completed_at',
  'verification_status',
  'verified_by',
  'teacher_verified_at',
  'verification_note',
  'original_task_date',
  'is_deleted',
  'created_at',
  'updated_at',
].join(',');

const PAGE_SIZE = 100;
const TASK_TYPES = new Set<TaskType>([
  'QUESTION_TARGET',
  'PAGE_TARGET',
  'DURATION_TARGET',
  'PERCENT_TARGET',
  'TOPIC_TARGET',
  'FREE_TASK',
]);
const TASK_STATUSES = new Set<TaskStatus>([
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'LATE_COMPLETED',
  'INCOMPLETE',
  'OVERDUE',
]);
const VERIFICATION_STATUSES = new Set<VerificationStatus>(['PENDING', 'VERIFIED', 'REJECTED']);

type TaskRecord = Record<string, unknown>;

export class SupabaseDailyTaskError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 502,
  ) {
    super(message);
    this.name = 'SupabaseDailyTaskError';
  }
}

function isRecord(value: unknown): value is TaskRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new SupabaseDailyTaskError(`${name} is required.`, 400);
  }
  return value.trim();
}

function optionalText(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new SupabaseDailyTaskError(`${name} is invalid.`, 400);
  return value.trim() || null;
}

function validDate(value: unknown, name: string, nullable = false): string | null {
  if (value === undefined || value === null || value === '') {
    if (nullable) return null;
    throw new SupabaseDailyTaskError(`${name} is required.`, 400);
  }
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00.000Z`)
    : undefined;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new SupabaseDailyTaskError(`${name} must be a valid YYYY-MM-DD date.`, 400);
  }
  return value;
}

function optionalInteger(value: unknown, name: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new SupabaseDailyTaskError(`${name} must be a non-negative integer.`, 400);
  }
  return value;
}

function taskType(value: unknown): TaskType {
  if (typeof value !== 'string' || !TASK_TYPES.has(value as TaskType)) {
    throw new SupabaseDailyTaskError('taskType is invalid.', 400);
  }
  return value as TaskType;
}

function taskStatus(value: unknown): TaskStatus {
  if (typeof value !== 'string' || !TASK_STATUSES.has(value as TaskStatus)) {
    throw new SupabaseDailyTaskError('status is invalid.', 400);
  }
  return value as TaskStatus;
}

function verificationStatus(value: unknown): VerificationStatus {
  if (typeof value !== 'string' || !VERIFICATION_STATUSES.has(value as VerificationStatus)) {
    throw new SupabaseDailyTaskError('verificationStatus is invalid.', 400);
  }
  return value as VerificationStatus;
}

function mapTask(value: unknown, organizationId: string): DailyTask {
  if (!isRecord(value)
    || value.organization_id !== organizationId
    || typeof value.id !== 'string'
    || typeof value.student_id !== 'string'
    || typeof value.teacher_id !== 'string'
    || typeof value.subject_id !== 'string'
    || typeof value.task_date !== 'string'
    || typeof value.task_type !== 'string'
    || !TASK_TYPES.has(value.task_type as TaskType)
    || typeof value.status !== 'string'
    || !TASK_STATUSES.has(value.status as TaskStatus)
    || typeof value.verification_status !== 'string'
    || !VERIFICATION_STATUSES.has(value.verification_status as VerificationStatus)
    || typeof value.is_completed !== 'boolean'
    || typeof value.is_deleted !== 'boolean'
    || typeof value.created_at !== 'string') {
    throw new Error('Supabase returned an invalid task record.');
  }
  const taskDate = value.task_date;
  const weekdayNames: DailyTask['dayOfWeek'][] = [
    'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi',
  ];
  const date = new Date(`${taskDate}T00:00:00.000Z`);
  return {
    id: value.id,
    studentId: value.student_id,
    teacherId: value.teacher_id,
    subjectId: value.subject_id,
    weeklyPlanId: typeof value.weekly_plan_id === 'string' ? value.weekly_plan_id : undefined,
    resourceId: typeof value.resource_id === 'string' ? value.resource_id : undefined,
    resourceTopicId: typeof value.resource_topic_id === 'string' ? value.resource_topic_id : undefined,
    taskDate,
    startDate: taskDate,
    dueDate: typeof value.due_date === 'string' ? value.due_date : undefined,
    dayOfWeek: Number.isNaN(date.getTime()) ? undefined : weekdayNames[date.getUTCDay()],
    taskType: value.task_type as TaskType,
    targetQuestionCount: typeof value.target_question_count === 'number' ? value.target_question_count : undefined,
    targetDurationMinutes: typeof value.target_duration_minutes === 'number' ? value.target_duration_minutes : undefined,
    startPage: typeof value.start_page === 'number' ? value.start_page : undefined,
    endPage: typeof value.end_page === 'number' ? value.end_page : undefined,
    description: typeof value.title === 'string' ? value.title : undefined,
    status: (value.verification_status === 'VERIFIED' && value.status !== 'LATE_COMPLETED' ? 'COMPLETED' : value.status) as TaskStatus,
    verificationStatus: value.verification_status as VerificationStatus,
    verifiedBy: typeof value.verified_by === 'string' ? value.verified_by : undefined,
    verifiedAt: typeof value.teacher_verified_at === 'string' ? value.teacher_verified_at : undefined,
    verificationNote: typeof value.verification_note === 'string' ? value.verification_note : undefined,
    originalTaskDate: typeof value.original_task_date === 'string' ? value.original_task_date : undefined,
    completionDate: typeof value.student_completed_at === 'string'
      ? value.student_completed_at.slice(0, 10)
      : undefined,
    isCompleted: value.is_completed || value.verification_status === 'VERIFIED',
    isDeleted: value.is_deleted,
    createdAt: value.created_at,
  };
}

async function activeStudent(
  actor: SupabaseActor,
  studentId: string,
): Promise<{id: string; classId: string | null}> {
  const supabase = getSupabaseServerClient();
  const {data, error} = await supabase
    .from('students')
    .select('id,organization_id,user_id,class_id,is_active')
    .eq('id', studentId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Task student lookup failed.');
  if (!isRecord(data) || data.id !== studentId || data.organization_id !== actor.organizationId
    || data.is_active !== true || typeof data.user_id !== 'string') {
    throw new SupabaseDailyTaskError('Student was not found in the active organization.', 404);
  }
  const {data: user, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', data.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (userError) throw new Error('Task student account lookup failed.');
  if (!isRecord(user) || user.id !== data.user_id || user.role !== 'STUDENT' || user.is_active !== true) {
    throw new SupabaseDailyTaskError('Student account is not active in the organization.', 404);
  }
  return {id: studentId, classId: typeof data.class_id === 'string' ? data.class_id : null};
}

async function activeTeacher(
  actor: SupabaseActor,
  teacherId: string,
): Promise<{id: string; userId: string; branchSubjectId: string}> {
  const supabase = getSupabaseServerClient();
  const {data, error} = await supabase
    .from('teachers')
    .select('id,organization_id,user_id,branch_subject_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error('Task teacher lookup failed.');
  if (!isRecord(data) || data.id !== teacherId || data.organization_id !== actor.organizationId
    || typeof data.user_id !== 'string' || data.is_active !== true) {
    throw new SupabaseDailyTaskError('Teacher was not found in the active organization.', 404);
  }
  const {data: user, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', data.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (userError) throw new Error('Task teacher account lookup failed.');
  if (!isRecord(user) || user.id !== data.user_id || user.role !== 'TEACHER' || user.is_active !== true) {
    throw new SupabaseDailyTaskError('Teacher account is not active in the organization.', 404);
  }
  return {
    id: teacherId,
    userId: data.user_id,
    branchSubjectId: typeof data.branch_subject_id === 'string' ? data.branch_subject_id : '',
  };
}

async function validateSubject(actor: SupabaseActor, subjectId: string): Promise<void> {
  const {data, error} = await getSupabaseServerClient()
    .from('subjects')
    .select('id,organization_id,is_active')
    .eq('id', subjectId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (error) throw new Error('Task subject lookup failed.');
  if (!isRecord(data) || data.id !== subjectId || data.organization_id !== actor.organizationId
    || data.is_active !== true) {
    throw new SupabaseDailyTaskError('Subject was not found in the active organization.', 404);
  }
}

async function validateTaskReferences(
  actor: SupabaseActor,
  input: {
    studentId: string;
    teacherId: string;
    subjectId: string;
    resourceId: string | null;
    resourceTopicId: string | null;
    weeklyPlanId: string | null;
  },
  authorizedTeacherScope?: AuthorizedTeacherStudentScope,
): Promise<void> {
  const student = await activeStudent(actor, input.studentId);
  const teacher = await activeTeacher(actor, input.teacherId);
  await validateSubject(actor, input.subjectId);

  if (actor.role === 'TEACHER') {
    if (teacher.userId !== actor.id) {
      throw new SupabaseDailyTaskError('Teacher may only assign tasks within their subject scope.', 403);
    }
    const [teacherScope, classRelations] = await Promise.all([
      authorizedTeacherScope
        ? Promise.resolve(authorizedTeacherScope)
        : getAuthorizedTeacherStudentScope(actor),
      teacherClassRelationsForTeacherRead(actor),
    ]);
    const hasPrivateStudentAccess = !student.classId && teacherScope.relations.some((relation) =>
      relation.isActive
      && relation.organizationId === actor.organizationId
      && relation.teacherId === teacher.id
      && relation.studentId === student.id
      && relation.relationType === 'PRIVATE_TUTOR');
    const hasTeacherSubjectAccess = teacher.branchSubjectId === input.subjectId;
    const hasClassSubjectAccess = Boolean(student.classId) && classRelations.some((relation) =>
      relation.organizationId === actor.organizationId
      && relation.isActive !== false
      && relation.teacherId === teacher.id
      && relation.classId === student.classId
      && relation.subjectId === input.subjectId
      && hasTeacherSubjectAccess);
    const hasPrivateStudentSubjectAccess = hasPrivateStudentAccess && hasTeacherSubjectAccess;
    const hasPrivateStudentBookAccess = hasPrivateStudentAccess && Boolean(input.resourceId);
    if (!hasPrivateStudentSubjectAccess && !hasPrivateStudentBookAccess && !hasClassSubjectAccess) {
      throw new SupabaseDailyTaskError('Student is outside the teacher subject scope.', 403);
    }
  }

  const supabase = getSupabaseServerClient();
  if (input.resourceId) {
    const {data: resource, error: resourceError} = await supabase
      .from('resources')
      .select('id,organization_id,subject_id,is_archived,is_deleted')
      .eq('id', input.resourceId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (resourceError) throw new Error('Task resource lookup failed.');
    if (!isRecord(resource) || resource.id !== input.resourceId
      || resource.organization_id !== actor.organizationId
      || resource.subject_id !== input.subjectId
      || resource.is_archived === true
      || resource.is_deleted === true) {
      throw new SupabaseDailyTaskError('Resource must be active and match the task subject.', 400);
    }

    if (actor.role === 'TEACHER') {
      const [classAssignments, studentAssignments] = await Promise.all([
        listClassResourceAssignments(actor.id),
        listAuthorizedStudentResourceAssignments(actor.id),
      ]);
      const assignedToClass = Boolean(student.classId) && classAssignments.some((assignment) =>
        assignment.isActive
        && assignment.organizationId === actor.organizationId
        && assignment.classId === student.classId
        && assignment.resourceId === input.resourceId);
      const assignedToStudent = studentAssignments.some((assignment) =>
        assignment.isActive
        && assignment.organizationId === actor.organizationId
        && assignment.studentId === student.id
        && assignment.resourceId === input.resourceId);
      if (!assignedToClass && !assignedToStudent) {
        throw new SupabaseDailyTaskError('Resource is not assigned to the task student.', 403);
      }
    }
  } else if (input.resourceTopicId) {
    throw new SupabaseDailyTaskError('resourceId is required when resourceTopicId is set.', 400);
  }
  if (input.resourceTopicId) {
    const {data: topic, error: topicError} = await supabase
      .from('resource_topics')
      .select('id,resource_id')
      .eq('id', input.resourceTopicId)
      .eq('resource_id', input.resourceId)
      .maybeSingle();
    if (topicError) throw new Error('Task resource topic lookup failed.');
    if (!isRecord(topic) || topic.id !== input.resourceTopicId || topic.resource_id !== input.resourceId) {
      throw new SupabaseDailyTaskError('Resource topic does not belong to the selected resource.', 400);
    }
  }
  if (input.weeklyPlanId) {
    const {data: plan, error: planError} = await supabase
      .from('weekly_plans')
      .select('id,organization_id,student_id')
      .eq('id', input.weeklyPlanId)
      .eq('organization_id', actor.organizationId)
      .eq('student_id', input.studentId)
      .maybeSingle();
    if (planError) throw new Error('Task weekly plan lookup failed.');
    if (!isRecord(plan) || plan.id !== input.weeklyPlanId
      || plan.organization_id !== actor.organizationId || plan.student_id !== input.studentId) {
      throw new SupabaseDailyTaskError('Weekly plan was not found for the task student.', 400);
    }
  }
}

async function findTask(actor: SupabaseActor, taskId: string): Promise<TaskRecord> {
  const {data, error} = await getSupabaseServerClient()
    .from('tasks')
    .select(TASK_COLUMNS)
    .eq('id', taskId)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .maybeSingle();
  if (error) throw new Error('Task lookup failed.');
  if (!isRecord(data) || data.organization_id !== actor.organizationId || data.id !== taskId
    || data.is_deleted !== false) {
    throw new SupabaseDailyTaskError('Task was not found in the active organization.', 404);
  }
  return data;
}

async function authorizeTeacherTask(
  actor: SupabaseActor,
  task: TaskRecord,
  scope: TaskActorScope,
): Promise<void> {
  if (actor.role !== 'TEACHER') return;
  if (typeof task.teacher_id !== 'string' || task.teacher_id !== scope.teacherId) {
    throw new SupabaseDailyTaskError('Task is not assigned to this teacher.', 403);
  }
  const teacher = await activeTeacher(actor, task.teacher_id);
  if (teacher.userId !== actor.id
    || typeof task.student_id !== 'string'
    || !scope.authorizedStudentIds?.has(task.student_id)) {
    throw new SupabaseDailyTaskError('Task was not found in the active user scope.', 404);
  }
}

function ensureActorCanRead(actor: SupabaseActor, row: TaskRecord, studentId?: string, teacherId?: string): boolean {
  if (actor.role === 'ADMIN') return true;
  if (actor.role === 'STUDENT') return typeof row.student_id === 'string' && row.student_id === studentId;
  return typeof row.teacher_id === 'string' && row.teacher_id === teacherId;
}

type TaskActorScope = {
  studentId?: string;
  teacherId?: string;
  authorizedStudentIds?: Set<string>;
};

function relationStudentId(value: unknown, teacherId: string, organizationId: string): string | undefined {
  if (!isRecord(value)
    || value.teacherId !== teacherId
    || value.organizationId !== organizationId
    || typeof value.isActive !== 'boolean'
    || (value.relationType !== 'PRIVATE_TUTOR' && value.relationType !== 'INSTITUTIONAL')
    || typeof value.studentId !== 'string'
    || !value.studentId) {
    throw new Error('Supabase returned an invalid teacher-student scope.');
  }
  return value.isActive ? value.studentId : undefined;
}

function relationClassId(value: unknown, teacherId: string, organizationId: string): string | undefined {
  if (!isRecord(value)
    || value.teacherId !== teacherId
    || value.organizationId !== organizationId
    || typeof value.isActive !== 'boolean'
    || typeof value.classId !== 'string'
    || !value.classId) {
    throw new Error('Supabase returned an invalid teacher-class scope.');
  }
  return value.isActive ? value.classId : undefined;
}

async function activeStudentsForTeacherScope(
  actor: SupabaseActor,
  teacherId: string,
  relations: unknown,
): Promise<Set<string>> {
  if (!Array.isArray(relations)) {
    throw new Error('Supabase returned an invalid teacher-student scope.');
  }
  const relatedStudentIds = new Set(relations
    .map((relation) => relationStudentId(relation, teacherId, actor.organizationId))
    .filter((studentId): studentId is string => typeof studentId === 'string'));
  const classRelations = await teacherClassRelationsForTeacherRead(actor);
  if (!Array.isArray(classRelations)) {
    throw new Error('Supabase returned an invalid teacher-class scope.');
  }
  const relatedClassIds = new Set(classRelations
    .map((relation) => relationClassId(relation, teacherId, actor.organizationId))
    .filter((classId): classId is string => typeof classId === 'string'));
  const supabase = getSupabaseServerClient();
  const candidates = new Set<string>();

  if (relatedStudentIds.size > 0) {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('id', Array.from(relatedStudentIds));
    if (error) throw new Error('Teacher task student scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher task student scope.');
    for (const student of data) {
      if (!isRecord(student) || typeof student.id !== 'string'
        || student.organization_id !== actor.organizationId || student.is_active !== true
        || !relatedStudentIds.has(student.id)) {
        throw new Error('Supabase returned an invalid active teacher task student.');
      }
      candidates.add(student.id);
    }
  }

  if (relatedClassIds.size > 0) {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,class_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('class_id', Array.from(relatedClassIds));
    if (error) throw new Error('Teacher task class student scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher task class student scope.');
    for (const student of data) {
      if (!isRecord(student) || typeof student.id !== 'string'
        || student.organization_id !== actor.organizationId || student.is_active !== true
        || typeof student.class_id !== 'string' || !relatedClassIds.has(student.class_id)) {
        throw new Error('Supabase returned an invalid active teacher class student.');
      }
      candidates.add(student.id);
    }
  }

  const activeStudentIds = new Set<string>();
  for (const studentId of candidates) {
    await activeStudent(actor, studentId);
    activeStudentIds.add(studentId);
  }
  return activeStudentIds;
}

async function actorTaskScope(actor: SupabaseActor): Promise<TaskActorScope> {
  const supabase = getSupabaseServerClient();
  if (actor.role === 'STUDENT') {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,user_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('user_id', actor.id)
      .eq('is_active', true)
      .maybeSingle();
    if (error) throw new Error('Task student scope lookup failed.');
    if (!isRecord(data) || typeof data.id !== 'string'
      || data.organization_id !== actor.organizationId || data.user_id !== actor.id) {
      throw new SupabaseDailyTaskError('Student profile was not found.', 403);
    }
    return {studentId: data.id};
  }
  if (actor.role === 'TEACHER') {
    const scope = await getAuthorizedTeacherStudentScope(actor);
    if (!scope.teacherProfile || scope.teacherProfile.userId !== actor.id
      || !scope.teacherProfile.id || (scope.teacherProfile.organizationId
        && scope.teacherProfile.organizationId !== actor.organizationId)) {
      throw new SupabaseDailyTaskError('Teacher profile was not found.', 403);
    }
    return {
      teacherId: scope.teacherProfile.id,
      authorizedStudentIds: await activeStudentsForTeacherScope(
        actor,
        scope.teacherProfile.id,
        scope.relations,
      ),
    };
  }
  return {};
}

export async function listSupabaseDailyTasks(sessionUserId: string): Promise<DailyTask[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const scope = await actorTaskScope(actor);
  if (actor.role === 'TEACHER' && scope.authorizedStudentIds?.size === 0) return [];
  const tasks: DailyTask[] = [];
  const supabase = getSupabaseServerClient();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from('tasks')
      .select(TASK_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .eq('is_deleted', false)
      .order('task_date')
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (scope.studentId) query = query.eq('student_id', scope.studentId);
    if (scope.teacherId) query = query.eq('teacher_id', scope.teacherId);
    if (scope.authorizedStudentIds) {
      query = query.in('student_id', Array.from(scope.authorizedStudentIds));
    }
    const {data, error} = await query;
    if (error) throw new Error('Tasks read failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid task list.');
    const rows = data.map((row: unknown) => mapTask(row, actor.organizationId));
    tasks.push(...rows);
    if (rows.length < PAGE_SIZE) return tasks;
  }
}

export async function getSupabaseDailyTask(
  sessionUserId: string,
  taskId: string,
): Promise<DailyTask | null> {
  const actor = await requireSupabaseActor(sessionUserId);
  const scope = await actorTaskScope(actor);
  const row = await findTask(actor, requiredText(taskId, 'id'));
  if (!ensureActorCanRead(actor, row, scope.studentId, scope.teacherId)
    || (actor.role === 'TEACHER'
      && (!scope.authorizedStudentIds?.has(String(row.student_id))
        || row.teacher_id !== scope.teacherId))) {
    throw new SupabaseDailyTaskError('Task was not found in the active user scope.', 404);
  }
  return mapTask(row, actor.organizationId);
}

export async function createSupabaseDailyTask(
  sessionUserId: string,
  input: unknown,
): Promise<DailyTask> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') throw new SupabaseDailyTaskError('Students cannot create tasks.', 403);
  if (!isRecord(input)) throw new SupabaseDailyTaskError('Task data is required.', 400);

  const studentId = requiredText(input.studentId, 'studentId');
  const subjectId = requiredText(input.subjectId, 'subjectId');
  const scope = actor.role === 'TEACHER' ? await getAuthorizedTeacherStudentScope(actor) : undefined;
  const teacherId = actor.role === 'TEACHER'
    ? scope?.teacherProfile?.id
    : requiredText(input.teacherId, 'teacherId');
  if (!teacherId) throw new SupabaseDailyTaskError('Active teacher profile is required.', 403);
  if (actor.role === 'TEACHER') {
    if (!scope?.teacherProfile || scope.teacherProfile.userId !== actor.id
      || scope.teacherProfile.id !== teacherId
      || !scope.teacherProfile.id
      || (scope.teacherProfile.organizationId
        && scope.teacherProfile.organizationId !== actor.organizationId)) {
      throw new SupabaseDailyTaskError('Teacher profile was not found.', 403);
    }
    const authorizedStudentIds = await activeStudentsForTeacherScope(
      actor,
      teacherId,
      scope.relations,
    );
    if (!authorizedStudentIds.has(studentId)) {
      throw new SupabaseDailyTaskError('Student is outside the teacher scope.', 403);
    }
  }

  const resourceId = optionalText(input.resourceId, 'resourceId');
  const resourceTopicId = optionalText(input.resourceTopicId, 'resourceTopicId');
  const weeklyPlanId = optionalText(input.weeklyPlanId, 'weeklyPlanId');
  await validateTaskReferences(actor, {
    studentId,
    teacherId,
    subjectId,
    resourceId,
    resourceTopicId,
    weeklyPlanId,
  }, scope);

  const id = optionalText(input.id, 'id') ?? `task-${crypto.randomUUID()}`;
  const taskDate = validDate(input.taskDate, 'taskDate')!;
  const dueDate = validDate(input.dueDate, 'dueDate', true);
  const type = taskType(input.taskType);
  const targetQuestionCount = optionalInteger(input.targetQuestionCount, 'targetQuestionCount');
  const targetDurationMinutes = optionalInteger(input.targetDurationMinutes, 'targetDurationMinutes');
  const startPage = optionalInteger(input.startPage, 'startPage');
  const endPage = optionalInteger(input.endPage, 'endPage');
  if ((startPage === null) !== (endPage === null) || (startPage !== null && endPage! < startPage)) {
    throw new SupabaseDailyTaskError('startPage and endPage must form a valid page range.', 400);
  }

  const hasPageTarget = Boolean(resourceId && startPage !== null && startPage > 0 && endPage !== null && endPage >= startPage);
  const hasFreeInstruction = type === 'FREE_TASK' && typeof input.description === 'string' && input.description.trim().length > 0;
  if ((targetQuestionCount ?? 0) <= 0 && (targetDurationMinutes ?? 0) <= 0 && !hasPageTarget && !hasFreeInstruction) {
    throw new SupabaseDailyTaskError('A page target, instruction, or positive question or duration target is required.', 400);
  }

  const {data, error} = await getSupabaseServerClient()
    .from('tasks')
    .insert({
      id,
      organization_id: actor.organizationId,
      student_id: studentId,
      teacher_id: teacherId,
      subject_id: subjectId,
      resource_id: resourceId,
      resource_topic_id: resourceTopicId,
      weekly_plan_id: weeklyPlanId,
      title: optionalText(input.description, 'description'),
      task_date: taskDate,
      start_page: startPage,
      end_page: endPage,
      due_date: dueDate,
      status: 'PLANNED',
      task_type: type,
      target_question_count: targetQuestionCount,
      target_duration_minutes: targetDurationMinutes,
      is_completed: false,
      verification_status: 'PENDING',
      verified_by: null,
      verification_note: null,
      original_task_date: validDate(input.originalTaskDate, 'originalTaskDate', true),
      is_deleted: false,
    })
    .select(TASK_COLUMNS)
    .single();
  if (error) throw new Error('Task creation failed.');
  return mapTask(data, actor.organizationId);
}

const UPDATE_FIELDS: Record<string, string> = {
  subjectId: 'subject_id',
  weeklyPlanId: 'weekly_plan_id',
  resourceId: 'resource_id',
  resourceTopicId: 'resource_topic_id',
  taskDate: 'task_date',
  dueDate: 'due_date',
  taskType: 'task_type',
  targetQuestionCount: 'target_question_count',
  targetDurationMinutes: 'target_duration_minutes',
  startPage: 'start_page',
  endPage: 'end_page',
  description: 'title',
  status: 'status',
  isCompleted: 'is_completed',
  completionDate: 'student_completed_at',
  verificationStatus: 'verification_status',
  verificationNote: 'verification_note',
  originalTaskDate: 'original_task_date',
};
const STUDENT_UPDATE_FIELDS = new Set([
  'isCompleted',
  'completionDate',
  'status',
  'originalTaskDate',
  'verificationStatus',
]);
const NON_STUDENT_COMPLETION_FIELDS = new Set(['isCompleted', 'completionDate', 'originalTaskDate']);
const NON_PERSISTED_UPDATE_FIELDS = new Set(['revisionCount', 'revisionHistory', 'copiedFromTaskId']);

function mapTaskUpdates(input: TaskRecord, actor: SupabaseActor, current: TaskRecord): Record<string, unknown> {
  if (Object.keys(input).some((key) => !Object.hasOwn(UPDATE_FIELDS, key)
    && key !== 'verifiedBy' && key !== 'verifiedAt' && !NON_PERSISTED_UPDATE_FIELDS.has(key))) {
    throw new SupabaseDailyTaskError('Task identity and organization fields cannot be changed.', 400);
  }
  if (actor.role === 'STUDENT'
    && Object.keys(input).some((key) => !STUDENT_UPDATE_FIELDS.has(key))) {
    throw new SupabaseDailyTaskError('Students may only update task completion fields.', 403);
  }
  if (actor.role !== 'STUDENT'
    && Object.keys(input).some((key) => NON_STUDENT_COMPLETION_FIELDS.has(key))) {
    throw new SupabaseDailyTaskError('Only the assigned student may update task completion.', 403);
  }

  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(UPDATE_FIELDS, key)) continue;
    const column = UPDATE_FIELDS[key];
    if (key === 'taskDate' || key === 'dueDate' || key === 'completionDate' || key === 'originalTaskDate') {
      patch[column] = validDate(value, key, key !== 'taskDate');
    } else if (key === 'targetQuestionCount' || key === 'targetDurationMinutes'
      || key === 'startPage' || key === 'endPage') {
      patch[column] = optionalInteger(value, key);
    } else if (key === 'taskType') {
      patch[column] = taskType(value);
    } else if (key === 'status') {
      patch[column] = taskStatus(value);
    } else if (key === 'verificationStatus') {
      patch[column] = verificationStatus(value);
    } else if (key === 'isCompleted') {
      if (typeof value !== 'boolean') throw new SupabaseDailyTaskError('isCompleted must be boolean.', 400);
      patch[column] = value;
    } else if (key === 'resourceId' || key === 'resourceTopicId' || key === 'weeklyPlanId') {
      patch[column] = optionalText(value, key);
    } else if (key === 'verificationNote' || key === 'description') {
      patch[column] = optionalText(value, key);
    } else {
      throw new SupabaseDailyTaskError(`${key} is invalid.`, 400);
    }
  }

  if (actor.role === 'STUDENT') {
    if ((patch.status !== undefined || patch.student_completed_at !== undefined
      || patch.original_task_date !== undefined) && patch.is_completed === undefined) {
      throw new SupabaseDailyTaskError('Task progress must include isCompleted.', 400);
    }
    if (patch.is_completed === true) {
      const completionDate = typeof patch.student_completed_at === 'string'
        ? patch.student_completed_at
        : new Date().toISOString();
      const dueDate = typeof current.due_date === 'string' ? current.due_date : String(current.task_date);
      patch.student_completed_at = completionDate;
      patch.status = completionDate.slice(0, 10) > dueDate ? 'LATE_COMPLETED' : 'COMPLETED';
      patch.original_task_date = current.task_date;
      patch.verification_status = 'PENDING';
      patch.verified_by = null;
      patch.teacher_verified_at = null;
    } else if (patch.is_completed === false) {
      patch.student_completed_at = null;
      patch.status = 'IN_PROGRESS';
      delete patch.original_task_date;
    }
    if (Object.hasOwn(patch, 'verification_status') && patch.verification_status !== 'PENDING') {
      throw new SupabaseDailyTaskError('Students cannot verify or reject tasks.', 403);
    }
    delete patch.verification_status;
    if (patch.status !== undefined
      && patch.status !== 'IN_PROGRESS'
      && patch.status !== 'COMPLETED'
      && patch.status !== 'LATE_COMPLETED') {
      throw new SupabaseDailyTaskError('Students may only update their task progress.', 403);
    }
  } else if (Object.hasOwn(patch, 'verification_status')) {
    patch.verified_by = actor.id;
    patch.teacher_verified_at = new Date().toISOString();
    if (patch.verification_status === 'VERIFIED') {
      patch.is_completed = true;
      patch.status = current.status === 'LATE_COMPLETED' ? 'LATE_COMPLETED' : 'COMPLETED';
    }
  }

  const effective = {...current, ...patch};
  const targetChanged = ['target_question_count', 'target_duration_minutes', 'resource_id', 'start_page', 'end_page', 'task_type', 'title']
    .some((field) => Object.hasOwn(patch, field));
  const hasPageTarget = Boolean(effective.resource_id && Number(effective.start_page) > 0
    && Number(effective.end_page) >= Number(effective.start_page));
  const hasFreeInstruction = effective.task_type === 'FREE_TASK' && String(effective.title ?? '').trim().length > 0;
  if (actor.role !== 'STUDENT' && targetChanged
    && Number(effective.target_question_count ?? 0) <= 0
    && Number(effective.target_duration_minutes ?? 0) <= 0
    && !hasPageTarget && !hasFreeInstruction) {
    throw new SupabaseDailyTaskError('A page target, instruction, or positive question or duration target is required.', 400);
  }

  if (Object.keys(patch).length === 0) {
    throw new SupabaseDailyTaskError('At least one supported task field is required.', 400);
  }
  return patch;
}

export async function updateSupabaseDailyTask(
  sessionUserId: string,
  taskId: string,
  input: unknown,
): Promise<DailyTask> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (!isRecord(input)) throw new SupabaseDailyTaskError('Task updates are required.', 400);
  const id = requiredText(taskId, 'id');
  const current = await findTask(actor, id);
  if (actor.role === 'STUDENT') {
    const scope = await actorTaskScope(actor);
    if (!ensureActorCanRead(actor, current, scope.studentId)) {
      throw new SupabaseDailyTaskError('Task was not found in the student scope.', 404);
    }
    if (current.verification_status === 'VERIFIED') {
      throw new SupabaseDailyTaskError('Verified tasks are locked for students.', 403);
    }
  } else if (actor.role === 'TEACHER') {
    await authorizeTeacherTask(actor, current, await actorTaskScope(actor));
  }

  const patch = mapTaskUpdates(input, actor, current);
  if (actor.role !== 'STUDENT') {
    const merged = {
      studentId: typeof patch.student_id === 'string' ? patch.student_id : String(current.student_id),
      teacherId: typeof patch.teacher_id === 'string' ? patch.teacher_id : String(current.teacher_id),
      subjectId: typeof patch.subject_id === 'string' ? patch.subject_id : String(current.subject_id),
      resourceId: typeof patch.resource_id === 'string'
        ? patch.resource_id
        : typeof current.resource_id === 'string' ? current.resource_id : null,
      resourceTopicId: typeof patch.resource_topic_id === 'string'
        ? patch.resource_topic_id
        : typeof current.resource_topic_id === 'string' ? current.resource_topic_id : null,
      weeklyPlanId: typeof patch.weekly_plan_id === 'string'
        ? patch.weekly_plan_id
        : typeof current.weekly_plan_id === 'string' ? current.weekly_plan_id : null,
    };
    if (patch.subject_id !== undefined || patch.resource_id !== undefined
      || patch.resource_topic_id !== undefined || patch.weekly_plan_id !== undefined) {
      await validateTaskReferences(actor, merged);
    }
  }
  const {data, error} = await getSupabaseServerClient()
    .from('tasks')
    .update(patch)
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .select(TASK_COLUMNS)
    .maybeSingle();
  if (error) throw new Error('Task update failed.');
  if (!data) throw new SupabaseDailyTaskError('Task was not found in the active organization.', 404);
  return mapTask(data, actor.organizationId);
}

export async function softDeleteSupabaseDailyTask(sessionUserId: string, taskId: string): Promise<void> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') throw new SupabaseDailyTaskError('Students cannot delete tasks.', 403);
  const id = requiredText(taskId, 'id');
  const current = await findTask(actor, id);
  if (actor.role === 'TEACHER') {
    await authorizeTeacherTask(actor, current, await actorTaskScope(actor));
  }
  if (current.is_completed !== false || current.status !== 'PLANNED'
    || current.verification_status === 'VERIFIED') {
    throw new SupabaseDailyTaskError('Only incomplete planned tasks can be deleted.', 403);
  }
  const {data, error} = await getSupabaseServerClient()
    .from('tasks')
    .update({is_deleted: true})
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .select('id')
    .maybeSingle();
  if (error) throw new Error('Task deletion failed.');
  if (!isRecord(data) || data.id !== id) {
    throw new SupabaseDailyTaskError('Task was not found in the active organization.', 404);
  }
}
