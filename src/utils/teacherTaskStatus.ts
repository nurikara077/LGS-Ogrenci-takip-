import {DailyTask} from '../types';

export type TeacherTaskDisplayStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'NOT_DONE'
  | 'IN_PROGRESS'
  | 'PLANNED';

export function isTeacherTaskPendingVerification(
  task: Pick<DailyTask, 'isCompleted' | 'verificationStatus'>,
): boolean {
  return task.isCompleted && task.verificationStatus === 'PENDING';
}

export function isTeacherTaskOverdue(
  task: Pick<DailyTask, 'dueDate' | 'taskDate' | 'isCompleted' | 'status' | 'verificationStatus'>,
  today: string,
): boolean {
  const dueDate = task.dueDate || task.taskDate;
  return dueDate < today && getTeacherTaskDisplayStatus(task, today) === 'NOT_DONE';
}

export function countTeacherOverdueTasks(
  tasks: readonly Pick<DailyTask, 'dueDate' | 'taskDate' | 'isCompleted' | 'status' | 'verificationStatus'>[],
  today: string,
): number {
  return tasks.filter((task) => isTeacherTaskOverdue(task, today)).length;
}

export function getTeacherTaskDisplayStatus(
  task: Pick<DailyTask, 'dueDate' | 'taskDate' | 'isCompleted' | 'status' | 'verificationStatus'>,
  today: string,
): TeacherTaskDisplayStatus {
  if (task.verificationStatus === 'VERIFIED') return 'APPROVED';
  if (task.verificationStatus === 'REJECTED') return 'NOT_DONE';
  if (isTeacherTaskPendingVerification(task)) return 'PENDING';
  if ((task.dueDate || task.taskDate) < today) return 'NOT_DONE';
  if (task.status === 'IN_PROGRESS') return 'IN_PROGRESS';
  return 'PLANNED';
}
