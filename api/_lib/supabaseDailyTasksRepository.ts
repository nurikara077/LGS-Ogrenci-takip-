import type {
  DailyTask,
  TaskPageAssignmentLock,
  TaskStatus,
  TaskType,
  TeacherClassRelation,
  VerificationStatus,
} from '../../src/types.js';
import {listClassResourceAssignments} from './classResourceAssignments.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {legacyHomeworkSubmitEnabled, testHomeworkSchemaReady} from './testHomeworkFeature.js';
import {attachTestHomeworkDetails, homeworkRpc, TestHomeworkError} from './supabaseTestHomeworkRepository.js';
import {
  getAuthorizedTeacherStudentScope,
  type AuthorizedTeacherStudentScope,
} from './supabaseTeacherStudentRelations.js';
import {listAuthorizedStudentResourceAssignments} from './studentResourceAssignments.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';
import {
  CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON,
  getTaskEditLockReason,
} from '../../src/utils/taskAssignmentEditLock.js';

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
  'class_assignment_batch_id',
  'assignment_kind',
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
  'TEST_TARGET',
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
    readonly status: 400 | 403 | 404 | 409 | 502,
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

export function mapTask(value: unknown, organizationId: string, isPreJoinExempt = false): DailyTask {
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
    ...(value.assignment_kind === 'CLASS' || value.assignment_kind === 'INDIVIDUAL' || value.assignment_kind === 'MAKEUP'
      ? {assignmentKind: value.assignment_kind}
      : {}),
    ...(typeof value.class_assignment_batch_id === 'string'
      ? {classAssignmentBatchId: value.class_assignment_batch_id}
      : {}),
    ...(isPreJoinExempt ? {isPreJoinExempt: true} : {}),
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
        && assignment.status === 'ACTIVE'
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

type TaskPageLockStage =
  | 'actor'
  | 'client'
  | 'resource'
  | 'class'
  | 'roster'
  | 'teacher_authorization'
  | 'assignment_authorization'
  | 'student_authorization'
  | 'student_lookup'
  | 'task_lookup';

async function measureTaskPageLockStage<T>(
  stage: TaskPageLockStage,
  operation: () => Promise<T>,
  onComplete?: (stage: TaskPageLockStage, outcome: 'success' | 'error') => void,
): Promise<T> {
  const startedAt = performance.now();
  console.info('TASK_PAGE_LOCK_STAGE_START', {stage});
  let outcome: 'success' | 'error' = 'success';
  try {
    return await operation();
  } catch (error) {
    outcome = 'error';
    throw error;
  } finally {
    console.info('TASK_PAGE_LOCK_STAGE_COMPLETE', {
      stage,
      durationMs: Math.round(performance.now() - startedAt),
      outcome,
    });
    onComplete?.(stage, outcome);
  }
}

export async function listSupabaseTaskPageLocks(
  sessionUserId: string,
  input: unknown,
  onStageComplete?: (stage: TaskPageLockStage, outcome: 'success' | 'error') => void,
): Promise<TaskPageAssignmentLock[]> {
  const measureStage = <T>(stage: TaskPageLockStage, operation: () => Promise<T>) =>
    measureTaskPageLockStage(stage, operation, onStageComplete);
  const actor = await measureStage('actor', () => requireSupabaseActor(sessionUserId));
  if (!isRecord(input)) {
    throw new SupabaseDailyTaskError('Ödev geçmişi hedefi geçersiz.', 400);
  }
  const resourceId = requiredText(input.resourceId, 'resourceId');
  const supabase = await measureStage('client', async () => getSupabaseServerClient());
  const {data: resource} = await measureStage('resource', async () => {
    const result = await supabase
      .from('resources')
      .select('id,organization_id,subject_id,is_archived,is_deleted')
      .eq('id', resourceId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (result.error) throw new Error('Task page-lock resource lookup failed.');
    return result;
  });
  if (!isRecord(resource) || resource.id !== resourceId
    || resource.organization_id !== actor.organizationId
    || typeof resource.subject_id !== 'string'
    || resource.is_archived !== false
    || resource.is_deleted !== false) {
    throw new SupabaseDailyTaskError('Kaynak etkin kurumda bulunamadı.', 404);
  }

  let studentIds: string[];
  let classId: string | undefined;
  let studentRows: Record<string, unknown>[] = [];
  let pageLockStudentScope: TaskActorScope | undefined;

  if (typeof input.classId === 'string' && input.classId.trim()) {
    classId = input.classId.trim();
    const {data: classRow} = await measureStage('class', async () => {
      const result = await supabase
        .from('classes')
        .select('id,organization_id,is_active')
        .eq('id', classId)
        .eq('organization_id', actor.organizationId)
        .eq('is_active', true)
        .maybeSingle();
      if (result.error) throw new Error('Task page-lock class lookup failed.');
      return result;
    });
    if (!isRecord(classRow) || classRow.id !== classId
      || classRow.organization_id !== actor.organizationId || classRow.is_active !== true) {
      throw new SupabaseDailyTaskError('Sınıf ödev geçmişi kapsamı bulunamadı.', 404);
    }

    const {data: roster} = await measureStage('roster', async () => {
      const result = await supabase
        .from('students')
        .select('id,organization_id,user_id,is_active,users!inner(role,is_active,organization_id)')
        .eq('organization_id', actor.organizationId)
        .eq('class_id', classId)
        .eq('is_active', true)
        .eq('users.organization_id', actor.organizationId)
        .eq('users.role', 'STUDENT')
        .eq('users.is_active', true);
      if (result.error) throw new Error('Task page-lock class roster lookup failed.');
      return result;
    });
    if (!Array.isArray(roster) || roster.some((student) =>
      !isRecord(student)
      || typeof student.id !== 'string'
      || student.organization_id !== actor.organizationId
      || student.is_active !== true
      || !isRecord(student.users)
      || student.users.organization_id !== actor.organizationId
      || student.users.role !== 'STUDENT'
      || student.users.is_active !== true
    )) {
      throw new Error('Supabase returned an invalid active class roster for task page locks.');
    }
    studentIds = roster.map((student) => {
      if (!isRecord(student) || typeof student.id !== 'string') {
        throw new Error('Supabase returned an invalid task page-lock roster row.');
      }
      return student.id;
    });

    if (actor.role === 'TEACHER') {
      const [teacherScope, classRelations] = await measureStage('teacher_authorization', () =>
        Promise.all([
          getAuthorizedTeacherStudentScope(actor),
          teacherClassRelationsForTeacherRead(actor),
        ]));
      const teacher = teacherScope.teacherProfile;
      const teacherId = teacher?.id;
      const hasClassAccess = typeof teacherId === 'string'
        && classRelations.some((relation) =>
          relation.teacherId === teacherId
          && relation.classId === classId
          && relation.organizationId === actor.organizationId
          && relation.isActive !== false
        );
      if (!teacher || teacher.userId !== actor.id
        || (teacher.organizationId && teacher.organizationId !== actor.organizationId)
        || !hasClassAccess) {
        throw new SupabaseDailyTaskError('Sınıfın tamamı için ödev geçmişini görüntüleme yetkiniz yok.', 403);
      }

      if (teacher.branchSubjectId !== resource.subject_id
        || !classRelations.some((relation) =>
          relation.teacherId === teacherId
          && relation.classId === classId
          && relation.subjectId === resource.subject_id
          && relation.organizationId === actor.organizationId
          && relation.isActive !== false
        )) {
        throw new SupabaseDailyTaskError('Bu ders için sınıf ödev geçmişini görüntüleme yetkiniz yok.', 403);
      }

      const [classAssignments, studentAssignments] = await measureStage(
        'assignment_authorization',
        async () => {
          const results = await Promise.all([
            supabase
              .from('class_resource_assignments')
              .select('organization_id,class_id,resource_id,is_active')
              .eq('organization_id', actor.organizationId)
              .eq('class_id', classId)
              .eq('resource_id', resourceId)
              .eq('is_active', true),
            supabase
              .from('student_resource_assignments')
              .select('organization_id,student_id,resource_id,is_active')
              .eq('organization_id', actor.organizationId)
              .eq('resource_id', resourceId)
              .eq('is_active', true)
              .in('student_id', studentIds),
          ]);
          if (results.some((result) => result.error)) {
            throw new Error('Task page-lock resource assignment lookup failed.');
          }
          return results;
        },
      );
      if (!Array.isArray(classAssignments.data) || classAssignments.data.some((assignment) =>
        !isRecord(assignment)
        || assignment.organization_id !== actor.organizationId
        || assignment.class_id !== classId
        || assignment.resource_id !== resourceId
        || assignment.is_active !== true)
      || !Array.isArray(studentAssignments.data) || studentAssignments.data.some((assignment) =>
        !isRecord(assignment)
        || assignment.organization_id !== actor.organizationId
        || typeof assignment.student_id !== 'string'
        || !studentIds.includes(assignment.student_id)
        || assignment.resource_id !== resourceId
        || assignment.is_active !== true)) {
        throw new Error('Supabase returned invalid task page-lock resource assignments.');
      }
      const assignedStudentIds = new Set(studentAssignments.data.map((assignment) => {
        if (!isRecord(assignment) || typeof assignment.student_id !== 'string') {
          throw new Error('Supabase returned an invalid task page-lock student assignment.');
        }
        return assignment.student_id;
      }));
      const resourceAssignedToClass = classAssignments.data.length > 0;
      const resourceAssignedToEveryStudent = studentIds.every((studentId) => assignedStudentIds.has(studentId));
      if (!resourceAssignedToClass && !resourceAssignedToEveryStudent) {
        throw new SupabaseDailyTaskError('Kaynak bu sınıfın tamamı için atanmış değil.', 403);
      }
    } else if (actor.role === 'STUDENT') {
      throw new SupabaseDailyTaskError('Öğrenciler sınıf ödev geçmişini görüntüleyemez.', 403);
    }
  } else {
    if (!Array.isArray(input.studentIds)
      || input.studentIds.length < 1 || input.studentIds.length > 100) {
      throw new SupabaseDailyTaskError('Bir ile 100 arasında öğrenci seçilmelidir.', 400);
    }
    studentIds = input.studentIds.map((studentId) => requiredText(studentId, 'studentId'));
    if (new Set(studentIds).size !== studentIds.length) {
      throw new SupabaseDailyTaskError('Öğrenci listesinde tekrar eden kimlikler var.', 400);
    }
    const scope = await measureStage('student_authorization', () =>
      actorTaskScope(actor, actor.role === 'TEACHER' ? studentIds : undefined));
    pageLockStudentScope = scope;
    if (actor.role === 'STUDENT' && studentIds.some((studentId) => studentId !== scope.studentId)) {
      throw new SupabaseDailyTaskError('Yalnızca kendi ödev geçmişiniz görüntülenebilir.', 403);
    }
    if (actor.role === 'TEACHER'
      && studentIds.some((studentId) => !scope.authorizedStudentIds?.has(studentId))) {
      throw new SupabaseDailyTaskError('Öğrenci ödev geçmişi öğretmen yetki alanı dışında.', 403);
    }

    const {data: students} = await measureStage('student_lookup', async () => {
      const result = await supabase
        .from('students')
        .select('id,organization_id,is_active,class_id')
        .eq('organization_id', actor.organizationId)
        .eq('is_active', true)
        .in('id', studentIds);
      if (result.error) throw new Error('Task page-lock student lookup failed.');
      return result;
    });
    if (!Array.isArray(students)
      || students.length !== studentIds.length
      || students.some((student) => !isRecord(student)
        || student.organization_id !== actor.organizationId
        || student.is_active !== true
        || typeof student.id !== 'string'
        || !studentIds.includes(student.id)
        || (student.class_id !== null && typeof student.class_id !== 'string'))) {
      throw new SupabaseDailyTaskError('Bir veya daha fazla aktif öğrenci bulunamadı.', 404);
    }
    studentRows = students.map((student) => {
      if (!isRecord(student)) throw new Error('Supabase returned an invalid task page-lock student row.');
      return student;
    });
  }

  if (actor.role === 'TEACHER' && !classId) {
    const scope = pageLockStudentScope;
    const teacherProfile = scope?.teacherScope?.teacherProfile;
    const classRelations = scope?.classRelations;
    if (!scope?.teacherId || !teacherProfile || !classRelations
      || studentIds.some((studentId) => !scope.authorizedStudentIds?.has(studentId))) {
      throw new SupabaseDailyTaskError('Öğrenci veya ders ödev geçmişi yetki alanınız dışında.', 403);
    }

    const [classAssignments, studentAssignments] = await Promise.all([
      listClassResourceAssignments(actor.id),
      listAuthorizedStudentResourceAssignments(actor.id),
    ]);
    const studentsById = new Map(studentRows.map((student) => {
      if (!isRecord(student) || typeof student.id !== 'string') {
        throw new Error('Supabase returned an invalid task page-lock student row.');
      }
      return [student.id, student] as const;
    }));
    const studentResourceAllowed = (studentId: string) => {
      const student = studentsById.get(studentId);
      if (!student) return false;
      const studentClassId = typeof student.class_id === 'string' ? student.class_id : undefined;
      const hasSubjectAccess = studentClassId
        ? classRelations.some((relation) =>
          relation.teacherId === scope.teacherId
          && relation.classId === studentClassId
          && relation.subjectId === resource.subject_id
          && relation.organizationId === actor.organizationId
          && relation.isActive !== false)
        : (scope.teacherScope?.relations ?? []).some((relation) =>
          relation.teacherId === scope.teacherId
          && relation.studentId === studentId
          && relation.organizationId === actor.organizationId
          && relation.relationType === 'PRIVATE_TUTOR'
          && relation.isActive);
      const hasResourceAccess = studentAssignments.some((assignment) =>
        assignment.isActive
        && assignment.status === 'ACTIVE'
        && assignment.organizationId === actor.organizationId
        && assignment.studentId === studentId
        && assignment.resourceId === resourceId)
        || (studentClassId !== undefined && classAssignments.some((assignment) =>
          assignment.isActive
          && assignment.organizationId === actor.organizationId
          && assignment.classId === studentClassId
          && assignment.resourceId === resourceId));
      return hasSubjectAccess && hasResourceAccess;
    };

    if (studentIds.some((studentId) => !studentResourceAllowed(studentId))) {
      throw new SupabaseDailyTaskError('Öğrenci, ders veya kaynak ödev geçmişi yetki alanınız dışında.', 403);
    }
  }

  const {data} = await measureStage('task_lookup', async () => {
    const result = await supabase
      .from('tasks')
      .select('id,organization_id,student_id,resource_id,start_page,end_page,task_date,is_completed,is_deleted')
      .eq('organization_id', actor.organizationId)
      .eq('resource_id', resourceId)
      .eq('is_deleted', false)
      .in('student_id', studentIds);
    if (result.error) throw new Error('Task page-lock lookup failed.');
    return result;
  });
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid task page-lock result.');

  return data.flatMap((row): TaskPageAssignmentLock[] => {
    if (!isRecord(row)
      || row.organization_id !== actor.organizationId
      || typeof row.id !== 'string'
      || typeof row.student_id !== 'string'
      || !studentIds.includes(row.student_id)
      || row.resource_id !== resourceId
      || typeof row.task_date !== 'string'
      || typeof row.is_completed !== 'boolean'
      || row.is_deleted !== false) {
      throw new Error('Supabase returned an invalid task page-lock row.');
    }
    if (row.start_page === null && row.end_page === null) return [];
    if (typeof row.start_page !== 'number' || !Number.isInteger(row.start_page)
      || typeof row.end_page !== 'number' || !Number.isInteger(row.end_page)
      || row.start_page > row.end_page) {
      throw new Error('Supabase returned an invalid task page range.');
    }
    return [{
      taskId: row.id,
      studentId: row.student_id,
      resourceId,
      startPage: row.start_page,
      endPage: row.end_page,
      taskDate: row.task_date,
      isCompleted: row.is_completed,
    }];
  });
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
  teacherScope?: AuthorizedTeacherStudentScope;
  classRelations?: TeacherClassRelation[];
};

export type SupabaseClassTaskAssignmentPart = {
  taskIds: string[];
  task: DailyTask;
};

export type SupabaseClassTaskAssignment = {
  assignmentId: string;
  classId: string;
  studentCount: number;
  taskIds: string[];
  createdAt: string;
  parts: SupabaseClassTaskAssignmentPart[];
};

export type SupabaseClassTaskAssignmentUpdates = {
  subjectId?: string;
  weeklyPlanId?: string | null;
  resourceId?: string | null;
  resourceTopicId?: string | null;
  taskDate?: string;
  dueDate?: string | null;
  taskType?: TaskType;
  targetQuestionCount?: number | null;
  targetDurationMinutes?: number | null;
  startPage?: number | null;
  endPage?: number | null;
  description?: string | null;
};

export type SupabaseClassTaskAssignmentUpdateInput = {
  assignmentId: string;
  patches: Array<{
    taskIds: string[];
    updates: SupabaseClassTaskAssignmentUpdates;
  }>;
};

type ClassTaskAssignmentContext = {
  assignmentId: string;
  classId: string;
  studentCount: number;
  taskIds: string[];
  createdAt: string;
  parts: Array<{taskIds: string[]}>;
  storedStudentIdsByTaskId: Map<string, string>;
  tasksById: Map<string, TaskRecord>;
};

const CLASS_TASK_UPDATE_FIELDS = new Set([
  'subjectId',
  'weeklyPlanId',
  'resourceId',
  'resourceTopicId',
  'taskDate',
  'dueDate',
  'taskType',
  'targetQuestionCount',
  'targetDurationMinutes',
  'startPage',
  'endPage',
  'description',
]);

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
  classRelationsInput?: TeacherClassRelation[],
  targetStudentIds?: readonly string[],
): Promise<Set<string>> {
  if (!Array.isArray(relations)) {
    throw new Error('Supabase returned an invalid teacher-student scope.');
  }
  const relatedStudentIds = new Set(relations
    .map((relation) => relationStudentId(relation, teacherId, actor.organizationId))
    .filter((studentId): studentId is string => typeof studentId === 'string'));
  const classRelations = classRelationsInput ?? await teacherClassRelationsForTeacherRead(actor);
  if (!Array.isArray(classRelations)) {
    throw new Error('Supabase returned an invalid teacher-class scope.');
  }
  const relatedClassIds = new Set(classRelations
    .map((relation) => relationClassId(relation, teacherId, actor.organizationId))
    .filter((classId): classId is string => typeof classId === 'string'));
  const supabase = getSupabaseServerClient();
  const candidates = new Set<string>();

  const isTargetedLookup = targetStudentIds !== undefined;
  const targetStudentIdSet = targetStudentIds ? new Set(targetStudentIds) : undefined;
  const relatedStudentIdList = Array.from(relatedStudentIds)
    .filter((studentId) => !targetStudentIdSet || targetStudentIdSet.has(studentId));
  for (let index = 0; index < relatedStudentIdList.length; index += PAGE_SIZE) {
    const studentIdPage = relatedStudentIdList.slice(index, index + PAGE_SIZE);
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('id', studentIdPage);
    if (error) throw new Error('Teacher task student scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher task student scope.');
    for (const student of data) {
      if (!isRecord(student) || typeof student.id !== 'string'
        || student.organization_id !== actor.organizationId || student.is_active !== true
        || !studentIdPage.includes(student.id)) {
        throw new Error('Supabase returned an invalid active teacher task student.');
      }
      candidates.add(student.id);
    }
  }

  const relatedClassIdList = Array.from(relatedClassIds);
  for (let index = 0; index < relatedClassIdList.length; index += PAGE_SIZE) {
    const classIdPage = relatedClassIdList.slice(index, index + PAGE_SIZE);
    for (let offset = 0; ; offset += PAGE_SIZE) {
      let query = supabase
        .from('students')
        .select('id,organization_id,class_id,is_active')
        .eq('organization_id', actor.organizationId)
        .eq('is_active', true)
        .in('class_id', classIdPage);
      if (targetStudentIds) query = query.in('id', Array.from(targetStudentIdSet ?? []));
      const {data, error} = await query.order('id').range(offset, offset + PAGE_SIZE - 1);
      if (error) throw new Error('Teacher task class student scope lookup failed.');
      if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher task class student scope.');
      for (const student of data) {
        if (!isRecord(student) || typeof student.id !== 'string'
          || student.organization_id !== actor.organizationId || student.is_active !== true
          || typeof student.class_id !== 'string' || !classIdPage.includes(student.class_id)) {
          throw new Error('Supabase returned an invalid active teacher class student.');
        }
        candidates.add(student.id);
      }
      if (data.length < PAGE_SIZE) break;
    }
  }

  const activeStudentIds = new Set<string>();
  const candidateIds = Array.from(candidates);
  for (let index = 0; index < candidateIds.length; index += PAGE_SIZE) {
    const studentIdPage = candidateIds.slice(index, index + PAGE_SIZE);
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,user_id,is_active,users!inner(id,organization_id,role,is_active)')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('id', studentIdPage)
      .eq('users.organization_id', actor.organizationId)
      .eq('users.role', 'STUDENT')
      .eq('users.is_active', true);
    if (error) throw new Error('Teacher task student account scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher task student account scope.');
    for (const student of data) {
      if (!isRecord(student) || typeof student.id !== 'string'
        || !studentIdPage.includes(student.id)
        || student.organization_id !== actor.organizationId
        || student.is_active !== true
        || typeof student.user_id !== 'string'
        || !isRecord(student.users)
        || student.users.id !== student.user_id
        || student.users.organization_id !== actor.organizationId
        || student.users.role !== 'STUDENT'
        || student.users.is_active !== true) {
        throw new Error('Supabase returned an invalid active teacher task student account.');
      }
      activeStudentIds.add(student.id);
    }
    if (!isTargetedLookup && studentIdPage.some((studentId) => !activeStudentIds.has(studentId))) {
      throw new SupabaseDailyTaskError('Student account is not active in the organization.', 404);
    }
  }
  return activeStudentIds;
}

async function actorTaskScope(
  actor: SupabaseActor,
  targetStudentIds?: readonly string[],
): Promise<TaskActorScope> {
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
    const [scope, classRelations] = await Promise.all([
      getAuthorizedTeacherStudentScope(actor),
      teacherClassRelationsForTeacherRead(actor),
    ]);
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
        classRelations,
        targetStudentIds,
      ),
      teacherScope: scope,
      classRelations,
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
    if (rows.length < PAGE_SIZE) break;
  }

  const classTaskIds = tasks
    .filter((task) => task.classAssignmentBatchId)
    .map((task) => task.id);
  if (classTaskIds.length === 0) return testHomeworkSchemaReady() ? attachTestHomeworkDetails(actor.organizationId, tasks) : tasks;
  const preJoinTaskIds = new Set<string>();
  for (let offset = 0; offset < classTaskIds.length; offset += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('class_task_prejoin_task_evaluations')
      .select('task_id,organization_id,status')
      .eq('organization_id', actor.organizationId)
      .eq('status', 'PRE_JOIN_EXEMPT')
      .in('task_id', classTaskIds.slice(offset, offset + PAGE_SIZE));
    if (error || !Array.isArray(data)) throw new Error('Class task membership evaluation read failed.');
    for (const row of data) {
      if (!isRecord(row)
        || row.organization_id !== actor.organizationId
        || row.status !== 'PRE_JOIN_EXEMPT'
        || typeof row.task_id !== 'string'
        || !classTaskIds.includes(row.task_id)) {
        throw new Error('Supabase returned an invalid class task membership evaluation.');
      }
      preJoinTaskIds.add(row.task_id);
    }
  }
  const scopedTasks = tasks.map((task) => preJoinTaskIds.has(task.id)
    ? {...task, isPreJoinExempt: true}
    : task);
  return testHomeworkSchemaReady() ? attachTestHomeworkDetails(actor.organizationId, scopedTasks) : scopedTasks;
}

async function classTaskActorScope(actor: SupabaseActor): Promise<TaskActorScope> {
  if (actor.role !== 'TEACHER') {
    throw new SupabaseDailyTaskError('Only teachers can manage class task assignments.', 403);
  }
  const [teacherScope, classRelations] = await Promise.all([
    getAuthorizedTeacherStudentScope(actor),
    teacherClassRelationsForTeacherRead(actor),
  ]);
  const teacher = teacherScope.teacherProfile;
  if (!teacher || teacher.userId !== actor.id || !teacher.id
    || (teacher.organizationId && teacher.organizationId !== actor.organizationId)) {
    throw new SupabaseDailyTaskError('Teacher profile was not found.', 403);
  }
  return {
    teacherId: teacher.id,
    authorizedStudentIds: await activeStudentsForTeacherScope(
      actor,
      teacher.id,
      teacherScope.relations,
      classRelations,
    ),
    teacherScope,
    classRelations,
  };
}
function isStoredDate(value: unknown, nullable = false): value is string | null {
  if (nullable && value === null) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isStoredNullableText(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.trim().length > 0);
}

function isStoredNullableInteger(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0);
}

function storedTaskPartSignature(task: TaskRecord): string | null {
  if (typeof task.subject_id !== 'string' || !task.subject_id.trim()
    || !isStoredDate(task.task_date)
    || !isStoredDate(task.due_date, true)
    || !isStoredNullableText(task.weekly_plan_id)
    || !isStoredNullableText(task.resource_id)
    || !isStoredNullableText(task.resource_topic_id)
    || typeof task.task_type !== 'string' || !TASK_TYPES.has(task.task_type as TaskType)
    || !isStoredNullableInteger(task.target_question_count)
    || !isStoredNullableInteger(task.target_duration_minutes)
    || !isStoredNullableInteger(task.start_page)
    || !isStoredNullableInteger(task.end_page)
    || !isStoredNullableText(task.title)
    || ((task.start_page === null) !== (task.end_page === null))
    || (typeof task.start_page === 'number' && typeof task.end_page === 'number'
      && task.end_page < task.start_page)) {
    return null;
  }
  return JSON.stringify([
    task.subject_id,
    task.weekly_plan_id,
    task.resource_id,
    task.resource_topic_id,
    task.task_date,
    task.due_date,
    task.task_type,
    task.target_question_count,
    task.target_duration_minutes,
    task.start_page,
    task.end_page,
    task.title,
  ]);
}

function storedTaskIds(response: unknown): {
  taskIds: string[];
  studentCount: number;
  parts: Array<{taskIds: string[]}>;
  storedStudentIdsByTaskId: Map<string, string>;
} | null {
  if (!isRecord(response) || !Array.isArray(response.tasks)
    || !Number.isInteger(response.studentCount) || Number(response.studentCount) < 1
    || !Number.isInteger(response.createdCount) || Number(response.createdCount) < 1
    || response.createdCount !== response.tasks.length) {
    return null;
  }
  const taskIds: string[] = [];
  const storedStudentIdsByTaskId = new Map<string, string>();
  const taskIdsBySignature = new Map<string, string[]>();
  const studentsBySignature = new Map<string, Set<string>>();
  const studentIds = new Set<string>();
  for (const task of response.tasks) {
    if (!isRecord(task) || typeof task.id !== 'string' || !task.id.trim()
      || typeof task.student_id !== 'string' || !task.student_id.trim()) {
      return null;
    }
    const signature = storedTaskPartSignature(task);
    if (!signature) return null;
    taskIds.push(task.id);
    storedStudentIdsByTaskId.set(task.id, task.student_id);
    studentIds.add(task.student_id);
    const partTaskIds = taskIdsBySignature.get(signature) ?? [];
    partTaskIds.push(task.id);
    taskIdsBySignature.set(signature, partTaskIds);
    const partStudents = studentsBySignature.get(signature) ?? new Set<string>();
    if (partStudents.has(task.student_id)) return null;
    partStudents.add(task.student_id);
    studentsBySignature.set(signature, partStudents);
  }
  const studentCount = Number(response.studentCount);
  const tasksPerStudent = taskIds.length / studentCount;
  if (new Set(taskIds).size !== taskIds.length
    || studentIds.size !== studentCount
    || !Number.isInteger(tasksPerStudent)
    || tasksPerStudent < 1
    || tasksPerStudent > 2
    || taskIdsBySignature.size !== tasksPerStudent
    || Array.from(taskIdsBySignature.keys()).some((signature) =>
      taskIdsBySignature.get(signature)?.length !== studentCount
      || studentsBySignature.get(signature)?.size !== studentCount)) {
    return null;
  }
  return {
    taskIds,
    studentCount,
    parts: Array.from(taskIdsBySignature.values()).map((partTaskIds) => ({taskIds: partTaskIds})),
    storedStudentIdsByTaskId,
  };
}

async function classTaskAssignmentContext(
  actor: SupabaseActor,
  scope: TaskActorScope,
  request: unknown,
): Promise<ClassTaskAssignmentContext | null> {
  if (!isRecord(request) || request.organization_id !== actor.organizationId
    || typeof request.idempotency_key !== 'string' || !request.idempotency_key.trim()
    || typeof request.created_at !== 'string' || !request.created_at.trim()) {
    return null;
  }
  const stored = storedTaskIds(request.response);
  if (!stored || !scope.teacherId || !scope.authorizedStudentIds || !scope.classRelations) return null;
  const supabase = getSupabaseServerClient();
  const tasksById = new Map<string, TaskRecord>();
  for (let offset = 0; offset < stored.taskIds.length; offset += PAGE_SIZE) {
    const taskIds = stored.taskIds.slice(offset, offset + PAGE_SIZE);
    const {data, error} = await supabase
      .from('tasks')
      .select(TASK_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .in('id', taskIds);
    if (error) throw new Error('Class task assignment task lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid class task assignment task list.');
    for (const value of data) {
      if (!isRecord(value) || typeof value.id !== 'string' || !taskIds.includes(value.id)
        || tasksById.has(value.id)) {
        return null;
      }
      tasksById.set(value.id, value);
    }
  }
  if (tasksById.size !== stored.taskIds.length) return null;

  const studentIds = Array.from(new Set(stored.taskIds.map((id) => {
    const task = tasksById.get(id);
    if (!task || task.organization_id !== actor.organizationId || task.is_deleted !== false
      || task.teacher_id !== scope.teacherId || typeof task.student_id !== 'string'
      || task.student_id !== stored.storedStudentIdsByTaskId.get(id)
      || !scope.authorizedStudentIds?.has(task.student_id)) {
      return '';
    }
    return task.student_id;
  })));
  if (studentIds.includes('') || studentIds.length !== stored.studentCount) return null;
  const expectedTasksPerStudent = stored.taskIds.length / stored.studentCount;
  const taskCountByStudent = new Map<string, number>();
  for (const id of stored.taskIds) {
    const studentId = String(tasksById.get(id)?.student_id);
    taskCountByStudent.set(studentId, (taskCountByStudent.get(studentId) ?? 0) + 1);
  }
  if (studentIds.some((studentId) => taskCountByStudent.get(studentId) !== expectedTasksPerStudent)) {
    return null;
  }

  const studentsById = new Map<string, Record<string, unknown>>();
  for (let offset = 0; offset < studentIds.length; offset += PAGE_SIZE) {
    const studentPage = studentIds.slice(offset, offset + PAGE_SIZE);
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,class_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .in('id', studentPage);
    if (error) throw new Error('Class task assignment student lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid class task assignment student list.');
    for (const value of data) {
      if (!isRecord(value) || typeof value.id !== 'string' || !studentPage.includes(value.id)
        || studentsById.has(value.id) || value.organization_id !== actor.organizationId
        || value.is_active !== true || typeof value.class_id !== 'string' || !value.class_id) {
        return null;
      }
      studentsById.set(value.id, value);
    }
  }
  if (studentsById.size !== studentIds.length) return null;
  const classIds = new Set(Array.from(studentsById.values()).map((student) => student.class_id));
  if (classIds.size !== 1) return null;
  const classId = Array.from(classIds)[0];
  if (typeof classId !== 'string' || !classId) return null;

  const taskRows = stored.taskIds.map((id) => tasksById.get(id)!);
  const subjectIds = new Set(taskRows.map((task) => task.subject_id));
  if (subjectIds.size !== 1 || typeof taskRows[0]?.subject_id !== 'string'
    || !scope.classRelations.some((relation) =>
      relation.isActive === true
      && relation.organizationId === actor.organizationId
      && relation.teacherId === scope.teacherId
      && relation.classId === classId
      && relation.subjectId === taskRows[0]?.subject_id)) {
    return null;
  }

  return {
    assignmentId: request.idempotency_key,
    classId,
    studentCount: stored.studentCount,
    taskIds: stored.taskIds,
    createdAt: request.created_at,
    parts: stored.parts,
    storedStudentIdsByTaskId: stored.storedStudentIdsByTaskId,
    tasksById,
  };
}

async function listClassTaskAssignmentContexts(
  actor: SupabaseActor,
  scope: TaskActorScope,
): Promise<ClassTaskAssignmentContext[]> {
  const requests: unknown[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await getSupabaseServerClient()
      .from('class_task_assignment_requests')
      .select('organization_id,idempotency_key,response,created_at')
      .eq('organization_id', actor.organizationId)
      .order('created_at')
      .order('idempotency_key')
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Class task assignment request lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid class task assignment request list.');
    requests.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  const contexts: ClassTaskAssignmentContext[] = [];
  for (const request of requests) {
    const context = await classTaskAssignmentContext(actor, scope, request);
    if (context) contexts.push(context);
  }
  return contexts;
}

export async function listSupabaseClassTaskAssignments(
  sessionUserId: string,
): Promise<SupabaseClassTaskAssignment[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') {
    throw new SupabaseDailyTaskError('Only teachers can manage class task assignments.', 403);
  }
  const scope = await classTaskActorScope(actor);
  const contexts = await listClassTaskAssignmentContexts(actor, scope);
  return contexts.map((context) => ({
    assignmentId: context.assignmentId,
    classId: context.classId,
    studentCount: context.studentCount,
    taskIds: context.taskIds,
    createdAt: context.createdAt,
    parts: context.parts.map((part) => ({
      taskIds: part.taskIds,
      task: mapTask(context.tasksById.get(part.taskIds[0]!), actor.organizationId),
    })),
  }));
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
  const task = mapTask(row, actor.organizationId);
  return testHomeworkSchemaReady() ? (await attachTestHomeworkDetails(actor.organizationId, [task]))[0] : task;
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
  if (type === 'TEST_TARGET') throw new SupabaseDailyTaskError('Test ödevini test atama işlemiyle oluşturun.', 400);
  const assignmentKind = input.assignmentKind === undefined
    ? 'INDIVIDUAL'
    : input.assignmentKind;
  if (assignmentKind !== 'INDIVIDUAL' && assignmentKind !== 'MAKEUP') {
    throw new SupabaseDailyTaskError('Individual task assignment kind is invalid.', 400);
  }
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
      assignment_kind: assignmentKind,
      verification_status: 'PENDING',
      verified_by: null,
      verification_note: null,
      original_task_date: validDate(input.originalTaskDate, 'originalTaskDate', true),
      is_deleted: false,
    })
    .select(TASK_COLUMNS)
    .single();
  if (error?.message?.includes('TASK_ASSIGNMENT_DUPLICATE')) {
    throw new SupabaseDailyTaskError(
      'Bu öğrenciye bu kaynaktan aynı veya çakışan sayfalar daha önce atanmış.',
      409,
    );
  }
  if (error) throw new Error('Task creation failed.');
  return mapTask(data, actor.organizationId);
}

export async function createSupabaseClassDailyTasks(
  sessionUserId: string,
  input: unknown,
): Promise<{
  tasks: DailyTask[];
  studentCount: number;
  createdCount: number;
  replayed: boolean;
}> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'STUDENT') {
    throw new SupabaseDailyTaskError('Students cannot create tasks.', 403);
  }
  if (!isRecord(input) || !Array.isArray(input.assignments)
    || input.assignments.length < 1 || input.assignments.length > 2) {
    throw new SupabaseDailyTaskError('One or two class task assignments are required.', 400);
  }

  const classId = requiredText(input.classId, 'classId');
  const idempotencyKey = requiredText(input.idempotencyKey, 'idempotencyKey');
  if (idempotencyKey.length > 128) {
    throw new SupabaseDailyTaskError('idempotencyKey is invalid.', 400);
  }
  let studentIds: string[] | undefined;
  if (input.studentIds !== undefined) {
    const rawStudentIds = input.studentIds;
    if (!Array.isArray(rawStudentIds) || rawStudentIds.length < 1 || rawStudentIds.length > 100
      || rawStudentIds.some((studentId: unknown) =>
        typeof studentId !== 'string' || !studentId.trim()
      )) {
      throw new SupabaseDailyTaskError('studentIds must contain one to 100 student ids.', 400);
    }
    studentIds = [...new Set(rawStudentIds
      .filter((studentId): studentId is string => typeof studentId === 'string')
      .map((studentId) => studentId.trim()))].sort();
    if (studentIds.length !== rawStudentIds.length) {
      throw new SupabaseDailyTaskError('studentIds must not contain duplicates.', 400);
    }
  }
  const assignments = input.assignments.map((value) => {
    if (!isRecord(value)) throw new SupabaseDailyTaskError('Task assignment is invalid.', 400);
    const subjectId = requiredText(value.subjectId, 'subjectId');
    const resourceId = optionalText(value.resourceId, 'resourceId');
    const resourceTopicId = optionalText(value.resourceTopicId, 'resourceTopicId');
    const taskDate = validDate(value.taskDate, 'taskDate')!;
    const dueDate = validDate(value.dueDate, 'dueDate', true);
    const type = taskType(value.taskType);
    if (type === 'TEST_TARGET') throw new SupabaseDailyTaskError('Test ödevini test atama işlemiyle oluşturun.', 400);
    const targetQuestionCount = optionalInteger(value.targetQuestionCount, 'targetQuestionCount');
    const targetDurationMinutes = optionalInteger(value.targetDurationMinutes, 'targetDurationMinutes');
    const startPage = optionalInteger(value.startPage, 'startPage');
    const endPage = optionalInteger(value.endPage, 'endPage');
    if ((startPage === null) !== (endPage === null) || (startPage !== null && endPage! < startPage)) {
      throw new SupabaseDailyTaskError('startPage and endPage must form a valid page range.', 400);
    }
    const description = optionalText(value.description, 'description');
    const hasPageTarget = Boolean(resourceId && startPage !== null && startPage > 0 && endPage !== null && endPage >= startPage);
    const hasFreeInstruction = type === 'FREE_TASK' && Boolean(description);
    if ((targetQuestionCount ?? 0) <= 0 && (targetDurationMinutes ?? 0) <= 0 && !hasPageTarget && !hasFreeInstruction) {
      throw new SupabaseDailyTaskError('A page target, instruction, or positive question or duration target is required.', 400);
    }
    if (dueDate && dueDate < taskDate) {
      throw new SupabaseDailyTaskError('dueDate must not be earlier than taskDate.', 400);
    }
    return {
      subjectId,
      resourceId,
      resourceTopicId,
      taskDate,
      dueDate,
      taskType: type,
      targetQuestionCount,
      targetDurationMinutes,
      startPage,
      endPage,
      description,
    };
  });

  const subjectIds = new Set(assignments.map((assignment) => assignment.subjectId));
  const resourceIds = new Set(assignments.map((assignment) => assignment.resourceId));
  const taskDates = new Set(assignments.map((assignment) => assignment.taskDate));
  const dueDates = new Set(assignments.map((assignment) => assignment.dueDate));
  if (subjectIds.size !== 1 || resourceIds.size !== 1 || taskDates.size !== 1 || dueDates.size !== 1) {
    throw new SupabaseDailyTaskError('Class assignments must share a subject, resource, and date range.', 400);
  }

  const supabase = getSupabaseServerClient();
  const resourceId = assignments[0].resourceId;
  const {data: classRow, error: classError} = await supabase
    .from('classes')
    .select('id,organization_id,is_active')
    .eq('id', classId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true)
    .maybeSingle();
  if (classError) throw new Error('Class task assignment class lookup failed.');
  if (!isRecord(classRow) || classRow.id !== classId
    || classRow.organization_id !== actor.organizationId || classRow.is_active !== true) {
    throw new SupabaseDailyTaskError('Class was not found in the active organization.', 404);
  }

  let teacherId: string;
  if (actor.role === 'TEACHER') {
    const [scope, classRelations] = await Promise.all([
      getAuthorizedTeacherStudentScope(actor),
      teacherClassRelationsForTeacherRead(actor),
    ]);
    const teacher = scope.teacherProfile;
    if (!teacher || teacher.userId !== actor.id || !teacher.id
      || (teacher.organizationId && teacher.organizationId !== actor.organizationId)) {
      throw new SupabaseDailyTaskError('Active teacher profile is required.', 403);
    }
    teacherId = teacher.id;
    const hasClassSubjectAccess = classRelations.some((relation) =>
      relation.isActive !== false
      && relation.organizationId === actor.organizationId
      && relation.teacherId === teacherId
      && relation.classId === classId
      && relation.subjectId === assignments[0].subjectId
    );
    if (!hasClassSubjectAccess || teacher.branchSubjectId !== assignments[0].subjectId) {
      throw new SupabaseDailyTaskError('Teacher is not authorized to assign this subject to the class.', 403);
    }
  } else {
    teacherId = requiredText(input.teacherId, 'teacherId');
    await activeTeacher(actor, teacherId);
  }

  await validateSubject(actor, assignments[0].subjectId);
  if (resourceId) {
    let hasResourceAccess = false;
    if (actor.role === 'TEACHER') {
      const classResourceAssignments = await listClassResourceAssignments(actor.id);
      hasResourceAccess = classResourceAssignments.some((assignment) =>
        assignment.isActive
        && assignment.organizationId === actor.organizationId
        && assignment.classId === classId
        && assignment.resourceId === resourceId);
    }

    if (!hasResourceAccess) {
      const {data: resourceAssignment, error: resourceAssignmentError} = await supabase
        .from('teacher_resource_assignments')
        .select('id')
        .eq('organization_id', actor.organizationId)
        .eq('teacher_id', teacherId)
        .eq('resource_id', resourceId)
        .eq('is_active', true)
        .maybeSingle();
      if (resourceAssignmentError) {
        throw new Error('Teacher resource authorization lookup failed.');
      }
      hasResourceAccess = isRecord(resourceAssignment) && typeof resourceAssignment.id === 'string';
    }

    if (!hasResourceAccess) {
      throw new SupabaseDailyTaskError('Teacher is not authorized to use this resource.', 403);
    }
  }
  const {data, error} = await supabase.rpc(
    studentIds ? 'create_class_tasks_atomic_for_students' : 'create_class_tasks_atomic',
    {
      p_actor_id: actor.id,
      p_organization_id: actor.organizationId,
      p_class_id: classId,
      p_teacher_id: teacherId,
      p_subject_id: assignments[0].subjectId,
      p_idempotency_key: idempotencyKey,
      p_assignments: assignments,
      ...(studentIds ? {p_student_ids: studentIds} : {}),
    },
  );
  if (error) {
    const message = typeof error.message === 'string' ? error.message : '';
    const assignmentErrors: Record<string, {message: string; status: 400 | 403 | 404 | 409}> = {
      TASK_ASSIGNMENT_UNAUTHORIZED: {message: 'Teacher is not authorized to assign tasks to this class.', status: 403},
      TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE: {message: 'Teacher is not authorized to use this resource.', status: 403},
      TASK_ASSIGNMENT_CLASS_NOT_FOUND: {message: 'Class was not found in the active organization.', status: 404},
      TASK_ASSIGNMENT_NO_ACTIVE_STUDENTS: {message: 'The class has no active students to receive this task.', status: 409},
      TASK_ASSIGNMENT_DUPLICATE: {message: 'En az bir öğrenciye bu kaynaktan aynı veya çakışan sayfalar atanmış; yeni ödev oluşturulmadı.', status: 409},
      TASK_ASSIGNMENT_IDEMPOTENCY_CONFLICT: {message: 'This idempotency key was already used for a different task request.', status: 409},
      TASK_ASSIGNMENT_RESOURCE_INVALID: {message: 'The selected resource is not available to the assignment recipients.', status: 400},
      TASK_ASSIGNMENT_TOPIC_INVALID: {message: 'The selected topic does not belong to the resource.', status: 400},
      TASK_ASSIGNMENT_SUBJECT_INVALID: {message: 'The selected subject is not active in the organization.', status: 400},
      TASK_ASSIGNMENT_RECIPIENT_INVALID: {message: 'Seçilen öğrenciler artık bu sınıfın aktif üyeleri değil.', status: 400},
    };
    const knownError = Object.entries(assignmentErrors).find(([code]) => message.includes(code))?.[1];
    if (knownError) throw new SupabaseDailyTaskError(knownError.message, knownError.status);
    console.error('SUPABASE_CLASS_TASK_BATCH_FAILED', {
      code: typeof error.code === 'string' ? error.code : undefined,
      message: message.slice(0, 200),
    });
    throw new SupabaseDailyTaskError('Atomic class task assignment failed.', 502);
  }
  if (!isRecord(data) || !Array.isArray(data.tasks)
    || typeof data.studentCount !== 'number' || !Number.isInteger(data.studentCount)
    || typeof data.createdCount !== 'number' || !Number.isInteger(data.createdCount)
    || typeof data.replayed !== 'boolean') {
    throw new Error('Supabase returned an invalid atomic class task assignment result.');
  }
  const tasks = data.tasks.map((task) => mapTask(task, actor.organizationId));
  if (tasks.length !== data.createdCount || data.studentCount < 1
    || data.createdCount !== data.studentCount * assignments.length) {
    throw new Error('Atomic class task assignment result count did not match its task rows.');
  }
  return {tasks, studentCount: data.studentCount, createdCount: data.createdCount, replayed: data.replayed};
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
  if (actor.role !== 'STUDENT' && Object.hasOwn(input, 'verificationStatus')
    && Object.keys(input).some((key) => key !== 'verificationStatus'
      && key !== 'verifiedBy' && key !== 'verifiedAt')) {
    throw new SupabaseDailyTaskError('Task approval updates may only change verificationStatus.', 400);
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
    if (patch.is_completed === true) {
      patch.verification_status = 'PENDING';
    }
    if (patch.status !== undefined
      && patch.status !== 'IN_PROGRESS'
      && patch.status !== 'COMPLETED'
      && patch.status !== 'LATE_COMPLETED') {
      throw new SupabaseDailyTaskError('Students may only update their task progress.', 403);
    }
  } else if (Object.hasOwn(patch, 'verification_status')) {
    if (patch.verification_status !== 'VERIFIED' && patch.verification_status !== 'PENDING') {
      throw new SupabaseDailyTaskError('Teachers may only approve or undo task approval.', 400);
    }
    if (current.is_completed !== true) {
      throw new SupabaseDailyTaskError('Only student-completed tasks can be approved.', 409);
    }
    if (patch.verification_status === current.verification_status) {
      throw new SupabaseDailyTaskError('The task already has this approval status.', 409);
    }
    if (patch.verification_status === 'PENDING' && current.verification_status !== 'VERIFIED') {
      throw new SupabaseDailyTaskError('Only an approved task can have its approval undone.', 409);
    }
    patch.verified_by = patch.verification_status === 'VERIFIED' ? actor.id : null;
    patch.teacher_verified_at = patch.verification_status === 'VERIFIED'
      ? new Date().toISOString()
      : null;
    patch.verification_note = null;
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
    if (legacyHomeworkSubmitEnabled() && current.task_type !== 'TEST_TARGET') {
      throw new SupabaseDailyTaskError('Çalışmayı ödev teslimi üzerinden kaydedin.', 403);
    }
  } else if (actor.role === 'TEACHER') {
    await authorizeTeacherTask(actor, current, await actorTaskScope(actor));
  }

  const patch = mapTaskUpdates(input, actor, current);
  const isApprovalUpdate = actor.role !== 'STUDENT' && Object.hasOwn(patch, 'verification_status');
  if (current.task_type === 'TEST_TARGET') {
    if (!isApprovalUpdate) throw new SupabaseDailyTaskError('Bu ödev için test işlemlerini kullanın.', 403);
    try {
      const row = await homeworkRpc('test_homework_approval', {
        org: actor.organizationId, actor: actor.id, task_id: id,
        approved: patch.verification_status === 'VERIFIED', expected: current.verification_status,
      });
      return (await attachTestHomeworkDetails(actor.organizationId, [mapTask(row, actor.organizationId)]))[0];
    } catch (error) {
      if (error instanceof TestHomeworkError) {
        const status = error.status === 400 || error.status === 403 || error.status === 404 || error.status === 409 ? error.status : 502;
        throw new SupabaseDailyTaskError(error.message, status);
      }
      throw error;
    }
  }
  if (patch.task_type === 'TEST_TARGET') throw new SupabaseDailyTaskError('Test ödevini test atama işlemiyle oluşturun.', 400);
  const isTeacherTaskEdit = actor.role === 'TEACHER' && !isApprovalUpdate;
  if (isTeacherTaskEdit) {
    const editLockReason = getTaskEditLockReason(current);
    if (editLockReason) throw new SupabaseDailyTaskError(editLockReason, 409);
  }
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
  let updateQuery = getSupabaseServerClient()
    .from('tasks')
    .update(patch)
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false);
  if (isApprovalUpdate) {
    updateQuery = updateQuery
      .eq('is_completed', true)
      .eq('verification_status', current.verification_status);
  } else if (isTeacherTaskEdit) {
    updateQuery = updateQuery.eq('is_completed', false);
  }
  const {data, error} = await updateQuery.select(TASK_COLUMNS).maybeSingle();
  if (error) throw new Error('Task update failed.');
  if (!data) {
    if (isApprovalUpdate) {
      throw new SupabaseDailyTaskError('Task approval changed before this update; refresh and try again.', 409);
    }
    if (isTeacherTaskEdit) {
      const latest = await findTask(actor, id);
      const editLockReason = getTaskEditLockReason(latest);
      if (editLockReason) throw new SupabaseDailyTaskError(editLockReason, 409);
      throw new SupabaseDailyTaskError('Ödev düzenleme sırasında değişti. Yenileyip tekrar deneyin.', 409);
    }
    throw new SupabaseDailyTaskError('Task was not found in the active organization.', 404);
  }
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
  if (current.task_type === 'TEST_TARGET') {
    await homeworkRpc('test_homework_manage', {org: actor.organizationId, actor: actor.id, input: {taskId: id, delete: true}});
    return;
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

function classTaskRpcError(error: unknown, operation: 'update' | 'delete'): never {
  const message = isRecord(error) && typeof error.message === 'string' ? error.message : '';
  const mapped: Record<string, {message: string; status: 400 | 403 | 404 | 409}> = {
    TASK_CLASS_ASSIGNMENT_NOT_FOUND: {
      message: 'Class task assignment was not found in the active organization.',
      status: 404,
    },
    TASK_CLASS_ASSIGNMENT_UNAUTHORIZED: {
      message: 'Teacher is not authorized to manage this class task assignment.',
      status: 403,
    },
    TASK_CLASS_ASSIGNMENT_UNAUTHORIZED_SUBJECT: {
      message: 'Teacher is not authorized to use this subject for the class.',
      status: 403,
    },
    TASK_CLASS_ASSIGNMENT_UNAUTHORIZED_RESOURCE: {
      message: 'Teacher is not authorized to use this resource for the class.',
      status: 403,
    },
    TASK_CLASS_ASSIGNMENT_RESOURCE_INVALID: {
      message: 'The selected resource or topic is not active for this subject.',
      status: 400,
    },
    TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET: {
      message: 'Class task assignment membership changed; refresh and try again.',
      status: 409,
    },
    TASK_CLASS_ASSIGNMENT_INVALID_UPDATE: {
      message: 'Class task assignment update is invalid.',
      status: 400,
    },
    TASK_CLASS_ASSIGNMENT_STATE_CONFLICT: {
      message: 'One or more tasks are no longer eligible for this operation.',
      status: 409,
    },
    TASK_CLASS_ASSIGNMENT_COMPLETION_LOCKED: {
      message: CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON,
      status: 409,
    },
    TASK_CLASS_ASSIGNMENT_ACTIVE_STUDY_RECORD: {
      message: 'Tasks linked to active study records cannot be deleted.',
      status: 409,
    },
  };
  const known = Object.entries(mapped).find(([code]) => message.includes(code))?.[1];
  if (known) throw new SupabaseDailyTaskError(known.message, known.status);
  console.error(`SUPABASE_CLASS_TASK_ASSIGNMENT_${operation.toUpperCase()}_FAILED`, {
    code: isRecord(error) && typeof error.code === 'string' ? error.code : undefined,
    message: message.slice(0, 200),
  });
  throw new SupabaseDailyTaskError(`Atomic class task assignment ${operation} failed.`, 502);
}

async function findClassTaskAssignmentContext(
  actor: SupabaseActor,
  scope: TaskActorScope,
  assignmentId: string,
): Promise<ClassTaskAssignmentContext> {
  const {data, error} = await getSupabaseServerClient()
    .from('class_task_assignment_requests')
    .select('organization_id,idempotency_key,response,created_at')
    .eq('organization_id', actor.organizationId)
    .eq('idempotency_key', assignmentId)
    .maybeSingle();
  if (error) throw new Error('Class task assignment request lookup failed.');
  const context = await classTaskAssignmentContext(actor, scope, data);
  if (!context || context.assignmentId !== assignmentId) {
    throw new SupabaseDailyTaskError('Class task assignment was not found in the active teacher scope.', 404);
  }
  return context;
}

async function validateClassTaskResourceAuthorization(
  actor: SupabaseActor,
  classId: string,
  teacherId: string,
  subjectId: string,
  resourceId: string,
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const [classRelations, classAssignments, studentAssignments, teacherAssignment] = await Promise.all([
    teacherClassRelationsForTeacherRead(actor),
    listClassResourceAssignments(actor.id),
    listAuthorizedStudentResourceAssignments(actor.id),
    supabase
      .from('teacher_resource_assignments')
      .select('id,organization_id,teacher_id,resource_id,is_active')
      .eq('organization_id', actor.organizationId)
      .eq('teacher_id', teacherId)
      .eq('resource_id', resourceId)
      .eq('is_active', true)
      .maybeSingle(),
  ]);
  if (!classRelations.some((relation) =>
    relation.isActive === true
    && relation.organizationId === actor.organizationId
    && relation.teacherId === teacherId
    && relation.classId === classId
    && relation.subjectId === subjectId)) {
    throw new SupabaseDailyTaskError('Teacher is not authorized to assign this subject to the class.', 403);
  }
  if (teacherAssignment.error) throw new Error('Teacher resource authorization lookup failed.');
  const hasClassGrant = classAssignments.some((assignment) =>
    assignment.isActive
    && assignment.organizationId === actor.organizationId
    && assignment.classId === classId
    && assignment.resourceId === resourceId);
  const hasTeacherGrant = isRecord(teacherAssignment.data)
    && teacherAssignment.data.organization_id === actor.organizationId
    && teacherAssignment.data.teacher_id === teacherId
    && teacherAssignment.data.resource_id === resourceId
    && teacherAssignment.data.is_active === true;
  if (!hasClassGrant && !hasTeacherGrant) {
    throw new SupabaseDailyTaskError('Teacher is not authorized to use this resource for the class.', 403);
  }
  if (hasClassGrant) return;

  const activeStudentIds = new Set<string>();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,user_id,is_active,users!inner(id,organization_id,role,is_active)')
      .eq('organization_id', actor.organizationId)
      .eq('class_id', classId)
      .eq('is_active', true)
      .eq('users.organization_id', actor.organizationId)
      .eq('users.role', 'STUDENT')
      .eq('users.is_active', true)
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Class resource student authorization lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid class resource student list.');
    for (const student of data) {
      if (!isRecord(student) || typeof student.id !== 'string'
        || student.organization_id !== actor.organizationId
        || typeof student.user_id !== 'string' || student.is_active !== true
        || !isRecord(student.users) || student.users.id !== student.user_id
        || student.users.organization_id !== actor.organizationId
        || student.users.role !== 'STUDENT' || student.users.is_active !== true) {
        throw new Error('Supabase returned an invalid active class resource student.');
      }
      activeStudentIds.add(student.id);
    }
    if (data.length < PAGE_SIZE) break;
  }
  const assignedStudentIds = new Set(studentAssignments.filter((assignment) =>
    assignment.isActive
    && assignment.organizationId === actor.organizationId
    && assignment.resourceId === resourceId)
    .map((assignment) => assignment.studentId));
  if (activeStudentIds.size === 0
    || Array.from(activeStudentIds).some((studentId) => !assignedStudentIds.has(studentId))) {
    throw new SupabaseDailyTaskError(
      'The resource must be assigned to the class or every active student in the class.',
      403,
    );
  }
}

function exactTaskIds(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new SupabaseDailyTaskError(`${name} must contain task IDs.`, 400);
  }
  const ids = value.map((id) => requiredText(id, name));
  if (new Set(ids).size !== ids.length) {
    throw new SupabaseDailyTaskError(`${name} must not contain duplicate task IDs.`, 400);
  }
  return ids;
}

function normalizedReference(
  patch: Record<string, unknown>,
  current: TaskRecord,
  columnName: string,
): string | null {
  const value = Object.hasOwn(patch, columnName) ? patch[columnName] : current[columnName];
  return typeof value === 'string' ? value : null;
}

export async function updateSupabaseClassTaskAssignment(
  sessionUserId: string,
  input: SupabaseClassTaskAssignmentUpdateInput,
): Promise<DailyTask[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') {
    throw new SupabaseDailyTaskError('Only teachers can manage class task assignments.', 403);
  }
  if (!isRecord(input) || !Array.isArray(input.patches) || input.patches.length < 1) {
    throw new SupabaseDailyTaskError('Class task assignment patches are required.', 400);
  }
  const assignmentId = requiredText(input.assignmentId, 'assignmentId');
  const scope = await classTaskActorScope(actor);
  const context = await findClassTaskAssignmentContext(actor, scope, assignmentId);
  if (context.taskIds.some((taskId) => getTaskEditLockReason(context.tasksById.get(taskId)!))) {
    throw new SupabaseDailyTaskError(CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON, 409);
  }

  const seenTaskIds = new Set<string>();
  const rpcPatches: Array<{taskIds: string[]; updates: Record<string, unknown>}> = [];
  const resourceReferences = new Map<string, {subjectId: string; resourceId: string}>();
  for (const value of input.patches) {
    if (!isRecord(value) || !isRecord(value.updates)) {
      throw new SupabaseDailyTaskError('Class task assignment patch is invalid.', 400);
    }
    const taskIds = exactTaskIds(value.taskIds, 'taskIds');
    if (taskIds.some((id) => !context.tasksById.has(id) || seenTaskIds.has(id))) {
      throw new SupabaseDailyTaskError('Patches must cover exact task membership once.', 400);
    }
    for (const taskId of taskIds) seenTaskIds.add(taskId);
    if (Object.keys(value.updates).some((key) => !CLASS_TASK_UPDATE_FIELDS.has(key))) {
      throw new SupabaseDailyTaskError('Class task updates cannot change identity, references, or completion state.', 400);
    }

    let commonPatch: Record<string, unknown> | undefined;
    for (const taskId of taskIds) {
      const current = context.tasksById.get(taskId)!;
      const updates = {...value.updates};
      const subjectId = Object.hasOwn(updates, 'subjectId')
        ? requiredText(updates.subjectId, 'subjectId')
        : undefined;
      delete updates.subjectId;
      const patch = Object.keys(updates).length ? mapTaskUpdates(updates, actor, current) : {};
      if (subjectId !== undefined) patch.subject_id = subjectId;
      const effectiveTaskDate = typeof patch.task_date === 'string'
        ? patch.task_date
        : String(current.task_date);
      const effectiveDueDate = Object.hasOwn(patch, 'due_date') ? patch.due_date : current.due_date;
      if (typeof effectiveDueDate === 'string' && effectiveDueDate < effectiveTaskDate) {
        throw new SupabaseDailyTaskError('dueDate must not be earlier than taskDate.', 400);
      }
      const effectiveSubjectId = typeof patch.subject_id === 'string'
        ? patch.subject_id
        : typeof current.subject_id === 'string' ? current.subject_id : undefined;
      if (!effectiveSubjectId) {
        throw new SupabaseDailyTaskError('Task subject reference is invalid.', 400);
      }
      const merged = {
        studentId: String(current.student_id),
        teacherId: String(current.teacher_id),
        subjectId: effectiveSubjectId,
        resourceId: normalizedReference(patch, current, 'resource_id'),
        resourceTopicId: normalizedReference(patch, current, 'resource_topic_id'),
        weeklyPlanId: normalizedReference(patch, current, 'weekly_plan_id'),
      };
      await validateTaskReferences(actor, merged, scope.teacherScope);
      if (merged.resourceId) {
        const key = `${merged.subjectId}\u0000${merged.resourceId}`;
        resourceReferences.set(key, {
          subjectId: merged.subjectId,
          resourceId: merged.resourceId,
        });
      }
      if (commonPatch && JSON.stringify(commonPatch) !== JSON.stringify(patch)) {
        throw new SupabaseDailyTaskError('Each patch must apply identical updates to its exact task IDs.', 400);
      }
      commonPatch = patch;
    }
    rpcPatches.push({taskIds, updates: commonPatch!});
  }
  if (seenTaskIds.size !== context.taskIds.length
    || context.taskIds.some((id) => !seenTaskIds.has(id))) {
    throw new SupabaseDailyTaskError('Patches must cover exact task membership once.', 400);
  }
  for (const reference of resourceReferences.values()) {
    await validateClassTaskResourceAuthorization(
      actor,
      context.classId,
      scope.teacherId!,
      reference.subjectId,
      reference.resourceId,
    );
  }

  const {data, error} = await getSupabaseServerClient().rpc('update_class_tasks_atomic', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_assignment_id: assignmentId,
    p_task_ids: context.taskIds,
    p_patches: rpcPatches,
  });
  if (error) classTaskRpcError(error, 'update');
  if (!isRecord(data) || !Array.isArray(data.tasks) || data.tasks.length !== context.taskIds.length) {
    throw new SupabaseDailyTaskError('Atomic class task assignment update returned an invalid result.', 502);
  }
  const returnedIds = data.tasks.map((task) => isRecord(task) ? task.id : undefined);
  if (returnedIds.some((id) => typeof id !== 'string')
    || new Set(returnedIds).size !== context.taskIds.length
    || context.taskIds.some((id) => !returnedIds.includes(id))) {
    throw new SupabaseDailyTaskError('Atomic class task assignment update returned an incomplete result.', 502);
  }
  return data.tasks.map((task) => {
    if (!isRecord(task)) throw new SupabaseDailyTaskError('Atomic class task assignment update returned an invalid task.', 502);
    const current = context.tasksById.get(String(task.id));
    if (!current || task.is_completed !== current.is_completed
      || task.verification_status !== current.verification_status
      || task.status !== current.status
      || task.student_completed_at !== current.student_completed_at) {
      throw new SupabaseDailyTaskError('Atomic class task assignment update changed student completion state.', 502);
    }
    return mapTask(task, actor.organizationId);
  });
}

export async function deleteSupabaseClassTaskAssignment(
  sessionUserId: string,
  assignmentIdInput: string,
): Promise<{deletedTaskIds: string[]}> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'TEACHER') {
    throw new SupabaseDailyTaskError('Only teachers can manage class task assignments.', 403);
  }
  const assignmentId = requiredText(assignmentIdInput, 'assignmentId');
  const scope = await classTaskActorScope(actor);
  const context = await findClassTaskAssignmentContext(actor, scope, assignmentId);
  if (context.taskIds.every((id) => context.tasksById.get(id)?.task_type === 'TEST_TARGET')) {
    const result = await homeworkRpc('test_homework_manage', {org: actor.organizationId, actor: actor.id,
      input: {assignmentId, delete: true}});
    if (isRecord(result) && Array.isArray(result.taskIds)) return {deletedTaskIds: result.taskIds as string[]};
    throw new SupabaseDailyTaskError('Test ödevi silme sonucu okunamadı.', 502);
  }
  const {data, error} = await getSupabaseServerClient().rpc('delete_class_tasks_atomic', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_assignment_id: assignmentId,
    p_task_ids: context.taskIds,
  });
  if (error) classTaskRpcError(error, 'delete');
  const deletedTaskIds: unknown = isRecord(data) ? data.deletedTaskIds : undefined;
  if (!Array.isArray(deletedTaskIds)
    || deletedTaskIds.length !== context.taskIds.length
    || new Set(deletedTaskIds).size !== context.taskIds.length
    || deletedTaskIds.some((id) => typeof id !== 'string')
    || context.taskIds.some((id) => !deletedTaskIds.includes(id))) {
    throw new SupabaseDailyTaskError('Atomic class task assignment delete returned an invalid result.', 502);
  }
  return {deletedTaskIds: deletedTaskIds as string[]};
}
