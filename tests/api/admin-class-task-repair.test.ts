import {beforeEach, describe, expect, it, vi} from 'vitest';

const {
  approveClassTaskRepairPlan,
  executeClassTaskRepairPlan,
  previewClassTaskRepair,
  proposeClassTaskRepairPlan,
  requireCompletedPasswordChange,
} = vi.hoisted(() => ({
  approveClassTaskRepairPlan: vi.fn(),
  executeClassTaskRepairPlan: vi.fn(),
  previewClassTaskRepair: vi.fn(),
  proposeClassTaskRepairPlan: vi.fn(),
  requireCompletedPasswordChange: vi.fn(),
}));

vi.mock('../../api/_lib/firstLoginGuard.js', () => ({requireCompletedPasswordChange}));
vi.mock('../../api/_lib/classTaskRepair.js', () => ({
  approveClassTaskRepairPlan,
  executeClassTaskRepairPlan,
  previewClassTaskRepair,
  proposeClassTaskRepairPlan,
}));

import handler from '../../api/admin-class-task-repair.js';
import {SupabaseActorAuthenticationError} from '../../api/_lib/supabaseActor.js';
import {SupabaseDailyTaskError} from '../../api/_lib/supabaseDailyTasksRepository.js';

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

describe('/api/admin-class-task-repair', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireCompletedPasswordChange.mockResolvedValue('admin-1');
    previewClassTaskRepair.mockResolvedValue({batchReports: []});
    proposeClassTaskRepairPlan.mockResolvedValue({status: 'PROPOSED'});
    approveClassTaskRepairPlan.mockResolvedValue({status: 'APPROVED'});
    executeClassTaskRepairPlan.mockResolvedValue({status: 'CONSUMED'});
  });

  it('only accepts POST and does not authenticate unsupported methods', async () => {
    const res = response();

    await handler({method: 'GET'}, res);

    expect(res.statusCode).toBe(405);
    expect(res.headers).toEqual({'Cache-Control': 'no-store', Allow: 'POST'});
    expect(requireCompletedPasswordChange).not.toHaveBeenCalled();
  });

  it('keeps preview read-only and delegates to the admin-checked report service', async () => {
    const res = response();

    await handler({method: 'POST', body: {action: 'preview'}}, res);

    expect(res.statusCode).toBe(200);
    expect(previewClassTaskRepair).toHaveBeenCalledWith('admin-1', undefined);
    expect(proposeClassTaskRepairPlan).not.toHaveBeenCalled();
    expect(executeClassTaskRepairPlan).not.toHaveBeenCalled();
  });

  it('rejects malformed preview cursors instead of silently restarting the report', async () => {
    const res = response();

    await handler({method: 'POST', body: {action: 'preview', afterTaskId: 42}}, res);

    expect(res.statusCode).toBe(400);
    expect(previewClassTaskRepair).not.toHaveBeenCalled();
  });

  it('does not execute an approved plan without the explicit one-shot confirmation', async () => {
    const res = response();

    await handler({
      method: 'POST',
      body: {action: 'execute', planId: 'class-repair-plan-1', planHash: 'abc'},
    }, res);

    expect(res.statusCode).toBe(400);
    expect(executeClassTaskRepairPlan).not.toHaveBeenCalled();
  });

  it('executes only the separately approved plan when explicitly confirmed', async () => {
    const res = response();

    await handler({
      method: 'POST',
      body: {
        action: 'execute',
        planId: 'class-repair-plan-00000000-0000-4000-8000-000000000001',
        planHash: 'a'.repeat(64),
        confirmation: 'EXECUTE_ONCE',
      },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(executeClassTaskRepairPlan).toHaveBeenCalledWith(
      'admin-1',
      'class-repair-plan-00000000-0000-4000-8000-000000000001',
      'a'.repeat(64),
    );
  });

  it('surfaces ADMIN authorization and validation failures without success-shaped responses', async () => {
    previewClassTaskRepair.mockRejectedValueOnce(
      new SupabaseActorAuthenticationError('ADMIN role required.'),
    );
    const forbidden = response();
    await handler({method: 'POST', body: {action: 'preview'}}, forbidden);
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.body).toMatchObject({success: false});

    approveClassTaskRepairPlan.mockRejectedValueOnce(
      new SupabaseDailyTaskError('Plan is invalid.', 409),
    );
    const conflict = response();
    await handler({method: 'POST', body: {action: 'approve', planId: 'x', planHash: 'y'}}, conflict);
    expect(conflict.statusCode).toBe(409);
    expect(conflict.body).toMatchObject({success: false, error: 'Plan is invalid.'});
  });
});
