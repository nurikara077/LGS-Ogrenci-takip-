import {lgsPortalScope} from './lgsTeacherScope.js';
import {createHash} from 'node:crypto';
import type {
  DataManagementPreview,
  DataManagementResult,
  StudentResource,
  StudentResourceBatchResult,
} from '../../src/types.js';
import {requireSupabaseActor, requireSupabaseAdminActor, type SupabaseActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';
import {resolveResourcePageRange} from '../../src/utils/resourcePageRange.js';
import {teacherClassRelationsForTeacherRead} from './teacherClassRelations.js';
import {getAuthorizedTeacherStudentScope} from './supabaseTeacherStudentRelations.js';

const ASSIGNMENT_COLUMNS =
  'id,organization_id,student_id,resource_id,teacher_id,assigned_by,is_active,assigned_start_page,assigned_end_page,target_date,daily_question_target,description,status,assigned_at,created_at,updated_at';
const STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT = 'SUPABASE_STUDENT_RESOURCE_ASSIGNMENT_FAILED';
const ASSIGNMENT_PAGE_SIZE = 100;

type StudentResourceAssignmentFailureStage =
  | 'student_profile_lookup'
  | 'resource_lookup'
  | 'student_user_lookup'
  | 'teacher_lookup'
  | 'assignment_lookup'
  | 'assignment_insert'
  | 'assignment_retry_lookup'
  | 'assignment_retry_insert'
  | 'assignment_update'
  | 'assignment_delete'
  | 'assignment_cleanup';

export type CreateStudentResourceBatchInput = {
  resourceId: string;
  studentIds: string[];
  assignment: {
    assignedStartPage?: number;
    assignedEndPage?: number;
    teacherId?: string | null;
    targetDate?: string;
    dailyQuestionTarget?: number;
    description?: string;
  };
};

type AssignmentRow = {
  id: string;
  organization_id: string;
  student_id: string;
  resource_id: string;
  teacher_id: string | null;
  assigned_by: string | null;
  is_active: boolean;
  assigned_start_page: number | null;
  assigned_end_page: number | null;
  target_date: string | null;
  daily_question_target: number | null;
  description: string | null;
  status: StudentResource['status'];
  assigned_at: string;
  created_at: string;
  updated_at: string;
};

type InsertRow = Omit<AssignmentRow, 'created_at' | 'updated_at'>;

type StudentRecord = {
  id: string;
  organization_id: string;
  user_id: string;
  is_active: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasValidStoredPageBounds(startPage: unknown, endPage: unknown): boolean {
  return (startPage === null && endPage === null)
    || (typeof startPage === 'number' && typeof endPage === 'number'
      && ((startPage === 0 && endPage === 0) || (startPage >= 1 && endPage >= startPage)));
}

function isAssignmentRow(value: unknown): value is AssignmentRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.organization_id === 'string'
    && typeof value.student_id === 'string'
    && typeof value.resource_id === 'string'
    && (value.teacher_id === null || typeof value.teacher_id === 'string')
    && (value.assigned_by === null || typeof value.assigned_by === 'string')
    && typeof value.is_active === 'boolean'
    && (value.assigned_start_page === null || typeof value.assigned_start_page === 'number')
    && (value.assigned_end_page === null || typeof value.assigned_end_page === 'number')
    && ((value.assigned_start_page === null) === (value.assigned_end_page === null))
    && hasValidStoredPageBounds(value.assigned_start_page, value.assigned_end_page)
    && (value.target_date === null || typeof value.target_date === 'string')
    && (value.daily_question_target === null || typeof value.daily_question_target === 'number')
    && (value.description === null || typeof value.description === 'string')
    && (value.status === 'ACTIVE' || value.status === 'COMPLETED' || value.status === 'PAUSED')
    && typeof value.assigned_at === 'string'
    && typeof value.created_at === 'string'
    && typeof value.updated_at === 'string';
}

function requiredId(value: string, label: string): string {
  const id = value.trim();
  if (!id) throw new Error(`${label} is required.`);
  return id;
}

function optionalText(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  return value.trim() || null;
}

function optionalInteger(value: unknown, label: string, minimum: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum) {
    throw new Error(`${label} must be a valid integer.`);
  }
  return value;
}

function optionalDate(value: unknown): string | null {
  const date = optionalText(value, 'targetDate');
  if (date === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('targetDate must be a calendar date.');
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('targetDate must be a calendar date.');
  }
  return date;
}

function toStudentResource(value: unknown): StudentResource {
  if (!isAssignmentRow(value)) {
    throw new Error('Supabase returned an invalid student resource assignment.');
  }

  return {
    id: value.id,
    organizationId: value.organization_id,
    studentId: value.student_id,
    resourceId: value.resource_id,
    teacherId: value.teacher_id,
    assignedBy: value.assigned_by,
    isActive: value.is_active,
    assignedStartPage: value.assigned_start_page ?? 0,
    assignedEndPage: value.assigned_end_page ?? 0,
    targetDate: value.target_date ?? undefined,
    dailyQuestionTarget: value.daily_question_target ?? undefined,
    description: value.description ?? undefined,
    status: value.status,
    assignedAt: value.assigned_at,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return isRecord(error) && error.code === '23505';
}

function logStudentResourceAssignmentFailure(
  stage: StudentResourceAssignmentFailureStage,
  error: unknown,
): void {
  const diagnostic: Record<string, string | number> = {
    event: STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT,
    stage,
  };
  if (isRecord(error)) {
    for (const key of ['code', 'message', 'details', 'hint', 'status']) {
      const value = error[key];
      if (typeof value === 'string' || typeof value === 'number') {
        diagnostic[key] = value;
      }
    }
  }
  console.error(STUDENT_RESOURCE_ASSIGNMENT_FAILURE_EVENT, diagnostic);
}

async function readActiveAssignments(
  organizationId: string,
  resourceId: string,
  studentIds: string[],
  stage: 'assignment_lookup' | 'assignment_retry_lookup' = 'assignment_lookup',
): Promise<StudentResource[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('resource_id', resourceId)
    .eq('is_active', true)
    .in('student_id', studentIds);

  if (error) {
    logStudentResourceAssignmentFailure(stage, error);
    throw new Error('Student resource assignment lookup failed.');
  }
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid student resource assignment list.');
  return data.map(toStudentResource);
}

async function insertAssignments(
  rows: InsertRow[],
  stage: 'assignment_insert' | 'assignment_retry_insert',
): Promise<StudentResource[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .insert(rows)
    .select(ASSIGNMENT_COLUMNS);

  if (error) {
    logStudentResourceAssignmentFailure(stage, error);
    throw error;
  }
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid created student resource assignment list.');
  return data.map(toStudentResource);
}

async function readAuthorizedAssignments(
  actor: SupabaseActor,
  studentIds?: string[],
): Promise<StudentResource[]> {
  if (studentIds && studentIds.length === 0) return [];
  const rows: StudentResource[] = [];
  const supabase = getSupabaseServerClient();
  for (let offset = 0; ; offset += ASSIGNMENT_PAGE_SIZE) {
    let query = supabase
      .from('student_resource_assignments')
      .select(ASSIGNMENT_COLUMNS)
      .eq('organization_id', actor.organizationId)
      .order('id')
      .range(offset, offset + ASSIGNMENT_PAGE_SIZE - 1);
    if (studentIds) query = query.in('student_id', studentIds);
    const {data, error} = await query;
    if (error) {
      logStudentResourceAssignmentFailure('assignment_lookup', error);
      throw new Error('Student resource assignment lookup failed.');
    }
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid student resource assignment list.');
    rows.push(...data.map(toStudentResource));
    if (data.length < ASSIGNMENT_PAGE_SIZE) return rows;
  }
}

async function authorizedStudentIds(actor: SupabaseActor): Promise<string[] | undefined> {
  const supabase = getSupabaseServerClient();
  if (actor.role === 'ADMIN') return undefined;

  if (actor.role === 'STUDENT') {
    const {data, error} = await lgsPortalScope(supabase
      .from('students')
      .select('id,organization_id,user_id'))
      .eq('organization_id', actor.organizationId)
      .eq('user_id', actor.id)
      .maybeSingle();
    if (error) throw new Error('Student profile lookup failed.');
    if (!isRecord(data) || typeof data.id !== 'string'
      || data.organization_id !== actor.organizationId || data.user_id !== actor.id) return [];
    return [data.id];
  }

  const [classRelations, studentScope] = await Promise.all([
    teacherClassRelationsForTeacherRead(actor),
    getAuthorizedTeacherStudentScope(actor),
  ]);
  const classIds = Array.from(new Set(classRelations
    .filter((relation) => relation.isActive !== false && relation.organizationId === actor.organizationId)
    .map((relation) => relation.classId)));
  const privateStudentIds = Array.from(new Set(studentScope.relations
    .filter((relation) => relation.isActive && relation.organizationId === actor.organizationId)
    .map((relation) => relation.studentId)));
  const studentIds = new Set<string>();

  if (classIds.length > 0) {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id,class_id')
      .eq('organization_id', actor.organizationId)
      .in('class_id', classIds);
    if (error) throw new Error('Teacher student scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher student list.');
    data.forEach((row: unknown) => {
      if (isRecord(row) && typeof row.id === 'string'
        && row.organization_id === actor.organizationId
        && typeof row.class_id === 'string' && classIds.includes(row.class_id)) {
        studentIds.add(row.id);
      }
    });
  }

  if (privateStudentIds.length > 0) {
    const {data, error} = await supabase
      .from('students')
      .select('id,organization_id')
      .eq('organization_id', actor.organizationId)
      .in('id', privateStudentIds);
    if (error) throw new Error('Teacher student scope lookup failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid teacher student list.');
    data.forEach((row: unknown) => {
      if (isRecord(row) && typeof row.id === 'string'
        && row.organization_id === actor.organizationId && privateStudentIds.includes(row.id)) {
        studentIds.add(row.id);
      }
    });
  }

  return Array.from(studentIds);
}

export async function listAuthorizedStudentResourceAssignments(
  sessionUserId: string,
): Promise<StudentResource[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  return readAuthorizedAssignments(actor, await authorizedStudentIds(actor));
}

export async function updateStudentResourceAssignment(
  sessionUserId: string,
  assignmentIdInput: string,
  updates: Partial<Pick<StudentResource,
    'assignedStartPage' | 'assignedEndPage' | 'targetDate' | 'dailyQuestionTarget' | 'description' | 'status'>>,
): Promise<StudentResource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const assignmentId = requiredId(assignmentIdInput, 'assignmentId');
  const patch: Record<string, unknown> = {};
  if (updates.assignedStartPage !== undefined) {
    patch.assigned_start_page = optionalInteger(updates.assignedStartPage, 'assignedStartPage', 1);
  }
  if (updates.assignedEndPage !== undefined) {
    patch.assigned_end_page = optionalInteger(updates.assignedEndPage, 'assignedEndPage', 1);
  }
  if (updates.targetDate !== undefined) patch.target_date = optionalDate(updates.targetDate);
  if (updates.dailyQuestionTarget !== undefined) {
    patch.daily_question_target = optionalInteger(updates.dailyQuestionTarget, 'dailyQuestionTarget', 0);
  }
  if (updates.description !== undefined) patch.description = optionalText(updates.description, 'description');
  if (updates.status !== undefined) {
    if (updates.status !== 'ACTIVE' && updates.status !== 'COMPLETED' && updates.status !== 'PAUSED') {
      throw new Error('status is invalid.');
    }
    patch.status = updates.status;
  }
  if (Object.keys(patch).length === 0) throw new Error('At least one assignment field is required.');

  const supabase = getSupabaseServerClient();
  const {data: current, error: lookupError} = await supabase
    .from('student_resource_assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('id', assignmentId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (lookupError) {
    logStudentResourceAssignmentFailure('assignment_lookup', lookupError);
    throw new Error('Student resource assignment lookup failed.');
  }
  if (!current) throw new Error("Student resource assignment was not found in the ADMIN's organization.");
  const assignment = toStudentResource(current);
  const startPage = (patch.assigned_start_page as number | undefined) ?? assignment.assignedStartPage;
  const endPage = (patch.assigned_end_page as number | undefined) ?? assignment.assignedEndPage;
  if (endPage < startPage) throw new Error('A valid assigned page range is required.');

  const {data, error} = await supabase
    .from('student_resource_assignments')
    .update({...patch, updated_at: new Date().toISOString()})
    .eq('id', assignmentId)
    .eq('organization_id', actor.organizationId)
    .select(ASSIGNMENT_COLUMNS)
    .maybeSingle();
  if (error) {
    logStudentResourceAssignmentFailure('assignment_update', error);
    throw new Error('Student resource assignment update failed.');
  }
  if (!data) throw new Error("Student resource assignment was not found in the ADMIN's organization.");
  return toStudentResource(data);
}

export async function deleteStudentResourceAssignment(
  sessionUserId: string,
  assignmentIdInput: string,
): Promise<void> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const assignmentId = requiredId(assignmentIdInput, 'assignmentId');
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .delete()
    .eq('id', assignmentId)
    .eq('organization_id', actor.organizationId)
    .select('id')
    .maybeSingle();
  if (error) {
    logStudentResourceAssignmentFailure('assignment_delete', error);
    throw new Error('Student resource assignment delete failed.');
  }
  if (!data) throw new Error("Student resource assignment was not found in the ADMIN's organization.");
}

async function assignmentCleanupRows(organizationId: string): Promise<string[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('student_resource_assignments')
    .select('id,organization_id')
    .eq('organization_id', organizationId)
    .order('id');
  if (error) {
    logStudentResourceAssignmentFailure('assignment_cleanup', error);
    throw new Error('Student resource assignment cleanup lookup failed.');
  }
  if (!Array.isArray(data)) throw new Error('Supabase returned an invalid student resource assignment list.');
  return data.flatMap((row: unknown) => {
    if (!isRecord(row) || typeof row.id !== 'string' || row.organization_id !== organizationId) {
      throw new Error('Supabase returned an invalid student resource assignment.');
    }
    return [row.id];
  });
}

function assignmentCleanupPreview(
  actor: SupabaseActor,
  assignmentIds: string[],
): DataManagementPreview {
  return {
    operation: 'STUDENT_RESOURCE_ASSIGNMENTS',
    organizationId: actor.organizationId,
    targetCount: assignmentIds.length,
    protectedPrivateTutorCount: 0,
    protectedRecords: {
      users: 0,
      teachers: 0,
      students: 0,
      classes: 0,
      organizations: 0,
      subjects: 0,
      resources: 0,
      resourceTopics: 0,
      teacherClassRelations: 0,
      studentResourceAssignments: assignmentIds.length,
    },
    planToken: createHash('sha256')
      .update(['STUDENT_RESOURCE_ASSIGNMENTS', actor.organizationId, ...assignmentIds.slice().sort()].join('|'))
      .digest('hex'),
  };
}

export async function previewStudentResourceAssignmentCleanup(
  sessionUserId: string,
): Promise<DataManagementPreview> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  return assignmentCleanupPreview(actor, await assignmentCleanupRows(actor.organizationId));
}

export async function executeStudentResourceAssignmentCleanup(
  sessionUserId: string,
  confirmation: string,
  planToken: string,
): Promise<DataManagementResult> {
  if (confirmation !== 'KAYNAK ATAMALARINI TEMİZLE') throw new Error('Confirmation text is invalid.');
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const assignmentIds = await assignmentCleanupRows(actor.organizationId);
  const preview = assignmentCleanupPreview(actor, assignmentIds);
  if (!planToken || planToken !== preview.planToken) throw new Error('Preview is stale; request a new preview.');
  if (assignmentIds.length > 0) {
    const {data, error} = await getSupabaseServerClient()
      .from('student_resource_assignments')
      .delete()
      .eq('organization_id', actor.organizationId)
      .in('id', assignmentIds)
      .select('id');
    if (error) {
      logStudentResourceAssignmentFailure('assignment_cleanup', error);
      throw new Error('Student resource assignment cleanup failed.');
    }
    if (!Array.isArray(data) || data.length !== assignmentIds.length) {
      throw new Error('Student resource assignment cleanup could not be verified.');
    }
  }
  const residualIds = await assignmentCleanupRows(actor.organizationId);
  return {...preview, cleanedCount: assignmentIds.length, residualCount: residualIds.length};
}

export async function createStudentResourceBatch(
  sessionUserId: string,
  input: CreateStudentResourceBatchInput,
): Promise<StudentResourceBatchResult> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const resourceId = requiredId(input.resourceId, 'resourceId');
  const studentIds = Array.from(new Set(input.studentIds.map((id) => requiredId(id, 'studentId'))));
  if (studentIds.length === 0) throw new Error('At least one studentId is required.');

   const targetDate = optionalDate(input.assignment.targetDate);
  if ((input.assignment.assignedStartPage == null) !== (input.assignment.assignedEndPage == null)) {
    throw new Error('Both assigned page bounds are required.');
  }
  const dailyQuestionTarget = optionalInteger(input.assignment.dailyQuestionTarget, 'dailyQuestionTarget', 0);
  const description = optionalText(input.assignment.description, 'description');
  const teacherId = input.assignment.teacherId == null
    ? null
    : requiredId(input.assignment.teacherId, 'teacherId');
  const supabase = getSupabaseServerClient();

  const [profileResult, resourceResult, teacherResult] = await Promise.all([
    supabase
      .from('students')
      .select('id,organization_id,user_id,is_active,class_id')
      .eq('organization_id', actor.organizationId)
      .in('id', studentIds),
    supabase
      .from('resources')
      .select('id,organization_id,start_page,end_page,total_pages,is_archived,is_deleted')
      .eq('id', resourceId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle(),
    teacherId
      ? supabase
        .from('teachers')
        .select('id,organization_id,is_active')
        .eq('id', teacherId)
        .eq('organization_id', actor.organizationId)
        .maybeSingle()
      : Promise.resolve({data: null, error: null}),
  ]);

  if (profileResult.error) {
    logStudentResourceAssignmentFailure('student_profile_lookup', profileResult.error);
    throw new Error('Student profile lookup failed.');
  }
  if (!Array.isArray(profileResult.data)) throw new Error('Supabase returned an invalid student profile list.');
  const studentRows = profileResult.data.filter((row: unknown): row is StudentRecord =>
    isRecord(row)
      && typeof row.id === 'string'
      && typeof row.organization_id === 'string'
      && typeof row.user_id === 'string'
      && typeof row.is_active === 'boolean');
  const studentById = new Map(studentRows.map((row) => [row.id, row]));
  if (studentIds.some((id) => {
    const student = studentById.get(id);
    return !student || student.organization_id !== actor.organizationId || student.is_active !== true;
  })) {
    throw new Error("Student was not found in the ADMIN's organization.");
  }

  if (resourceResult.error) {
    logStudentResourceAssignmentFailure('resource_lookup', resourceResult.error);
    throw new Error('Resource lookup failed.');
  }
  const resource = resourceResult.data;
  if (!isRecord(resource)
    || resource.id !== resourceId
    || resource.organization_id !== actor.organizationId) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (resource.is_archived !== false || resource.is_deleted !== false) {
    throw new Error('Inactive or deleted resources cannot be assigned.');
  }
  const startPage = typeof resource.start_page === 'number' ? resource.start_page : 0;
  const endPage = typeof resource.end_page === 'number' ? resource.end_page : 0;
  const totalPages = typeof resource.total_pages === 'number' ? resource.total_pages : 0;
  let pageRange = resolveResourcePageRange({startPage, endPage, totalPages});
  // If the canonical resource range is not present, attempt to derive it from resource topics.
  if (!pageRange) {
    const {data: topicRows, error: topicError} = await supabase
      .from('resource_topics')
      .select('start_page,end_page')
      .eq('resource_id', resourceId)
      .order('start_page');
    if (topicError) {
      logStudentResourceAssignmentFailure('resource_lookup', topicError);
      throw new Error('Resource topics lookup failed.');
    }
    const mappedTopics = Array.isArray(topicRows)
      ? topicRows.flatMap((topic: unknown) => isRecord(topic)
        && typeof topic.start_page === 'number'
        && typeof topic.end_page === 'number'
        ? [{startPage: topic.start_page, endPage: topic.end_page}]
        : [])
      : [];
    pageRange = resolveResourcePageRange({startPage, endPage, totalPages}, mappedTopics);
  }

  let assignedStartPage: number | null = null;
  let assignedEndPage: number | null = null;
  if (pageRange) {
    const requestedStart = input.assignment.assignedStartPage && input.assignment.assignedStartPage > 0
      ? input.assignment.assignedStartPage
      : pageRange.startPage;
    const requestedEnd = input.assignment.assignedEndPage && input.assignment.assignedEndPage > 0
      ? input.assignment.assignedEndPage
      : pageRange.endPage;
    if (!Number.isInteger(requestedStart) || !Number.isInteger(requestedEnd)
      || requestedStart < pageRange.startPage || requestedEnd > pageRange.endPage || requestedEnd < requestedStart) {
      throw new Error('Invalid assigned page range.');
    }
    assignedStartPage = requestedStart;
    assignedEndPage = requestedEnd;
  } else if ((input.assignment.assignedStartPage != null || input.assignment.assignedEndPage != null)
    && !(input.assignment.assignedStartPage === 0 && input.assignment.assignedEndPage === 0)) {
    throw new Error('Resource has no valid page numbers for a scoped assignment.');
  }
  if (teacherId) {
    if (teacherResult.error) {
      logStudentResourceAssignmentFailure('teacher_lookup', teacherResult.error);
      throw new Error('Teacher lookup failed.');
    }
    if (!isRecord(teacherResult.data) || teacherResult.data.id !== teacherId
      || teacherResult.data.organization_id !== actor.organizationId
      || teacherResult.data.is_active !== true) {
      throw new Error("Teacher was not found in the ADMIN's organization.");
    }
  }

  const userIds = Array.from(new Set(studentRows.map((row) => row.user_id)));
  const {data: users, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,role')
    .eq('organization_id', actor.organizationId)
    .eq('role', 'STUDENT')
    .in('id', userIds);
  if (userError) {
    logStudentResourceAssignmentFailure('student_user_lookup', userError);
    throw new Error('Student account lookup failed.');
  }
  if (!Array.isArray(users)) throw new Error('Supabase returned an invalid student account list.');
  const tenantStudentUserIds = new Set(users
    .filter((row: unknown) => isRecord(row)
      && typeof row.id === 'string'
      && row.organization_id === actor.organizationId
      && row.role === 'STUDENT')
    .map((row: {id: string}) => row.id));
  if (studentRows.some((row) => !tenantStudentUserIds.has(row.user_id))) {
    throw new Error("Student was not found in the ADMIN's organization.");
  }

  const classByStudentId = new Map(profileResult.data.map((row: unknown) => {
    const record = row as Record<string, unknown>;
    return [record.id as string, typeof record.class_id === 'string' ? record.class_id : ''] as const;
  }));
  const classIds = Array.from(new Set(Array.from(classByStudentId.values()).filter(Boolean)));
  const classAssignedStudentIds = new Set<string>();
  if (classIds.length) {
    const {data: classGrants, error: classError} = await supabase.from('class_resource_assignments')
      .select('class_id').eq('organization_id', actor.organizationId).eq('resource_id', resourceId)
      .eq('is_active', true).in('class_id', classIds);
    if (classError || !Array.isArray(classGrants)) throw new Error('Sınıf kaynak atamaları kontrol edilemedi.');
    const assignedClassIds = new Set(classGrants.map((grant: {class_id: string}) => grant.class_id));
    studentIds.forEach((id) => { if (assignedClassIds.has(classByStudentId.get(id) || '')) classAssignedStudentIds.add(id); });
  }
  const existing = await readActiveAssignments(actor.organizationId, resourceId, studentIds);
  const existingByStudentId = new Map(existing.map((assignment) => [assignment.studentId, assignment]));
  const assignedAt = new Date().toISOString();
  let pendingRows: InsertRow[] = studentIds
    .filter((studentId) => !existingByStudentId.has(studentId) && !classAssignedStudentIds.has(studentId))
    .map((studentId) => ({
      id: crypto.randomUUID(),
      organization_id: actor.organizationId,
      student_id: studentId,
      resource_id: resourceId,
      teacher_id: teacherId,
      assigned_by: actor.id,
      is_active: true,
      assigned_start_page: assignedStartPage ?? 0,
      assigned_end_page: assignedEndPage ?? 0,
      target_date: targetDate,
      daily_question_target: dailyQuestionTarget,
      description,
      status: 'ACTIVE',
      assigned_at: assignedAt,
    }));

  let createdAssignments: StudentResource[] = [];
  if (pendingRows.length > 0) {
    try {
      createdAssignments = await insertAssignments(pendingRows, 'assignment_insert');
    } catch (error) {
      if (!isUniqueViolation(error)) throw new Error('Student resource assignment create failed.');

      const concurrentAssignments = await readActiveAssignments(
        actor.organizationId,
        resourceId,
        studentIds,
        'assignment_retry_lookup',
      );
      concurrentAssignments.forEach((assignment) => existingByStudentId.set(assignment.studentId, assignment));
      pendingRows = pendingRows.filter((row) => !existingByStudentId.has(row.student_id));
      if (pendingRows.length > 0) {
        try {
          createdAssignments = await insertAssignments(pendingRows, 'assignment_retry_insert');
        } catch (retryError) {
          if (!isUniqueViolation(retryError)) throw new Error('Student resource assignment create failed.');
          const latestAssignments = await readActiveAssignments(
            actor.organizationId,
            resourceId,
            studentIds,
            'assignment_retry_lookup',
          );
          latestAssignments.forEach((assignment) => existingByStudentId.set(assignment.studentId, assignment));
          if (pendingRows.some((row) => !existingByStudentId.has(row.student_id))) {
            throw new Error('Student resource assignment create failed.');
          }
        }
      }
    }
  }

  const createdByStudentId = new Map(createdAssignments.map((assignment) => [assignment.studentId, assignment]));
  const skippedAssignments = studentIds
    .filter((studentId) => existingByStudentId.has(studentId) && !createdByStudentId.has(studentId))
    .map((studentId) => existingByStudentId.get(studentId)!);
  return {
    createdStudentIds: createdAssignments.map((assignment) => assignment.studentId),
    skippedStudentIds: Array.from(new Set([...skippedAssignments.map((assignment) => assignment.studentId), ...classAssignedStudentIds])),
    createdCount: createdAssignments.length,
    skippedCount: new Set([...skippedAssignments.map((assignment) => assignment.studentId), ...classAssignedStudentIds]).size,
    createdAssignments,
    skippedAssignments,
  };
}
