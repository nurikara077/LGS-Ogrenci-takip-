import {Class, StudentProfile, User} from '../types';

export function getQuickMenuStudents(
  users: User[],
  studentProfiles: StudentProfile[],
  classes: Class[],
): User[] {
  return users.filter((user) => {
    if (user.role !== 'STUDENT' || user.isActive === false) return false;
    const profile = studentProfiles.find((studentProfile) => studentProfile.userId === user.id);
    return Boolean(profile?.classId && classes.some((studentClass) => studentClass.id === profile.classId));
  });
}
