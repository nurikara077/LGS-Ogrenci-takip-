import type {StudentCompletedPage, StudentResource} from '../../src/types.js';
import {listAuthorizedStudentResourceAssignments} from './studentResourceAssignments.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor, type SupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;
const WRITE_BATCH_SIZE = 200;
const COMPLETED_PAGE_COLUMNS =
  'id,organization_id,student_id,resource_id,assignment_id,task_id,page_number,completed_at';

type Row = Record<string, unknown>;

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function mapCompletedPage(value: unknown, assignments: Map<string, StudentResource>): StudentCompletedPage {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.organization_id !== 'string'
    || typeof value.student_id !== 'string'
    || typeof value.resource_id !== 'string'
    || typeof value.assignment_id !== 'string'
    || value.task_id !== null
    || typeof value.page_number !== 'number'
    || !Number.isInteger(value.page_number)
    || value.page_number <= 0
    || typeof value.completed_at !== 'string'
    || !Number.isFinite(Date.parse(value.completed_at))) {
    throw new Error('Supabase returned an invalid completed page.');
  }
  const assignment = assignments.get(value.assignment_id);
  if (!assignment
    || assignment.organizationId !== value.organization_id
    || assignment.studentId !== value.student_id
    || assignment.resourceId !== value.resource_id) {
    throw new Error('Supabase returned a completed page outside the authorized assignment scope.');
  }
  return {
    id: value.id,
    studentResourceId: assignment.id,
    studentId: assignment.studentId,
    pageNumber: value.page_number,
    completedAt: value.completed_at,
  };
}

async function readRows(query: {
  range(from: number, to: number): PromiseLike<{data: unknown; error: unknown}>;
}) {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Completed pages read failed.');
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid completed page list.');
    for (const row of data) {
      if (!isRecord(row)) throw new Error('Supabase returned an invalid completed page.');
      rows.push(row);
    }
    if (data.length < PAGE_SIZE) return rows;
  }
}

export async function listSupabaseCompletedPages(sessionUserId: string): Promise<StudentCompletedPage[]> {
  const actor = await requireSupabaseActor(sessionUserId);
  const assignments = await listAuthorizedStudentResourceAssignments(sessionUserId);
  const authorizedAssignments = new Map(
    assignments
      .filter((assignment) => assignment.organizationId === actor.organizationId)
      .map((assignment) => [assignment.id, assignment]),
  );
  const assignmentIds = [...authorizedAssignments.keys()];
  if (assignmentIds.length === 0) return [];

  const rows: Row[] = [];
  const supabase = getSupabaseServerClient();
  for (let index = 0; index < assignmentIds.length; index += 100) {
    const assignmentBatch = assignmentIds.slice(index, index + 100);
    rows.push(...await readRows(
      supabase
        .from('completed_pages')
        .select(COMPLETED_PAGE_COLUMNS)
        .eq('organization_id', actor.organizationId)
        .in('assignment_id', assignmentBatch)
        .order('assignment_id')
        .order('page_number'),
    ));
  }
  return rows.map((row) => mapCompletedPage(row, authorizedAssignments));
}

async function activeStudentInActorOrganization(
  actor: SupabaseActor,
  studentId: string,
): Promise<void> {
  if (actor.role === 'TEACHER') throw new Error('Teachers cannot recompute completed pages.');
  let query = getSupabaseServerClient()
    .from('students')
    .select('id,organization_id,user_id,is_active')
    .eq('id', studentId)
    .eq('organization_id', actor.organizationId)
    .eq('is_active', true);
  if (actor.role === 'STUDENT') query = query.eq('user_id', actor.id);
  const {data, error} = await query.maybeSingle();
  if (error) throw new Error('Completed page student scope lookup failed.');
  if (!isRecord(data) || data.id !== studentId || data.organization_id !== actor.organizationId
    || data.is_active !== true
    || (actor.role === 'STUDENT' && data.user_id !== actor.id)) {
    throw new Error('Completed page student is outside the actor organization.');
  }
}

export async function recomputeSupabaseCompletedPages(
  sessionUserId: string,
  studentId: string,
  resourceId: string,
): Promise<void> {
  const actor = await requireSupabaseActor(sessionUserId);
  if (actor.role === 'TEACHER') throw new Error('Teachers cannot recompute completed pages.');
  await activeStudentInActorOrganization(actor, studentId);

  const supabase = getSupabaseServerClient();
  const {data: assignmentData, error: assignmentError} = await supabase
    .from('student_resource_assignments')
    .select('id,organization_id,student_id,resource_id,is_active,assigned_start_page,assigned_end_page')
    .eq('organization_id', actor.organizationId)
    .eq('student_id', studentId)
    .eq('resource_id', resourceId)
    .eq('is_active', true)
    .limit(2);
  if (assignmentError) throw new Error('Completed page assignment lookup failed.');
  if (!Array.isArray(assignmentData)) throw new Error('Supabase returned an invalid assignment list.');
  if (assignmentData.some((row: unknown) => !isRecord(row))) {
    throw new Error('Supabase returned an invalid assignment list.');
  }
  const assignments = assignmentData as Row[];
  if (assignments.length === 0) return;
  if (assignments.length !== 1) {
    throw new Error('Completed page recompute requires one active student-resource assignment.');
  }
  const assignment = assignments[0];
  const assignedStartPage = assignment.assigned_start_page;
  const assignedEndPage = assignment.assigned_end_page;
  let assignedPageScope: {startPage: number; endPage: number} | null = null;
  if (typeof assignedStartPage === 'number' && typeof assignedEndPage === 'number'
    && assignedStartPage >= 1 && assignedEndPage >= assignedStartPage) {
    assignedPageScope = {startPage: assignedStartPage, endPage: assignedEndPage};
  } else if (!((assignedStartPage === null && assignedEndPage === null)
    || (assignedStartPage === 0 && assignedEndPage === 0))) {
    throw new Error('Supabase returned an invalid completed page assignment.');
  }
  if (assignment.organization_id !== actor.organizationId
    || assignment.student_id !== studentId
    || assignment.resource_id !== resourceId
    || assignment.is_active !== true
    || typeof assignment.id !== 'string') {
    throw new Error('Supabase returned an invalid completed page assignment.');
  }
  const {data: resource, error: resourceError} = await supabase
    .from('resources')
    .select('id,organization_id')
    .eq('id', resourceId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (resourceError) throw new Error('Completed page resource scope lookup failed.');
  if (!isRecord(resource) || resource.id !== resourceId
    || resource.organization_id !== actor.organizationId) {
    throw new Error('Completed page resource is outside the actor organization.');
  }

  const studyRows = await readRows(
    supabase
      .from('study_records')
      .select('id,organization_id,student_id,resource_id,is_deleted,start_page,end_page')
      .eq('organization_id', actor.organizationId)
      .eq('student_id', studentId)
      .eq('resource_id', resourceId)
      .eq('is_deleted', false)
      .not('start_page', 'is', null)
      .not('end_page', 'is', null)
      .order('id'),
  );
  const desiredPages = new Set<number>();
  for (const record of studyRows) {
    if (record.organization_id !== actor.organizationId
      || record.student_id !== studentId
      || record.resource_id !== resourceId
      || record.is_deleted !== false) {
      throw new Error('Supabase returned a study record outside the completed page scope.');
    }
    if (typeof record.start_page !== 'number' || typeof record.end_page !== 'number'
      || !Number.isInteger(record.start_page) || !Number.isInteger(record.end_page)
      || record.start_page < 1 || record.end_page < record.start_page) continue;
    const startPage = assignedPageScope
      ? Math.max(record.start_page, assignedPageScope.startPage)
      : record.start_page;
    const endPage = assignedPageScope
      ? Math.min(record.end_page, assignedPageScope.endPage)
      : record.end_page;
    for (let pageNumber = startPage; pageNumber <= endPage; pageNumber += 1) {
      desiredPages.add(pageNumber);
    }
  }

  const existingRows = await readRows(
    supabase
      .from('completed_pages')
      .select('id,page_number')
      .eq('organization_id', actor.organizationId)
      .eq('assignment_id', assignment.id)
      .order('page_number'),
  );
  const existingByPage = new Map<number, string>();
  for (const row of existingRows) {
    if (typeof row.id !== 'string' || typeof row.page_number !== 'number'
      || !Number.isInteger(row.page_number) || row.page_number <= 0) {
      throw new Error('Supabase returned an invalid completed page projection.');
    }
    existingByPage.set(row.page_number, row.id);
  }

  const missingPages = [...desiredPages].filter((pageNumber) => !existingByPage.has(pageNumber));
  const completedAt = new Date().toISOString();
  for (let index = 0; index < missingPages.length; index += WRITE_BATCH_SIZE) {
    const rows = missingPages.slice(index, index + WRITE_BATCH_SIZE).map((pageNumber) => ({
      id: `scp-${assignment.id}-${pageNumber}`,
      organization_id: actor.organizationId,
      student_id: studentId,
      resource_id: resourceId,
      assignment_id: assignment.id,
      task_id: null,
      page_number: pageNumber,
      completed_at: completedAt,
    }));
    const {error} = await supabase
      .from('completed_pages')
      .upsert(rows, {
        onConflict: 'organization_id,assignment_id,page_number',
        ignoreDuplicates: true,
      });
    if (error) throw new Error('Completed page projection insert failed.');
  }

  const staleIds = [...existingByPage]
    .filter(([pageNumber]) => !desiredPages.has(pageNumber))
    .map(([, id]) => id);
  for (let index = 0; index < staleIds.length; index += WRITE_BATCH_SIZE) {
    const ids = staleIds.slice(index, index + WRITE_BATCH_SIZE);
    const {error} = await supabase
      .from('completed_pages')
      .delete()
      .eq('organization_id', actor.organizationId)
      .eq('assignment_id', assignment.id)
      .in('id', ids);
    if (error) throw new Error('Completed page projection cleanup failed.');
  }
}
