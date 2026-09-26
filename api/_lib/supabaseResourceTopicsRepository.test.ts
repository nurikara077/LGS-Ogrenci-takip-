import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, actor} = vi.hoisted(() => {
  const query = {select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn()};
  return {client: {from: vi.fn()}, query, actor: vi.fn()};
});
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: actor}));
import {readResourceTopics} from './supabaseResourceTopicsRepository.js';

beforeEach(() => {
  vi.resetAllMocks();
  actor.mockResolvedValue({organizationId: 'org-server'});
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
});

describe('resource topics READ repository', () => {
  it('maps production topic fields and scopes directly to the verified actor tenant', async () => {
    query.range.mockResolvedValue({data: [{
      id: 'topic-1', organization_id: 'org-server', resource_id: 'resource-1', name: 'Fractions',
      start_page: 12, end_page: 19, sort_order: 3,
    }], error: null});

    await expect(readResourceTopics('session-user')).resolves.toEqual([{
      id: 'topic-1',
      resourceId: 'resource-1',
      title: 'Fractions',
      startPage: 12,
      endPage: 19,
      orderIndex: 3,
    }]);
    expect(actor).toHaveBeenCalledWith('session-user');
    expect(client.from).toHaveBeenCalledWith('resource_topics');
    expect(query.select).toHaveBeenCalledWith(
      'id,organization_id,resource_id,name,start_page,end_page,sort_order',
    );
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.select.mock.calls[0]?.[0]).not.toContain('resources!inner');
    expect(query.order).toHaveBeenNthCalledWith(1, 'sort_order');
    expect(query.order).toHaveBeenNthCalledWith(2, 'id');
  });

  it('paginates a complete topic catalog', async () => {
    query.range.mockResolvedValueOnce({data: Array.from({length: 500}, (_, index) => ({
      id: String(index), organization_id: 'org-server', resource_id: 'resource-1', name: 'Topic',
      start_page: 1, end_page: 2, sort_order: index,
    }))}).mockResolvedValueOnce({data: [{
      id: 'last', organization_id: 'org-server', resource_id: 'resource-1', name: 'Last',
      start_page: 3, end_page: 4, sort_order: 501,
    }]});

    const topics = await readResourceTopics('session-user');

    expect(topics).toHaveLength(501);
    expect(topics[500].id).toBe('last');
    expect(query.range.mock.calls).toEqual([[0, 499], [500, 999]]);
  });

  it('filters a single topic by id and returns no cross-tenant result', async () => {
    query.range.mockResolvedValue({data: [], error: null});

    await expect(readResourceTopics('session-user', 'topic-other')).resolves.toEqual([]);

    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.eq).toHaveBeenCalledWith('id', 'topic-other');
  });

  it('fails closed on actor or database errors', async () => {
    actor.mockRejectedValueOnce(new Error('inactive'));
    await expect(readResourceTopics('inactive-user')).rejects.toThrow('inactive');
    expect(client.from).not.toHaveBeenCalled();

    query.range.mockResolvedValue({data: null, error: {message: 'database error'}});
    await expect(readResourceTopics('session-user')).rejects.toThrow('Resource topics read failed.');
  });
});
