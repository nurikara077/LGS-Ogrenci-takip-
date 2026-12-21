/**
 * Pure school-level rules shared by the UI and future server-side scope checks.
 * All inputs MUST come from a fresh, authenticated, organization-scoped read.
 * This projection cannot substitute for per-operation authorization.
 */
export const SCHOOL_LEVELS = ['MIDDLE_SCHOOL', 'HIGH_SCHOOL'] as const;
export type SchoolLevel = typeof SCHOOL_LEVELS[number];

export class SchoolAccessDenied extends Error {
  constructor() {
    super('Bu hesapla panele erişim reddedildi.');
  }
}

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

function explicitSchoolLevel(value: unknown): SchoolLevel | null {
  return value === 'MIDDLE_SCHOOL' || value === 'HIGH_SCHOOL' ? value : null;
}

/** A conflicting persisted level is not a valid target. */
function classSchoolLevel(classItem: ScopeClass | undefined): SchoolLevel | null {
  if (!classItem) return null;
  const byGrade = schoolLevelForGrade(classItem.gradeLevel);
  return classItem.educationLevel == null || classItem.educationLevel === byGrade ? byGrade : null;
}

export interface ScopeTeacher {
  id: string;
  organizationId: string;
  isActive: boolean;
  educationLevel?: SchoolLevel | null;
}
export interface ScopeClass {
  id: string;
  organizationId: string;
  gradeLevel: number;
  educationLevel?: SchoolLevel | null;
  isActive: boolean;
}
export interface ScopeSubject {
  id: string;
  organizationId: string;
  educationLevel?: SchoolLevel | null;
  isActive: boolean;
}
export interface ScopeStudent {
  id: string;
  organizationId: string;
  isActive: boolean;
  classId?: string | null;
  // Existing staging schema stores an explicit education_level on students.
  // For a classless student, never guess this value from names or resources.
  educationLevel?: SchoolLevel | null;
}
export interface ScopeClassRelation {
  teacherId: string;
  organizationId: string;
  classId: string;
  subjectId: string;
  educationLevel?: SchoolLevel | null;
  isActive: boolean;
}
export interface ScopeStudentRelation {
  teacherId: string;
  organizationId: string;
  studentId: string;
  isActive: boolean;
  relationType: 'PRIVATE_TUTOR' | 'INSTITUTIONAL';
  educationLevel?: SchoolLevel | null;
}
export interface TeacherSchoolScopeInput {
  teacher: ScopeTeacher;
  classes: readonly ScopeClass[];
  subjects: readonly ScopeSubject[];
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
  /** Assigned students who require a verified level before entering a level. */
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

  // Eligibility comes from the actual active class/subject assignment. A
  // primary profile subject is not an authorization source; the teacher may
  // have a different subject in the other level. Validate the assigned subject
  // against the active, organization-scoped catalog.
  const activeSubjects = new Map(input.subjects
    .filter(item => item.isActive === true && item.organizationId === teacher.organizationId)
    .map(item => [item.id, item]));
  const matchesAssignedSubjectLevel = (relation: ScopeClassRelation) => {
    const subject = activeSubjects.get(relation.subjectId);
    const level = classSchoolLevel(activeClasses.get(relation.classId));
    return Boolean(subject && level
      && (teacher.educationLevel == null || teacher.educationLevel === level)
      && (subject.educationLevel == null || subject.educationLevel === level));
  };
  const taughtClassIds = new Set(input.classRelations
    .filter(relation => ownsActiveRelation(relation)
      && matchesAssignedSubjectLevel(relation)
      && (relation.educationLevel == null
        || relation.educationLevel === classSchoolLevel(activeClasses.get(relation.classId))))
    .map(relation => relation.classId));
  for (const id of taughtClassIds) {
    const level = classSchoolLevel(activeClasses.get(id));
    if (level) targets[level].classIds.push(id);
  }

  const directRelations = input.studentRelations
    .filter(relation => ownsActiveRelation(relation)
      && (relation.relationType === 'PRIVATE_TUTOR' || relation.relationType === 'INSTITUTIONAL'));
  const directRelationsByStudent = new Map<string, ScopeStudentRelation[]>();
  for (const relation of directRelations) {
    const relations = directRelationsByStudent.get(relation.studentId) ?? [];
    relations.push(relation);
    directRelationsByStudent.set(relation.studentId, relations);
  }
  const seen = new Set<string>();
  for (const student of input.students) {
    if (student.isActive !== true || student.organizationId !== teacher.organizationId) continue;
    const classGranted = Boolean(student.classId && taughtClassIds.has(student.classId));
    const direct = directRelationsByStudent.get(student.id) ?? [];
    if (!classGranted && direct.length === 0) continue;
    if (seen.has(student.id)) continue;
    seen.add(student.id);
    // A linked class is authoritative. A broken or inactive link must not be
    // treated as a classless student nor silently default to middle school.
    const level = student.classId
      ? classSchoolLevel(activeClasses.get(student.classId))
      : explicitSchoolLevel(student.educationLevel);
    const studentLevelMatches = student.educationLevel == null || student.educationLevel === level;
    const directGranted = direct.some(relation =>
      relation.educationLevel == null || relation.educationLevel === level);
    if (level && studentLevelMatches
      && (teacher.educationLevel == null || teacher.educationLevel === level)
      && (classGranted || directGranted)) {
      targets[level].studentIds.push(student.id);
    } else {
      unclassifiedStudentIds.push(student.id);
    }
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

/** One signed-in account can have a separate active profile in each level. */
export function resolveTeacherAccountSchoolScope(
  input: Omit<TeacherSchoolScopeInput, 'teacher'> & {teachers: readonly ScopeTeacher[]},
): TeacherSchoolScope {
  const targets: TeacherSchoolScope['targets'] = {
    MIDDLE_SCHOOL: {classIds: [], studentIds: []},
    HIGH_SCHOOL: {classIds: [], studentIds: []},
  };
  const unclassified = new Set<string>();
  for (const teacher of input.teachers) {
    const scope = resolveTeacherSchoolScope({...input, teacher});
    for (const level of SCHOOL_LEVELS) {
      targets[level].classIds.push(...scope.targets[level].classIds);
      targets[level].studentIds.push(...scope.targets[level].studentIds);
    }
    for (const id of scope.unclassifiedStudentIds) unclassified.add(id);
  }
  for (const level of SCHOOL_LEVELS) {
    targets[level].classIds = [...new Set(targets[level].classIds)].sort();
    targets[level].studentIds = [...new Set(targets[level].studentIds)].sort();
    for (const id of targets[level].studentIds) unclassified.delete(id);
  }
  const allowedLevels = SCHOOL_LEVELS.filter(level =>
    targets[level].classIds.length > 0 || targets[level].studentIds.length > 0);
  return {allowedLevels, defaultLevel: allowedLevels[0] ?? null, targets,
    unclassifiedStudentIds: [...unclassified].sort()};
}
