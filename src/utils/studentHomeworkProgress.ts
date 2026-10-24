import type {DailyTask} from '../types';

export interface StudentHomeworkProgress {
  total: number;
  completed: number;
  incomplete: number;
  completedPercent: number;
  incompletePercent: number;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

export function summarizeStudentHomeworkProgress(
  tasks: DailyTask[],
  studentId: string | undefined,
  today: string,
  isCompleted: (task: DailyTask) => boolean,
): StudentHomeworkProgress {
  const uniqueTasks = new Map<string, DailyTask>();
  if (studentId && isCalendarDate(today)) {
    for (const task of tasks) {
      const assignedOn = task.startDate || task.taskDate;
      if (task.studentId !== studentId || task.isDeleted || !task.id || !isCalendarDate(assignedOn)
        || assignedOn > today || uniqueTasks.has(task.id)) continue;
      uniqueTasks.set(task.id, task);
    }
  }

  const completed = [...uniqueTasks.values()].filter(isCompleted).length;
  const total = uniqueTasks.size;
  const incomplete = total - completed;
  const completedPercent = total ? Math.round((completed / total) * 100) : 0;
  return {
    total,
    completed,
    incomplete,
    completedPercent,
    incompletePercent: total ? 100 - completedPercent : 0,
  };
}
