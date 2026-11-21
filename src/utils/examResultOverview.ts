import type {ExamSubjectKey, StudentExamResult} from '../types';
import {
  calculateExamResultMetrics,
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
};

export type ExamSubjectAverage = {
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

function validResultMetrics(results: StudentExamResult[]) {
  return results.flatMap((result) => {
    const metrics = calculateExamResultMetrics(result.subjects);
    return metrics.totalNet === null || metrics.successPercent === null
      ? []
      : [{result, metrics}];
  });
}

export function summarizeExamResults(results: StudentExamResult[]): ExamResultOverview {
  const valid = validResultMetrics(results);
  if (valid.length === 0) {
    return {
      totalExamCount: results.length,
      validExamCount: 0,
      averageSuccessPercent: null,
      averageNet: null,
      highestNet: null,
      highestNetExamTitle: null,
    };
  }

  const first = valid[0];
  if (!first) {
    return {
      totalExamCount: results.length,
      validExamCount: 0,
      averageSuccessPercent: null,
      averageNet: null,
      highestNet: null,
      highestNetExamTitle: null,
    };
  }
  const highest = valid.slice(1).reduce((best, current) =>
    current.metrics.totalNet! > best.metrics.totalNet! ? current : best, first);
  return {
    totalExamCount: results.length,
    validExamCount: valid.length,
    averageSuccessPercent: Math.round(
      valid.reduce((sum, item) => sum + item.metrics.successPercent!, 0) / valid.length * 10,
    ) / 10,
    averageNet: Math.round(
      valid.reduce((sum, item) => sum + item.metrics.totalNet!, 0) / valid.length * 100,
    ) / 100,
    highestNet: highest.metrics.totalNet,
    highestNetExamTitle: highest.result.title,
  };
}

export function averageExamSubjectNets(results: StudentExamResult[]): ExamSubjectAverage[] {
  const valid = validResultMetrics(results);
  return LGS_EXAM_SUBJECTS.map((subject) => {
    const nets = valid.flatMap(({metrics}) => {
      const result = metrics.subjects.find((item) => item.key === subject.key)?.net;
      return result === undefined || result === null ? [] : [result];
    });
    return {
      key: subject.key,
      label: subject.label,
      questionCount: subject.questionCount,
      averageNet: nets.length === 0
        ? null
        : Math.round(nets.reduce((total, net) => total + net, 0) / nets.length * 100) / 100,
    };
  });
}
