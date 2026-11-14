export type TaskAssignmentMode = 'CLASS_ATOMIC' | 'INDIVIDUAL' | 'MAKEUP' | 'INVALID';

export function resolveTaskAssignmentMode(
  selectedClassId: string,
  isMakeup: boolean,
  studentCount: number,
): TaskAssignmentMode {
  if (!selectedClassId) return 'INVALID';
  if (selectedClassId === 'INDEPENDENT') return studentCount === 1 ? 'INDIVIDUAL' : 'INVALID';
  if (isMakeup) return studentCount === 1 ? 'MAKEUP' : 'INVALID';
  return 'CLASS_ATOMIC';
}
