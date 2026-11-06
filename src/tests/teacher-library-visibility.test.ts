import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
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
import {
  canTeacherAssignResourceToStudent,
  createTeacherLibraryAccess,
  getTeacherLibraryResources,
  type TeacherLibraryVisibilityData,
} from '../utils/teacherLibraryVisibility';

const teacher: User = {
  id: 'teacher-user-1',
  email: 'teacher@example.test',
  fullName: 'Teacher',
  role: 'TEACHER',
  organizationId: 'org-1',
  createdAt: '2026-09-26T00:00:00Z',
  isActive: true,
};

const teacherProfile: TeacherProfile = {
  id: 'teacher-profile-1',
  userId: teacher.id,
  branchSubjectId: 'subject-math',
  isIndependent: false,
  organizationId: 'org-1',
};

const activeClass: Class = {
  id: 'class-1',
  organizationId: 'org-1',
  name: '8-A',
  gradeLevel: 8,
  academicYear: '2026-2027',
  isActive: true,
};

const classRelation: TeacherClassRelation = {
  id: 'tcr-1',
  teacherId: teacherProfile.id,
  classId: activeClass.id,
  subjectId: teacherProfile.branchSubjectId,
  organizationId: 'org-1',
  isActive: true,
};

const classAssignment: ClassResourceAssignment = {
  id: 'cra-1',
  organizationId: 'org-1',
  classId: activeClass.id,
  resourceId: 'resource-1',
  assignedBy: 'admin-1',
  isActive: true,
  assignedAt: '2026-09-26T00:00:00Z',
  createdAt: '2026-09-26T00:00:00Z',
  updatedAt: '2026-09-26T00:00:00Z',
};

const resource: Resource = {
  id: 'resource-1',
  organizationId: 'org-1',
  subjectId: 'subject-math',
  title: 'Math resource',
  publisher: 'Publisher',
  gradeLevel: 8,
  totalPages: 100,
  startPage: 1,
  endPage: 100,
  createdAt: '2026-09-26T00:00:00Z',
};

const classStudent: StudentProfile = {
  id: 'student-1',
  userId: 'student-user-1',
  classId: activeClass.id,
  organizationId: 'org-1',
};
const classStudentUser: User = {
  id: classStudent.userId,
  email: 'student@example.test',
  fullName: 'Student',
  role: 'STUDENT',
  organizationId: 'org-1',
  createdAt: '2026-09-26T00:00:00Z',
  isActive: true,
};
const privateStudent: StudentProfile = {
  id: 'private-student-1',
  userId: 'private-student-user-1',
  organizationId: 'org-1',
};
const privateStudentUser: User = {
  id: privateStudent.userId,
  email: 'private@example.test',
  fullName: 'Private student',
  role: 'STUDENT',
  organizationId: 'org-1',
  createdAt: '2026-09-26T00:00:00Z',
  isActive: true,
};
const privateTutorRelation: TeacherStudentRelation = {
  id: 'tsr-private-1',
  teacherId: teacherProfile.id,
  studentId: privateStudent.id,
  organizationId: 'org-1',
  relationType: 'PRIVATE_TUTOR',
  isActive: true,
};
const otherClass: Class = {...activeClass, id: 'class-2'};
const otherClassStudent: StudentProfile = {
  id: 'student-2',
  userId: 'student-user-2',
  classId: otherClass.id,
  organizationId: 'org-1',
};
const otherClassStudentUser: User = {
  ...classStudentUser,
  id: otherClassStudent.userId,
};
const otherPrivateStudent: StudentProfile = {
  ...privateStudent,
  id: 'private-student-2',
  userId: 'private-student-user-2',
};
const otherPrivateStudentUser: User = {
  ...privateStudentUser,
  id: otherPrivateStudent.userId,
};

function studentAssignment(studentId: string, overrides: Partial<StudentResource> = {}): StudentResource {
  return {
    id: `sr-${studentId}`,
    studentId,
    resourceId: resource.id,
    assignedStartPage: 1,
    assignedEndPage: 10,
    status: 'ACTIVE',
    assignedAt: '2026-09-26T00:00:00Z',
    ...overrides,
  };
}

function visibilityData(overrides: Partial<TeacherLibraryVisibilityData> = {}): TeacherLibraryVisibilityData {
  return {
    teacher,
    teacherProfile,
    resources: [resource],
    classes: [activeClass],
    teacherClassRelations: [classRelation],
    classResourceAssignments: [],
    studentProfiles: [classStudent, privateStudent],
    users: [teacher, classStudentUser, privateStudentUser],
    studentResources: [],
    teacherStudentRelations: [privateTutorRelation],
    ...overrides,
  };
}

function visibleResourceIds(data: TeacherLibraryVisibilityData): string[] {
  return getTeacherLibraryResources(data).map((item) => item.id);
}

describe('teacher library resource visibility', () => {
  it('limits class-assignment task access to students in that responsible class', () => {
    const access = createTeacherLibraryAccess(visibilityData({
      classes: [activeClass, otherClass],
      studentProfiles: [classStudent, otherClassStudent, privateStudent],
      users: [teacher, classStudentUser, otherClassStudentUser, privateStudentUser],
      classResourceAssignments: [classAssignment],
    }));

    expect(canTeacherAssignResourceToStudent(access, resource.id, classStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, resource.id, otherClassStudent.id)).toBe(false);
  });

  it('limits individual assignment task access to its exact student', () => {
    const access = createTeacherLibraryAccess(visibilityData({
      classes: [activeClass, otherClass],
      studentProfiles: [classStudent, otherClassStudent, privateStudent],
      users: [teacher, classStudentUser, otherClassStudentUser, privateStudentUser],
      studentResources: [studentAssignment(classStudent.id)],
    }));

    expect(canTeacherAssignResourceToStudent(access, resource.id, classStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, resource.id, otherClassStudent.id)).toBe(false);
    expect(canTeacherAssignResourceToStudent(access, resource.id, privateStudent.id)).toBe(false);
  });

  it('limits PRIVATE_TUTOR task access to that teacher’s related private student', () => {
    const access = createTeacherLibraryAccess(visibilityData({
      studentProfiles: [classStudent, privateStudent, otherPrivateStudent],
      users: [teacher, classStudentUser, privateStudentUser, otherPrivateStudentUser],
      studentResources: [studentAssignment(privateStudent.id)],
    }));

    expect(canTeacherAssignResourceToStudent(access, resource.id, privateStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, resource.id, otherPrivateStudent.id)).toBe(false);
  });

  it('does not grant access from matching branch alone', () => {
    expect(visibleResourceIds(visibilityData())).toEqual([]);
  });

  it('shows a matching-branch resource assigned to the teacher’s responsible class', () => {
    expect(visibleResourceIds(visibilityData({classResourceAssignments: [classAssignment]})))
      .toEqual([resource.id]);
  });

  it('shows a resource individually assigned to a student in the teacher’s class', () => {
    expect(visibleResourceIds(visibilityData({studentResources: [studentAssignment(classStudent.id)]})))
      .toEqual([resource.id]);
  });

  it('shows a resource assigned to the teacher’s active PRIVATE_TUTOR student', () => {
    expect(visibleResourceIds(visibilityData({studentResources: [studentAssignment(privateStudent.id)]})))
      .toEqual([resource.id]);
  });

  it('grants the related teacher task access to any-branch resources assigned to a classless student', () => {
    const scienceResource: Resource = {...resource, id: 'science-resource', subjectId: 'subject-science'};
    const access = createTeacherLibraryAccess(visibilityData({
      resources: [resource, scienceResource],
      studentResources: [studentAssignment(privateStudent.id, {resourceId: scienceResource.id})],
    }));

    expect(access.resources.map((item) => item.id)).toEqual([scienceResource.id]);
    expect(canTeacherAssignResourceToStudent(access, scienceResource.id, privateStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, scienceResource.id, otherPrivateStudent.id)).toBe(false);
  });

  it('exposes assigned Mathematics and Turkish resources only to their related private student', () => {
    const mathResource: Resource = {...resource, id: 'math-resource', subjectId: 'subject-math'};
    const turkishResource: Resource = {...resource, id: 'turkish-resource', subjectId: 'subject-turkish'};
    const access = createTeacherLibraryAccess(visibilityData({
      resources: [resource, mathResource, turkishResource],
      studentResources: [
        studentAssignment(privateStudent.id, {resourceId: mathResource.id}),
        studentAssignment(privateStudent.id, {resourceId: turkishResource.id}),
      ],
    }));

    expect(access.resources.map((item) => item.id)).toEqual([mathResource.id, turkishResource.id]);
    expect(canTeacherAssignResourceToStudent(access, mathResource.id, privateStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, turkishResource.id, privateStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, mathResource.id, otherPrivateStudent.id)).toBe(false);
    expect(canTeacherAssignResourceToStudent(access, turkishResource.id, classStudent.id)).toBe(false);
  });

  it('offers the assigned private student’s resource subjects in the task form', () => {
    const taskModal = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'),
      'utf8',
    );

    expect(taskModal).toContain('subjects.filter((subject) => resourcesAvailableForTargets.some((resource) => resource.subjectId === subject.id))');
    expect(taskModal).toContain('resourcesAvailableForTargets.find((r) => r.subjectId === e.target.value)');
  });

  it('does not extend cross-branch resource visibility to class students', () => {
    const scienceResource: Resource = {...resource, id: 'science-resource', subjectId: 'subject-science'};
    const access = createTeacherLibraryAccess(visibilityData({
      resources: [resource, scienceResource],
      studentResources: [studentAssignment(classStudent.id, {resourceId: scienceResource.id})],
    }));

    expect(access.resources).toEqual([]);
    expect(canTeacherAssignResourceToStudent(access, scienceResource.id, classStudent.id)).toBe(false);
  });

  it('hides other-branch 8-A and 8-H books and limits private-student access to that student', () => {
    const religionResource: Resource = {...resource, id: 'religion-resource', subjectId: 'subject-religion'};
    const class8H: Class = {...activeClass, id: 'class-8h', name: '8-H'};
    const class8HRelation: TeacherClassRelation = {
      ...classRelation,
      id: 'tcr-8h',
      classId: class8H.id,
      subjectId: 'subject-science',
    };
    const class8HAssignment: ClassResourceAssignment = {
      ...classAssignment,
      id: 'cra-8h',
      classId: class8H.id,
      resourceId: religionResource.id,
    };
    const data = visibilityData({
      teacherProfile: {...teacherProfile, branchSubjectId: 'subject-science'},
      classes: [activeClass, class8H],
      teacherClassRelations: [
        {...classRelation, subjectId: 'subject-science'},
        class8HRelation,
      ],
      resources: [religionResource],
      classResourceAssignments: [
        {...classAssignment, resourceId: religionResource.id},
        class8HAssignment,
      ],
    });

    expect(visibleResourceIds(data)).toEqual([]);
    const privateStudentData = {
      ...data,
      studentResources: [studentAssignment(privateStudent.id, {resourceId: religionResource.id})],
    };
    const access = createTeacherLibraryAccess(privateStudentData);
    expect(access.resources.map((item) => item.id)).toEqual([religionResource.id]);
    expect(access.classIds).toEqual(new Set([activeClass.id, class8H.id]));
    expect(canTeacherAssignResourceToStudent(access, religionResource.id, privateStudent.id)).toBe(true);
    expect(canTeacherAssignResourceToStudent(access, religionResource.id, classStudent.id)).toBe(false);
  });

  it('does not grant access through another teacher’s class', () => {
    expect(visibleResourceIds(visibilityData({
      teacherClassRelations: [{...classRelation, teacherId: 'other-teacher-profile'}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
  });

  it('does not trust a class relation whose subject conflicts with the teacher branch', () => {
    const scienceResource: Resource = {...resource, subjectId: 'subject-science'};
    expect(visibleResourceIds(visibilityData({
      teacherProfile: {...teacherProfile, branchSubjectId: 'subject-science'},
      teacherClassRelations: [{...classRelation, subjectId: 'subject-math'}],
      resources: [scienceResource],
      classResourceAssignments: [{...classAssignment, resourceId: scienceResource.id}],
    }))).toEqual([]);
  });

  it('does not grant access through another teacher’s private student', () => {
    expect(visibleResourceIds(visibilityData({
      studentResources: [studentAssignment(privateStudent.id)],
      teacherStudentRelations: [{...privateTutorRelation, teacherId: 'other-teacher-profile'}],
    }))).toEqual([]);
  });

  it('does not show resources from another branch or organization', () => {
    const otherBranch = {...resource, subjectId: 'subject-science'};
    const otherOrganization = {...resource, organizationId: 'org-2'};

    expect(visibleResourceIds(visibilityData({
      resources: [otherBranch],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      resources: [otherOrganization],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      resources: [resource],
      teacherClassRelations: [{...classRelation, organizationId: 'org-2'}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
  });

  it('does not show inactive classes or class relations', () => {
    expect(visibleResourceIds(visibilityData({
      classes: [{...activeClass, isActive: false}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      teacherClassRelations: [{...classRelation, isActive: false}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
  });

  it('does not show archived, deleted, or individually inactive resources', () => {
    expect(visibleResourceIds(visibilityData({
      resources: [{...resource, isArchived: true}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      resources: [{...resource, status: 'ARCHIVED'}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      resources: [{...resource, isDeleted: true}],
      classResourceAssignments: [classAssignment],
    }))).toEqual([]);
  });

  it('deduplicates resources reachable through multiple valid paths', () => {
    expect(visibleResourceIds(visibilityData({
      classResourceAssignments: [classAssignment],
      studentResources: [studentAssignment(classStudent.id), studentAssignment(privateStudent.id)],
    }))).toEqual([resource.id]);
  });

  it('keeps a resource visible when one path is removed but another remains', () => {
    expect(visibleResourceIds(visibilityData({
      classResourceAssignments: [classAssignment],
      studentResources: [studentAssignment(classStudent.id)],
    }))).toEqual([resource.id]);
    expect(visibleResourceIds(visibilityData({
      classResourceAssignments: [],
      studentResources: [studentAssignment(classStudent.id)],
    }))).toEqual([resource.id]);
  });

  it('hides a resource when its final access path is removed', () => {
    expect(visibleResourceIds(visibilityData({
      classResourceAssignments: [{...classAssignment, isActive: false}],
    }))).toEqual([]);
    expect(visibleResourceIds(visibilityData({
      studentResources: [studentAssignment(classStudent.id, {status: 'PAUSED'})],
    }))).toEqual([]);
  });

  it('does not use TeacherResource assignments as an access path', () => {
    const resourcesView = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'),
      'utf8',
    );
    const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    expect(resourcesView).toContain('createTeacherLibraryAccess({');
    expect(resourcesView).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, assignment.studentId)');
    expect(resourcesView).toContain('resource.subjectId === currentTeacherProfile?.branchSubjectId');
    expect(appContext).toContain('return teacherLibraryAccess.resources.some((resource) => resource.id === res.id);');
    expect(resourcesView).not.toContain('teacherResources');
    expect(visibleResourceIds(visibilityData())).toEqual([]);
  });

  it('uses the target student’s resource scope in student, planner, task, and task-list views', () => {
    const studentDetail = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/StudentDetail.tsx'),
      'utf8',
    );
    const weeklyPlanner = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'),
      'utf8',
    );
    const taskModal = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'),
      'utf8',
    );
    const taskList = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'),
      'utf8',
    );
    const reports = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TeacherReports.tsx'),
      'utf8',
    );

    expect(studentDetail).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, student.id)');
    expect(weeklyPlanner).toContain('canTeacherAccessTask(currentUser.id, t.id)');
    expect(taskModal).toContain('resourceIdsAvailableForTargets');
    expect(taskList).toContain('getTeacherVisibleTasks(currentUser.id)');
    expect(reports).toContain('getTeacherVisibleTasks(currentUser.id)');
    expect(reports).toContain('getTeacherStudents(currentUser.id)');
  });
});
