import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, actor} = vi.hoisted(() => {
  const query = {select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn()};
  return {client: {from: vi.fn()}, query, actor: vi.fn()};
});
vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseActor: actor}));
import {readResources} from './supabaseResourcesRepository.js';

beforeEach(() => {
  vi.resetAllMocks();
  actor.mockResolvedValue({organizationId: 'org-server'});
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
});

describe('resources READ repository', () => {
  it('uses the verified tenant and preserves IDs, page ranges and archive flags', async () => {
    query.range.mockResolvedValue({data: [{
      id: 'legacy-id', organization_id: 'org-server', subject_id: 'subject-1',
      title: 'Book', publisher: 'Publisher', grade_level: 8, total_pages: 200,
      start_page: 7, end_page: 190, status: 'ARCHIVED', is_deleted: true,
      created_by_teacher_id: 'teacher-1', created_at: '2026-01-01',
    }], error: null});
    await expect(readResources('session-user')).resolves.toEqual([expect.objectContaining({
      id: 'legacy-id', organizationId: 'org-server', subjectId: 'subject-1',
      title: 'Book', publisher: 'Publisher', gradeLevel: 8, totalPages: 200,
      startPage: 7, endPage: 190, status: 'ARCHIVED', isArchived: true,
      isDeleted: true, createdByTeacherId: 'teacher-1', createdAt: '2026-01-01',
    })]);
    expect(actor).toHaveBeenCalledWith('session-user');
    expect(client.from).toHaveBeenCalledWith('resources');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-server');
  });

  it('reads beyond the first page without truncating the catalog', async () => {
    query.range.mockResolvedValueOnce({data: Array.from({length: 500}, (_, i) => ({id: String(i)}))})
      .mockResolvedValueOnce({data: [{id: 'last'}]});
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
});
