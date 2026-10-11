import type {DailyTask, StudyRecord} from '../types';
import {studentPageStatus} from './studentPageStatus';

/** Summarizes the same per-page status used to color the student book matrix. */
export function studentMatrixSummary(
  tasks: DailyTask[],
  records: StudyRecord[],
  studentId: string,
  resourceId: string,
  rangeStart: number,
  rangeEnd: number,
  today: string,
): {assignedPages: number; completedPages: number; totalPages: number; assignedPercentage: number; completedPercentage: number} {
  const first = Math.ceil(rangeStart);
  const last = Math.floor(rangeEnd);
  const totalPages = Math.max(0, last - first + 1);
  let assignedPages = 0;
  let completedPages = 0;

  for (let page = first; page <= last; page++) {
    const status = studentPageStatus(tasks, records, studentId, resourceId, page, today);
    if (status.homeworkAssigned) assignedPages++;
    if (status.color === 'GREEN' || status.color === 'BLUE' || status.color === 'YELLOW') completedPages++;
  }

  return {
    assignedPages,
    completedPages,
    totalPages,
    assignedPercentage: totalPages ? Math.round(assignedPages / totalPages * 100) : 0,
    completedPercentage: totalPages ? Math.round(completedPages / totalPages * 100) : 0,
  };
}
