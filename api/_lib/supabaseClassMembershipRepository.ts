import {lgsPortalScope} from './lgsTeacherScope.js';
import {requireSupabaseAdminActor, requireSupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {SupabaseDailyTaskError} from './supabaseDailyTasksRepository.js';

type Row = Record<string, unknown>;

export type ClassTaskExemption = {
  id: string;
  studentId: string;
  classId: string;
  classAssignmentBatchId: string;
  subjectId: string;
  resourceId?: string;
  resourceTopicId?: string;
  assignedAt: string;
  joinedAt: string;
  taskDate: string;
  dueDate?: string;
  taskType: string;
  title?: string;
  startPage?: number;
  endPage?: number;
  status: 'PRE_JOIN_EXEMPT';
};

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function mapExemption(value: unknown, organizationId: string, studentId: string): ClassTaskExemption {
  if (!isRecord(value)
    || value.organization_id !== organizationId
    || value.student_id !== studentId
    || typeof value.class_id !== 'string'
    || typeof value.class_assignment_batch_id !== 'string'
    || typeof value.subject_id !== 'string'
    || typeof value.assigned_at !== 'string'
    || typeof value.joined_at !== 'string'
    || typeof value.task_date !== 'string'
    || typeof value.task_type !== 'string'
    || typeof value.assignment_index !== 'number') {
    throw new Error('Supabase returned an invalid class task exemption.');
  }
  const startPage = typeof value.start_page === 'number' ? value.start_page : undefined;
  const endPage = typeof value.end_page === 'number' ? value.end_page : undefined;
  return {
    id: `${value.class_assignment_batch_id}:${value.assignment_index}`,
    studentId,
    classId: value.class_id,
    classAssignmentBatchId: value.class_assignment_batch_id,
    subjectId: value.subject_id,
    ...(typeof value.resource_id === 'string' ? {resourceId: value.resource_id} : {}),
    ...(typeof value.resource_topic_id === 'string' ? {resourceTopicId: value.resource_topic_id} : {}),
    assignedAt: value.assigned_at,
    joinedAt: value.joined_at,
    taskDate: value.task_date,
    ...(typeof value.due_date === 'string' ? {dueDate: value.due_date} : {}),
    taskType: value.task_type,
    ...(typeof value.title === 'string' ? {title: value.title} : {}),
    ...(startPage !== undefined ? {startPage} : {}),
    ...(endPage !== undefined ? {endPage} : {}),
    status: 'PRE_JOIN_EXEMPT',
  };
}

export async function listSupabaseClassTaskExemptions(
  sessionUserId: string,
): Promise<ClassTaskExemption[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role !== 'STUDENT') return [];

  const supabase = getSupabaseServerClient();
  const {data: student, error: studentError} = await lgsPortalScope(supabase
    .from('students')
    .select('id,organization_id,user_id'))
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.id)
    .eq('is_active', true)
    .maybeSingle();
  if (studentError) throw new Error('Student membership lookup failed.');
  if (!isRecord(student)
    || student.organization_id !== actor.organizationId
    || student.user_id !== actor.id
    || typeof student.id !== 'string') {
    return [];
  }
  const studentId = student.id;

  const {data, error} = await supabase
    .from('class_task_prejoin_exemptions')
    .select('organization_id,student_id,class_id,class_assignment_batch_id,subject_id,assigned_at,joined_at,assignment_index,resource_id,resource_topic_id,task_date,due_date,task_type,title,start_page,end_page')
    .eq('organization_id', actor.organizationId)
    .eq('student_id', studentId)
    .order('assigned_at', {ascending: false})
    .order('assignment_index');
  if (error || !Array.isArray(data)) throw new Error('Class task exemptions read failed.');
  return data.map((row) => mapExemption(row, actor.organizationId, studentId));
}

export async function listUnverifiedStudentClassMemberships(
  sessionUserId: string,
): Promise<Row[]> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const {data, error} = await getSupabaseServerClient()
    .from('student_class_memberships')
    .select('id,organization_id,student_id,class_id,left_at,verification_status,evidence')
    .eq('organization_id', actor.organizationId)
    .eq('verification_status', 'NEEDS_REVIEW')
    .order('student_id')
    .order('id');
  if (error || !Array.isArray(data)) throw new Error('Student class membership review list failed.');
  return data.filter((row) => isRecord(row)
    && row.organization_id === actor.organizationId
    && row.verification_status === 'NEEDS_REVIEW'
    && typeof row.id === 'string'
    && typeof row.student_id === 'string'
    && typeof row.class_id === 'string');
}

export async function verifyStudentClassMembership(
  sessionUserId: string,
  input: unknown,
): Promise<Row> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  if (!isRecord(input)
    || typeof input.membershipId !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.membershipId)
    || typeof input.joinedAt !== 'string'
    || typeof input.evidence !== 'string'
    || input.evidence.trim().length === 0
    || input.evidence.trim().length > 500) {
    throw new SupabaseDailyTaskError('Katılım tarihi ve doğrulama kanıtı geçerli olmalıdır.', 400);
  }

  const joinedAt = new Date(input.joinedAt);
  if (!Number.isFinite(joinedAt.getTime()) || joinedAt.toISOString() !== input.joinedAt) {
    throw new SupabaseDailyTaskError('Katılım tarihi ISO 8601 biçiminde olmalıdır.', 400);
  }
  if (joinedAt.getTime() > Date.now()) {
    throw new SupabaseDailyTaskError('Gelecekteki bir katılım tarihi doğrulanamaz.', 400);
  }

  const {data, error} = await getSupabaseServerClient().rpc('verify_student_class_membership', {
    p_actor_id: actor.id,
    p_organization_id: actor.organizationId,
    p_membership_id: input.membershipId,
    p_joined_at: joinedAt.toISOString(),
    p_evidence: input.evidence.trim(),
  });
  if (error) {
    if (error.message?.includes('STUDENT_MEMBERSHIP_FORBIDDEN')) {
      throw new SupabaseDailyTaskError('Bu işlem için etkin ADMIN yetkisi gerekir.', 403);
    }
    if (error.message?.includes('STUDENT_MEMBERSHIP_INVALID')) {
      throw new SupabaseDailyTaskError('Katılım tarihi veya kanıt bilgisi geçersiz.', 400);
    }
    if (error.message?.includes('STUDENT_MEMBERSHIP_NOT_REVIEWABLE')) {
      throw new SupabaseDailyTaskError('Üyelik artık doğrulama beklemiyor.', 409);
    }
    if (error.message?.includes('STUDENT_MEMBERSHIP_DATE_CONFLICT')) {
      throw new SupabaseDailyTaskError('Katılım tarihi başka bir sınıf üyelik dönemiyle çakışıyor.', 409);
    }
    console.error('STUDENT_CLASS_MEMBERSHIP_VERIFY_FAILED', {
      code: error.code,
      message: error.message?.slice(0, 200),
    });
    throw new SupabaseDailyTaskError('Öğrenci sınıf üyeliği doğrulanamadı.', 502);
  }
  if (!isRecord(data)
    || data.id !== input.membershipId
    || data.organization_id !== actor.organizationId
    || data.verification_status !== 'VERIFIED'
    || data.joined_at !== joinedAt.toISOString()) {
    throw new SupabaseDailyTaskError('Üyelik doğrulaması beklenmeyen sonuç döndürdü.', 502);
  }
  return data;
}
