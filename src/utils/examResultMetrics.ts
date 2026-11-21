import type {ExamSubjectKey, StudentExamResult, StudentExamResultSubject} from '../types';
import {getExamSubjectKey} from './examResultSubjects.js';

export const LGS_EXAM_SUBJECTS: Array<{
  key: ExamSubjectKey;
  label: string;
  questionCount: number;
}> = [
  {key: 'turkish', label: 'Türkçe', questionCount: 20},
  {key: 'social', label: 'İnkılap Tarihi', questionCount: 10},
  {key: 'religion', label: 'Din Kültürü', questionCount: 10},
  {key: 'english', label: 'İngilizce', questionCount: 10},
  {key: 'math', label: 'Matematik', questionCount: 20},
  {key: 'science', label: 'Fen Bilimleri', questionCount: 20},
];

const QUESTION_COUNTS = new Map(LGS_EXAM_SUBJECTS.map(({key, questionCount}) => [key, questionCount]));
const SUBJECT_ORDER = new Map(LGS_EXAM_SUBJECTS.map(({key}, index) => [key, index]));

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
  totalNet: number | null;
  totalQuestions: number;
  successPercent: number | null;
  hasInvalidOrMissingScores: boolean;
};

function isNonNegativeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function netScore(correct: number, incorrect: number): number | null {
  if (!isNonNegativeInteger(correct) || !isNonNegativeInteger(incorrect)) return null;
  return correct - incorrect / 3;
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
      net,
    };
  }).sort((left, right) => {
    const leftOrder = left.key ? SUBJECT_ORDER.get(left.key) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    const rightOrder = right.key ? SUBJECT_ORDER.get(right.key) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || left.label.localeCompare(right.label, 'tr');
  });

  const seenKeys = new Set(mapped.flatMap((entry) => entry.key ? [entry.key] : []));
  const isComplete = seenKeys.size === LGS_EXAM_SUBJECTS.length
    && LGS_EXAM_SUBJECTS.every(({key}) => seenKeys.has(key))
    && mapped.length === LGS_EXAM_SUBJECTS.length;
  const hasInvalidOrMissingScores = !isComplete || mapped.some((entry) =>
    entry.net === null || entry.blankCount === null);
  const totalNet = hasInvalidOrMissingScores
    ? null
    : Math.round(mapped.reduce((total, entry) => total + (entry.net ?? 0), 0) * 100) / 100;
  const totalQuestions = LGS_EXAM_SUBJECTS.reduce((total, subject) => total + subject.questionCount, 0);
  const totalCorrect = hasInvalidOrMissingScores
    ? null
    : mapped.reduce((total, entry) => total + entry.subject.correct, 0);

  return {
    subjects: mapped,
    totalNet,
    totalQuestions,
    successPercent: totalCorrect === null ? null : Math.round((totalCorrect / totalQuestions) * 1000) / 10,
    hasInvalidOrMissingScores,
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
