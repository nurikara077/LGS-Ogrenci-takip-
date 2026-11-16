import type {ClassDailyTaskAssignmentInput} from '../repositories/interfaces/IRepository';

export async function createClassTaskIdempotencyKey(
  userId: string,
  classId: string,
  assignments: ClassDailyTaskAssignmentInput['assignments'],
  studentIds: string[],
): Promise<string> {
  const canonicalRequest = JSON.stringify({
    userId,
    classId,
    studentIds: [...new Set(studentIds)].sort(),
    assignments: assignments.map((assignment) => ({
      teacherId: assignment.teacherId,
      subjectId: assignment.subjectId,
      resourceId: assignment.resourceId ?? null,
      resourceTopicId: assignment.resourceTopicId ?? null,
      taskDate: assignment.taskDate,
      dueDate: assignment.dueDate ?? null,
      taskType: assignment.taskType,
      targetQuestionCount: assignment.targetQuestionCount ?? 0,
      targetDurationMinutes: assignment.targetDurationMinutes ?? 0,
      startPage: assignment.startPage ?? null,
      endPage: assignment.endPage ?? null,
      description: assignment.description ?? null,
    })),
  });
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonicalRequest),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
