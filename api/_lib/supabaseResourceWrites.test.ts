import {beforeEach, describe, expect, it, vi} from 'vitest';

const {actorMock, client, queries} = vi.hoisted(() => {
  const queries = new Map<string, ReturnType<typeof createQuery>>();
  function createQuery() {
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      maybeSingle: vi.fn(),
      single: vi.fn(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({error: null}).then(resolve),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    return query;
  }
  const client = {
    from: vi.fn((table: string) => {
      if (!queries.has(table)) queries.set(table, createQuery());
      return queries.get(table);
    }),
  };
  return {actorMock: vi.fn(), client, queries};
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: actorMock,
  requireSupabaseAdminActor: actorMock,
}));

import {createResource, softDeleteResource, updateResource} from './supabaseResourcesRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  queries.clear();
  actorMock.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
});

function query(table: string) {
  return queries.get(table)!;
}

describe('Supabase resource WRITE repository', () => {
  it('maps only production resource columns and validates the tenant subject', async () => {
    client.from('subjects');
    client.from('resources');
    query('subjects').maybeSingle.mockResolvedValue({
      data: {id: 'subject-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    query('resources').single.mockResolvedValue({
      data: {
        id: 'resource-1', organization_id: 'org-1', subject_id: 'subject-1',
        name: 'Book', publisher: 'Publisher', total_pages: 120, image_url: null,
        is_archived: false, is_deleted: false, created_at: '2026-01-01', updated_at: '2026-01-01',
      },
      error: null,
    });

    await expect(createResource('session-admin', {
      subjectId: 'subject-1',
      title: 'Book',
      publisher: 'Publisher',
      totalPages: 120,
      startPage: 1,
      endPage: 120,
      organizationId: 'forged-org',
    } as never)).resolves.toMatchObject({id: 'resource-1', organizationId: 'org-1'});
    expect(query('resources').insert).toHaveBeenCalledWith(expect.objectContaining({
      organization_id: 'org-1',
      subject_id: 'subject-1',
      name: 'Book',
      total_pages: 120,
      is_archived: false,
      is_deleted: false,
    }));
  });

  it('rejects invalid subject or non-admin actor', async () => {
    client.from('subjects');
    query('subjects').maybeSingle.mockResolvedValue({data: null, error: null});
    await expect(createResource('session-admin', {
      subjectId: 'other-subject', title: 'Book', publisher: 'Publisher', totalPages: 10, startPage: 1, endPage: 10,
    })).rejects.toThrow('Subject was not found');
    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(createResource('session-teacher', {
      subjectId: 'subject-1', title: 'Book', publisher: 'Publisher', totalPages: 10, startPage: 1, endPage: 10,
    })).rejects.toThrow('ADMIN');
  });

  it('soft-deletes only an owned resource', async () => {
    client.from('resources');
    query('resources').maybeSingle.mockResolvedValue({
      data: {id: 'resource-1', organization_id: 'org-1', is_deleted: false},
      error: null,
    });
    await expect(softDeleteResource('session-admin', 'resource-1')).resolves.toBeUndefined();
    expect(query('resources').update).toHaveBeenCalledWith(expect.objectContaining({
      is_deleted: true,
      is_archived: true,
    }));

    query('resources').maybeSingle.mockResolvedValue({
      data: {id: 'other-resource', organization_id: 'other-org', is_deleted: false},
      error: null,
    });
    await expect(softDeleteResource('session-admin', 'other-resource')).rejects.toThrow('not found');
  });

  it('updates only editable fields on an active owned resource', async () => {
    client.from('subjects');
    client.from('resources');
    query('subjects').maybeSingle.mockResolvedValue({
      data: {id: 'subject-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    query('resources').maybeSingle.mockResolvedValueOnce({
      data: {id: 'resource-1', organization_id: 'org-1', is_deleted: false},
      error: null,
    });
    query('resources').single.mockResolvedValue({
      data: {
        id: 'resource-1', organization_id: 'org-1', subject_id: 'subject-1',
        name: 'Updated book', publisher: 'Publisher 2', total_pages: 140, image_url: null,
        is_archived: false, is_deleted: false, created_at: '2026-01-01', updated_at: '2026-01-02',
      },
      error: null,
    });

    await expect(updateResource('session-admin', 'resource-1', {
      subjectId: 'subject-1', title: 'Updated book', publisher: 'Publisher 2', totalPages: 140, imageUrl: ' ',
    })).resolves.toMatchObject({id: 'resource-1', title: 'Updated book'});
    expect(query('resources').update).toHaveBeenCalledWith({
      subject_id: 'subject-1', name: 'Updated book', publisher: 'Publisher 2', total_pages: 140, image_url: null,
    });
  });

  it('rejects non-admin, foreign-tenant, and deleted resource updates', async () => {
    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(updateResource('session-teacher', 'resource-1', {title: 'Nope'})).rejects.toThrow('ADMIN');

    client.from('resources');
    query('resources').maybeSingle.mockResolvedValueOnce({
      data: {id: 'resource-2', organization_id: 'other-org', is_deleted: false},
      error: null,
    });
    await expect(updateResource('session-admin', 'resource-2', {title: 'Nope'})).rejects.toThrow('not found');

    query('resources').maybeSingle.mockResolvedValueOnce({
      data: {id: 'resource-3', organization_id: 'org-1', is_deleted: true},
      error: null,
    });
    await expect(updateResource('session-admin', 'resource-3', {title: 'Nope'})).rejects.toThrow('Deleted');
  });
});
