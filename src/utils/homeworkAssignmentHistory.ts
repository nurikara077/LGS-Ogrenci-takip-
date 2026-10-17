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

export function listPreviouslyAssignedStudentIds(
  tasks: readonly HomeworkAssignmentHistoryEntry[],
  resourceId: string,
  startPage: number,
  endPage: number,
  excludeTaskId?: string,
): string[] {
  return [...new Set(tasks
    .filter((task) => task.resourceId === resourceId)
    .filter((task) => findPreviousHomeworkAssignment(
      tasks,
      task.studentId,
      resourceId,
      startPage,
      endPage,
      excludeTaskId,
    ))
    .map((task) => task.studentId))];
}
