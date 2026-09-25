export type ComparableSubject = {
  id: string;
  name: string;
  code: string;
};

export type SubjectComparison = {
  sheetsCount: number;
  supabaseCount: number;
  onlyInSheets: ComparableSubject[];
  onlyInSupabase: ComparableSubject[];
  mismatched: Array<{
    id: string;
    sheets: Pick<ComparableSubject, 'name' | 'code'>;
    supabase: Pick<ComparableSubject, 'name' | 'code'>;
  }>;
  matches: boolean;
};

export function compareSubjects(
  sheetsSubjects: ComparableSubject[],
  supabaseSubjects: ComparableSubject[],
): SubjectComparison {
  const sheetsById = new Map(sheetsSubjects.map((subject) => [subject.id, subject]));
  const supabaseById = new Map(supabaseSubjects.map((subject) => [subject.id, subject]));
  const onlyInSheets = sheetsSubjects.filter((subject) => !supabaseById.has(subject.id));
  const onlyInSupabase = supabaseSubjects.filter((subject) => !sheetsById.has(subject.id));
  const mismatched = sheetsSubjects.flatMap((sheetsSubject) => {
    const supabaseSubject = supabaseById.get(sheetsSubject.id);
    if (!supabaseSubject
      || (sheetsSubject.name === supabaseSubject.name && sheetsSubject.code === supabaseSubject.code)) {
      return [];
    }
    return [{
      id: sheetsSubject.id,
      sheets: {name: sheetsSubject.name, code: sheetsSubject.code},
      supabase: {name: supabaseSubject.name, code: supabaseSubject.code},
    }];
  });

  return {
    sheetsCount: sheetsSubjects.length,
    supabaseCount: supabaseSubjects.length,
    onlyInSheets,
    onlyInSupabase,
    mismatched,
    matches: onlyInSheets.length === 0 && onlyInSupabase.length === 0 && mismatched.length === 0,
  };
}
