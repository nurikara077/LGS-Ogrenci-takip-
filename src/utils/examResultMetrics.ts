import type {ExamSubjectKey, StudentExamResult, StudentExamResultSubject} from '../types';
import {getExamSubjectKey} from './examResultSubjects.js';

export const LGS_EXAM_SUBJECTS: Array<{
  key: ExamSubjectKey;
  label: string;
  questionCount: number;
  session: 'verbal' | 'numeric';
}> = [
  {key: 'turkish', label: 'Türkçe', questionCount: 20, session: 'verbal'},
  {key: 'social', label: 'İnkılap Tarihi', questionCount: 10, session: 'verbal'},
  {key: 'religion', label: 'Din Kültürü', questionCount: 10, session: 'verbal'},
  {key: 'english', label: 'İngilizce', questionCount: 10, session: 'verbal'},
  {key: 'math', label: 'Matematik', questionCount: 20, session: 'numeric'},
  {key: 'science', label: 'Fen Bilimleri', questionCount: 20, session: 'numeric'},
];

export const EXAM_RESULT_SECTIONS = [
  {key: 'verbal', label: 'Sözel'},
  {key: 'numeric', label: 'Sayısal'},
  {key: 'total', label: 'Toplam'},
] as const;

const QUESTION_COUNTS = new Map(LGS_EXAM_SUBJECTS.map(({key, questionCount}) => [key, questionCount]));
const SUBJECT_ORDER = new Map(LGS_EXAM_SUBJECTS.map(({key}, index) => [key, index]));
const VERBAL_SUBJECTS = LGS_EXAM_SUBJECTS.filter(({session}) => session === 'verbal');
const NUMERIC_SUBJECTS = LGS_EXAM_SUBJECTS.filter(({session}) => session === 'numeric');

export type ExamResultSubjectMetrics = {
  subject: StudentExamResultSubject;
  key?: ExamSubjectKey;
  label: string;
  questionCount?: number;
  blankCount: number | null;
  net: number | null;
};

export type ExamResultMetrics = {
  subjects: ExamResultSubjectMetrics[];
  sections: Record<(typeof EXAM_RESULT_SECTIONS)[number]['key'], ExamResultSectionMetrics>;
  totalNet: number | null;
  totalQuestions: number;
  successPercent: number | null;
  hasInvalidOrMissingScores: boolean;
  hasInvalidScores: boolean;
};

type ExamResultSectionMetrics = {
  net: number | null;
  questionCount: number;
  successPercent: number | null;
  status: 'complete' | 'absent' | 'incomplete';
};

function isNonNegativeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function netScore(correct: number, incorrect: number): number | null {
  if (!isNonNegativeInteger(correct) || !isNonNegativeInteger(incorrect)) return null;
  return correct - incorrect / 3;
}

function sectionMetrics(
  subjects: ExamResultSubjectMetrics[],
  expected: typeof LGS_EXAM_SUBJECTS,
): ExamResultSectionMetrics {
  const questions = expected.reduce((sum, subject) => sum + subject.questionCount, 0);
  const hasAllScores = subjects.length === expected.length
    && expected.every(({key}) => subjects.some((subject) => subject.key === key))
    && subjects.every(({net, blankCount}) => net !== null && blankCount !== null);
  return {
    questionCount: questions,
    net: hasAllScores
      ? subjects.reduce((sum, subject) => sum + (subject.net ?? 0), 0)
      : null,
    successPercent: hasAllScores
      ? Math.round(subjects.reduce((sum, {subject}) => sum + subject.correct, 0) / questions * 1000) / 10
      : null,
    status: hasAllScores ? 'complete' : subjects.length === 0 ? 'absent' : 'incomplete',
  };
}

export function calculateExamResultMetrics(
  subjects: StudentExamResultSubject[],
): ExamResultMetrics {
  const mapped = subjects.map((subject) => {
    const key = getExamSubjectKey('', subject.subjectName);
    const questionCount = key ? QUESTION_COUNTS.get(key) : undefined;
    const net = netScore(subject.correct, subject.incorrect);
    const blankCount = questionCount !== undefined
      && net !== null
      && subject.correct + subject.incorrect <= questionCount
      ? questionCount - subject.correct - subject.incorrect
      : null;
    return {
      subject,
      ...(key ? {key} : {}),
      label: key ? LGS_EXAM_SUBJECTS.find((entry) => entry.key === key)?.label ?? subject.subjectName : subject.subjectName,
      ...(questionCount !== undefined ? {questionCount} : {}),
      blankCount,
      net: blankCount === null ? null : net,
    };
  }).sort((left, right) => {
    const leftOrder = left.key ? SUBJECT_ORDER.get(left.key) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    const rightOrder = right.key ? SUBJECT_ORDER.get(right.key) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || left.label.localeCompare(right.label, 'tr');
  });

  const sections = {
    verbal: sectionMetrics(mapped.filter((entry) => VERBAL_SUBJECTS.some(({key}) => key === entry.key)), VERBAL_SUBJECTS),
    numeric: sectionMetrics(mapped.filter((entry) => NUMERIC_SUBJECTS.some(({key}) => key === entry.key)), NUMERIC_SUBJECTS),
    total: sectionMetrics(mapped, LGS_EXAM_SUBJECTS),
  };
  const hasInvalidScores = new Set(mapped.map(({key}) => key)).size !== mapped.length
    || mapped.some(({key, net, blankCount}) => !key || net === null || blankCount === null);

  return {
    subjects: mapped,
    sections,
    totalNet: sections.total.net === null ? null : Math.round(sections.total.net * 100) / 100,
    totalQuestions: sections.total.questionCount,
    successPercent: sections.total.successPercent,
    hasInvalidOrMissingScores: sections.total.status !== 'complete',
    hasInvalidScores,
  };
}

export function sortExamResultsByDate(results: StudentExamResult[]): StudentExamResult[] {
  return [...results].sort((left, right) =>
    right.examDate.localeCompare(left.examDate)
    || right.createdAt.localeCompare(left.createdAt));
}

export function calculateExamResultChange(current: StudentExamResult, previous: StudentExamResult): number | null {
  const currentNet = calculateExamResultMetrics(current.subjects).totalNet;
  const previousNet = calculateExamResultMetrics(previous.subjects).totalNet;
  if (currentNet === null || previousNet === null) return null;
  return Math.round((currentNet - previousNet) * 100) / 100;
}

export function examChanges(results: StudentExamResult[]) {
  const changes = new Map<string, number | null>();
  let previous: StudentExamResult | undefined;
  for (const result of sortExamResultsByDate(results).reverse()) {
    if (calculateExamResultMetrics(result.subjects).totalNet === null) continue;
    if (previous) changes.set(result.id, calculateExamResultChange(result, previous));
    previous = result;
  }
  return changes;
}
