import type {ExamSubjectKey, StudentExamResult} from '../types';
import {
  calculateExamResultMetrics,
  examChanges,
  EXAM_RESULT_SECTIONS,
  LGS_EXAM_SUBJECTS,
  sortExamResultsByDate,
} from './examResultMetrics.js';

export type ExamAcademicYearOption = {
  value: string;
  label: string;
};

export type ExamResultOverview = {
  totalExamCount: number;
  validExamCount: number;
  averageSuccessPercent: number | null;
  averageNet: number | null;
  highestNet: number | null;
  highestNetExamTitle: string | null;
  sectionAverages: Array<{
    key: (typeof EXAM_RESULT_SECTIONS)[number]['key'];
    label: string;
    averageNet: number | null;
    count: number;
  }>;
};

export type ExamSubjectAverage = {
  count: number;
  key: ExamSubjectKey;
  label: string;
  questionCount: number;
  averageNet: number | null;
};

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i');
}

export function getExamAcademicYearStart(examDate: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const lastDay = month >= 1 && month <= 12
    ? new Date(Date.UTC(year, month, 0)).getUTCDate()
    : 0;
  if (day < 1 || day > lastDay) return undefined;
  return month >= 9 ? year : year - 1;
}

export function getExamAcademicYearLabel(startYear: number): string {
  return `${startYear}-${startYear + 1}`;
}

export function getExamAcademicYearOptions(results: StudentExamResult[]): ExamAcademicYearOption[] {
  const years = [...new Set(results
    .map(({examDate}) => getExamAcademicYearStart(examDate))
    .filter((year): year is number => year !== undefined))]
    .sort((left, right) => right - left);
  return years.map((year) => ({value: String(year), label: getExamAcademicYearLabel(year)}));
}

export function buildExamResultView(results: StudentExamResult[], searchTerm: string, academicYear: string) {
  const visibleResults = filterExamResults(results, searchTerm, academicYear);
  return {visibleResults, changesByExamId: examChanges(visibleResults)};
}

export function filterExamResults(
  results: StudentExamResult[],
  searchTerm: string,
  academicYear: string,
): StudentExamResult[] {
  const normalizedSearch = normalizeSearch(searchTerm);
  return sortExamResultsByDate(results.filter((result) => {
    if (academicYear) {
      const startYear = getExamAcademicYearStart(result.examDate);
      if (startYear === undefined || String(startYear) !== academicYear) return false;
    }
    if (!normalizedSearch) return true;
    return normalizeSearch(`${result.title} ${result.examDate}`).includes(normalizedSearch);
  }));
}

function meanNet(nets: number[]): number | null {
  return nets.length ? Math.round(nets.reduce((sum, net) => sum + net, 0) / nets.length * 100) / 100 : null;
}

export function summarizeExamResults(results: StudentExamResult[]): ExamResultOverview {
  const calculated = results.map((result) => ({result, metrics: calculateExamResultMetrics(result.subjects)}));
  const sectionAverages = EXAM_RESULT_SECTIONS.map(({key, label}) => {
    const nets = calculated.flatMap(({metrics}) => {
      const net = metrics.sections[key].net;
      return net === null ? [] : [net];
    });
    return {key, label, averageNet: meanNet(nets), count: nets.length};
  });
  const valid = calculated.flatMap(({result, metrics}) =>
    metrics.totalNet === null || metrics.successPercent === null
      ? []
      : [{result, net: metrics.totalNet, successPercent: metrics.successPercent}],
  );
  const [first, ...remaining] = valid;
  if (!first) {
    return {
      totalExamCount: results.length,
      validExamCount: 0,
      averageSuccessPercent: null,
      averageNet: null,
      highestNet: null,
      highestNetExamTitle: null,
      sectionAverages,
    };
  }
  const highest = remaining.reduce((best, current) => current.net > best.net ? current : best, first);
  return {
    totalExamCount: results.length,
    validExamCount: valid.length,
    averageSuccessPercent: Math.round(
      valid.reduce((sum, item) => sum + item.successPercent, 0) / valid.length * 10,
    ) / 10,
    averageNet: sectionAverages.find(({key}) => key === 'total')?.averageNet ?? null,
    highestNet: highest.net,
    highestNetExamTitle: highest.result.title,
    sectionAverages,
  };
}

export function averageExamSubjectNets(results: StudentExamResult[]): ExamSubjectAverage[] {
  const valid = results.map((result) => calculateExamResultMetrics(result.subjects))
    .filter(({hasInvalidScores}) => !hasInvalidScores);
  return LGS_EXAM_SUBJECTS.map((subject) => {
    const nets = valid.flatMap(({subjects}) => {
      const result = subjects.find((item) => item.key === subject.key)?.net;
      return result === undefined || result === null ? [] : [result];
    });
    return {
      key: subject.key,
      label: subject.label,
      questionCount: subject.questionCount,
      averageNet: meanNet(nets),
      count: nets.length,
    };
  });
}
