import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, actor, adminActor} = vi.hoisted(() => {
  const query = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(),
    in: vi.fn(), update: vi.fn(), maybeSingle: vi.fn(), delete: vi.fn(),
  };
  return {client: {from: vi.fn()}, query, actor: vi.fn(), adminActor: vi.fn()};
});
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: actor, requireSupabaseAdminActor: adminActor}));
import {archiveResource, readResources, readResourceStates, softDeleteResource} from './supabaseResourcesRepository.js';

beforeEach(() => {
  vi.resetAllMocks();
  actor.mockResolvedValue({organizationId: 'org-server'});
  adminActor.mockResolvedValue({organizationId: 'org-server'});
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.update.mockReturnValue(query);
  query.in.mockReturnValue(query);
});

describe('resources READ repository', () => {
  it('maps production columns to the frontend Resource contract and reads active tenant rows', async () => {
    query.select.mockReturnValue(query);
    const activeResource = {
      id: 'resource-1', organization_id: 'org-server', subject_id: 'subject-1',
      name: 'Book', publisher: 'Publisher', total_pages: 200, image_url: 'https://example.test/book.png',
      is_archived: false, is_deleted: false,
      created_at: '2026-01-01', updated_at: '2026-01-02',
    };
    const deletedResource = {
      ...activeResource, id: 'deleted-resource', name: 'Deleted book', is_deleted: true,
    };
    query.range.mockImplementation(async () => ({
      data: [activeResource, deletedResource].filter((row) => row.is_deleted === false),
      error: null,
    }));
    await expect(readResources('session-user')).resolves.toEqual([{
      id: 'resource-1',
      organizationId: 'org-server',
      institutionId: 'org-server',
      subjectId: 'subject-1',
      title: 'Book',
      publisher: 'Publisher',
      gradeLevel: 8,
      totalPages: 200,
      startPage: 0,
      endPage: 0,
      imageUrl: 'https://example.test/book.png',
      status: 'ACTIVE',
      isArchived: false,
      isDeleted: false,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-02',
    }]);
    expect(actor).toHaveBeenCalledWith('session-user');
    expect(client.from).toHaveBeenCalledWith('resources');
    expect(query.select).toHaveBeenCalledWith(
      'id,organization_id,subject_id,name,publisher,total_pages,start_page,end_page,image_url,is_archived,is_deleted,created_at,updated_at',
    );
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.eq).toHaveBeenCalledWith('is_deleted', false);
  });

  it('keeps archived rows readable and maps archive state without a status column', async () => {
    query.range.mockResolvedValue({data: [{
      id: 'archived-resource', organization_id: 'org-server', subject_id: null,
      name: 'Archived book', publisher: null, total_pages: null, image_url: null,
      is_archived: true, is_deleted: false, created_at: '2026-02-01', updated_at: '2026-02-02',
    }], error: null});
    await expect(readResources('session-user')).resolves.toEqual([expect.objectContaining({
      id: 'archived-resource',
      subjectId: '',
      title: 'Archived book',
      publisher: '',
      totalPages: 0,
      endPage: 0,
      isArchived: true,
      status: 'ARCHIVED',
      isDeleted: false,
    })]);
    expect(query.eq).not.toHaveBeenCalledWith('is_archived', false);
  });

  it('reads beyond the first page without truncating the catalog', async () => {
    const resourceRow = (id: string) => ({
      id, organization_id: 'org-server', subject_id: 'subject-1', name: id,
      publisher: null, total_pages: null, image_url: null, is_archived: false,
      is_deleted: false, created_at: '2026-01-01', updated_at: '2026-01-01',
    });
    query.range.mockResolvedValueOnce({data: Array.from({length: 500}, (_, i) => resourceRow(String(i)))})
      .mockResolvedValueOnce({data: [resourceRow('last')]});
    const rows = await readResources('session-user');
    expect(rows).toHaveLength(501);
    expect(rows[500].id).toBe('last');
    expect(query.range.mock.calls).toEqual([[0, 499], [500, 999]]);
  });

  it('filters single-resource reads and returns an empty list when absent', async () => {
    query.range.mockResolvedValue({data: [], error: null});
    await expect(readResources('session-user', 'missing')).resolves.toEqual([]);
    expect(query.eq).toHaveBeenCalledWith('id', 'missing');
  });

  it('fails closed on authentication or database errors', async () => {
    actor.mockRejectedValueOnce(new Error('inactive'));
    await expect(readResources('inactive-user')).rejects.toThrow('inactive');
    expect(client.from).not.toHaveBeenCalled();
    query.range.mockResolvedValue({data: null, error: {message: 'secret detail'}});
    await expect(readResources('session-user')).rejects.toThrow('Resources read failed.');
  });

  it('soft-deletes in the actor tenant without hard-deleting the resource', async () => {
    query.maybeSingle = vi.fn().mockResolvedValue({
      data: {id: 'resource-1', organization_id: 'org-server', is_deleted: false},
      error: null,
    });
    query.update.mockReturnValue(query);
  query.in.mockReturnValue(query);

    await expect(softDeleteResource('admin-session', 'resource-1')).resolves.toBeUndefined();

    expect(adminActor).toHaveBeenCalledWith('admin-session');
    expect(query.select).toHaveBeenCalledWith('id,organization_id,is_deleted');
    expect(query.update).toHaveBeenCalledWith({is_deleted: true, is_archived: true});
    expect(query.eq).toHaveBeenCalledWith('id', 'resource-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.delete).not.toHaveBeenCalled();
  });

  it('archives in the ADMIN tenant and returns the canonical database resource', async () => {
    const active = {
      id: 'resource-1', organization_id: 'org-server', subject_id: 'subject-1',
      name: 'Book', publisher: 'Publisher', total_pages: 200, image_url: null,
      is_archived: false, is_deleted: false,
      created_at: '2026-01-01', updated_at: '2026-01-02',
    };
    const archived = {...active, is_archived: true, updated_at: '2026-01-03'};
    query.maybeSingle
      .mockResolvedValueOnce({data: active, error: null})
      .mockResolvedValueOnce({data: archived, error: null});

    await expect(archiveResource('admin-session', 'resource-1')).resolves.toEqual(expect.objectContaining({
      id: 'resource-1',
      organizationId: 'org-server',
      isArchived: true,
      isDeleted: false,
      status: 'ARCHIVED',
      updatedAt: '2026-01-03',
    }));

    expect(adminActor).toHaveBeenCalledWith('admin-session');
    expect(query.eq).toHaveBeenCalledWith('id', 'resource-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.eq.mock.calls.filter(
      ([column, value]) => column === 'organization_id' && value === 'org-server',
    )).toHaveLength(2);
    expect(query.eq).toHaveBeenCalledWith('is_deleted', false);
    expect(query.update).toHaveBeenCalledWith({is_archived: true});
    expect(query.delete).not.toHaveBeenCalled();
  });

  it('rejects absent, foreign, and deleted resources without issuing an archive update', async () => {
    query.maybeSingle.mockResolvedValueOnce({data: null, error: null});
    await expect(archiveResource('admin-session', 'missing')).rejects.toThrow(
      "Resource was not found in the ADMIN's organization.",
    );
    expect(query.eq.mock.calls.filter(
      ([column, value]) => column === 'organization_id' && value === 'org-server',
    )).toHaveLength(1);
    expect(query.update).not.toHaveBeenCalled();

    query.maybeSingle.mockResolvedValueOnce({data: {
      id: 'deleted-resource', organization_id: 'org-server', subject_id: null,
      name: 'Deleted', publisher: null, total_pages: null, image_url: null,
      is_archived: true, is_deleted: true,
      created_at: '2026-01-01', updated_at: '2026-01-02',
    }, error: null});
    await expect(archiveResource('admin-session', 'deleted-resource')).rejects.toThrow(
      'Deleted resources cannot be archived.',
    );
    expect(query.eq.mock.calls.filter(
      ([column, value]) => column === 'organization_id' && value === 'org-server',
    )).toHaveLength(2);
    expect(query.update).not.toHaveBeenCalled();
  });

  it('returns an already archived canonical row without writing it again', async () => {
    query.maybeSingle.mockResolvedValueOnce({data: {
      id: 'resource-1', organization_id: 'org-server', subject_id: 'subject-1',
      name: 'Archived book', publisher: null, total_pages: 120, image_url: null,
      is_archived: true, is_deleted: false,
      created_at: '2026-01-01', updated_at: '2026-01-03',
    }, error: null});

    await expect(archiveResource('admin-session', 'resource-1')).resolves.toEqual(expect.objectContaining({
      id: 'resource-1',
      isArchived: true,
      status: 'ARCHIVED',
      updatedAt: '2026-01-03',
    }));
    expect(query.update).not.toHaveBeenCalled();
  });

  it('fails closed when archive authorization, lookup, or update fails', async () => {
    adminActor.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(archiveResource('teacher-session', 'resource-1')).rejects.toThrow('ADMIN role required.');
    expect(client.from).not.toHaveBeenCalled();

    adminActor.mockResolvedValue({organizationId: 'org-server'});
    query.maybeSingle.mockResolvedValueOnce({data: null, error: {message: 'private detail'}});
    await expect(archiveResource('admin-session', 'resource-1')).rejects.toThrow(
      'Resource archive lookup failed.',
    );

    query.maybeSingle
      .mockResolvedValueOnce({data: {
        id: 'resource-1', organization_id: 'org-server', subject_id: null,
        name: 'Book', publisher: null, total_pages: null, image_url: null,
        is_archived: false, is_deleted: false,
        created_at: '2026-01-01', updated_at: '2026-01-02',
      }, error: null})
      .mockResolvedValueOnce({data: null, error: {message: 'private detail'}});
    await expect(archiveResource('admin-session', 'resource-1')).rejects.toThrow('Resource archive failed.');
  });
});

describe('resource state inspection', () => {
  it('lets an admin inspect soft-deleted references in their own tenant without mutation', async () => {
    query.range.mockResolvedValue({data: [{id: 'old-book', organization_id: 'org-server', subject_id: 'subject-1', name: 'Old book', publisher: null, total_pages: 20, image_url: null, is_archived: true, is_deleted: true, created_at: '', updated_at: ''}], error: null});
    await expect(readResourceStates('admin-session', ['old-book'])).resolves.toMatchObject([{id: 'old-book', isDeleted: true}]);
    expect(adminActor).toHaveBeenCalledWith('admin-session');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
    expect(query.eq).not.toHaveBeenCalledWith('is_deleted', false);
    expect(query.update).not.toHaveBeenCalled();
  });
  it('rejects unauthorized and oversized inspection requests', async () => {
    adminActor.mockRejectedValueOnce(new Error('ADMIN role required'));
    await expect(readResourceStates('teacher-session', ['book'])).rejects.toThrow('ADMIN');
    expect(client.from).not.toHaveBeenCalled();
    await expect(readResourceStates('admin-session', Array.from({length: 51}, (_, index) => String(index)))).rejects.toThrow('50');
    expect(client.from).not.toHaveBeenCalled();
  });
});
