export type ComparableTeacher = {
  id: string;
  userId: string;
  branchSubjectId: string;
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
