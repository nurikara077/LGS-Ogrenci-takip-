import {describe, expect, it} from 'vitest';
import {
  hasCompleteExamExcelMapping,
  shouldShowExamExcelMappingEditor,
  shouldShowExamExcelMappingEditButton,
} from './examExcelMapping';
import type {ExamExcelMapping} from './okulistikExcelParser';

function completeMapping(): ExamExcelMapping {
  return {
    sheetName: 'Sonuçlar',
    headerRow: 2,
    headerHeight: 1,
    studentNumberColumn: 1,
    studentNameColumn: 2,
    classNameColumn: 3,
    subjects: {
      turkish: {correct: 4, incorrect: 5},
      social: {correct: 6, incorrect: 7},
      religion: {correct: 8, incorrect: 9},
      english: {correct: 10, incorrect: 11},
      math: {correct: 12, incorrect: 13},
      science: {correct: 14, incorrect: 15},
    },
  };
}

describe('hasCompleteExamExcelMapping', () => {
  it('accepts a complete mapping with separate correct and incorrect columns', () => {
    expect(hasCompleteExamExcelMapping(completeMapping())).toBe(true);
  });

  it('accepts combined correct/incorrect columns for each subject', () => {
    const mapping = completeMapping();
    mapping.subjects = {
      turkish: {combined: 4},
      social: {combined: 5},
      religion: {combined: 6},
      english: {combined: 7},
      math: {combined: 8},
      science: {combined: 9},
    };

    expect(hasCompleteExamExcelMapping(mapping)).toBe(true);
  });

  it('accepts a classless mapping while keeping student number, name, and all subjects required', () => {
    const mapping = completeMapping();
    mapping.classNameColumn = undefined;
    expect(hasCompleteExamExcelMapping(mapping)).toBe(true);

    mapping.studentNumberColumn = undefined;
    expect(hasCompleteExamExcelMapping(mapping)).toBe(false);
  });

  it('allows an omitted class column but requires every subject and rejects ambiguous or reused columns', () => {
    const missingClass = completeMapping();
    missingClass.classNameColumn = undefined;
    expect(hasCompleteExamExcelMapping(missingClass)).toBe(true);

    const missingSubject = completeMapping();
    missingSubject.subjects.science = {};
    expect(hasCompleteExamExcelMapping(missingSubject)).toBe(false);

    const ambiguousSubject = completeMapping();
    ambiguousSubject.subjects.math = {combined: 12, correct: 12, incorrect: 13};
    expect(hasCompleteExamExcelMapping(ambiguousSubject)).toBe(false);

    const reusedColumn = completeMapping();
    reusedColumn.subjects.science = {correct: 14, incorrect: 3};
    expect(hasCompleteExamExcelMapping(reusedColumn)).toBe(false);
  });

  it('hides the editor after complete automatic detection and keeps an explicit edit action', () => {
    const mapping = completeMapping();
    expect(shouldShowExamExcelMappingEditor(mapping, false, true)).toBe(false);
    expect(shouldShowExamExcelMappingEditButton(mapping, false, true)).toBe(true);
    expect(shouldShowExamExcelMappingEditor(mapping, true, true)).toBe(true);
    expect(shouldShowExamExcelMappingEditButton(mapping, true, true)).toBe(false);
  });

  it('shows the editor for incomplete mappings and ambiguous sheets', () => {
    const mapping = completeMapping();
    mapping.subjects.science = {};
    expect(shouldShowExamExcelMappingEditor(mapping, false, false)).toBe(true);
    expect(shouldShowExamExcelMappingEditor(completeMapping(), false, false)).toBe(true);
    expect(shouldShowExamExcelMappingEditButton(completeMapping(), false, false)).toBe(false);
  });
});
