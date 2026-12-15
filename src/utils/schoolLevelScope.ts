/**
 * Pure school-level rules shared by the UI and future server-side scope checks.
 * All inputs MUST come from a fresh, authenticated, organization-scoped read.
 * This projection cannot substitute for per-operation authorization.
 */
export const SCHOOL_LEVELS = ['MIDDLE_SCHOOL', 'HIGH_SCHOOL'] as const;
export type SchoolLevel = typeof SCHOOL_LEVELS[number];

export const SCHOOL_LEVEL_LABELS: Record<SchoolLevel, string> = {
  MIDDLE_SCHOOL: 'Ortaokul',
  HIGH_SCHOOL: 'Lise',
};

export function schoolLevelForGrade(grade: unknown): SchoolLevel | null {
  if (typeof grade !== 'number' || !Number.isInteger(grade)) return null;
  if (grade >= 5 && grade <= 8) return 'MIDDLE_SCHOOL';
  if (grade >= 9 && grade <= 12) return 'HIGH_SCHOOL';
  return null;
}

export interface ScopeTeacher {
  id: string;
  organizationId: string;
  branchSubjectId: string;
  isActive: boolean;
}
export interface ScopeClass {
  id: string;
  organizationId: string;
  gradeLevel: number;
  isActive: boolean;
}
export interface ScopeStudent {
  id: string;
  organizationId: string;
  isActive: boolean;
  classId?: string | null;
  // Only needed for students without a class; never guess from the name or book.
  gradeLevel?: number | null;
}
export interface ScopeClassRelation {
  teacherId: string;
  organizationId: string;
  classId: string;
  subjectId: string;
  isActive: boolean;
}
export interface ScopeStudentRelation {
  teacherId: string;
  organizationId: string;
  studentId: string;
  isActive: boolean;
  relationType: 'PRIVATE_TUTOR' | 'INSTITUTIONAL';
}
export interface TeacherSchoolScopeInput {
  teacher: ScopeTeacher;
  classes: readonly ScopeClass[];
  students: readonly ScopeStudent[];
  classRelations: readonly ScopeClassRelation[];
  studentRelations: readonly ScopeStudentRelation[];
}
export interface SchoolLevelTargets {
  classIds: string[];
  studentIds: string[];
}
export interface TeacherSchoolScope {
  allowedLevels: SchoolLevel[];
  defaultLevel: SchoolLevel | null;
  targets: Record<SchoolLevel, SchoolLevelTargets>;
  /** Assigned students who require a verified grade before entering a level. */
  unclassifiedStudentIds: string[];
}

/**
 * Derives level eligibility from active class/subject and direct student
 * assignments, not account labels, client preferences, or resource assignment.
 * A class assignment grants a level even if that class has no students yet.
 */
export function resolveTeacherSchoolScope(input: TeacherSchoolScopeInput): TeacherSchoolScope {
  const {teacher} = input;
  const targets: TeacherSchoolScope['targets'] = {
    MIDDLE_SCHOOL: {classIds: [], studentIds: []},
    HIGH_SCHOOL: {classIds: [], studentIds: []},
  };
  const unclassifiedStudentIds: string[] = [];
  if (teacher.isActive !== true || !teacher.id || !teacher.organizationId) {
    return {allowedLevels: [], defaultLevel: null, targets, unclassifiedStudentIds};
  }

  const activeClasses = new Map(input.classes
    .filter(item => item.isActive === true && item.organizationId === teacher.organizationId)
    .map(item => [item.id, item]));
  const ownsActiveRelation = (relation: ScopeClassRelation | ScopeStudentRelation) =>
    relation.teacherId === teacher.id && relation.organizationId === teacher.organizationId
    && relation.isActive === true;

  // Preserve the existing class/branch authorization rule; a level never
  // confers access to another subject or teacher's class.
  const taughtClassIds = new Set(input.classRelations
    .filter(relation => ownsActiveRelation(relation)
      && Boolean(teacher.branchSubjectId) && relation.subjectId === teacher.branchSubjectId
      && activeClasses.has(relation.classId))
    .map(relation => relation.classId));
  for (const id of taughtClassIds) {
    const level = schoolLevelForGrade(activeClasses.get(id)?.gradeLevel);
    if (level) targets[level].classIds.push(id);
  }

  const directStudentIds = new Set(input.studentRelations
    .filter(relation => ownsActiveRelation(relation)
      && (relation.relationType === 'PRIVATE_TUTOR' || relation.relationType === 'INSTITUTIONAL'))
    .map(relation => relation.studentId));
  const seen = new Set<string>();
  for (const student of input.students) {
    if (student.isActive !== true || student.organizationId !== teacher.organizationId) continue;
    if (!directStudentIds.has(student.id) && (!student.classId || !taughtClassIds.has(student.classId))) continue;
    if (seen.has(student.id)) continue;
    seen.add(student.id);
    // A linked class is authoritative. A broken or inactive link must not be
    // treated as a classless student nor silently default to middle school.
    const level = schoolLevelForGrade(student.classId
      ? activeClasses.get(student.classId)?.gradeLevel
      : student.gradeLevel);
    if (level) targets[level].studentIds.push(student.id);
    else unclassifiedStudentIds.push(student.id);
  }
  const allowedLevels = SCHOOL_LEVELS.filter(level =>
    targets[level].classIds.length > 0 || targets[level].studentIds.length > 0);
  return {allowedLevels, defaultLevel: allowedLevels[0] ?? null, targets, unclassifiedStudentIds};
}

/** No unauthorized selection survives a changed assignment. */
export function resolveActiveSchoolLevel(
  allowedLevels: readonly SchoolLevel[],
  requestedLevel?: SchoolLevel | null,
): SchoolLevel | null {
  if (requestedLevel && allowedLevels.includes(requestedLevel)) return requestedLevel;
  return SCHOOL_LEVELS.find(level => allowedLevels.includes(level)) ?? null;
}
