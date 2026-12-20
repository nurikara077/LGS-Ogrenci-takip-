import type {DailyTask, StudyRecord} from '../types';
import {shiftDate} from './dateUtils';

export interface HomeworkAllocation {
  date: string;
  startPage: number;
  endPage: number;
  pageCount: number;
}

export interface HomeworkScheduleEntry {
  task: DailyTask;
  allocation?: HomeworkAllocation;
  date: string;
}

export function hasHomeworkPages(task: Pick<DailyTask, 'startPage' | 'endPage'>): boolean {
  return Number.isSafeInteger(task.startPage) && Number.isSafeInteger(task.endPage)
    && task.startPage! > 0 && task.endPage! > 0;
}

function calendarDay(date: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const value = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === date ? value / 86400000 : undefined;
}

/** Assignment day is included; an explicit later control date is excluded. */
export function distributeHomework(task: DailyTask): HomeworkAllocation[] {
  if (task.isDeleted || task.isPreJoinExempt || !hasHomeworkPages(task)) return [];
  const start = task.startDate || task.taskDate;
  const firstDay = calendarDay(start);
  const controlDay = task.dueDate ? calendarDay(task.dueDate) : undefined;
  if (firstDay === undefined || (task.dueDate && controlDay === undefined)) return [];
  const days = task.dueDate ? controlDay! - firstDay : 1;
  if (days < 0) return [];
  const scheduleDays = days === 0 ? 1 : days;
  const firstPage = Math.min(task.startPage!, task.endPage!);
  const lastPage = Math.max(task.startPage!, task.endPage!);
  const totalPages = lastPage - firstPage + 1;
  const dailyPages = Math.max(3, Math.ceil(totalPages / scheduleDays));
  const allocations: HomeworkAllocation[] = [];
  for (let page = firstPage, day = 0; page <= lastPage; page += dailyPages, day++) {
    const endPage = Math.min(page + dailyPages - 1, lastPage);
    allocations.push({date: shiftDate(start, day), startPage: page, endPage, pageCount: endPage - page + 1});
  }
  return allocations;
}

export function homeworkScheduleEntries(
  tasks: DailyTask[],
  startDate: string,
  endDate: string,
): HomeworkScheduleEntry[] {
  return tasks.filter((task) => !task.isDeleted && !task.isPreJoinExempt).flatMap((task) => {
    const schedule = distributeHomework(task);
    const entries: HomeworkScheduleEntry[] = hasHomeworkPages(task)
      ? schedule.map((allocation) => ({task, allocation, date: allocation.date}))
      : [{task, date: task.taskDate}];
    return entries.filter((entry) => entry.date >= startDate && entry.date <= endDate);
  });
}

export function studentHomeworkScheduleEntries(
  tasks: DailyTask[],
  studentId: string | undefined,
  startDate: string,
  endDate: string,
): HomeworkScheduleEntry[] {
  if (!studentId) return [];
  return homeworkScheduleEntries(
    tasks.filter((task) => task.studentId === studentId),
    startDate,
    endDate,
  );
}

/** Count covered pages once, even when records overlap or are deleted. */
export function completedHomeworkPages(task: DailyTask, records: StudyRecord[]): number {
  if (!hasHomeworkPages(task)) return 0;
  const first = Math.min(task.startPage!, task.endPage!);
  const last = Math.max(task.startPage!, task.endPage!);
  const ranges = records.filter(record => record.dailyTaskId === task.id && !record.isDeleted
    && Number.isSafeInteger(record.completedStartPage) && Number.isSafeInteger(record.completedEndPage))
    .map(record => [Math.max(first, record.completedStartPage!), Math.min(last, record.completedEndPage!)])
    .filter(([start, end]) => start <= end).sort((a, b) => a[0] - b[0]);
  let count = 0;
  let coveredThrough = first - 1;
  for (const [start, end] of ranges) {
    if (end > coveredThrough) count += end - Math.max(start, coveredThrough + 1) + 1;
    coveredThrough = Math.max(coveredThrough, end);
  }
  return count;
}

export function isHomeworkCompleted(task: DailyTask, records: StudyRecord[], explicitlyCompleted = false): boolean {
  if (explicitlyCompleted) return true;
  if (hasHomeworkPages(task)) {
    return completedHomeworkPages(task, records) === Math.abs(task.endPage! - task.startPage!) + 1;
  }
  const questions = records.filter(record => record.dailyTaskId === task.id && !record.isDeleted)
    .reduce((sum, record) => sum + record.actualQuestionCount, 0);
  return !task.targetQuestionCount || questions >= task.targetQuestionCount;
}

/** Persisted dates and page ranges let future reports measure daily plan adherence.
 * A whole-homework submission does not stand in for separate daily portions. */
export function homeworkDailyAdherence(task: DailyTask, records: StudyRecord[]) {
  const allocations = distributeHomework(task);
  const days = allocations.map(day => {
    const dailyRecords = records.filter(record => record.dailyTaskId === task.id && !record.isDeleted
      && record.completedStartPage != null && record.completedEndPage != null
      && record.completedStartPage >= day.startPage && record.completedEndPage <= day.endPage);
    const portion = {...task, startPage: day.startPage, endPage: day.endPage};
    const completed = completedHomeworkPages(portion, dailyRecords) === day.pageCount;
    const onTime = completedHomeworkPages(portion, dailyRecords.filter(record => record.recordDate === day.date)) === day.pageCount;
    return {...day, completed, onTime};
  });
  return {days, plannedDays: days.length, completedDays: days.filter(day => day.completed).length,
    onTimeDays: days.filter(day => day.onTime).length};
}

// Keep control reminders separate from actionable targets and completion counts.
export function homeworkControls(tasks: DailyTask[], studentId: string | undefined, date: string) {
  return tasks.filter(task => studentId && task.studentId === studentId && task.dueDate === date
    && date > (task.startDate || task.taskDate) && distributeHomework(task).length > 0);
}

export function isScheduleEntryComplete(
  {task, allocation}: HomeworkScheduleEntry,
  realization: {verificationStatus: string; solvedPages?: number[]},
) {
  if (task.isCompleted || realization.verificationStatus === 'VERIFIED') return true;
  if (!allocation) return false;
  const solved = new Set(realization.solvedPages);
  for (let page = allocation.startPage; page <= allocation.endPage; page++) {
    if (!solved.has(page)) return false;
  }
  return true;
}
