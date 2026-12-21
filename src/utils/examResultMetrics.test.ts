import {describe, expect, it} from 'vitest';
import type {StudentExamResult, StudentExamResultSubject} from '../types';
import {calculateExamResultChange, calculateExamResultMetrics, sortExamResultsByDate} from './examResultMetrics';

const subjects: StudentExamResultSubject[] = [
  {subjectId: 'turkish', subjectName: 'Türkçe', correct: 18, incorrect: 1},
  {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 9, incorrect: 1},
  {subjectId: 'religion', subjectName: 'Din Kültürü ve Ahlak Bilgisi', correct: 8, incorrect: 0},
  {subjectId: 'english', subjectName: 'İngilizce', correct: 7, incorrect: 1},
  {subjectId: 'math', subjectName: 'Matematik', correct: 17, incorrect: 2},
  {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 18, incorrect: 1},
];

function result(
  id: string,
  examDate: string,
  createdAt: string,
  scoreSubjects: StudentExamResultSubject[] = subjects,
): StudentExamResult {
  return {id, importId: `import-${id}`, title: id, examDate, createdAt, subjects: scoreSubjects};
}

describe('LGS exam result metrics', () => {
  it('calculates blanks from the LGS question counts and nets from D/Y scores', () => {
    const metrics = calculateExamResultMetrics(subjects);

    expect(metrics.totalQuestions).toBe(90);
    expect(metrics.totalNet).toBe(75);
    expect(metrics.successPercent).toBeCloseTo(85.6, 1);
    expect(metrics.subjects.map(({label, blankCount}) => [label, blankCount])).toEqual([
      ['Türkçe', 1],
      ['İnkılap Tarihi', 0],
      ['Din Kültürü', 2],
      ['İngilizce', 2],
      ['Matematik', 1],
      ['Fen Bilimleri', 1],
    ]);
  });

  it('does not invent blank counts or totals when scores exceed a subject limit', () => {
    const invalid = subjects.map((subject, index) => index === 0
      ? {...subject, correct: 20, incorrect: 1}
      : subject);
    const metrics = calculateExamResultMetrics(invalid);

    expect(metrics.subjects[0].blankCount).toBeNull();
    expect(metrics.subjects[0].net).toBeNull();
    expect(metrics.hasInvalidOrMissingScores).toBe(true);
    expect(metrics.totalNet).toBeNull();
    expect(metrics.successPercent).toBeNull();
  });

  it('reports a valid numeric net independently of an absent verbal session', () => {
    const partial = [
      {...subjects[4], correct: 2, incorrect: 8},
      {...subjects[5], correct: 8, incorrect: 12},
    ];
    const metrics = calculateExamResultMetrics(partial);
    expect(metrics.sections).toEqual({
      verbal: {net: null, questionCount: 50, successPercent: null, status: 'absent'},
      numeric: {net: expect.closeTo(3.33, 2), questionCount: 40, successPercent: 25, status: 'complete'},
      total: {net: null, questionCount: 90, successPercent: null, status: 'incomplete'},
    });
    expect(metrics.hasInvalidScores).toBe(false);
  });

  it('sorts exams newest first and calculates changes only from valid complete results', () => {
    const older = result('older', '2026-10-10', '2026-10-10T12:00:00Z');
    const newer = result('newer', '2026-11-10', '2026-11-10T12:00:00Z', [
      ...subjects.slice(0, 5),
      {...subjects[5], correct: 19},
    ]);

    expect(sortExamResultsByDate([older, newer]).map(({id}) => id)).toEqual(['newer', 'older']);
    expect(calculateExamResultChange(newer, older)).toBe(1);
    expect(calculateExamResultChange(older, result('invalid', '2026-09-10', '2026-09-10T12:00:00Z', [])))
      .toBeNull();
  });
});
