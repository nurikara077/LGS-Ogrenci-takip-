import {describe, expect, it, vi} from 'vitest';
import {executeTaskApprovalRequest} from '../components/common/TaskApprovalSwitch';
import {getTeacherTaskDisplayStatus} from '../utils/teacherTaskStatus';

const today = '2026-10-29';

describe('teacher task approval state', () => {
  it('derives Yapılmadı for an incomplete overdue task without making it final', () => {
    const task = {
      taskDate: '2026-10-20',
      dueDate: '2026-10-24',
      isCompleted: false,
      status: 'OVERDUE' as const,
      verificationStatus: 'PENDING' as const,
    };

    expect(getTeacherTaskDisplayStatus(task, today)).toBe('NOT_DONE');
    expect(task.isCompleted).toBe(false);
    expect(task.verificationStatus).toBe('PENDING');
  });

  it('treats a previously rejected task as pending once the student completes it', () => {
    expect(getTeacherTaskDisplayStatus({
      taskDate: '2026-10-20',
      dueDate: '2026-10-24',
      isCompleted: true,
      status: 'LATE_COMPLETED',
      verificationStatus: 'REJECTED',
    }, today)).toBe('PENDING');
  });

  it('moves a late student completion to Kontrol Bekliyor and supports approval and undo', async () => {
    const task = {
      taskDate: '2026-10-20',
      dueDate: '2026-10-24',
      isCompleted: false,
      status: 'OVERDUE' as const,
      verificationStatus: 'PENDING' as 'PENDING' | 'VERIFIED',
    };

    expect(getTeacherTaskDisplayStatus(task, today)).toBe('NOT_DONE');
    task.isCompleted = true;
    expect(getTeacherTaskDisplayStatus(task, today)).toBe('PENDING');

    const inFlight = {current: false};
    const onChange = vi.fn(async (approved: boolean) => {
      task.verificationStatus = approved ? 'VERIFIED' : 'PENDING';
      return {success: true};
    });

    await expect(executeTaskApprovalRequest(inFlight, onChange, true)).resolves.toEqual({success: true});
    expect(getTeacherTaskDisplayStatus(task, today)).toBe('APPROVED');
    await expect(executeTaskApprovalRequest(inFlight, onChange, false)).resolves.toEqual({success: true});
    expect(getTeacherTaskDisplayStatus(task, today)).toBe('PENDING');
    expect(onChange).toHaveBeenNthCalledWith(1, true);
    expect(onChange).toHaveBeenNthCalledWith(2, false);
  });

  it('surfaces save errors and prevents duplicate in-flight requests', async () => {
    const inFlight = {current: false};
    let finishRequest: ((result: {success: boolean}) => void) | undefined;
    const onChange = vi.fn(() => new Promise<{success: boolean}>((resolve) => {
      finishRequest = resolve;
    }));

    const firstRequest = executeTaskApprovalRequest(inFlight, onChange, true);
    await expect(executeTaskApprovalRequest(inFlight, onChange, true)).resolves.toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
    finishRequest?.({success: true});
    await expect(firstRequest).resolves.toEqual({success: true});

    const failedRequest = await executeTaskApprovalRequest(inFlight, async () => {
      throw new Error('Ağ bağlantısı kurulamadı.');
    }, false);
    expect(failedRequest).toEqual({success: false, error: 'Ağ bağlantısı kurulamadı.'});
  });
});
