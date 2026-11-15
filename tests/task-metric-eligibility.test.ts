import {describe, expect, it} from 'vitest';
import {
  excludedMetricTaskIds,
  isStudyRecordIncludedInMetrics,
  isTaskIncludedInMetrics,
} from '../src/utils/taskMetricEligibility';

describe('isTaskIncludedInMetrics', () => {
  it('includes normal tasks and excludes deleted or confirmed pre-join tasks', () => {
    expect(isTaskIncludedInMetrics({isDeleted: false})).toBe(true);
    expect(isTaskIncludedInMetrics({isDeleted: true})).toBe(false);
    expect(isTaskIncludedInMetrics({isDeleted: false, isPreJoinExempt: true})).toBe(false);
  });

  it('excludes study records linked to waived tasks while retaining unrelated records', () => {
    const excludedIds = excludedMetricTaskIds([
      {id: 'normal', isDeleted: false},
      {id: 'pre-join', isDeleted: false, isPreJoinExempt: true},
    ]);

    expect(isStudyRecordIncludedInMetrics({isDeleted: false, dailyTaskId: 'pre-join'}, excludedIds)).toBe(false);
    expect(isStudyRecordIncludedInMetrics({isDeleted: false, dailyTaskId: 'normal'}, excludedIds)).toBe(true);
    expect(isStudyRecordIncludedInMetrics({isDeleted: false}, excludedIds)).toBe(true);
    expect(isStudyRecordIncludedInMetrics({isDeleted: true}, excludedIds)).toBe(false);
  });
});
