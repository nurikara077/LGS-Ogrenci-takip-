import type {Resource} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {educationDatabaseRequest} from './educationDatabaseRequest.js';
import {requireSupabaseActor, requireSupabaseAdminActor} from './supabaseActor.js';

const PAGE_SIZE = 500;

export type CreateSupabaseResourceInput = {
  subjectId: string;
  title: string;
  publisher: string;
  totalPages: number;
  startPage: number;
  endPage: number;
  imageUrl?: string;
};

export type UpdateSupabaseResourceInput = {
  subjectId?: string;
  title?: string;
  publisher?: string;
  totalPages?: number;
  startPage?: number;
  endPage?: number;
  imageUrl?: string;
};

function requiredValue(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
}

function validPageCount(value: number): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error('totalPages must be a positive integer.');
  }
  return value;
}

function validPageRange(startPage: number, endPage: number): {startPage: number; endPage: number} {
  if (!Number.isInteger(startPage) || startPage < 1 || !Number.isInteger(endPage) || endPage < startPage) {
    throw new Error('A valid resource page range is required.');
  }
  return {startPage, endPage};
}

function logResourceCreateFailure(stage: 'subject_lookup' | 'resource_insert', error: unknown): void {
  if (!error || typeof error !== 'object') {
    console.error('SUPABASE_RESOURCE_CREATE_FAILED', {event: 'SUPABASE_RESOURCE_CREATE_FAILED', stage});
    return;
  }
  const record = error as Record<string, unknown>;
  const diagnostic: Record<string, unknown> = {
    event: 'SUPABASE_RESOURCE_CREATE_FAILED',
    stage,
  };
  for (const key of ['code', 'message', 'details', 'hint', 'status']) {
    if (key in record && (typeof record[key] === 'string' || typeof record[key] === 'number')) {
      diagnostic[key] = record[key];
    }
  }
  console.error('SUPABASE_RESOURCE_CREATE_FAILED', diagnostic);
}

type ResourceRow = {
  id: string;
  organization_id: string;
  subject_id: string | null;
  grade_level?: number;
  name: string;
  publisher: string | null;
  total_pages: number | null;
  start_page: number | null;
  end_page: number | null;
  image_url: string | null;
  is_archived: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
};

function mapResource(row: ResourceRow): Resource {
  const totalPages = row.total_pages ?? 0;
  const startPage = row.start_page ?? 0;
  const endPage = row.end_page ?? 0;
  const isArchived = row.is_archived;
  return {
    id: row.id,
    organizationId: row.organization_id,
    institutionId: row.organization_id,
    subjectId: row.subject_id ?? '',
    title: row.name,
    publisher: row.publisher ?? '',
    gradeLevel: row.grade_level ?? 8,
    totalPages,
    startPage,
    endPage,
    imageUrl: row.image_url ?? undefined,
    status: isArchived ? 'ARCHIVED' : 'ACTIVE',
    isArchived,
    isDeleted: row.is_deleted,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Keep the existing tenant-wide catalog, including archive/deletion flags.
// The caller's scope never determines the service-role query's organization.
export async function readResources(actorId: string, resourceId?: string): Promise<Resource[]> {
  const actor = await requireSupabaseActor(actorId);
  const resources: Resource[] = [];
  const readGrade = educationDatabaseRequest() !== undefined;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const table = getSupabaseServerClient().from('resources');
    const projection = readGrade
      ? table.select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at,grade_level')
      : table.select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at');
    let query = projection
      .eq('organization_id', actor.organizationId)
      .eq('is_deleted', false)
      .order('id');
    if (resourceId !== undefined) query = query.eq('id', resourceId);
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Resources read failed.');
    const rows = data ?? [];
    resources.push(...rows.map((row) => mapResource(row as ResourceRow)));
    if (rows.length < PAGE_SIZE) return resources;
  }
}

export async function createResource(
  sessionUserId: string,
  input: CreateSupabaseResourceInput,
): Promise<Resource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const subjectId = requiredValue(input.subjectId, 'subjectId');
  const title = requiredValue(input.title, 'title');
  const publisher = requiredValue(input.publisher, 'publisher');
  const totalPages = validPageCount(input.totalPages);
  const {startPage, endPage} = validPageRange(input.startPage, input.endPage);
  const supabase = getSupabaseServerClient();

  const subject = await supabase
    .from('subjects')
    .select('id,organization_id,is_active')
    .eq('id', subjectId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (subject.error) {
    logResourceCreateFailure('subject_lookup', subject.error);
    throw new Error('Subject lookup failed.');
  }
  if (!subject.data || subject.data.is_active !== true) {
    throw new Error('Subject was not found in the ADMIN organization.');
  }

  const result = await supabase
    .from('resources')
    .insert({
      id: crypto.randomUUID(),
      organization_id: actor.organizationId,
      subject_id: subjectId,
      name: title,
      publisher,
      total_pages: totalPages,
      start_page: startPage,
      end_page: endPage,
      image_url: input.imageUrl?.trim() || null,
      is_archived: false,
      is_deleted: false,
    })
    .select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at')
    .single();
  if (result.error) {
    logResourceCreateFailure('resource_insert', result.error);
    throw new Error('Resource creation failed.');
  }
  if (!result.data) {
    logResourceCreateFailure('resource_insert', {message: 'Resource creation returned no row.'});
    throw new Error('Resource creation failed.');
  }
  return mapResource(result.data as ResourceRow);
}

export async function softDeleteResource(
  sessionUserId: string,
  resourceId: string,
): Promise<void> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = requiredValue(resourceId, 'resourceId');
  const supabase = getSupabaseServerClient();
  const existing = await supabase
    .from('resources')
    .select('id,organization_id,is_deleted')
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (existing.error) throw new Error('Resource lookup failed.');
  if (!existing.data || existing.data.organization_id !== actor.organizationId) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (existing.data.is_deleted === true) return;

  const result = await supabase
    .from('resources')
    .update({is_deleted: true, is_archived: true})
    .eq('id', id)
    .eq('organization_id', actor.organizationId);
  if (result.error) throw new Error('Resource deletion failed.');
}

export async function archiveResource(
  sessionUserId: string,
  resourceId: string,
): Promise<Resource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = requiredValue(resourceId, 'resourceId');
  const supabase = getSupabaseServerClient();
  const existing = await supabase
    .from('resources')
    .select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at')
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (existing.error) throw new Error('Resource archive lookup failed.');
  if (!existing.data || existing.data.organization_id !== actor.organizationId) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (existing.data.is_deleted === true) {
    throw new Error('Deleted resources cannot be archived.');
  }
  if (existing.data.is_archived === true) return mapResource(existing.data as ResourceRow);

  const result = await supabase
    .from('resources')
    .update({is_archived: true})
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .eq('is_deleted', false)
    .select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at')
    .maybeSingle();
  if (result.error || !result.data) throw new Error('Resource archive failed.');
  return mapResource(result.data as ResourceRow);
}

export async function updateResource(
  sessionUserId: string,
  resourceId: string,
  input: UpdateSupabaseResourceInput,
): Promise<Resource> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = requiredValue(resourceId, 'resourceId');
  const supabase = getSupabaseServerClient();
  const existing = await supabase
    .from('resources')
    .select('id,organization_id,is_deleted,total_pages,start_page,end_page')
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (existing.error) throw new Error('Resource lookup failed.');
  if (!existing.data || existing.data.organization_id !== actor.organizationId) {
    throw new Error("Resource was not found in the ADMIN's organization.");
  }
  if (existing.data.is_deleted === true) {
    throw new Error('Deleted resources cannot be updated.');
  }

  const updates: Record<string, unknown> = {};
  if (input.subjectId !== undefined) {
    const subjectId = requiredValue(input.subjectId, 'subjectId');
    const subject = await supabase
      .from('subjects')
      .select('id,organization_id,is_active')
      .eq('id', subjectId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (subject.error) throw new Error('Subject lookup failed.');
    if (!subject.data || subject.data.is_active !== true) {
      throw new Error('Subject was not found in the ADMIN organization.');
    }
    updates.subject_id = subjectId;
  }
  if (input.title !== undefined) updates.name = requiredValue(input.title, 'title');
  if (input.publisher !== undefined) updates.publisher = requiredValue(input.publisher, 'publisher');
  if (input.totalPages !== undefined) updates.total_pages = validPageCount(input.totalPages);
  if (input.startPage !== undefined) updates.start_page = input.startPage;
  if (input.endPage !== undefined) updates.end_page = input.endPage;
  const effectiveStartPage = (updates.start_page as number | undefined) ?? existing.data.start_page ?? 1;
  const effectiveEndPage = (updates.end_page as number | undefined) ?? existing.data.end_page ?? existing.data.total_pages;
  if (effectiveEndPage != null) validPageRange(effectiveStartPage, effectiveEndPage);
  if (input.imageUrl !== undefined) updates.image_url = input.imageUrl.trim() || null;
  if (Object.keys(updates).length === 0) return readResources(sessionUserId, id).then((rows) => rows[0]!);

  const result = await supabase
    .from('resources')
    .update(updates)
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at')
    .single();
  if (result.error || !result.data) throw new Error('Resource update failed.');
  return mapResource(result.data as ResourceRow);
}

// Admin-only state inspection includes soft-deleted books without exposing them
// in the active catalog or changing any book or assignment.
export async function readResourceStates(sessionUserId: string, resourceIds: string[]): Promise<Resource[]> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const ids = [...new Set(resourceIds.map((id) => requiredValue(id, 'resourceId')))];
  if (!ids.length || ids.length > 50) throw new Error('Between 1 and 50 resourceIds are required.');
  const {data, error} = await getSupabaseServerClient().from('resources')
    .select('id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at')
    .eq('organization_id', actor.organizationId).in('id', ids).range(0, 49);
  if (error || !Array.isArray(data)) throw new Error('Resource state read failed.');
  return data.map((row) => mapResource(row as ResourceRow));
}
