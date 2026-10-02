import {Class, StudentProfile, TeacherStudentRelation, User} from '../types';

export function getQuickMenuStudents(
  users: User[],
  studentProfiles: Array<Pick<StudentProfile, 'id' | 'userId' | 'classId'>>,
  classes: Array<Pick<Class, 'id'>>,
  teacherStudentRelations: TeacherStudentRelation[] = [],
): User[] {
  const privateStudentProfileIds = new Set(
    teacherStudentRelations
      .filter((relation) => relation.relationType === 'PRIVATE_TUTOR' && relation.isActive !== false)
      .map((relation) => relation.studentId),
  );
  return users.filter((user) => {
    if (user.role !== 'STUDENT' || user.isActive === false) return false;
    const profile = studentProfiles.find((studentProfile) => studentProfile.userId === user.id);
    if (profile && privateStudentProfileIds.has(profile.id)) return false;
    return Boolean(profile?.classId && classes.some((studentClass) => studentClass.id === profile.classId));
  });
}
