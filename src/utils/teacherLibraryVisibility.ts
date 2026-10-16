import type {
  Class,
  ClassResourceAssignment,
  Resource,
  StudentProfile,
  StudentResource,
  TeacherClassRelation,
  TeacherProfile,
  TeacherStudentRelation,
  User,
} from '../types';
import {isResourceVisibleForOrganization, organizationIdsMatch} from './organizationUtils';

export interface TeacherLibraryVisibilityData {
  teacher: User;
  teacherProfile: TeacherProfile | undefined;
  resources: Resource[];
  classes: Class[];
  teacherClassRelations: TeacherClassRelation[];
  classResourceAssignments: ClassResourceAssignment[];
  studentProfiles: StudentProfile[];
  users: User[];
  studentResources: StudentResource[];
  teacherStudentRelations: TeacherStudentRelation[];
}

export interface TeacherLibraryAccess {
  resources: Resource[];
  classIds: Set<string>;
  resourceIdsByStudent: Map<string, Set<string>>;
}

export function createTeacherLibraryAccess(data: TeacherLibraryVisibilityData): TeacherLibraryAccess {
  const {
    teacher,
    teacherProfile,
    resources,
    classes,
    teacherClassRelations,
    classResourceAssignments,
    studentProfiles,
    users,
    studentResources,
    teacherStudentRelations,
  } = data;

  if (
    teacher.role !== 'TEACHER'
    || teacher.isActive === false
    || !teacherProfile
    || teacherProfile.userId !== teacher.id
    || !teacherProfile.branchSubjectId
  ) {
    return {resources: [], classIds: new Set(), resourceIdsByStudent: new Map()};
  }

  const organizationId = teacher.organizationId;
  if (!organizationIdsMatch(teacherProfile.organizationId ?? organizationId, organizationId)) {
    return {resources: [], classIds: new Set(), resourceIdsByStudent: new Map()};
  }

  const classesById = new Map(classes.map((classItem) => [classItem.id, classItem]));
  const teacherClassIds = new Set<string>();
  for (const relation of teacherClassRelations) {
    if (
      relation.teacherId !== teacherProfile.id
      || relation.isActive === false
      || relation.subjectId !== teacherProfile.branchSubjectId
      || !organizationIdsMatch(relation.organizationId, organizationId)
    ) continue;

    const classItem = classesById.get(relation.classId);
    if (
      !classItem
      || classItem.isActive === false
      || !organizationIdsMatch(classItem.organizationId, organizationId)
    ) continue;
    teacherClassIds.add(relation.classId);
  }

  const usersById = new Map(users.map((user) => [user.id, user]));
  const classStudentIdsByClass = new Map<string, Set<string>>();
  const eligibleStudentIds = new Set<string>();
  for (const student of studentProfiles) {
    if (!student.classId || !teacherClassIds.has(student.classId)) continue;
    const studentUser = usersById.get(student.userId);
    if (
      studentUser
      && organizationIdsMatch(student.organizationId ?? studentUser.organizationId, organizationId)
      && organizationIdsMatch(studentUser.organizationId, organizationId)
    ) {
      eligibleStudentIds.add(student.id);
      const classStudentIds = classStudentIdsByClass.get(student.classId) ?? new Set<string>();
      classStudentIds.add(student.id);
      classStudentIdsByClass.set(student.classId, classStudentIds);
    }
  }

  const studentsById = new Map(studentProfiles.map((student) => [student.id, student]));
  for (const relation of teacherStudentRelations) {
    if (
      relation.teacherId !== teacherProfile.id
      || relation.relationType !== 'PRIVATE_TUTOR'
      || relation.isActive !== true
      || !organizationIdsMatch(relation.organizationId, organizationId)
    ) continue;

    const student = studentsById.get(relation.studentId);
    const studentUser = student ? usersById.get(student.userId) : undefined;
    if (
      student
      && !student.classId
      && studentUser
      && organizationIdsMatch(student.organizationId ?? studentUser.organizationId, organizationId)
      && organizationIdsMatch(studentUser.organizationId, organizationId)
    ) {
      eligibleStudentIds.add(student.id);
    }
  }

  const activeResourceById = new Map(
    resources
      .filter((resource) =>
        resource.isArchived !== true
        && resource.status !== 'ARCHIVED'
        && resource.isDeleted !== true
        && isResourceVisibleForOrganization(resource, organizationId)
      )
      .map((resource) => [resource.id, resource])
  );
  const branchResourceById = new Map(
    Array.from(activeResourceById)
      .filter(([, resource]) => resource.subjectId === teacherProfile.branchSubjectId)
  );
  const accessibleResourceIds = new Set<string>();
  const resourceIdsByStudent = new Map<string, Set<string>>();
  const grantStudentResource = (studentId: string, resourceId: string) => {
    if (!activeResourceById.has(resourceId)) return;
    accessibleResourceIds.add(resourceId);
    const studentResourceIds = resourceIdsByStudent.get(studentId) ?? new Set<string>();
    studentResourceIds.add(resourceId);
    resourceIdsByStudent.set(studentId, studentResourceIds);
  };
  for (const assignment of classResourceAssignments) {
    if (
      !assignment.isActive
      || !teacherClassIds.has(assignment.classId)
      || !organizationIdsMatch(assignment.organizationId, organizationId)
      || !branchResourceById.has(assignment.resourceId)
    ) continue;

    accessibleResourceIds.add(assignment.resourceId);
    for (const studentId of classStudentIdsByClass.get(assignment.classId) ?? []) {
      grantStudentResource(studentId, assignment.resourceId);
    }
  }

  for (const assignment of studentResources) {
    if (
      assignment.status !== 'ACTIVE'
      || assignment.isActive === false
      || (assignment.organizationId !== undefined
        && !organizationIdsMatch(assignment.organizationId, organizationId))
      || !eligibleStudentIds.has(assignment.studentId)
    ) continue;
    if (branchResourceById.has(assignment.resourceId)) {
      grantStudentResource(assignment.studentId, assignment.resourceId);
      continue;
    }

    const student = studentsById.get(assignment.studentId);
    if (student && !student.classId && activeResourceById.has(assignment.resourceId)) {
      grantStudentResource(assignment.studentId, assignment.resourceId);
    }
  }

  return {
    resources: resources.filter((resource) => accessibleResourceIds.has(resource.id)),
    classIds: teacherClassIds,
    resourceIdsByStudent,
  };
}

export function canTeacherAssignResourceToStudent(
  access: TeacherLibraryAccess,
  resourceId: string,
  studentId: string,
): boolean {
  return access.resourceIdsByStudent.get(studentId)?.has(resourceId) === true;
}

export function getTeacherLibraryResources(data: TeacherLibraryVisibilityData): Resource[] {
  return createTeacherLibraryAccess(data).resources;
}
