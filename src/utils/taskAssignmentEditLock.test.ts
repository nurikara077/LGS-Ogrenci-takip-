import {describe, expect, it} from 'vitest';
import {
  CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON,
  TASK_EDIT_LOCK_REASON,
  getClassTaskAssignmentEditLockReason,
  getTaskEditLockReason,
} from './taskAssignmentEditLock';

describe('task assignment edit locks', () => {
  it('locks a completed task even while teacher approval is pending', () => {
    expect(getTaskEditLockReason({
      is_completed: true,
      status: 'COMPLETED',
      verification_status: 'PENDING',
      student_completed_at: '2026-10-02T12:00:00.000Z',
    })).toBe(TASK_EDIT_LOCK_REASON);
  });

  it('locks the whole class assignment but scopes individual edits to that student task', () => {
    const plannedTask = {is_completed: false, status: 'PLANNED'};
    const completedTask = {is_completed: true, status: 'COMPLETED'};

    expect(getClassTaskAssignmentEditLockReason([plannedTask, completedTask]))
      .toBe(CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON);
    expect(getTaskEditLockReason(plannedTask)).toBeUndefined();
    expect(getTaskEditLockReason(completedTask)).toBe(TASK_EDIT_LOCK_REASON);
  });
});
