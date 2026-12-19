export type EducationLevel = 'MIDDLE_SCHOOL' | 'HIGH_SCHOOL';

export function educationGrades(level: EducationLevel): readonly number[] {
  return level === 'HIGH_SCHOOL' ? [9, 10, 11, 12] : [5, 6, 7, 8];
}

export function isEducationLevel(value: unknown): value is EducationLevel {
  return value === 'MIDDLE_SCHOOL' || value === 'HIGH_SCHOOL';
}

export type EducationLevelSelection = {
  levels: EducationLevel[];
  activeLevel: EducationLevel | null;
};

export function resolveEducationLevelSelection(
  levels: EducationLevel[],
  selected: EducationLevel | undefined,
): EducationLevelSelection {
  const activeLevel = levels.length === 1
    ? levels[0]
    : selected && levels.includes(selected) ? selected : null;
  return { levels, activeLevel };
}
