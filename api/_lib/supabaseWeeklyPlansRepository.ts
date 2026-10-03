import type {WeeklyPlan} from '../../src/types.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {getAuthorizedTeacherStudentScope} from './supabaseTeacherStudentRelations.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';

const PAGE_SIZE = 500;
const STUDENT_COLUMNS = 'id,organization_id,user_id,class_id,is_active';
const WEEKLY_PLAN_COLUMNS =
  'id,student_id,created_by_teacher_id,start_date,end_date,week_number,title,created_at';

type Row = Record<string, unknown>;

export class SupabaseWeeklyPlanError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 = 400) {
    super(message);
    this.name = 'SupabaseWeeklyPlanError';
  }
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new SupabaseWeeklyPlanError(`${field} is required.`);
  }
  return value.trim();
}

function requiredDate(value: unknown, field: string): string {
  const date = requiredText(value, field);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(Date.parse(`${date}T00:00:00.000Z`))) {
    throw new SupabaseWeeklyPlanError(`${field} must be a valid YYYY-MM-DD date.`);
  }
  return date;
}

function mapWeeklyPlan(value: unknown): WeeklyPlan {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.student_id !== 'string'
    || typeof value.created_by_teacher_id !== 'string'
    || typeof value.start_date !== 'string'
    || typeof value.end_date !== 'string'
    || typeof value.title !== 'string'
    || typeof value.created_at !== 'string') {
    throw new SupabaseWeeklyPlanError('Supabase returned an invalid weekly plan.');
  }
  return {
    id: value.id,
    studentId: value.student_id,
    weekStartDate: value.start_date,
    weekEndDate: value.end_date,
    ...(value.title.trim() ? {title: value.title} : {}),
    createdAt: value.created_at,
  };
}

async function listTenantStudents(actor: SupabaseActor, activeOnly: boolean): Promise<Row[]> {
  const supabase = getSupabaseServerClient();
  const rows: Row[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from('students')
      .select(STUDENT_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (activeOnly) query = query.eq('is_active', true);
    const {data, error} = await query;
    if (error) throw new Error('Weekly plan student scope lookup failed.');
    if (!Array.isArray(data)) {
      throw new SupabaseWeeklyPlanError('Supabase returned an invalid student scope.');
    }
    for (const row of data) {
      if (!isRecord(row)
        || typeof row.id !== 'string'
        || row.organization_id !== actor.organizationId) {
        throw new SupabaseWeeklyPlanError('Supabase returned an invalid student scope.');
      }
      rows.push(row);
    }
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function authorizedStudentScope(actor: SupabaseActor): Promise<{
  studentIds: Set<string>;
  teacherProfile?: {
    id: string;
    organizationId: string;
    userId: string;
    branchSubjectId: string;
  };
}> {
  if (actor.role === 'ADMIN') {
    return {
      studentIds: new Set((await listTenantStudents(actor, false)).map((student) => String(student.id))),
    };
  }

  if (actor.role === 'STUDENT') {
    const {data, error} = await getSupabaseServerClient()
      .from('students')
      .select(STUDENT_COLUMNS)
      .eq('user_id', actor.id)
      .eq('organization_id', actor.organizationId)
      .eq('is_active', true)
      .maybeSingle();
    if (error) throw new Error('Weekly plan student profile lookup failed.');
    if (!isRecord(data)
      || typeof data.id !== 'string'
      || data.organization_id !== actor.organizationId
      || data.user_id !== actor.id
      || data.is_active !== true) {
      return {studentIds: new Set()};
    }
    return {studentIds: new Set([data.id])};
  }

  const [teacherScope, classRelations, students] = await Promise.all([
    getAuthorizedTeacherStudentScope(actor),
    teacherClassRelationsForTeacherRead(actor),
    listTenantStudents(actor, true),
  ]);
  const teacherProfile = teacherScope.teacherProfile;
  if (!teacherProfile
    || teacherProfile.userId !== actor.id
    || teacherProfile.organizationId !== actor.organizationId) {
    return {studentIds: new Set()};
  }

  const classIds = new Set(classRelations
    .filter((relation) =>
      relation.isActive
      && relation.teacherId === teacherProfile.id
      && relation.organizationId === actor.organizationId)
    .map((relation) => relation.classId));
  const privateStudentIds = new Set(teacherScope.relations
    .filter((relation) =>
      relation.isActive
      && relation.relationType === 'PRIVATE_TUTOR'
      && relation.teacherId === teacherProfile.id
      && relation.organizationId === actor.organizationId)
    .map((relation) => relation.studentId));

  const studentIds = new Set<string>();
  students.forEach((student) => {
    const studentId = String(student.id);
    const classId = typeof student.class_id === 'string' ? student.class_id : undefined;
    if (privateStudentIds.has(studentId) || (classId && classIds.has(classId))) {
      studentIds.add(studentId);
    }
  });
  return {studentIds, teacherProfile};
}

async function listPlansForStudentIds(studentIds: Set<string>): Promise<WeeklyPlan[]> {
  if (studentIds.size === 0) return [];
  const supabase = getSupabaseServerClient();
  const ids = Array.from(studentIds);
  const plans: WeeklyPlan[] = [];
  for (let chunkStart = 0; chunkStart < ids.length; chunkStart += 100) {
    const chunk = ids.slice(chunkStart, chunkStart + 100);
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const {data, error} = await supabase
        .from('weekly_plans')
        .select(WEEKLY_PLAN_COLUMNS)
        .in('student_id', chunk)
        .order('start_date', {ascending: false})
        .order('id')
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw new Error('Weekly plans read failed.');
      if (!Array.isArray(data)) {
        throw new SupabaseWeeklyPlanError('Supabase returned an invalid weekly plan list.');
      }
      plans.push(...data.map(mapWeeklyPlan));
      if (data.length < PAGE_SIZE) break;
    }
  }
  return plans;
}

async function authorizedPlan(
  actor: SupabaseActor,
  planId: string,
  studentIds: Set<string>,
): Promise<WeeklyPlan> {
  const {data, error} = await getSupabaseServerClient()
    .from('weekly_plans')
    .select(WEEKLY_PLAN_COLUMNS)
    .eq('id', planId)
    .maybeSingle();
  if (error) throw new Error('Weekly plan lookup failed.');
  const plan = data ? mapWeeklyPlan(data) : undefined;
  if (!plan || !studentIds.has(plan.studentId)) {
    throw new SupabaseWeeklyPlanError('Weekly plan was not found in the authorized scope.', 404);
  }
  return plan;
}

async function teacherWriteScope(actor: SupabaseActor) {
  if (actor.role !== 'TEACHER') {
    throw new SupabaseWeeklyPlanError('Only teachers may modify weekly plans.', 403);
  }
  const scope = await authorizedStudentScope(actor);
  if (!scope.teacherProfile) {
    throw new SupabaseWeeklyPlanError('Active teacher profile is required.', 403);
  }
  return scope as typeof scope & {teacherProfile: NonNullable<typeof scope.teacherProfile>};
}

export async function listSupabaseWeeklyPlans(sessionUserId: string): Promise<WeeklyPlan[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  return listPlansForStudentIds((await authorizedStudentScope(actor)).studentIds);
}

export async function getSupabaseWeeklyPlan(
  sessionUserId: string,
  planId: string,
): Promise<WeeklyPlan | null> {
  const actor = await requireSupabaseActor(sessionUserId);
  const normalizedId = requiredText(planId, 'Weekly plan id');
  const scope = await authorizedStudentScope(actor);
  try {
    return await authorizedPlan(actor, normalizedId, scope.studentIds);
  } catch (error) {
    if (error instanceof SupabaseWeeklyPlanError && error.status === 404) return null;
    throw error;
  }
}

export async function createSupabaseWeeklyPlan(
  sessionUserId: string,
  input: unknown,
): Promise<WeeklyPlan> {
  const actor = await requireSupabaseActor(sessionUserId);
  const scope = await teacherWriteScope(actor);
  if (!isRecord(input)) throw new SupabaseWeeklyPlanError('Weekly plan data is required.');

  const studentId = requiredText(input.studentId, 'studentId');
  if (!scope.studentIds.has(studentId)) {
    throw new SupabaseWeeklyPlanError('Student is outside the teacher weekly plan scope.', 403);
  }
  const startDate = requiredDate(input.weekStartDate, 'weekStartDate');
  const endDate = requiredDate(input.weekEndDate, 'weekEndDate');
  if (endDate < startDate) {
    throw new SupabaseWeeklyPlanError('weekEndDate must not be before weekStartDate.');
  }

  const {data, error} = await getSupabaseServerClient()
    .from('weekly_plans')
    .insert({
      student_id: studentId,
      created_by_teacher_id: scope.teacherProfile.id,
      start_date: startDate,
      end_date: endDate,
      title: typeof input.title === 'string' ? input.title.trim() : '',
    })
    .select(WEEKLY_PLAN_COLUMNS)
    .single();
  if (error || !data) throw new Error('Weekly plan creation failed.');
  const plan = mapWeeklyPlan(data);
  if (plan.studentId !== studentId) throw new Error('Weekly plan creation returned an unexpected student.');
  return plan;
}

export async function updateSupabaseWeeklyPlan(
  sessionUserId: string,
  planId: string,
  input: unknown,
): Promise<WeeklyPlan> {
  const actor = await requireSupabaseActor(sessionUserId);
  const scope = await teacherWriteScope(actor);
  const normalizedId = requiredText(planId, 'Weekly plan id');
  if (!isRecord(input)) throw new SupabaseWeeklyPlanError('Weekly plan data is required.');
  const current = await authorizedPlan(actor, normalizedId, scope.studentIds);

  const studentId = input.studentId === undefined
    ? current.studentId
    : requiredText(input.studentId, 'studentId');
  if (!scope.studentIds.has(studentId)) {
    throw new SupabaseWeeklyPlanError('Student is outside the teacher weekly plan scope.', 403);
  }
  const startDate = input.weekStartDate === undefined
    ? current.weekStartDate
    : requiredDate(input.weekStartDate, 'weekStartDate');
  const endDate = input.weekEndDate === undefined
    ? current.weekEndDate
    : requiredDate(input.weekEndDate, 'weekEndDate');
  if (endDate < startDate) {
    throw new SupabaseWeeklyPlanError('weekEndDate must not be before weekStartDate.');
  }

  const patch: Record<string, unknown> = {};
  if (input.studentId !== undefined) patch.student_id = studentId;
  if (input.weekStartDate !== undefined) patch.start_date = startDate;
  if (input.weekEndDate !== undefined) patch.end_date = endDate;
  if (input.title !== undefined) {
    if (typeof input.title !== 'string') throw new SupabaseWeeklyPlanError('title must be a string.');
    patch.title = input.title.trim();
  }
  if (Object.keys(patch).length === 0) {
    throw new SupabaseWeeklyPlanError('At least one weekly plan field is required.');
  }

  const {data, error} = await getSupabaseServerClient()
    .from('weekly_plans')
    .update(patch)
    .eq('id', normalizedId)
    .eq('student_id', current.studentId)
    .select(WEEKLY_PLAN_COLUMNS)
    .maybeSingle();
  if (error) throw new Error('Weekly plan update failed.');
  if (!data) throw new SupabaseWeeklyPlanError('Weekly plan was not found in the authorized scope.', 404);
  const plan = mapWeeklyPlan(data);
  if (!scope.studentIds.has(plan.studentId)) throw new Error('Weekly plan update returned an unauthorized student.');
  return plan;
}

export async function deleteSupabaseWeeklyPlan(
  sessionUserId: string,
  planId: string,
): Promise<WeeklyPlan> {
  const actor = await requireSupabaseActor(sessionUserId);
  const scope = await teacherWriteScope(actor);
  const normalizedId = requiredText(planId, 'Weekly plan id');
  const current = await authorizedPlan(actor, normalizedId, scope.studentIds);
  const {data, error} = await getSupabaseServerClient()
    .from('weekly_plans')
    .delete()
    .eq('id', normalizedId)
    .eq('student_id', current.studentId)
    .select(WEEKLY_PLAN_COLUMNS)
    .maybeSingle();
  if (error) throw new Error('Weekly plan deletion failed.');
  if (!data) throw new SupabaseWeeklyPlanError('Weekly plan was not found in the authorized scope.', 404);
  return mapWeeklyPlan(data);
}
