import type {ResourceTopic} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor, requireSupabaseAdminActor} from './supabaseActor.js';

const PAGE_SIZE = 500;

function mapResourceTopic(row: Record<string, unknown>): ResourceTopic {
  return {
    id: String(row.id),
    resourceId: String(row.resource_id),
    title: String(row.name),
    startPage: Number(row.start_page),
    endPage: Number(row.end_page),
    orderIndex: Number(row.sort_order),
  };
}

export async function readResourceTopics(actorId: string, topicId?: string): Promise<ResourceTopic[]> {
  const actor = await requireSupabaseActor(actorId);
  const topics: ResourceTopic[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('resource_topics')
      .select('id,organization_id,resource_id,name,start_page,end_page,sort_order')
      .eq('organization_id', actor.organizationId)
      .order('sort_order')
      .order('id');
    if (topicId !== undefined) query = query.eq('id', topicId);
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Resource topics read failed.');
    const rows = data ?? [];
    topics.push(...rows.map((row) => mapResourceTopic(row as Record<string, unknown>)));
    if (rows.length < PAGE_SIZE) return topics;
  }
}

export async function createResourceTopic(
  sessionUserId: string,
  input: Omit<ResourceTopic, 'id'>,
): Promise<ResourceTopic> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const supabase = getSupabaseServerClient();
  const resource = await supabase
    .from('resources')
    .select('id,organization_id')
    .eq('id', input.resourceId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (resource.error) throw new Error('Resource lookup failed.');
  if (!resource.data) throw new Error("Resource was not found in the ADMIN's organization.");

  const result = await supabase
    .from('resource_topics')
    .insert({
      id: crypto.randomUUID(),
      organization_id: actor.organizationId,
      resource_id: input.resourceId,
      name: input.title,
      start_page: input.startPage,
      end_page: input.endPage,
      sort_order: input.orderIndex,
    })
    .select('id,resource_id,name,start_page,end_page,sort_order')
    .single();
  if (result.error || !result.data) throw new Error('Resource topic creation failed.');
  return mapResourceTopic(result.data as Record<string, unknown>);
}

async function topicForAdmin(
  sessionUserId: string,
  topicId: string,
): Promise<{id: string; resource_id: string; organization_id: string}> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const id = topicId.trim();
  if (!id) throw new Error('resourceTopicId is required.');
  const result = await getSupabaseServerClient()
    .from('resource_topics')
    .select('id,resource_id,organization_id')
    .eq('id', id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (result.error) throw new Error('Resource topic lookup failed.');
  if (!result.data) throw new Error("Resource topic was not found in the ADMIN's organization.");
  return result.data;
}

export async function updateResourceTopic(
  sessionUserId: string,
  topicId: string,
  updates: Partial<Pick<ResourceTopic, 'title' | 'startPage' | 'endPage'>>,
): Promise<ResourceTopic> {
  const topic = await topicForAdmin(sessionUserId, topicId);
  const values: Record<string, unknown> = {};
  if (updates.title !== undefined) values.name = updates.title.trim();
  if (updates.startPage !== undefined) values.start_page = updates.startPage;
  if (updates.endPage !== undefined) values.end_page = updates.endPage;
  if (Object.keys(values).length === 0) {
    const result = await getSupabaseServerClient()
      .from('resource_topics')
      .select('id,resource_id,name,start_page,end_page,sort_order')
      .eq('id', topic.id)
      .eq('organization_id', topic.organization_id)
      .single();
    if (result.error || !result.data) throw new Error('Resource topic read failed.');
    return mapResourceTopic(result.data as Record<string, unknown>);
  }
  const result = await getSupabaseServerClient()
    .from('resource_topics')
    .update(values)
    .eq('id', topic.id)
    .eq('organization_id', topic.organization_id)
    .select('id,resource_id,name,start_page,end_page,sort_order')
    .single();
  if (result.error || !result.data) throw new Error('Resource topic update failed.');
  return mapResourceTopic(result.data as Record<string, unknown>);
}

export async function deleteResourceTopic(sessionUserId: string, topicId: string): Promise<void> {
  const topic = await topicForAdmin(sessionUserId, topicId);
  const result = await getSupabaseServerClient()
    .from('resource_topics')
    .delete()
    .eq('id', topic.id)
    .eq('organization_id', topic.organization_id);
  if (result.error) throw new Error('Resource topic deletion failed.');
}
