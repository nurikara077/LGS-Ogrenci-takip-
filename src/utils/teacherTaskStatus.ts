import {DailyTask} from '../types';

export type TeacherTaskDisplayStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'NOT_DONE'
  | 'IN_PROGRESS'
  | 'PLANNED';

export function getTeacherTaskDisplayStatus(
  task: Pick<DailyTask, 'dueDate' | 'taskDate' | 'isCompleted' | 'status' | 'verificationStatus'>,
  today: string,
): TeacherTaskDisplayStatus {
  if (task.verificationStatus === 'VERIFIED') return 'APPROVED';
  if (task.isCompleted) return 'PENDING';
  if ((task.dueDate || task.taskDate) < today) return 'NOT_DONE';
  if (task.status === 'IN_PROGRESS') return 'IN_PROGRESS';
  return 'PLANNED';
}
