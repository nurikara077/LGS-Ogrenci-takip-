import type {Resource} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;

type ResourceRow = {
  id: string;
  organization_id: string;
  subject_id: string | null;
  name: string;
  publisher: string | null;
  total_pages: number | null;
  image_url: string | null;
  is_archived: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
};

function mapResource(row: ResourceRow): Resource {
  const totalPages = row.total_pages ?? 0;
  const isArchived = row.is_archived;
  return {
    id: row.id,
    organizationId: row.organization_id,
    institutionId: row.organization_id,
    subjectId: row.subject_id ?? '',
    title: row.name,
    publisher: row.publisher ?? '',
    gradeLevel: 8,
    totalPages,
    startPage: 1,
    endPage: totalPages,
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
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('resources')
      .select('id,organization_id,subject_id,name,publisher,total_pages,image_url,is_archived,is_deleted,created_at,updated_at')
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
