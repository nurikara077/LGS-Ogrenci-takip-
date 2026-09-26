import type {ResourceTopic} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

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
