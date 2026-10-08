import type {ClassResourceAssignment, Resource, StudentResource} from '../types';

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

export function studentAssignedBooks(assignments: StudentResource[], resources: Resource[], studentId: string): StudentResource[] {
  const available = new Set(resources.filter((book) => !book.isDeleted && !book.isArchived && book.status !== 'ARCHIVED').map((book) => book.id));
  const seen = new Set<string>();
  return assignments.filter((assignment) => {
    if (assignment.studentId !== studentId || assignment.isActive === false
      || !available.has(assignment.resourceId) || seen.has(assignment.resourceId)) return false;
    seen.add(assignment.resourceId);
    return true;
  });
}

export function assignedStudentBookIds(
  assignments: StudentResource[],
  classAssignments: ClassResourceAssignment[],
  resources: Resource[],
  studentId: string,
  classId?: string,
): Set<string> {
  const assigned = new Set(studentAssignedBooks(assignments, resources, studentId).map((assignment) => assignment.resourceId));
  if (classId) {
    for (const assignment of classAssignments) {
      if (assignment.isActive && assignment.classId === classId) assigned.add(assignment.resourceId);
    }
  }
  const available = new Set(resources
    .filter((book) => !book.isDeleted && !book.isArchived && book.status !== 'ARCHIVED')
    .map((book) => book.id));
  return new Set([...assigned].filter((resourceId) => available.has(resourceId)));
}
