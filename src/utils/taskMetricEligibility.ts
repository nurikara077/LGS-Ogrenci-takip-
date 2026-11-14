import type {DailyTask, StudyRecord} from '../types';

export function isTaskIncludedInMetrics(task: Pick<DailyTask, 'isDeleted' | 'isPreJoinExempt'>): boolean {
  return task.isDeleted !== true && task.isPreJoinExempt !== true;
}

export function excludedMetricTaskIds(
  tasks: Iterable<Pick<DailyTask, 'id' | 'isDeleted' | 'isPreJoinExempt'>>,
): Set<string> {
  return new Set(Array.from(tasks)
    .filter((task) => !isTaskIncludedInMetrics(task))
    .map((task) => task.id));
}

export function isStudyRecordIncludedInMetrics(
  record: Pick<StudyRecord, 'isDeleted' | 'dailyTaskId'>,
  excludedTaskIds: ReadonlySet<string>,
): boolean {
  return record.isDeleted !== true
    && (!record.dailyTaskId || !excludedTaskIds.has(record.dailyTaskId));
}
