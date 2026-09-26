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
  it('maps topic fields and scopes topics through their parent resource tenant', async () => {
    query.range.mockResolvedValue({data: [{
      id: 'topic-1', resource_id: 'resource-1', title: 'Fractions',
      start_page: 12, end_page: 19, order_index: 3,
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
      'id,resource_id,title,start_page,end_page,order_index,resources!inner(organization_id)',
    );
    expect(query.eq).toHaveBeenCalledWith('resources.organization_id', 'org-server');
    expect(query.order).toHaveBeenNthCalledWith(1, 'order_index');
    expect(query.order).toHaveBeenNthCalledWith(2, 'id');
  });

  it('paginates a complete topic catalog', async () => {
    query.range.mockResolvedValueOnce({data: Array.from({length: 500}, (_, index) => ({
      id: String(index), resource_id: 'resource-1', title: 'Topic',
      start_page: 1, end_page: 2, order_index: index,
    }))}).mockResolvedValueOnce({data: [{
      id: 'last', resource_id: 'resource-1', title: 'Last',
      start_page: 3, end_page: 4, order_index: 501,
    }]});

    const topics = await readResourceTopics('session-user');

    expect(topics).toHaveLength(501);
    expect(topics[500].id).toBe('last');
    expect(query.range.mock.calls).toEqual([[0, 499], [500, 999]]);
  });

  it('filters a single topic by id and returns no cross-tenant result', async () => {
    query.range.mockResolvedValue({data: [], error: null});

    await expect(readResourceTopics('session-user', 'topic-other')).resolves.toEqual([]);

    expect(query.eq).toHaveBeenCalledWith('resources.organization_id', 'org-server');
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
