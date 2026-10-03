import {beforeEach, describe, expect, it, vi} from 'vitest';

const {actorMock, client, queries} = vi.hoisted(() => {
  const queries = new Map<string, ReturnType<typeof createQuery>>();
  function createQuery() {
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      in: vi.fn(),
      maybeSingle: vi.fn(),
      single: vi.fn(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({data: [], error: null}).then(resolve),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.delete.mockReturnValue(query);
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
  requireSupabaseAdminActor: actorMock,
}));

import {archiveTeacher, createTeacher, reactivateTeacher, updateTeacher} from './supabaseTeachersRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  queries.clear();
  actorMock.mockResolvedValue({id: 'admin-1', organizationId: 'org-1', role: 'ADMIN', isActive: true});
});

function query(table: string) {
  return queries.get(table)!;
}

describe('Supabase teacher WRITE repository', () => {
  it('creates the user and teacher in the actor tenant, never the client tenant', async () => {
    client.from('users');
    client.from('auth_credentials');
    client.from('subjects');
    client.from('teachers');
    query('users').maybeSingle.mockResolvedValue({data: null, error: null});
    query('subjects').maybeSingle.mockResolvedValue({
      data: {id: 'subject-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    query('users').single.mockResolvedValue({
      data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });
    query('auth_credentials').then = (resolve) => Promise.resolve({error: null}).then(resolve);
    query('teachers').single.mockResolvedValue({
      data: {
        id: 'teacher-1',
        organization_id: 'org-1',
        user_id: 'user-1',
        branch_subject_id: 'subject-1',
      },
      error: null,
    });

    await expect(createTeacher('session-admin', {
      email: 'teacher@example.test',
      fullName: 'Teacher',
      passwordHash: 'pbkdf2$server-only',
      branchSubjectId: 'subject-1',
      organizationId: 'forged-org',
    } as never)).resolves.toMatchObject({
      id: 'teacher-1',
      userId: 'user-1',
      organizationId: 'org-1',
    });

    expect(actorMock).toHaveBeenCalledWith('session-admin');
    expect(query('users').insert).toHaveBeenCalledWith(expect.objectContaining({
      organization_id: 'org-1',
      role: 'TEACHER',
    }));
    expect(query('auth_credentials').insert).toHaveBeenCalledWith({
      user_id: expect.any(String),
      password_hash: 'pbkdf2$server-only',
      must_change_password: true,
    });
    expect(query('teachers').insert).toHaveBeenCalledWith(expect.objectContaining({
      organization_id: 'org-1',
      user_id: expect.any(String),
      branch_subject_id: 'subject-1',
    }));
  });

  it('rejects duplicate email and rolls the user back when profile creation fails', async () => {
    client.from('users');
    client.from('teachers');
    query('users').maybeSingle.mockResolvedValueOnce({data: {id: 'existing'}, error: null});
    await expect(createTeacher('session-admin', {
      email: 'existing@example.test', fullName: 'Teacher', passwordHash: 'hash',
    })).rejects.toThrow('already exists');
    expect(query('users').insert).not.toHaveBeenCalled();

    query('users').maybeSingle.mockResolvedValueOnce({data: null, error: null});
    client.from('auth_credentials');
    query('users').single.mockResolvedValue({data: {id: 'user-2'}, error: null});
    query('teachers').single.mockResolvedValue({data: null, error: {code: '23505'}});
    await expect(createTeacher('session-admin', {
      email: 'new@example.test', fullName: 'Teacher', passwordHash: 'hash',
    })).rejects.toThrow('profile creation failed');
    expect(query('users').delete).toHaveBeenCalled();
  });

  it('updates only the active teacher branch inside the ADMIN tenant', async () => {
    client.from('teachers');
    client.from('subjects');
    query('teachers').maybeSingle
      .mockResolvedValueOnce({
        data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1',
          branch_subject_id: 'subject-2', is_active: true,
        },
        error: null,
      });
    query('subjects').maybeSingle.mockResolvedValue({
      data: {id: 'subject-2', organization_id: 'org-1', is_active: true},
      error: null,
    });

    await expect(updateTeacher('session-admin', 'teacher-1', {
      branchSubjectId: 'subject-2',
    })).resolves.toMatchObject({
      id: 'teacher-1',
      userId: 'user-1',
      branchSubjectId: 'subject-2',
      organizationId: 'org-1',
    });

    expect(actorMock).toHaveBeenCalledWith('session-admin');
    expect(query('subjects').eq).toHaveBeenCalledWith('organization_id', 'org-1');
    expect(query('teachers').update).toHaveBeenCalledWith({branch_subject_id: 'subject-2'});
    expect(query('teachers').eq.mock.calls.filter(
      ([column, value]) => column === 'organization_id' && value === 'org-1',
    )).toHaveLength(2);
    expect(client.from).not.toHaveBeenCalledWith('auth_credentials');
    expect(client.from).not.toHaveBeenCalledWith('teacher_class_relations');
    expect(client.from).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(client.from).not.toHaveBeenCalledWith('teacher_resource_assignments');
  });

  it('rejects cross-tenant and unauthorized teacher updates without writing', async () => {
    client.from('teachers');
    query('teachers').maybeSingle.mockResolvedValueOnce({data: null, error: null});
    await expect(updateTeacher('session-admin', 'foreign-teacher', {
      branchSubjectId: null,
    })).rejects.toThrow("Teacher was not found in the ADMIN's organization.");
    expect(query('teachers').update).not.toHaveBeenCalled();

    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(updateTeacher('session-teacher', 'teacher-1', {
      branchSubjectId: null,
    })).rejects.toThrow('ADMIN role required.');
  });

  it('rejects cross-tenant teacher archives before modifying profiles or relations', async () => {
    client.from('teachers');
    query('teachers').maybeSingle.mockResolvedValueOnce({data: null, error: null});

    await expect(archiveTeacher('session-admin', 'foreign-teacher')).rejects.toThrow(
      "Teacher was not found in the ADMIN's organization.",
    );

    expect(query('teachers').eq).toHaveBeenCalledWith('organization_id', 'org-1');
    expect(query('teachers').update).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalledWith('teacher_class_relations');
    expect(client.from).not.toHaveBeenCalledWith('users');
  });

  it('archives both teacher and user and rejects non-admin actors', async () => {
    client.from('teachers');
    client.from('users');
    query('teachers').maybeSingle.mockResolvedValue({
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
      error: null,
    });
    query('users').maybeSingle
      .mockResolvedValueOnce({data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true}, error: null})
      .mockResolvedValueOnce({data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false}, error: null});
    query('teachers').maybeSingle.mockResolvedValueOnce({
      data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true},
      error: null,
    }).mockResolvedValueOnce({
      data: {id: 'teacher-1', is_active: false},
      error: null,
    });
    await expect(archiveTeacher('session-admin', 'teacher-1')).resolves.toBeUndefined();
    expect(query('teachers').update).toHaveBeenCalledWith({is_active: false});
    expect(query('users').update).toHaveBeenCalledWith({is_active: false});
    expect(query('teacher_class_relations').update).toHaveBeenCalledWith(expect.objectContaining({is_active: false}));
    expect(queries.has('teacher_student_relations')).toBe(false);
    expect(queries.has('teacher_resource_assignments')).toBe(false);

    actorMock.mockRejectedValueOnce(new Error('ADMIN role required.'));
    await expect(archiveTeacher('session-teacher', 'teacher-1')).rejects.toThrow('ADMIN');
  });

  it('never writes student relations or resource assignments through archive then reactivate', async () => {
    client.from('teachers');
    client.from('users');
    query('teachers').maybeSingle
      .mockResolvedValueOnce({
        data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: true}, error: null,
      })
      .mockResolvedValueOnce({data: {id: 'teacher-1', is_active: false}, error: null})
      .mockResolvedValueOnce({
        data: {id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1', is_active: false}, error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 'teacher-1', user_id: 'user-1', organization_id: 'org-1',
          branch_subject_id: 'subject-1', is_active: true,
        },
        error: null,
      });
    query('users').maybeSingle
      .mockResolvedValueOnce({data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: true}, error: null})
      .mockResolvedValueOnce({data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false}, error: null})
      .mockResolvedValueOnce({data: {id: 'user-1', organization_id: 'org-1', role: 'TEACHER', is_active: false}, error: null})
      .mockResolvedValueOnce({
        data: {
          id: 'user-1', organization_id: 'org-1', role: 'TEACHER',
          email: 'teacher@example.test', display_name: 'Teacher One', is_active: true,
        },
        error: null,
      });

    await expect(archiveTeacher('session-admin', 'teacher-1')).resolves.toBeUndefined();
    await expect(reactivateTeacher('session-admin', 'teacher-1')).resolves.toMatchObject({
      teacher: {id: 'teacher-1'},
      user: {id: 'user-1', is_active: true},
    });

    expect(client.from).not.toHaveBeenCalledWith('teacher_student_relations');
    expect(client.from).not.toHaveBeenCalledWith('teacher_resource_assignments');
    expect(queries.has('teacher_student_relations')).toBe(false);
    expect(queries.has('teacher_resource_assignments')).toBe(false);
    // Teacher-class design is unchanged: deactivated once on archive, never reopened on reactivation.
    expect(query('teacher_class_relations').update).toHaveBeenCalledTimes(1);
    expect(query('teacher_class_relations').update).toHaveBeenCalledWith(expect.objectContaining({is_active: false}));
  });
});
