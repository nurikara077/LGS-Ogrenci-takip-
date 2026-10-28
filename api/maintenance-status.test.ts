import {beforeEach, describe, expect, it, vi} from 'vitest';

const {requireCompletedPasswordChange, requireSupabaseAdminActor} = vi.hoisted(() => ({
  requireCompletedPasswordChange: vi.fn(),
  requireSupabaseAdminActor: vi.fn(),
}));

vi.mock('./_lib/firstLoginGuard.js', () => ({requireCompletedPasswordChange}));
vi.mock('./_lib/supabaseActor.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./_lib/supabaseActor.js')>();
  return {...actual, requireSupabaseAdminActor};
});

import handler from './maintenance-status.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string>;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
  setHeader: (name: string, value: string) => void;
};

function response(): MockResponse {
  const result = {headers: {}} as MockResponse;
  result.status = (code) => {
    result.statusCode = code;
    return result;
  };
  result.json = (value) => {
    result.body = value;
    return result;
  };
  result.setHeader = (name, value) => {
    result.headers[name] = value;
  };
  return result;
}

describe('/api/maintenance-status', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('TASK_CREATION_MAINTENANCE', '');
    requireCompletedPasswordChange.mockResolvedValue('admin-1');
    requireSupabaseAdminActor.mockResolvedValue({id: 'admin-1', role: 'ADMIN'});
  });

  it.each([
    ['true', true],
    [' false ', false],
    ['', false],
  ])('returns only the normalized maintenance state for an ADMIN (%s)', async (value, enabled) => {
    vi.stubEnv('TASK_CREATION_MAINTENANCE', value);
    const res = response();

    await handler({method: 'GET'}, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({enabled});
    expect(Object.keys(res.body as object)).toEqual(['enabled']);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(requireSupabaseAdminActor).toHaveBeenCalledWith('admin-1');
  });

  it('does not disclose the state when a session is unauthorized', async () => {
    requireCompletedPasswordChange.mockImplementation((_, res) => {
      res.status(401).json({success: false, error: 'Authenticated session required.'});
      return undefined;
    });
    vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
    const res = response();

    await handler({method: 'GET'}, res);

    expect(res.statusCode).toBe(401);
    expect(res.body).not.toHaveProperty('enabled');
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(requireSupabaseAdminActor).not.toHaveBeenCalled();
  });

  it('does not disclose the state when the session is not an ADMIN', async () => {
    requireSupabaseAdminActor.mockRejectedValue(new SupabaseActorAuthenticationError('ADMIN role required.'));
    vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
    const res = response();

    await handler({method: 'GET'}, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).not.toHaveProperty('enabled');
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', undefined])(
    'rejects unsupported method %s without disclosing the state',
    async (method) => {
      vi.stubEnv('TASK_CREATION_MAINTENANCE', 'true');
      const res = response();

      await handler({method}, res);

      expect(res.statusCode).toBe(405);
      expect(res.body).not.toHaveProperty('enabled');
      expect(res.headers).toEqual({'Cache-Control': 'no-store', Allow: 'GET'});
      expect(requireCompletedPasswordChange).not.toHaveBeenCalled();
    },
  );
});
