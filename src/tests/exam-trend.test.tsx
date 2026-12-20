import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { ExamTrend } from '../components/common/ExamTrend';
import { groupClassExams } from '../components/teacher/ClassExamReport';
import { examChanges } from '../utils/examResultMetrics';
import { averageExamSubjectNets, summarizeExamResults } from '../utils/examResultOverview';

const subjects = [
  'Türkçe',
  'Sosyal Bilgiler',
  'Din Kültürü ve Ahlak Bilgisi',
  'İngilizce',
  'Matematik',
  'Fen Bilimleri',
].map((subjectName) => ({ subjectName, subjectId: subjectName, correct: 5, incorrect: 0 }));
const first = { title: 'Test', examDate: '2026-01-01', id: 'a', importId: '1', createdAt: '', subjects };
const partial = { ...first, id: 'b', importId: '2', examDate: '2026-02-01', subjects: subjects.slice(4) };
const last = {
  ...first,
  id: 'c',
  importId: '3',
  examDate: '2026-03-01',
  subjects: subjects.map((s) => ({ ...s, correct: 6 })),
};
const results = [partial, last, first];

it('skips missing totals in cards and chronological charts', () => {
  expect([...examChanges(results)]).toEqual([['c', 6]]);
  const html = renderToStaticMarkup(<ExamTrend results={results} />);
  expect(html).toMatch(/01.01.2026.*01.03.2026/);
  expect(html).not.toContain('01.02.2026');
  expect(html.match(/<circle/g)).toHaveLength(2);
});
it('separates imports with identical titles and counts present subjects only', () => {
  const groups = groupClassExams([
    ...results,
    { ...partial, id: 'd', importId: '3', examDate: last.examDate },
  ]);
  expect(groups.map((g) => g.length)).toEqual([2, 1, 1]);
  expect(summarizeExamResults(groups[0]).averageNet).toBe(36);
  expect(averageExamSubjectNets(groups[0]).map((s) => s.count)).toEqual([1, 1, 1, 1, 2, 2]);
});
