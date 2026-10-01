import {beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, results, adminActor} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(),
    then: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.insert.mockReturnValue(query);
  query.then.mockImplementation((resolve: (result: Result) => unknown) =>
    Promise.resolve(results.shift() ?? {data: null, error: null}).then(resolve));
  query.single.mockImplementation(async () => results.shift() ?? {data: null, error: null});

  return {
    client: {from: vi.fn(() => query)},
    query,
    results,
    adminActor: vi.fn(),
  };
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: adminActor}));

import {ClassCreationError, createSupabaseClass} from './supabaseClassesRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  adminActor.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
  vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue('11111111-1111-4111-8111-111111111111');
});

describe('Supabase class creation repository', () => {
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
