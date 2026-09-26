import type {Resource} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;

function mapResource(row: Record<string, any>): Resource {
  return {
    id: row.id,
    organizationId: row.organization_id,
    institutionId: row.organization_id,
    subjectId: row.subject_id,
    title: row.title,
    publisher: row.publisher ?? '',
    gradeLevel: row.grade_level ?? 8,
    totalPages: row.total_pages ?? 0,
    startPage: row.start_page ?? 1,
    endPage: row.end_page ?? row.total_pages ?? 0,
    createdByTeacherId: row.created_by_teacher_id ?? undefined,
    createdBy: row.created_by ?? undefined,
    description: row.description ?? undefined,
    status: row.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
    isArchived: row.status === 'ARCHIVED',
    isDeleted: row.is_deleted ?? false,
    deletedAt: row.deleted_at ?? undefined,
    createdAt: row.created_at ?? new Date(0).toISOString(),
    updatedAt: row.updated_at ?? undefined,
  };
}

// Keep the existing tenant-wide catalog, including archive/deletion flags.
// The caller's scope never determines the service-role query's organization.
export async function readResources(actorId: string, resourceId?: string): Promise<Resource[]> {
  const actor = await requireSupabaseActor(actorId);
  const resources: Resource[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('resources')
      .select('*')
      .eq('organization_id', actor.organizationId)
      .order('id');
    if (resourceId !== undefined) query = query.eq('id', resourceId);
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Resources read failed.');
    const rows = data ?? [];
    resources.push(...rows.map(mapResource));
    if (rows.length < PAGE_SIZE) return resources;
  }
}
