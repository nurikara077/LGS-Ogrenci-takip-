import type {DailyTask, Resource, ResourceTopic} from '../types.js';
import {resolveResourcePageRange} from './resourcePageRange.js';
import {assignedStudentResourcePages} from './studentPageStatus.js';

export type ResourceHomeworkCoverage = {
  assignedPages: number[];
  assignedPageCount: number;
  assignedStudentCount: number;
  totalBookPages: number;
  percentage: number;
};

export type ResourceHomeworkChartStudent = {
  id: string;
  name: string;
  classId?: string;
  className?: string;
  assignedStartPage?: number;
  assignedEndPage?: number;
};

export type ResourceHomeworkChartStudentRow = ResourceHomeworkChartStudent & {
  assignedPageCount: number;
  percentage: number;
  totalBookPages: number;
};

export type ResourceHomeworkClassChartRow = {
  id: string;
  name: string;
  assignedPageCount: number;
  distinctPageCount: number;
  assignedStudentCount: number;
  studentCount: number;
  percentage: number;
  totalBookPages: number;
};

export type ResourceHomeworkTargetSummary = {
  id: string;
  type: 'CLASS' | 'STUDENT';
  name: string;
  assignedPageCount: number;
  totalBookPages: number;
  percentage: number;
};

export type ResourceHomeworkMatrixCell = {
  startPage: number;
  endPage: number;
  assignedPageCount: number;
};

export function buildResourceHomeworkMatrix(
  rangeStart: number,
  rangeEnd: number,
  assignedPages: number[],
  maxCells = 352,
): ResourceHomeworkMatrixCell[] {
  if (!Number.isInteger(rangeStart) || !Number.isInteger(rangeEnd) || rangeStart < 1 || rangeEnd < rangeStart) {
    return [];
  }

  const safeMaxCells = Math.max(1, Math.floor(maxCells));
  const totalPages = rangeEnd - rangeStart + 1;
  const pagesPerCell = Math.max(1, Math.ceil(totalPages / safeMaxCells));
  const assignedPageSet = new Set(assignedPages.filter((page) =>
    Number.isInteger(page) && page >= rangeStart && page <= rangeEnd
  ));
  const cells: ResourceHomeworkMatrixCell[] = [];

  for (let startPage = rangeStart; startPage <= rangeEnd; startPage += pagesPerCell) {
    const endPage = Math.min(rangeEnd, startPage + pagesPerCell - 1);
    let assignedPageCount = 0;
    for (let page = startPage; page <= endPage; page += 1) {
      if (assignedPageSet.has(page)) assignedPageCount += 1;
    }
    cells.push({startPage, endPage, assignedPageCount});
  }

  return cells;
}

export function getResourceHomeworkChartData(
  resource: Resource,
  tasks: DailyTask[],
  topics: ResourceTopic[],
  students: ResourceHomeworkChartStudent[],
  assignedClasses: {id: string; name: string}[],
  individualStudentIds: string[],
): {classData: ResourceHomeworkClassChartRow[]; studentData: ResourceHomeworkChartStudentRow[]} {
  const resourceRange = resolveResourcePageRange(
    resource,
    topics.filter((topic) => topic.resourceId === resource.id),
  );
  const totalBookPages = resourceRange ? resourceRange.endPage - resourceRange.startPage + 1 : 0;
  const studentById = new Map(students.map((student) => [student.id, student]));
  const pageRanges = new Map(students
    .filter((student) => Number.isInteger(student.assignedStartPage)
      && student.assignedStartPage! >= 1
      && Number.isInteger(student.assignedEndPage)
      && student.assignedEndPage! >= student.assignedStartPage!)
    .map((student) => [student.id, {
      startPage: student.assignedStartPage!,
      endPage: student.assignedEndPage!,
    }]));
  const classStudentIds = new Set(students
    .filter((student) => assignedClasses.some((assignedClass) => assignedClass.id === student.classId))
    .map((student) => student.id));
  const resourceTopicIds = new Set(topics
    .filter((topic) => topic.resourceId === resource.id)
    .map((topic) => topic.id));
  const homeworkStudentIds = new Set(tasks
    .filter((task) => !task.isDeleted
      && (task.resourceId === resource.id
        || (!task.resourceId && resourceTopicIds.has(task.resourceTopicId || '')))
      && task.startPage != null
      && task.endPage != null)
    .map((task) => task.studentId));
  const targetStudentIds = new Set([...classStudentIds, ...individualStudentIds, ...homeworkStudentIds]);
  const studentData = [...targetStudentIds]
    .map((id) => studentById.get(id))
    .filter((student): student is ResourceHomeworkChartStudent => Boolean(student))
    .map((student): ResourceHomeworkChartStudentRow => {
      const assignedPageCount = getResourceHomeworkCoverage(resource, tasks, topics, student.id, pageRanges).assignedPageCount;
      return {
        ...student,
        assignedPageCount,
        percentage: totalBookPages ? Math.round(assignedPageCount / totalBookPages * 100) : 0,
        totalBookPages,
      };
    });

  const classById = new Map(assignedClasses.map((assignedClass) => [assignedClass.id, assignedClass.name]));
  const classIds = new Set([
    ...assignedClasses.map((assignedClass) => assignedClass.id),
    ...studentData
      .filter((student) => student.assignedPageCount > 0 && student.classId)
      .map((student) => student.classId!),
  ]);
  const classData = [...classIds].map((classId) => {
    const classRoster = students.filter((student) => student.classId === classId);
    const classStudents = studentData.filter((student) => student.classId === classId);
    const classStudentPages = classRoster.map((student) => getResourceHomeworkCoverage(
      resource, tasks, topics, student.id, pageRanges,
    ).assignedPages);
    const assignedPages = classStudentPages.length > 0
      ? Array.from(new Set(classStudentPages.flat())).sort((a, b) => a - b)
      : [];
    const assignedPageCount = classStudents.reduce((total, student) => total + student.assignedPageCount, 0);
    return {
      id: classId,
      name: classById.get(classId) || classStudents.find((student) => student.className)?.className || classId,
      assignedPageCount,
      distinctPageCount: assignedPages.length,
      assignedStudentCount: classStudentPages.filter((pages) => pages.length > 0).length,
      studentCount: classRoster.length,
      percentage: totalBookPages && classStudents.length ? Math.min(100, Math.round((assignedPageCount / classStudents.length) / totalBookPages * 100)) : 0,
      totalBookPages,
    };
  });

  return {classData, studentData};
}

export function getResourceHomeworkTargetSummaries(
  resource: Resource,
  tasks: DailyTask[],
  topics: ResourceTopic[],
  students: ResourceHomeworkChartStudent[],
  assignedClasses: {id: string; name: string}[],
  individualStudentIds: string[],
): ResourceHomeworkTargetSummary[] {
  const {classData, studentData} = getResourceHomeworkChartData(
    resource,
    tasks,
    topics,
    students,
    assignedClasses,
    individualStudentIds,
  );
  const individualStudentIdSet = new Set(individualStudentIds);
  const classSummaries = classData
    .filter((item) => item.distinctPageCount > 0)
    .map((item): ResourceHomeworkTargetSummary => ({
      id: item.id,
      type: 'CLASS',
      name: item.name,
      assignedPageCount: item.distinctPageCount,
      totalBookPages: item.totalBookPages,
      percentage: item.totalBookPages
        ? Math.min(100, Math.round(item.distinctPageCount / item.totalBookPages * 100))
        : 0,
    }));
  const studentSummaries = studentData
    .filter((item) => individualStudentIdSet.has(item.id) && item.assignedPageCount > 0)
    .map((item): ResourceHomeworkTargetSummary => ({
      id: item.id,
      type: 'STUDENT',
      name: item.name,
      assignedPageCount: item.assignedPageCount,
      totalBookPages: item.totalBookPages,
      percentage: item.percentage,
    }));

  return [...classSummaries, ...studentSummaries];
}

export function getResourceHomeworkCoverage(
  resource: Resource,
  tasks: DailyTask[],
  topics: ResourceTopic[],
  studentId?: string | string[],
  studentPageRanges?: Map<string, {startPage: number; endPage: number}>,
): ResourceHomeworkCoverage {
  const resourceRange = resolveResourcePageRange(
    resource,
    topics.filter((topic) => topic.resourceId === resource.id),
  );

  const topicsById = new Map(topics.map((topic) => [topic.id, topic]));
  const studentIds = Array.isArray(studentId) ? new Set(studentId) : undefined;
  const candidateStudentIds = typeof studentId === 'string'
    ? [studentId]
    : studentIds
      ? [...studentIds]
      : [...new Set(tasks.map((task) => task.studentId))];
  const assignedPages = new Set<number>();
  let assignedStudentCount = 0;
  const resourceTopics = [...topicsById.values()];

  for (const candidateId of candidateStudentIds) {
    let studentHasHomework = false;
    const studentRange = studentPageRanges?.get(candidateId) || resourceRange;
    if (!studentRange) continue;
    const studentPages = assignedStudentResourcePages(
      tasks, candidateId, resource.id, studentRange.startPage, studentRange.endPage, resourceTopics,
    );
    studentPages.forEach((page) => assignedPages.add(page));
    studentHasHomework = studentPages.length > 0;
    if (studentHasHomework) assignedStudentCount += 1;
  }

  const pages = Array.from(assignedPages).sort((a, b) => a - b);
  const totalRange = typeof studentId === 'string'
    ? studentPageRanges?.get(studentId) || resourceRange
    : resourceRange;
  const totalBookPages = totalRange ? totalRange.endPage - totalRange.startPage + 1 : 0;
  return {
    assignedPages: pages,
    assignedPageCount: pages.length,
    assignedStudentCount,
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
