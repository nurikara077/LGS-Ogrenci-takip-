export type ComparableClass = {
  id: string;
  name: string;
  gradeLevel: number;
};

export type ClassComparison = {
  sheetsCount: number;
  supabaseCount: number;
  onlyInSheets: ComparableClass[];
  onlyInSupabase: ComparableClass[];
  mismatched: Array<{
    id: string;
    sheets: Pick<ComparableClass, 'name' | 'gradeLevel'>;
    supabase: Pick<ComparableClass, 'name' | 'gradeLevel'>;
  }>;
  matches: boolean;
};

export function compareClasses(
  sheetsClasses: ComparableClass[],
  supabaseClasses: ComparableClass[],
): ClassComparison {
  const sheetsById = new Map(sheetsClasses.map((item) => [item.id, item]));
  const supabaseById = new Map(supabaseClasses.map((item) => [item.id, item]));
  const onlyInSheets = sheetsClasses.filter((item) => !supabaseById.has(item.id));
  const onlyInSupabase = supabaseClasses.filter((item) => !sheetsById.has(item.id));
  const mismatched = sheetsClasses.flatMap((sheetsClass) => {
    const supabaseClass = supabaseById.get(sheetsClass.id);
    if (!supabaseClass
      || (sheetsClass.name === supabaseClass.name && sheetsClass.gradeLevel === supabaseClass.gradeLevel)) {
      return [];
    }
    return [{
      id: sheetsClass.id,
      sheets: {name: sheetsClass.name, gradeLevel: sheetsClass.gradeLevel},
      supabase: {name: supabaseClass.name, gradeLevel: supabaseClass.gradeLevel},
    }];
  });

  return {
    sheetsCount: sheetsClasses.length,
    supabaseCount: supabaseClasses.length,
    onlyInSheets,
    onlyInSupabase,
    mismatched,
    matches: onlyInSheets.length === 0 && onlyInSupabase.length === 0 && mismatched.length === 0,
  };
}
