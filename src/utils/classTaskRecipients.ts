import type {TaskPageAssignmentLock} from '../types';

export interface TaskPageRange {
  startPage: number;
  endPage: number;
}

export function getClassTaskRecipientAvailability(input: {
  studentIds: string[];
  selectedStudentIds: string[];
  locks: TaskPageAssignmentLock[];
  resourceId: string;
  ranges: TaskPageRange[];
  excludeTaskId?: string;
}): {
  lockedStudentIds: Set<string>;
  availableStudentIds: string[];
  recipientStudentIds: string[];
  hasPreviousAssignments: boolean;
  hasAvailableStudents: boolean;
  isPartial: boolean;
} {
  const studentIds = [...new Set(input.studentIds)];
  const lockedStudentIds = new Set(
    input.locks
      .filter((lock) =>
        lock.taskId !== input.excludeTaskId
        && lock.resourceId === input.resourceId
        && input.ranges.some((range) =>
          range.startPage <= lock.endPage && range.endPage >= lock.startPage
        )
      )
      .map((lock) => lock.studentId)
      .filter((studentId) => studentIds.includes(studentId)),
  );
  const availableStudentIds = studentIds.filter((studentId) => !lockedStudentIds.has(studentId));
  const selectedStudentIds = new Set(input.selectedStudentIds);
  const recipientStudentIds = availableStudentIds.filter((studentId) => selectedStudentIds.has(studentId));

  return {
    lockedStudentIds,
    availableStudentIds,
    recipientStudentIds,
    hasPreviousAssignments: lockedStudentIds.size > 0,
    hasAvailableStudents: availableStudentIds.length > 0,
    isPartial: lockedStudentIds.size > 0 && availableStudentIds.length > 0,
  };
}
