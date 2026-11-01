export async function persistCompletedTaskBeforeStudyRecord<TTask, TRecord>(
  persistTask: () => Promise<TTask>,
  applyPersistedTask: (task: TTask) => void,
  persistStudyRecord: () => Promise<TRecord>,
): Promise<TRecord> {
  const task = await persistTask();
  applyPersistedTask(task);
  return persistStudyRecord();
}
