export type ComparableTeacher = {
  id: string;
  userId: string;
  branchSubjectId: string;
};

export type ComparableTeacherUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
};

export const KNOWN_DEMO_TEACHER_IDS = new Set([
  'tp-1789851850383',
  'tp-1789851907421',
]);

export type TeacherComparison = {
  sheetsCount: number;
  supabaseCount: number;
  onlyInSheets: ComparableTeacher[];
  onlyInSupabase: ComparableTeacher[];
  mismatched: Array<{
    id: string;
    sheets: Pick<ComparableTeacher, 'userId' | 'branchSubjectId'>;
    supabase: Pick<ComparableTeacher, 'userId' | 'branchSubjectId'>;
  }>;
  knownDemoOnlyInSheets: ComparableTeacher[];
  matches: boolean;
};

export type TeacherUserDependencyComparison = {
  teacherUserCount: number;
  sheetsUsersFound: number;
  sheetsMissingUserIds: string[];
  supabaseUsersFound: number;
  supabaseMissingUserIds: string[];
  mismatched: Array<{
    id: string;
    sheets: Pick<ComparableTeacherUser, 'email' | 'displayName' | 'role'>;
    supabase: Pick<ComparableTeacherUser, 'email' | 'displayName' | 'role'>;
  }>;
  matches: boolean;
};

export function compareTeacherUserDependencies(
  teachers: ComparableTeacher[],
  sheetsUsers: ComparableTeacherUser[],
  supabaseUsers: ComparableTeacherUser[],
): TeacherUserDependencyComparison {
  const teacherUserIds = [...new Set(teachers
    .filter((teacher) => !KNOWN_DEMO_TEACHER_IDS.has(teacher.id))
    .map((teacher) => teacher.userId)
    .filter(Boolean))];
  const sheetsById = new Map(sheetsUsers.map((user) => [user.id, user]));
  const supabaseById = new Map(supabaseUsers.map((user) => [user.id, user]));
  const sheetsMissingUserIds = teacherUserIds.filter((id) => !sheetsById.has(id));
  const supabaseMissingUserIds = teacherUserIds.filter((id) => !supabaseById.has(id));
  const mismatched = teacherUserIds.flatMap((id) => {
    const sheetsUser = sheetsById.get(id);
    const supabaseUser = supabaseById.get(id);
    if (!sheetsUser || !supabaseUser
      || (sheetsUser.email === supabaseUser.email
        && sheetsUser.displayName === supabaseUser.displayName
        && sheetsUser.role === supabaseUser.role)) {
      return [];
    }
    return [{
      id,
      sheets: {
        email: sheetsUser.email,
        displayName: sheetsUser.displayName,
        role: sheetsUser.role,
      },
      supabase: {
        email: supabaseUser.email,
        displayName: supabaseUser.displayName,
        role: supabaseUser.role,
      },
    }];
  });

  return {
    teacherUserCount: teacherUserIds.length,
    sheetsUsersFound: teacherUserIds.filter((id) => sheetsById.has(id)).length,
    sheetsMissingUserIds,
    supabaseUsersFound: teacherUserIds.filter((id) => supabaseById.has(id)).length,
    supabaseMissingUserIds,
    mismatched,
    matches: sheetsMissingUserIds.length === 0
      && supabaseMissingUserIds.length === 0
      && mismatched.length === 0,
  };
}

export function compareTeachers(
  sheetsTeachers: ComparableTeacher[],
  supabaseTeachers: ComparableTeacher[],
): TeacherComparison {
  const sheetsById = new Map(sheetsTeachers.map((teacher) => [teacher.id, teacher]));
  const supabaseById = new Map(supabaseTeachers.map((teacher) => [teacher.id, teacher]));
  const allOnlyInSheets = sheetsTeachers.filter((teacher) => !supabaseById.has(teacher.id));
  const knownDemoOnlyInSheets = allOnlyInSheets.filter((teacher) => KNOWN_DEMO_TEACHER_IDS.has(teacher.id));
  const onlyInSheets = allOnlyInSheets.filter((teacher) => !KNOWN_DEMO_TEACHER_IDS.has(teacher.id));
  const onlyInSupabase = supabaseTeachers.filter((teacher) => !sheetsById.has(teacher.id));
  const mismatched = sheetsTeachers.flatMap((sheetsTeacher) => {
    const supabaseTeacher = supabaseById.get(sheetsTeacher.id);
    if (!supabaseTeacher
      || KNOWN_DEMO_TEACHER_IDS.has(sheetsTeacher.id)
      || (sheetsTeacher.userId === supabaseTeacher.userId
        && sheetsTeacher.branchSubjectId === supabaseTeacher.branchSubjectId)) {
      return [];
    }
    return [{
      id: sheetsTeacher.id,
      sheets: {userId: sheetsTeacher.userId, branchSubjectId: sheetsTeacher.branchSubjectId},
      supabase: {userId: supabaseTeacher.userId, branchSubjectId: supabaseTeacher.branchSubjectId},
    }];
  });

  return {
    sheetsCount: sheetsTeachers.length,
    supabaseCount: supabaseTeachers.length,
    onlyInSheets,
    onlyInSupabase,
    mismatched,
    knownDemoOnlyInSheets,
    matches: onlyInSheets.length === 0 && onlyInSupabase.length === 0 && mismatched.length === 0,
  };
}
