import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {client, query, results} = vi.hoisted(() => {
  type Result = {data: unknown; error: unknown};
  const results: Result[] = [];
  const nextResult = (): Result => results.shift() ?? {data: null, error: null};
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    is: vi.fn(),
    gt: vi.fn(),
    lt: vi.fn(),
    delete: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    maybeSingle: vi.fn(async () => nextResult()),
    then: vi.fn((resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)),
  };
  return {client: {from: vi.fn()}, query, results};
});

vi.mock('./supabase.js', () => ({getSupabaseServerClient: () => client}));

import {
  createAuthSession,
  isAuthSessionActive,
  revokeAuthSession,
  SupabaseAuthSessionsRepositoryError,
} from './supabaseAuthSessionsRepository.js';

beforeEach(() => {
  vi.clearAllMocks();
  results.length = 0;
  client.from.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.is.mockReturnValue(query);
  query.gt.mockReturnValue(query);
  query.lt.mockReturnValue(query);
  query.delete.mockReturnValue(query);
  query.insert.mockReturnValue(query);
  query.update.mockReturnValue(query);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Supabase authentication sessions repository', () => {
  it('stores the session identifier, user and expiry in the dedicated table', async () => {
    await createAuthSession({
      sessionId: '4a77b54c-8a5c-42d7-9e3b-8eb5178a5318',
      userId: 'student-1',
      expiresAt: '2026-12-01T18:00:00.000Z',
    });

    expect(client.from).toHaveBeenCalledWith('auth_sessions');
    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.lt).toHaveBeenCalledWith('expires_at', expect.any(String));
    expect(query.insert).toHaveBeenCalledWith({
      session_id: '4a77b54c-8a5c-42d7-9e3b-8eb5178a5318',
      user_id: 'student-1',
      expires_at: '2026-12-01T18:00:00.000Z',
    });
  });

  it('accepts only a matching, unrevoked, unexpired server session', async () => {
    results.push({data: {session_id: 'session-id'}, error: null});

    await expect(isAuthSessionActive('session-id', 'student-1')).resolves.toBe(true);

    expect(client.from).toHaveBeenCalledWith('auth_sessions');
    expect(query.eq).toHaveBeenCalledWith('session_id', 'session-id');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'student-1');
    expect(query.is).toHaveBeenCalledWith('revoked_at', null);
    expect(query.gt).toHaveBeenCalledWith('expires_at', expect.any(String));
  });

  it('revokes only the matching active session', async () => {
    await revokeAuthSession('session-id', 'student-1');

    expect(query.update).toHaveBeenCalledWith({revoked_at: expect.any(String)});
    expect(query.eq).toHaveBeenCalledWith('session_id', 'session-id');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'student-1');
    expect(query.is).toHaveBeenCalledWith('revoked_at', null);
  });

  it('surfaces database errors instead of treating them as successful authentication', async () => {
    results.push({data: null, error: new Error('database unavailable')});

    await expect(isAuthSessionActive('session-id', 'student-1')).rejects.toBeInstanceOf(
      SupabaseAuthSessionsRepositoryError,
    );
  });
});
