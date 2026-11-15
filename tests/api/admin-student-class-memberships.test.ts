import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  listUnverifiedStudentClassMemberships,
  requireCompletedPasswordChange,
  verifyStudentClassMembership,
} = vi.hoisted(() => ({
  listUnverifiedStudentClassMemberships: vi.fn(),
  requireCompletedPasswordChange: vi.fn(),
  verifyStudentClassMembership: vi.fn(),
}));

vi.mock('../../api/_lib/firstLoginGuard.js', () => ({requireCompletedPasswordChange}));
vi.mock('../../api/_lib/supabaseClassMembershipRepository.js', () => ({
  listUnverifiedStudentClassMemberships,
  verifyStudentClassMembership,
}));

import handler from '../../api/admin-student-class-memberships.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';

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

describe('/api/admin-student-class-memberships', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireCompletedPasswordChange.mockResolvedValue('admin-1');
    listUnverifiedStudentClassMemberships.mockResolvedValue([]);
    verifyStudentClassMembership.mockResolvedValue({verification_status: 'VERIFIED'});
  });

  it('lists only through the server-side admin repository', async () => {
    const res = response();

    await handler({method: 'POST', body: {action: 'list'}}, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(listUnverifiedStudentClassMemberships).toHaveBeenCalledWith('admin-1');
    expect(verifyStudentClassMembership).not.toHaveBeenCalled();
  });

  it('routes verification as an explicit action and surfaces rejected requests', async () => {
    const res = response();
    const body = {
      action: 'verify',
      membershipId: '00000000-0000-4000-8000-000000000001',
      joinedAt: '2026-10-01T00:00:00.000Z',
      evidence: 'Synthetic record',
    };

    await handler({method: 'POST', body}, res);

    expect(res.statusCode).toBe(200);
    expect(verifyStudentClassMembership).toHaveBeenCalledWith('admin-1', body);

    const invalid = response();
    await handler({method: 'POST', body: {action: 'unknown'}}, invalid);
    expect(invalid.statusCode).toBe(400);
  });

  it('rejects unsupported methods before authentication', async () => {
    const res = response();
    await handler({method: 'GET'}, res);
    expect(res.statusCode).toBe(405);
    expect(requireCompletedPasswordChange).not.toHaveBeenCalled();
  });

  it('does not expose the review list when the server-side ADMIN check fails', async () => {
    listUnverifiedStudentClassMemberships.mockRejectedValueOnce(
      new SupabaseActorAuthenticationError('ADMIN role required.'),
    );
    const res = response();

    await handler({method: 'POST', body: {action: 'list'}}, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({success: false});
  });
});
