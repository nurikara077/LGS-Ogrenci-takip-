import type {TeacherProfile, User} from '../types';

export function resolveTeacherDirectorySnapshot(
  requestRevision: number,
  currentRevision: number,
  remoteUsers: User[] | undefined,
  currentUsers: User[],
  remoteProfiles: TeacherProfile[] | undefined,
  currentProfiles: TeacherProfile[],
): {users?: User[]; teacherProfiles?: TeacherProfile[]} {
  if (requestRevision === currentRevision) {
    return {users: remoteUsers, teacherProfiles: remoteProfiles};
  }

  const usersById = new Map((remoteUsers ?? []).map((user) => [user.id, user]));
  currentUsers
    .filter((user) => user.role === 'TEACHER')
    .forEach((user) => usersById.set(user.id, user));
  const profilesById = new Map((remoteProfiles ?? []).map((profile) => [profile.id, profile]));
  currentProfiles.forEach((profile) => profilesById.set(profile.id, profile));

  return {
    users: remoteUsers === undefined ? undefined : Array.from(usersById.values()),
    teacherProfiles: remoteProfiles === undefined ? undefined : Array.from(profilesById.values()),
  };
}
