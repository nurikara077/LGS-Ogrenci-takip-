import type { DailyTask } from '../types';

type HomeworkAssignmentHistoryEntry = Pick<
  DailyTask,
  'id' | 'studentId' | 'resourceId' | 'startPage' | 'endPage' | 'isDeleted'
>;

export function findPreviousHomeworkAssignment(
  tasks: readonly HomeworkAssignmentHistoryEntry[],
  studentId: string,
  resourceId: string,
  startPage: number,
  endPage: number,
  excludeTaskId?: string,
): HomeworkAssignmentHistoryEntry | undefined {
  const requestedStart = Math.min(startPage, endPage);
  const requestedEnd = Math.max(startPage, endPage);

  return tasks.find((task) => {
    if (
      task.isDeleted === true
      || task.id === excludeTaskId
      || task.studentId !== studentId
      || task.resourceId !== resourceId
      || task.startPage === undefined
      || task.endPage === undefined
    ) {
      return false;
    }

    return Math.min(task.startPage, task.endPage) === requestedStart
      && Math.max(task.startPage, task.endPage) === requestedEnd;
  });
}

export function findOverlappingHomeworkAssignment(
  tasks: readonly HomeworkAssignmentHistoryEntry[],
  studentId: string,
  resourceId: string,
  startPage: number,
  endPage: number,
  excludeTaskId?: string,
): HomeworkAssignmentHistoryEntry | undefined {
  const requestedStart = Math.min(startPage, endPage);
  const requestedEnd = Math.max(startPage, endPage);

  return tasks.find((task) => {
    if (
      task.isDeleted === true
      || task.id === excludeTaskId
      || task.studentId !== studentId
      || task.resourceId !== resourceId
      || task.startPage === undefined
      || task.endPage === undefined
    ) {
      return false;
    }

    const existingStart = Math.min(task.startPage, task.endPage);
    const existingEnd = Math.max(task.startPage, task.endPage);
    return requestedStart <= existingEnd && requestedEnd >= existingStart;
  });
}
