import {describe, expect, it} from 'vitest';
import type {StudentExamResult, StudentExamResultSubject} from '../types';
import {
  averageExamSubjectNets,
  buildExamResultView,
  filterExamResults,
  getExamAcademicYearOptions,
  getExamAcademicYearStart,
  summarizeExamResults,
} from './examResultOverview';

const subjectScores: StudentExamResultSubject[] = [
  {subjectId: 'turkish', subjectName: 'Türkçe', correct: 16, incorrect: 2},
  {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 8, incorrect: 1},
  {subjectId: 'religion', subjectName: 'Din Kültürü', correct: 8, incorrect: 1},
  {subjectId: 'english', subjectName: 'İngilizce', correct: 8, incorrect: 1},
  {subjectId: 'math', subjectName: 'Matematik', correct: 16, incorrect: 2},
  {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 16, incorrect: 2},
];

function exam(
  id: string,
  title: string,
  examDate: string,
  subjects: StudentExamResultSubject[] = subjectScores,
): StudentExamResult {
  return {
    id,
    importId: `import-${id}`,
    title,
    examDate,
    createdAt: `${examDate}T12:00:00.000Z`,
    subjects,
  };
}

describe('filtered result changes', () => {
  const scored = (title: string, date: string, math: number) => exam(title, title, date,
    subjectScores.map(s => ({...s, incorrect: 0, correct: s.subjectId === 'math' ? math : 6})));
  const results = [
    scored('Seri 2', '2026-09-01', 10),
    scored('Seri 1', '2026-08-31', 8),
    scored('Diğer', '2026-09-02', 16),
    scored('Seri 3', '2026-09-05', 18),
    scored('Seri hatalı', '2026-09-04', 21),
    exam('partial', 'Seri eksik', '2026-09-03', subjectScores.slice(4)),
  ];

  it('compares only visible complete results, skipping invalid and missing sessions', () => {
    const view = buildExamResultView(results, 'seri', '');
    expect(view.visibleResults.map(r => r.id)).toEqual(['Seri 3','Seri hatalı','partial','Seri 2','Seri 1']);
    expect([...view.changesByExamId]).toEqual([['Seri 2', 2], ['Seri 3', 8]]);
  });

  it('does not compare across academic years or outside combined filters', () => {
    expect([...buildExamResultView(results, '', '2026').changesByExamId]).toEqual([['Diğer', 6], ['Seri 3', 2]]);
    expect([...buildExamResultView(results, 'seri', '2026').changesByExamId]).toEqual([['Seri 3', 8]]);
  });

  it('clears differences for a single or empty result and restores the unfiltered baseline', () => {
    expect(buildExamResultView(results, 'Seri 3', '').changesByExamId.size).toBe(0);
    expect(buildExamResultView(results, 'yok', '').changesByExamId.size).toBe(0);
    expect(buildExamResultView(results, '', '').changesByExamId.get('Seri 3')).toBe(2);
  });
});

describe('exam result overview', () => {
  it('uses the September school-year boundary and lists available years newest first', () => {
    expect(getExamAcademicYearStart('2026-08-31')).toBe(2025);
    expect(getExamAcademicYearStart('2026-09-01')).toBe(2026);
    expect(getExamAcademicYearStart('2026-02-30')).toBeUndefined();
    expect(getExamAcademicYearOptions([
      exam('one', 'Birinci deneme', '2025-10-10'),
      exam('two', 'İkinci deneme', '2026-08-30'),
      exam('three', 'Üçüncü deneme', '2026-09-02'),
    ])).toEqual([
      {value: '2026', label: '2026-2027'},
      {value: '2025', label: '2025-2026'},
    ]);
  });

  it('filters by normalized exam name and school year while keeping newest-first order', () => {
    const results = [
      exam('october', 'Türkçe Denemesi', '2026-10-10'),
      exam('august', 'Türkçe Denemesi', '2026-08-20'),
      exam('november', 'Matematik Denemesi', '2026-11-10'),
    ];

    expect(filterExamResults(results, 'turkce', '2026').map(({id}) => id)).toEqual(['october']);
    expect(filterExamResults(results, '', '2025').map(({id}) => id)).toEqual(['august']);
    expect(filterExamResults(results, '', '').map(({id}) => id)).toEqual(['november', 'october', 'august']);
  });

  it('summarizes only exams with all six valid subject scores', () => {
    const first = exam('one', 'Birinci sınav', '2026-10-10');
    const second = exam('two', 'En yüksek sınav', '2026-11-10', subjectScores.map((subject, index) =>
      index === 0 ? {...subject, correct: 18} : subject));
    const invalid = exam('invalid', 'Geçersiz sınav', '2026-11-20', subjectScores.map((subject, index) =>
      index === 0 ? {...subject, correct: 20, incorrect: 1} : subject));

    const overview = summarizeExamResults([first, second, invalid]);
    expect(overview.totalExamCount).toBe(3);
    expect(overview.validExamCount).toBe(2);
    expect(overview.averageNet).toBeCloseTo(70, 2);
    expect(overview.averageSuccessPercent).toBeCloseTo(81.1, 1);
    expect(overview.highestNet).toBeCloseTo(71, 2);
    expect(overview.highestNetExamTitle).toBe('En yüksek sınav');
    expect(averageExamSubjectNets([invalid]).every(({averageNet}) => averageNet === null)).toBe(true);
    expect(summarizeExamResults([invalid])).toMatchObject({
      validExamCount: 0,
      averageNet: null,
      averageSuccessPercent: null,
      highestNet: null,
      highestNetExamTitle: null,
    });
  });

  it('keeps absent sessions out of their averages and counts a real zero net', () => {
    const complete = exam('complete', 'Tam sınav', '2026-10-12');
    const numericOnly = exam('numeric-only', 'Sayısal sınav', '2026-11-12', subjectScores
      .slice(-2).map((subject) => ({...subject, correct: 0, incorrect: 0})));
    const results = [complete, numericOnly];

    expect(summarizeExamResults(results)).toMatchObject({
      totalExamCount: 2,
      validExamCount: 1,
      sectionAverages: [
        {key: 'verbal', count: 1, averageNet: 38.33},
        {key: 'numeric', count: 2, averageNet: 15.33},
        {key: 'total', count: 1, averageNet: 69},
      ],
    });
    expect(averageExamSubjectNets(results).find(({key}) => key === 'math')?.averageNet).toBe(7.67);
    expect(averageExamSubjectNets([numericOnly]).find(({key}) => key === 'turkish')?.averageNet).toBeNull();
    expect(averageExamSubjectNets([numericOnly]).find(({key}) => key === 'math')?.averageNet).toBe(0);
    expect(summarizeExamResults([numericOnly]).sectionAverages).toEqual([
      {key: 'verbal', label: 'Sözel', averageNet: null, count: 0},
      {key: 'numeric', label: 'Sayısal', averageNet: 0, count: 1},
      {key: 'total', label: 'Toplam', averageNet: null, count: 0},
    ]);
  });
});
