import type {DailyTask, Resource, ResourceTopic} from '../types.js';
import {resolveResourcePageRange} from './resourcePageRange.js';

export type ResourceHomeworkCoverage = {
  assignedPages: number[];
  assignedPageCount: number;
  assignedStudentCount: number;
  totalBookPages: number;
  percentage: number;
};

export function getResourceHomeworkCoverage(
  resource: Resource,
  tasks: DailyTask[],
  topics: ResourceTopic[],
  studentId?: string | string[],
): ResourceHomeworkCoverage {
  const range = resolveResourcePageRange(
    resource,
    topics.filter((topic) => topic.resourceId === resource.id),
  );
  if (!range) {
    return {assignedPages: [], assignedPageCount: 0, assignedStudentCount: 0, totalBookPages: 0, percentage: 0};
  }

  const assignedPages = new Set<number>();
  const assignedStudents = new Set<string>();
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]));
  const studentIds = Array.isArray(studentId) ? new Set(studentId) : undefined;

  for (const task of tasks) {
    if (task.isDeleted
      || (typeof studentId === 'string' && task.studentId !== studentId)
      || (studentIds !== undefined && !studentIds.has(task.studentId))) continue;
    const taskTopic = task.resourceTopicId ? topicsById.get(task.resourceTopicId) : undefined;
    if ((task.resourceId || taskTopic?.resourceId) !== resource.id) continue;
    if (!Number.isInteger(task.startPage) || !Number.isInteger(task.endPage)) continue;

    const firstPage = Math.max(range.startPage, Math.min(task.startPage!, task.endPage!));
    const lastPage = Math.min(range.endPage, Math.max(task.startPage!, task.endPage!));
    if (lastPage < firstPage) continue;
    assignedStudents.add(task.studentId);
    for (let page = firstPage; page <= lastPage; page += 1) assignedPages.add(page);
  }

  const pages = Array.from(assignedPages).sort((a, b) => a - b);
  const totalBookPages = range.endPage - range.startPage + 1;
  return {
    assignedPages: pages,
    assignedPageCount: pages.length,
    assignedStudentCount: assignedStudents.size,
    totalBookPages,
    percentage: totalBookPages ? Math.min(100, Math.round(pages.length / totalBookPages * 100)) : 0,
  };
}

export function formatPageRanges(pages: number[]): string {
  if (!pages.length) return 'Henüz sayfa ödevi yok';
  const ranges: string[] = [];
  let start = pages[0];
  let end = pages[0];

  for (const page of pages.slice(1)) {
    if (page === end + 1) {
      end = page;
      continue;
    }
    ranges.push(start === end ? `${start}` : `${start}–${end}`);
    start = page;
    end = page;
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return `Sayfa ${ranges.join(', ')}`;
}
