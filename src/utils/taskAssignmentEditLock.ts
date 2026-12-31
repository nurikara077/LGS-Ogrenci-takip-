type TaskCompletionState = {
  isCompleted?: unknown;
  is_completed?: unknown;
  status?: unknown;
  verificationStatus?: unknown;
  verification_status?: unknown;
  completionDate?: unknown;
  student_completed_at?: unknown;
  taskType?: unknown;
  task_type?: unknown;
  tests?: ReadonlyArray<{progress?: unknown}>;
};

export const TASK_EDIT_LOCK_REASON =
  'Öğrenci ödevi Yaptım olarak işaretlediği için düzenleme kilitli.';

export const CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON =
  'Başlanmış, teslim edilmiş veya öğretmen kararı bulunan sınıf ataması topluca değiştirilemez.';

export function isTaskEditLocked(task: TaskCompletionState): boolean {
  return ((task.taskType === 'TEST_TARGET' || task.task_type === 'TEST_TARGET')
      && ((task.status != null && task.status !== 'PLANNED') || Boolean(task.tests?.some((test) => test.progress))))
    || task.isCompleted === true
    || task.is_completed === true
    || task.status === 'COMPLETED'
    || task.status === 'LATE_COMPLETED'
    || task.verificationStatus === 'VERIFIED'
    || task.verification_status === 'VERIFIED'
    || (typeof task.completionDate === 'string' && task.completionDate.trim() !== '')
    || (typeof task.student_completed_at === 'string' && task.student_completed_at.trim() !== '');
}

export function getTaskEditLockReason(task: TaskCompletionState): string | undefined {
  return isTaskEditLocked(task) ? TASK_EDIT_LOCK_REASON : undefined;
}

export function getClassTaskAssignmentEditLockReason(
  tasks: readonly TaskCompletionState[],
): string | undefined {
  return tasks.some(task => isTaskEditLocked(task)
    || (task.status != null && task.status !== 'PLANNED')
    || task.verificationStatus === 'REJECTED' || task.verification_status === 'REJECTED'
    || task.tests?.some(test => test.progress))
    ? CLASS_TASK_ASSIGNMENT_EDIT_LOCK_REASON : undefined;
}

export function hasClassStudyRecords(
  tasks: readonly {id: string}[],
  records: readonly {dailyTaskId?: string; isDeleted?: boolean}[],
): boolean {
  const ids = new Set(tasks.map(task => task.id));
  return records.some(record => !record.isDeleted && !!record.dailyTaskId && ids.has(record.dailyTaskId));
}
