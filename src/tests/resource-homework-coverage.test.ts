import {describe, expect, it} from 'vitest';
import type {DailyTask, Resource, ResourceTopic} from '../types.js';
import {formatPageRanges, getResourceHomeworkCoverage} from '../utils/resourceHomeworkCoverage.js';

const resource: Resource = {
  id: 'book-1',
  subjectId: 'science',
  title: 'Zoom',
  publisher: 'Publisher',
  gradeLevel: 8,
  totalPages: 20,
  startPage: 1,
  endPage: 20,
  createdAt: '2026-10-12',
};

const task = (studentId: string, startPage: number, endPage: number, overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: `${studentId}-${startPage}-${endPage}`,
  studentId,
  teacherId: 'teacher-1',
  subjectId: 'science',
  resourceId: resource.id,
  taskDate: '2026-10-12',
  taskType: 'PAGE_TARGET',
  startPage,
  endPage,
  isCompleted: false,
  createdAt: '2026-10-12T00:00:00Z',
  ...overrides,
});

describe('getResourceHomeworkCoverage', () => {
  it('keeps homework page coverage separate for each student', () => {
    const tasks = [task('student-1', 1, 5), task('student-2', 10, 15)];

    expect(getResourceHomeworkCoverage(resource, tasks, [], 'student-1').assignedPages)
      .toEqual([1, 2, 3, 4, 5]);
    expect(getResourceHomeworkCoverage(resource, tasks, [], 'student-2').assignedPages)
      .toEqual([10, 11, 12, 13, 14, 15]);
    expect(getResourceHomeworkCoverage(resource, tasks, [])).toMatchObject({
      assignedPageCount: 11,
      assignedStudentCount: 2,
    });
  });

  it('shows a class union without counting the same page twice', () => {
    const tasks = [task('student-1', 1, 5), task('student-2', 4, 8), task('student-3', 14, 15)];

    expect(getResourceHomeworkCoverage(resource, tasks, [], ['student-1', 'student-2'])).toMatchObject({
      assignedPages: [1, 2, 3, 4, 5, 6, 7, 8],
      assignedPageCount: 8,
      assignedStudentCount: 2,
    });
  });

  it('deduplicates overlapping tasks, resolves topic assignments, and ignores deleted tasks', () => {
    const topic: ResourceTopic = {
      id: 'topic-1',
      resourceId: resource.id,
      title: 'Topic',
      startPage: 1,
      endPage: 20,
      orderIndex: 0,
    };
    const tasks = [
      task('student-1', 2, 4),
      task('student-1', 4, 6),
      task('student-1', 10, 12, {
        id: 'topic-task',
        resourceId: undefined,
        resourceTopicId: topic.id,
      }),
      task('student-1', 15, 18, {id: 'deleted-task', isDeleted: true}),
    ];

    expect(getResourceHomeworkCoverage(resource, tasks, [topic], 'student-1').assignedPages)
      .toEqual([2, 3, 4, 5, 6, 10, 11, 12]);
  });
});

describe('formatPageRanges', () => {
  it('renders disjoint assigned page ranges without implying gaps were assigned', () => {
    expect(formatPageRanges([1, 2, 3, 7, 9, 10])).toBe('Sayfa 1–3, 7, 9–10');
    expect(formatPageRanges([])).toBe('Henüz sayfa ödevi yok');
  });
});
