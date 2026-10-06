import {afterEach, describe, expect, it, vi} from 'vitest';

const {maybeSingleMock, eqMock, selectMock, fromMock, getSupabaseServerClientMock} = vi.hoisted(() => {
  const maybeSingleMock = vi.fn();
  const eqMock = vi.fn(() => ({maybeSingle: maybeSingleMock}));
  const selectMock = vi.fn(() => ({eq: eqMock}));
  const fromMock = vi.fn(() => ({select: selectMock}));
  return {
    maybeSingleMock,
    eqMock,
    selectMock,
    fromMock,
    getSupabaseServerClientMock: vi.fn(() => ({from: fromMock})),
  };
});

vi.mock('./supabase.js', () => ({
  getSupabaseServerClient: getSupabaseServerClientMock,
}));

import {requireSupabaseActor, requireSupabaseAdminActor, withSupabaseActorRequest} from './supabaseActor';

afterEach(() => {
  vi.clearAllMocks();
});

describe('Supabase server actor authorization', () => {
  it('accepts an active ADMIN resolved from public.users', async () => {
    maybeSingleMock.mockResolvedValue({
      data: {id: 'admin-1', organization_id: 'org-1', role: 'ADMIN', is_active: true},
      error: null,
    });

    await expect(requireSupabaseAdminActor('admin-1')).resolves.toEqual({
      id: 'admin-1',
      organizationId: 'org-1',
      role: 'ADMIN',
      isActive: true,
    });
  });

  it.each(['TEACHER', 'STUDENT'])('rejects %s for an ADMIN operation', async (role) => {
    maybeSingleMock.mockResolvedValue({
      data: {id: 'user-1', organization_id: 'org-1', role, is_active: true},
      error: null,
    });

    await expect(requireSupabaseAdminActor('user-1')).rejects.toThrow('ADMIN role required.');
  });

  it('rejects an inactive ADMIN', async () => {
    maybeSingleMock.mockResolvedValue({
      data: {id: 'admin-1', organization_id: 'org-1', role: 'ADMIN', is_active: false},
      error: null,
    });

    await expect(requireSupabaseAdminActor('admin-1')).rejects.toThrow('inactive');
  });

  it('rejects a missing user', async () => {
    maybeSingleMock.mockResolvedValue({data: null, error: null});

    await expect(requireSupabaseActor('missing-user')).rejects.toThrow('was not found');
  });

  it('rejects a user without an organization', async () => {
    maybeSingleMock.mockResolvedValue({
      data: {id: 'admin-1', organization_id: null, role: 'ADMIN', is_active: true},
      error: null,
    });

    await expect(requireSupabaseActor('admin-1')).rejects.toThrow('no organization');
  });

  it('uses only the session user ID and Supabase role, ignoring forged request authorization fields', async () => {
    const payload = {
      userId: 'teacher-1',
      role: 'ADMIN',
      organizationId: 'forged-org',
      isAdmin: true,
      assignedBy: 'admin-1',
    };
    maybeSingleMock.mockResolvedValue({
      data: {id: 'teacher-1', organization_id: 'org-1', role: 'TEACHER', is_active: true},
      error: null,
    });

    await expect(requireSupabaseAdminActor(payload.userId)).rejects.toThrow('ADMIN role required.');
    expect(fromMock).toHaveBeenCalledWith('users');
    expect(selectMock).toHaveBeenCalledWith('id,organization_id,role,is_active');
    expect(eqMock).toHaveBeenCalledWith('id', 'teacher-1');
  });
});

describe('request scoped actor checks', () => {
  it('shares concurrent and repeated lookups but rechecks permissions in the next request', async () => {
    maybeSingleMock.mockResolvedValue({data: {id:'admin-1',organization_id:'org-1',role:'ADMIN',is_active:true},error:null});
    await withSupabaseActorRequest(async () => {
      await Promise.all([requireSupabaseActor('admin-1'),requireSupabaseAdminActor('admin-1')]);
      await requireSupabaseActor('admin-1');
    });
    expect(maybeSingleMock).toHaveBeenCalledTimes(1);
    maybeSingleMock.mockResolvedValue({data: {id:'admin-1',organization_id:'org-1',role:'ADMIN',is_active:false},error:null});
    await expect(withSupabaseActorRequest(()=>requireSupabaseActor('admin-1'))).rejects.toThrow('inactive');
    expect(maybeSingleMock).toHaveBeenCalledTimes(2);
  });
  it('keeps simultaneous requests and different actor IDs isolated', async () => {
    maybeSingleMock.mockResolvedValue({data: {id:'admin-1',organization_id:'org-1',role:'ADMIN',is_active:true},error:null});
    await Promise.all([withSupabaseActorRequest(()=>requireSupabaseActor('admin-1')),withSupabaseActorRequest(()=>requireSupabaseActor('admin-1'))]);
    expect(maybeSingleMock).toHaveBeenCalledTimes(2);
    await expect(withSupabaseActorRequest(()=>requireSupabaseActor('other'))).rejects.toThrow('not found');
  });
});
