import {describe, expect, it} from 'vitest';
import type {DailyTask, Resource, ResourceTopic} from '../types.js';
import {
  buildResourceHomeworkMatrix,
  formatPageRanges,
  getResourceHomeworkChartData,
  getResourceHomeworkCoverage,
  getResourceHomeworkTargetSummaries,
} from '../utils/resourceHomeworkCoverage.js';
import {studentMatrixSummary} from '../utils/studentMatrixSummary.js';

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
  it('builds one compact matrix cell per page for normal-sized books', () => {
    expect(buildResourceHomeworkMatrix(9, 12, [9, 11])).toEqual([
      {startPage: 9, endPage: 9, assignedPageCount: 1},
      {startPage: 10, endPage: 10, assignedPageCount: 0},
      {startPage: 11, endPage: 11, assignedPageCount: 1},
      {startPage: 12, endPage: 12, assignedPageCount: 0},
    ]);
  });

  it('groups very long books without losing assigned-page counts', () => {
    const cells = buildResourceHomeworkMatrix(1, 1000, [1, 2, 500, 999, 1000], 100);

    expect(cells).toHaveLength(100);
    expect(cells.reduce((total, cell) => total + cell.assignedPageCount, 0)).toBe(5);
    expect(cells[0]).toEqual({startPage: 1, endPage: 10, assignedPageCount: 2});
    expect(cells.at(-1)).toEqual({startPage: 991, endPage: 1000, assignedPageCount: 2});
  });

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

  it('summarizes card homework by class union and individual private student', () => {
    const summaries = getResourceHomeworkTargetSummaries(
      resource,
      [
        task('student-1', 1, 5),
        task('student-2', 4, 8),
        task('private-student', 10, 12),
      ],
      [],
      [
        {id: 'student-1', name: 'Ada', classId: 'class-a', className: '8-A'},
        {id: 'student-2', name: 'Can', classId: 'class-a', className: '8-A'},
        {id: 'private-student', name: 'Yusuf'},
      ],
      [{id: 'class-a', name: '8-A'}],
      ['private-student'],
    );

    expect(summaries).toEqual([
      {
        id: 'class-a',
        type: 'CLASS',
        name: '8-A',
        assignedPageCount: 8,
        totalBookPages: 20,
        percentage: 40,
      },
      {
        id: 'private-student',
        type: 'STUDENT',
        name: 'Yusuf',
        assignedPageCount: 3,
        totalBookPages: 20,
        percentage: 15,
      },
    ]);
  });

  it('omits empty targets and does not list class students as individual targets', () => {
    expect(getResourceHomeworkTargetSummaries(
      resource,
      [task('student-1', 1, 5)],
      [],
      [
        {id: 'student-1', name: 'Ada', classId: 'class-a'},
        {id: 'private-student', name: 'Yusuf'},
      ],
      [{id: 'class-a', name: '8-A'}],
      ['private-student'],
    )).toEqual([
      expect.objectContaining({id: 'class-a', type: 'CLASS', assignedPageCount: 5}),
    ]);
  });

  it('uses the student-specific assigned range just like the student resource matrix', () => {
    const pageRanges = new Map([['student-1', {startPage: 4, endPage: 6}]]);
    const noResourcePageRange = {...resource, startPage: 1, endPage: 0};

    expect(getResourceHomeworkCoverage(
      noResourcePageRange,
      [task('student-1', 1, 10)],
      [],
      'student-1',
      pageRanges,
    )).toMatchObject({
      assignedPages: [4, 5, 6],
      assignedPageCount: 3,
      totalBookPages: 3,
      percentage: 100,
    });
  });

  it('applies each student resource range to chart bars', () => {
    const chartData = getResourceHomeworkChartData(
      resource,
      [task('student-1', 1, 10)],
      [],
      [{id: 'student-1', name: 'Ada', classId: 'class-a', assignedStartPage: 4, assignedEndPage: 6}],
      [{id: 'class-a', name: '8-A'}],
      [],
    );

    expect(chartData.studentData[0].assignedPageCount).toBe(3);
    expect(chartData.classData[0]).toMatchObject({
      assignedPageCount: 3,
      studentCount: 1,
      percentage: 15,
      totalBookPages: 20,
    });
  });

  it('builds class workload and student bars from assigned pages only', () => {
    const tasks = [
      task('student-1', 1, 5, {isCompleted: true, verificationStatus: 'VERIFIED'}),
      task('student-2', 4, 6),
      task('student-3', 10, 12),
      task('student-5', 15, 16),
    ];
    const chartData = getResourceHomeworkChartData(
      resource,
      tasks,
      [],
      [
        {id: 'student-1', name: 'Ada', classId: 'class-a', className: '8-A'},
        {id: 'student-2', name: 'Can', classId: 'class-a', className: '8-A'},
        {id: 'student-3', name: 'Ece', classId: 'class-b', className: '8-B'},
        {id: 'student-4', name: 'Mert', classId: 'class-b', className: '8-B'},
        {id: 'student-5', name: 'Zeynep', classId: 'class-c', className: '8-C'},
      ],
      [{id: 'class-a', name: '8-A'}, {id: 'class-b', name: '8-B'}],
      ['student-5'],
    );

    expect(chartData.studentData.map(({name, assignedPageCount}) => [name, assignedPageCount]))
      .toEqual([['Ada', 5], ['Can', 3], ['Ece', 3], ['Mert', 0], ['Zeynep', 2]]);
    expect(chartData.classData).toEqual([
      {id: 'class-a', name: '8-A', assignedPageCount: 8, distinctPageCount: 6, assignedStudentCount: 2, studentCount: 2, percentage: 20, totalBookPages: 20},
      {id: 'class-b', name: '8-B', assignedPageCount: 3, distinctPageCount: 3, assignedStudentCount: 1, studentCount: 2, percentage: 8, totalBookPages: 20},
      {id: 'class-c', name: '8-C', assignedPageCount: 2, distinctPageCount: 2, assignedStudentCount: 1, studentCount: 1, percentage: 10, totalBookPages: 20},
    ]);
  });

  it('uses the same page count as the student matrix after clipping to the assigned resource range', () => {
    const tasks = [
      task('student-1', 1, 6),
      task('student-1', 5, 8),
      task('student-1', 10, 12),
    ];
    const pageRanges = new Map([['student-1', {startPage: 4, endPage: 10}]]);
    const teacherCoverage = getResourceHomeworkCoverage(resource, tasks, [], 'student-1', pageRanges);
    const studentSummary = studentMatrixSummary(tasks, [], 'student-1', resource.id, 4, 10, '2026-10-12');

    expect(teacherCoverage.assignedPages).toEqual([4, 5, 6, 7, 8, 10]);
    expect(teacherCoverage.assignedPageCount).toBe(studentSummary.assignedCount);
    expect(studentSummary.assignedCount).toBe(6);
  });

  it('includes a privately targeted student as an individual chart target', () => {
    const chartData = getResourceHomeworkChartData(
      resource,
      [task('special-student', 3, 7)],
      [],
      [{id: 'special-student', name: 'Yusuf · Özel öğrenci'}],
      [],
      ['special-student'],
    );

    expect(chartData.studentData).toEqual([
      {
        id: 'special-student',
        name: 'Yusuf · Özel öğrenci',
        assignedPageCount: 5,
        percentage: 25,
        totalBookPages: 20,
      },
    ]);
    expect(chartData.classData).toEqual([]);
  });

  it('measures class percentage as the mean student workload and private percentage against the source', () => {
    const chartData = getResourceHomeworkChartData(
      resource,
      [task('class-student-1', 1, 10), task('private-student', 1, 10)],
      [],
      [
        {id: 'class-student-1', name: 'Ada', classId: 'class-a'},
        {id: 'class-student-2', name: 'Can', classId: 'class-a'},
        {id: 'class-student-3', name: 'Ece', classId: 'class-a'},
        {id: 'class-student-4', name: 'Mert', classId: 'class-a'},
        {id: 'private-student', name: 'Yusuf · Özel öğrenci'},
      ],
      [{id: 'class-a', name: '8-A'}],
      ['private-student'],
    );

    expect(chartData.classData[0]).toMatchObject({
      assignedPageCount: 10,
      studentCount: 4,
      percentage: 13,
      totalBookPages: 20,
    });
    expect(chartData.studentData.find((student) => student.id === 'private-student'))
      .toMatchObject({assignedPageCount: 10, percentage: 50, totalBookPages: 20});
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
