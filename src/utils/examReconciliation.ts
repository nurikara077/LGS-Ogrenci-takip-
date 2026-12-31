import type {StudentExamResult} from '../types';
import {LGS_EXAM_SUBJECTS} from './examResultMetrics.js';
import {getExamSubjectKey} from './examResultSubjects.js';
import {lgsIssues, YKS_SECTIONS, type ExamSnapshot} from './teacherSchoolExams.js';

type Scope = {organizationId: string; studentId: string};
type Legacy = Scope & {results: readonly StudentExamResult[]};
type Current = ExamSnapshot & {organizationId: string};
type Mark = {correct: number; incorrect: number; questionCount: number | null};

function group<T extends {id: string}>(items: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    if (!item.id.trim()) throw Error('Sınav kimliği eksik');
    const list = groups.get(item.id) ?? [];
    list.push(item);
    groups.set(item.id, list);
  }
  return groups;
}

function compare(left: Mark | undefined, right: Mark | undefined, maximum: number) {
  if (!left || !right) return left ? 'legacy-only' : right ? 'current-only' : 'absent';
  return left.correct === right.correct && left.incorrect === right.incorrect
    && (left.questionCount ?? maximum) === (right.questionCount ?? maximum) ? 'match' : 'changed';
}

// Input must come from already authorized student scopes. Never join by name or date.
export function reconcileExamResults(legacy: Legacy, current: Current) {
  if (!legacy.organizationId.trim() || !legacy.studentId.trim()
    || legacy.organizationId !== current.organizationId || legacy.studentId !== current.studentId)
    throw Error('Öğrenci veya kurum kapsamı uyuşmuyor');
  if (current.results.some(r => (r.examType === 'LGS') !== (current.educationLevel === 'MIDDLE_SCHOOL')))
    throw Error('Sınav türü kademeye uymuyor');
  if (!Number.isSafeInteger(current.resultCount) || current.resultCount < current.results.length)
    throw Error('Geçersiz sonuç sayısı');
  const truncated = current.resultCount > current.results.length;
  const before = group(legacy.results);
  const after = group(current.results.filter(r => r.examType === 'LGS'));
  const lgs = [...new Set([...before.keys(), ...after.keys()])].map(id => {
    const left = before.get(id) ?? [], right = after.get(id) ?? [];
    const base = {id, examType: 'LGS' as const, importIds: left.map(r => r.importId)};
    if (left.length > 1 || right.length > 1) return {...base, status: 'duplicate', subjects: []};
    const old = left[0], next = right[0];
    const oldScores = (old?.subjects ?? []).map(s => ({
      ...s, section: s.subjectName, questionCount: s.questionCount ?? null,
    }));
    const scores = next?.scores ?? [];
    const issues = [...lgsIssues(oldScores), ...lgsIssues(scores)];
    if ((old && !oldScores.length) || (next && !scores.length)) issues.push('Boş sonuç');
    if (issues.length) return {...base, status: 'invalid', issues, subjects: []};
    const subjects = LGS_EXAM_SUBJECTS.map(({key, session, questionCount}) => {
      const previous = oldScores.find(s => getExamSubjectKey('', s.section) === key);
      const currentScore = scores.find(s => getExamSubjectKey('', s.section) === key);
      return {key, session, previous, current: currentScore,
        status: compare(previous, currentScore, questionCount)};
    });
    const status = !old ? 'current-only'
      : !next ? (truncated || current.educationLevel !== 'MIDDLE_SCHOOL' ? 'unconfirmed' : 'legacy-only')
      : old.examDate !== next.examDate || old.title !== next.title ? 'metadata-changed'
      : subjects.some(s => s.status !== 'match' && s.status !== 'absent') ? 'changed'
      : subjects.some(s => s.status === 'absent') ? 'partial' : 'match';
    return {...base, status, subjects};
  });
  const yks = current.results.flatMap(result => {
    const type = result.examType;
    if (type === 'LGS') return [];
    return [{id: result.id, examType: type, session: type, status: 'current-only' as const,
      subjects: result.scores.map(score => ({...score,
        label: YKS_SECTIONS[type].find(s => s.key === score.section)?.label}))}];
  });
  return {organizationId: current.organizationId, studentId: current.studentId, truncated, lgs, yks};
}
