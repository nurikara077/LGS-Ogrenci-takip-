import type {DailyTask, StudyRecord} from '../types';

export interface StudentHomeworkPageSummary {
  completed: number;
  overdue: number;
  ongoing: number;
  total: number;
  hasPageData: boolean;
}

type PageState = {
  completed: boolean;
  overdue: boolean;
};

function validPageRange(start?: number, end?: number) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start! < 1 || end! < 1) return null;
  return {start: Math.min(start!, end!), end: Math.max(start!, end!)};
}

function taskIsCompleted(task: DailyTask): boolean {
  return task.isCompleted
    || task.verificationStatus === 'VERIFIED'
    || task.status === 'COMPLETED'
    || task.status === 'LATE_COMPLETED';
}

/**
 * Counts each physical resource page once across homework assigned to one student.
 * Completion wins over overdue, and overdue wins over ongoing for overlapping tasks.
 */
export function summarizeStudentHomeworkPages(
  tasks: DailyTask[],
  records: StudyRecord[],
  studentId: string,
  today: string,
): StudentHomeworkPageSummary {
  const pageStates = new Map<string, PageState>();
  const deletedTaskIds = new Set(tasks.filter((task) => task.isDeleted).map((task) => task.id));

  for (const task of tasks) {
    const assignedOn = task.startDate || task.taskDate;
    const range = validPageRange(task.startPage, task.endPage);
    if (task.isDeleted || task.studentId !== studentId || !task.resourceId || !range
      || !assignedOn || assignedOn > today) continue;

    const completed = taskIsCompleted(task);
    const overdue = !completed && Boolean(task.dueDate || task.taskDate)
      && (task.dueDate || task.taskDate) < today;
    for (let page = range.start; page <= range.end; page += 1) {
      const key = `${task.resourceId}:${page}`;
      const current = pageStates.get(key) ?? {completed: false, overdue: false};
      pageStates.set(key, {
        completed: current.completed || completed,
        overdue: current.overdue || overdue,
      });
    }
  }

  for (const record of records) {
    const range = validPageRange(record.completedStartPage, record.completedEndPage);
    if (record.isDeleted || record.studentId !== studentId || !record.resourceId || !range
      || record.recordDate > today
      || (record.dailyTaskId && deletedTaskIds.has(record.dailyTaskId))) continue;
    for (let page = range.start; page <= range.end; page += 1) {
      const state = pageStates.get(`${record.resourceId}:${page}`);
      if (state) state.completed = true;
    }
  }

  let completed = 0;
  let overdue = 0;
  let ongoing = 0;
  for (const state of pageStates.values()) {
    if (state.completed) completed += 1;
    else if (state.overdue) overdue += 1;
    else ongoing += 1;
  }
  const total = pageStates.size;
  return {completed, overdue, ongoing, total, hasPageData: total > 0};
}
