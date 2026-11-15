import {describe, expect, it} from 'vitest';
import {resolveTaskAssignmentMode} from '../src/utils/taskAssignmentMode';

describe('resolveTaskAssignmentMode', () => {
  it('keeps class assignments atomic and routes one-student make-up work separately', () => {
    expect(resolveTaskAssignmentMode('class-1', false, 19)).toBe('CLASS_ATOMIC');
    expect(resolveTaskAssignmentMode('class-1', true, 1)).toBe('MAKEUP');
  });

  it('rejects empty or multi-student make-up targets without converting them into class batches', () => {
    expect(resolveTaskAssignmentMode('class-1', true, 0)).toBe('INVALID');
    expect(resolveTaskAssignmentMode('class-1', true, 2)).toBe('INVALID');
  });

  it('allows exactly one classless student for the existing independent assignment flow', () => {
    expect(resolveTaskAssignmentMode('INDEPENDENT', false, 1)).toBe('INDIVIDUAL');
    expect(resolveTaskAssignmentMode('INDEPENDENT', false, 2)).toBe('INVALID');
  });
});
