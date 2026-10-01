import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, results, actor, adminActor} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(),
    then: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.insert.mockReturnValue(query);
  query.then.mockImplementation((resolve: (result: Result) => unknown) =>
    Promise.resolve(results.shift() ?? {data: null, error: null}).then(resolve));
  query.single.mockImplementation(async () => results.shift() ?? {data: null, error: null});

  return {
    client: {from: vi.fn(() => query)},
    query,
    results,
    actor: vi.fn(),
    adminActor: vi.fn(),
  };
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({
  requireSupabaseActor: actor,
  requireSupabaseAdminActor: adminActor,
}));

import {ClassCreationError, createSupabaseClass, listSupabaseClasses} from './supabaseClassesRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  actor.mockResolvedValue({id: 'actor-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
  adminActor.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
  vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue('11111111-1111-4111-8111-111111111111');
});

describe('Supabase class creation repository', () => {
  it('lists the actor organization classes and maps persisted fields', async () => {
    results.push({data: [{
      id: 'class-8a',
      organization_id: 'org-1',
      name: '8-A',
      grade_level: 8,
      academic_year: '2026-2027',
      is_active: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    }], error: null});

    await expect(listSupabaseClasses('actor-1')).resolves.toEqual([{
      id: 'class-8a',
      organizationId: 'org-1',
      name: '8-A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    }]);

    expect(actor).toHaveBeenCalledWith('actor-1');
    expect(query.eq).toHaveBeenCalledWith('organization_id', 'org-1');
  });

  it('persists and returns the database-backed academic_year value', async () => {
    results.push(
      {data: [], error: null},
      {data: {
        id: 'class-11111111-1111-4111-8111-111111111111',
        organization_id: 'org-1',
        name: '8-A',
        grade_level: 8,
        academic_year: '2026-2027',
        is_active: true,
      }, error: null},
    );

    await expect(createSupabaseClass('admin-1', {
      name: ' 8-A ',
      gradeLevel: 8,
      academicYear: ' 2026-2027 ',
    })).resolves.toMatchObject({
      id: 'class-11111111-1111-4111-8111-111111111111',
      organizationId: 'org-1',
      academicYear: '2026-2027',
    });

    expect(query.insert).toHaveBeenCalledWith({
      id: 'class-11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      name: '8-A',
      grade_level: 8,
      academic_year: '2026-2027',
      is_active: true,
    });
  });

  it('rejects a canonical duplicate in the same organization and academic year before inserting', async () => {
    results.push({data: [{id: 'class-8a', name: ' 8-A '}], error: null});

    await expect(createSupabaseClass('admin-1', {
      name: '8-A',
      gradeLevel: 8,
      academicYear: '2026-2027',
    })).rejects.toBeInstanceOf(ClassCreationError);

    expect(query.insert).not.toHaveBeenCalled();
  });
});
