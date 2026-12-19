import type {DailyTask, TaskStatus} from '../types.js';

export const priorWorkNote = 'Öğretmen geçmiş çalışmayı onayladı.';
const prefix = 'Öğretmen doğrudan onayladı. Önceki durum = ';
const restorable: TaskStatus[] = ['PLANNED', 'IN_PROGRESS', 'INCOMPLETE', 'OVERDUE'];

export function schoolToday() {
  return new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Istanbul'});
}

// Keep student submissions intact on undo. Only a teacher-created completion is reversible here.
export function teacherCompletionChange(task: Pick<DailyTask,
  'isCompleted' | 'status' | 'verificationNote' | 'verificationStatus'>, approve: boolean): Partial<DailyTask> {
  if (approve && !task.isCompleted) {
    const prior = restorable.find(value => value === task.status) ?? 'PLANNED';
    return {
      isCompleted: true, status: 'COMPLETED',
      verificationNote: prefix + prior + (task.verificationStatus === 'REJECTED' ? ' (REJECTED)' : ''),
    };
  }
  if (!approve) {
    const note = task.verificationNote;
    if (note === priorWorkNote) return {isCompleted: false, status: 'PLANNED'};
    for (const status of restorable) {
      if (note === prefix + status) return {isCompleted: false, status};
      if (note === prefix + status + ' (REJECTED)') return {isCompleted: false, status, verificationStatus: 'REJECTED'};
    }
  }
  return {};
}
