import type {ResourceTopic} from '../../src/types.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor} from './supabaseActor.js';

const PAGE_SIZE = 500;

function mapResourceTopic(row: Record<string, unknown>): ResourceTopic {
  return {
    id: String(row.id),
    resourceId: String(row.resource_id),
    title: String(row.title),
    startPage: Number(row.start_page),
    endPage: Number(row.end_page),
    orderIndex: Number(row.order_index),
  };
}

export async function readResourceTopics(actorId: string, topicId?: string): Promise<ResourceTopic[]> {
  const actor = await requireSupabaseActor(actorId);
  const topics: ResourceTopic[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = getSupabaseServerClient()
      .from('resource_topics')
      .select('id,resource_id,title,start_page,end_page,order_index,resources!inner(organization_id)')
      .eq('resources.organization_id', actor.organizationId)
      .order('order_index')
      .order('id');
    if (topicId !== undefined) query = query.eq('id', topicId);
    const {data, error} = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error('Resource topics read failed.');
    const rows = data ?? [];
    topics.push(...rows.map((row) => mapResourceTopic(row as Record<string, unknown>)));
    if (rows.length < PAGE_SIZE) return topics;
  }
}
