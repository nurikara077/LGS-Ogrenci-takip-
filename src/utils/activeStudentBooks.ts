import type {Resource, StudentResource} from '../types';

// Historical assignments stay in storage; active book lists share one policy.
export function activeStudentBooks(assignments: StudentResource[], resources: Resource[], studentId: string): StudentResource[] {
  const available = new Set(resources.filter((book) => !book.isDeleted && !book.isArchived && book.status !== 'ARCHIVED').map((book) => book.id));
  const seen = new Set<string>();
  return assignments.filter((assignment) => {
    if (assignment.studentId !== studentId || assignment.status !== 'ACTIVE' || assignment.isActive === false
      || !available.has(assignment.resourceId) || seen.has(assignment.resourceId)) return false;
    seen.add(assignment.resourceId);
    return true;
  });
}
