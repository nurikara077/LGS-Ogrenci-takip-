import type {DailyTask, ResourceTopic, StudyRecord} from '../types';
import {assignedStudentResourcePages, studentPageStatus} from './studentPageStatus';

/** Counts homework and completion from the same per-page states as the student matrix. */
export function studentMatrixSummary(
  tasks: DailyTask[], records: StudyRecord[], studentId: string, resourceId: string,
  rangeStart: number, rangeEnd: number, today: string, topics: ResourceTopic[] = [],
) {
  const first = Math.ceil(rangeStart);
  const last = Math.floor(rangeEnd);
  const totalPages = Math.max(0, last - first + 1);
  let assignedCount = 0;
  let verifiedCount = 0;
  let pendingCount = 0;
  const assignedPages = assignedStudentResourcePages(tasks, studentId, resourceId, first, last, topics);
  for (const page of assignedPages) {
    const status = studentPageStatus(tasks, records, studentId, resourceId, page, today, topics);
    assignedCount++;
    if (status.color === 'GREEN' || status.color === 'BLUE') verifiedCount++;
    else if (status.color === 'YELLOW') pendingCount++;
  }
  const completedCount = verifiedCount + pendingCount;
  const assignedPercentage = totalPages ? Math.round(assignedCount / totalPages * 100) : 0;
  const verifiedPercentage = assignedCount ? Math.round(verifiedCount / assignedCount * 100) : 0;
  const pendingPercentage = assignedCount ? Math.min(100 - verifiedPercentage, Math.round(pendingCount / assignedCount * 100)) : 0;
  return {
    assignedCount, completedCount, verifiedCount, pendingCount, totalBookPages: totalPages,
    assignedPercentage,
    completedPercentage: assignedCount ? Math.round(completedCount / assignedCount * 100) : 0,
    verifiedPercentage, pendingPercentage,
  };
}
