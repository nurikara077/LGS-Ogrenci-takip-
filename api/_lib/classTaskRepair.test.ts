import {beforeEach, describe, expect, it, vi} from 'vitest';

const {getSupabaseServerClientMock, requireSupabaseAdminActorMock, rpcMock} = vi.hoisted(() => ({
  getSupabaseServerClientMock: vi.fn(),
  requireSupabaseAdminActorMock: vi.fn(),
  rpcMock: vi.fn(),
}));

vi.mock('./supabase.js', () => ({getSupabaseServerClient: getSupabaseServerClientMock}));
vi.mock('./supabaseActor.js', () => ({requireSupabaseAdminActor: requireSupabaseAdminActorMock}));

import {
  executeClassTaskRepairPlan,
  previewClassTaskRepair,
  proposeClassTaskRepairPlan,
} from './classTaskRepair.js';

describe('general class task repair service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getSupabaseServerClientMock.mockReturnValue({rpc: rpcMock});
    requireSupabaseAdminActorMock.mockResolvedValue({
      id: 'admin-1',
      organizationId: 'org-1',
      role: 'ADMIN',
      isActive: true,
    });
  });

  it('uses the actor organization for a read-only preview', async () => {
    rpcMock.mockResolvedValue({
      data: {
        organizationId: 'org-1',
        batchReports: [],
        unlinkedTaskRowCountNotClassEvidence: 2,
        unlinkedTaskRows: [],
        hasMoreUnlinkedTaskRows: false,
        nextCursor: null,
        automaticRepairCandidates: [],
      },
      error: null,
    });

    await expect(previewClassTaskRepair('admin-1')).resolves.toMatchObject({
      organizationId: 'org-1',
      automaticRepairCandidates: [],
    });
    expect(rpcMock).toHaveBeenCalledWith('preview_class_task_repair', {
      p_actor_id: 'admin-1',
      p_organization_id: 'org-1',
      p_after_task_id: null,
      p_limit: 250,
    });
  });

  it('rejects a plan for another organization before calling the database', async () => {
    await expect(proposeClassTaskRepairPlan('admin-1', {organizationId: 'org-2'}))
      .rejects.toThrow('Onarım planı kurumla eşleşmiyor.');
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('records an execution failure and surfaces the database conflict', async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: null,
        error: {code: 'P0001', message: 'TASK_REPAIR_ROSTER_CHANGED'},
      })
      .mockResolvedValueOnce({data: null, error: null});

    await expect(executeClassTaskRepairPlan(
      'admin-1',
      'class-repair-plan-00000000-0000-4000-8000-000000000001',
      'a'.repeat(64),
    )).rejects.toMatchObject({
      message: 'Aktif sınıf listesi kanıtlanan listeyle aynı değil; hiçbir ödev eklenmedi.',
      status: 409,
    });
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'record_class_task_repair_failure', {
      p_actor_id: 'admin-1',
      p_organization_id: 'org-1',
      p_plan_id: 'class-repair-plan-00000000-0000-4000-8000-000000000001',
      p_plan_hash: 'a'.repeat(64),
      p_error_code: 'TASK_REPAIR_ROSTER_CHANGED',
    });
  });

  it('surfaces global one-time lockout as a conflict and records the failed attempt', async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: null,
        error: {code: 'P0001', message: 'TASK_REPAIR_ALREADY_USED'},
      })
      .mockResolvedValueOnce({data: null, error: null});

    await expect(executeClassTaskRepairPlan(
      'admin-1',
      'class-repair-plan-00000000-0000-4000-8000-000000000001',
      'a'.repeat(64),
    )).rejects.toMatchObject({
      message: 'Genel ödev onarımı daha önce başarıyla tamamlandı.',
      status: 409,
    });
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'record_class_task_repair_failure', {
      p_actor_id: 'admin-1',
      p_organization_id: 'org-1',
      p_plan_id: 'class-repair-plan-00000000-0000-4000-8000-000000000001',
      p_plan_hash: 'a'.repeat(64),
      p_error_code: 'TASK_REPAIR_ALREADY_USED',
    });
  });

  it('rejects incomplete execution results instead of reporting success', async () => {
    rpcMock.mockResolvedValue({
      data: {
        planId: 'class-repair-plan-00000000-0000-4000-8000-000000000001',
        planHash: 'a'.repeat(64),
        status: 'CONSUMED',
        coverageVerified: true,
        expectedMissingCount: 2,
        insertedCount: 1,
        insertedTasks: [{id: 'task-1'}],
      },
      error: null,
    });

    await expect(executeClassTaskRepairPlan(
      'admin-1',
      'class-repair-plan-00000000-0000-4000-8000-000000000001',
      'a'.repeat(64),
    )).rejects.toThrow('Onarım sonucu doğrulanamadı; kayıt eklenmiş olabilir. Denetim raporunu inceleyin.');
  });
});
