import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, results, actor} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    then: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.then.mockImplementation((resolve: (result: Result) => unknown) =>
    Promise.resolve(results.shift() ?? {data: null, error: null}).then(resolve));

  return {
    client: {from: vi.fn(() => query)},
    query,
    results,
    actor: vi.fn(),
  };
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: actor}));

import {listSupabaseOrganizations} from './supabaseOrganizationsRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  actor.mockResolvedValue({id: 'actor-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
});

describe('Supabase organizations repository', () => {
  it('lists and maps only the actor organization', async () => {
    results.push({data: [{
      id: 'org-1',
      name: 'Example School',
      code: 'EXAMPLE',
      logo_url: 'https://example.test/logo.png',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    }], error: null});

    await expect(listSupabaseOrganizations('actor-1')).resolves.toEqual([{
      id: 'org-1',
      name: 'Example School',
      code: 'EXAMPLE',
      logoUrl: 'https://example.test/logo.png',
      createdAt: '2026-01-01T00:00:00.000Z',
    }]);

    expect(actor).toHaveBeenCalledWith('actor-1');
    expect(client.from).toHaveBeenCalledWith('organizations');
    expect(query.eq).toHaveBeenCalledWith('id', 'org-1');
  });

  it('returns an empty array for a successful empty result', async () => {
    results.push({data: [], error: null});

    await expect(listSupabaseOrganizations('actor-1')).resolves.toEqual([]);
  });

  it('throws on Supabase read errors instead of returning an empty result', async () => {
    results.push({data: null, error: new Error('database unavailable')});

    await expect(listSupabaseOrganizations('actor-1'))
      .rejects.toThrow('Supabase organizations read failed.');
  });
});
