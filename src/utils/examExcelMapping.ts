import type {ExamExcelMapping, ExamExcelSubjectColumnMapping} from './okulistikExcelParser';
import type {ExamSubjectKey} from '../types';

const REQUIRED_SUBJECT_KEYS: ExamSubjectKey[] = [
  'turkish',
  'social',
  'religion',
  'english',
  'math',
  'science',
];

export function hasCompleteExamExcelMapping(mapping: ExamExcelMapping | null | undefined): boolean {
  if (!mapping?.sheetName
    || !mapping.studentNumberColumn
    || !mapping.studentNameColumn) return false;

  const columns = [
    mapping.studentNumberColumn,
    mapping.studentNameColumn,
    ...(mapping.classNameColumn !== undefined ? [mapping.classNameColumn] : []),
  ];

  for (const key of REQUIRED_SUBJECT_KEYS) {
    const subject: ExamExcelSubjectColumnMapping | undefined = mapping.subjects[key];
    const hasCombined = typeof subject?.combined === 'number';
    const hasSplit = typeof subject?.correct === 'number' && typeof subject?.incorrect === 'number';
    if (hasCombined === hasSplit) return false;
    if (hasCombined) {
      if (typeof subject?.combined !== 'number') return false;
      columns.push(subject.combined);
    } else {
      if (typeof subject?.correct !== 'number' || typeof subject.incorrect !== 'number') return false;
      columns.push(subject.correct, subject.incorrect);
    }
  }

  return new Set(columns).size === columns.length;
}

export function shouldShowExamExcelMappingEditor(
  mapping: ExamExcelMapping | null | undefined,
  showManually: boolean,
  hasUnambiguousAutoMapping: boolean,
): boolean {
  return showManually || !hasCompleteExamExcelMapping(mapping) || !hasUnambiguousAutoMapping;
}

export function shouldShowExamExcelMappingEditButton(
  mapping: ExamExcelMapping | null | undefined,
  showManually: boolean,
  hasUnambiguousAutoMapping: boolean,
): boolean {
  return !showManually && hasCompleteExamExcelMapping(mapping) && hasUnambiguousAutoMapping;
}
