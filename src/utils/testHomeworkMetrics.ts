import type {DailyTask, StudyRecord, TaskTest} from '../types';
import {excludedMetricTaskIds, isStudyRecordIncludedInMetrics, isTaskIncludedInMetrics} from './taskMetricEligibility';
import {isSelfReportedTestHomework, testHomeworkProgress} from './testHomeworkProgress';

export function getTestHomeworkMetrics(tasks: DailyTask[], records: StudyRecord[]) {
  const work = new Map(records.filter((record) => !record.isDeleted).map((record) => [record.id, record]));
  const measured: {task: DailyTask; test: TaskTest; record: StudyRecord}[] = [];
  let total = 0;
  let completed = 0;
  let verifiedAssignments = 0;
  let assignments = 0;
  let unscored = 0;
  for (const task of tasks) {
    if (task.taskType !== 'TEST_TARGET' || !isTaskIncludedInMetrics(task)) continue;
    assignments++;
    if (task.verificationStatus === 'VERIFIED' && !isSelfReportedTestHomework(task)) verifiedAssignments++;
    const progress = testHomeworkProgress(task);
    total += progress.total;
    completed += progress.completed;
    for (const test of task.tests ?? []) {
      const submission = test.progress;
      if (test.origin !== 'ASSIGNED' || !submission || submission.withdrawn) continue;
      const hasScore = submission.correct != null && submission.incorrect != null && submission.blank != null;
      if (!hasScore) unscored++;
      const record = work.get(submission.studyRecordId);
      if (record && (hasScore || record.actualQuestionCount > 0) && record.studentId === task.studentId
          && record.dailyTaskId === task.id && record.subjectId === task.subjectId) {
        measured.push({task, test, record});
      }
    }
  }

  measured.sort((a, b) => a.record.recordDate.localeCompare(b.record.recordDate)
    || a.test.progress!.completedAt.localeCompare(b.test.progress!.completedAt)
    || a.record.id.localeCompare(b.record.id));
  const seen = new Set<string>();
  let questions = 0;
  let correct = 0;
  let measuredTotal = 0;
  const scored = new Set<string>();
  for (const {task, test, record} of measured) {
    const key = JSON.stringify([task.studentId, task.subjectId, test.resourceTestId]);
    if (!seen.has(key)) {
      seen.add(key);
      questions += record.actualQuestionCount;
    }
    if (test.progress?.correct != null && test.progress.incorrect != null && test.progress.blank != null && !scored.has(key)) {
      scored.add(key);
      correct += test.progress.correct;
      measuredTotal += test.questionCount;
    }
  }
  return {assignments, verifiedAssignments, total, completed, unscored, questions, correct, measuredTotal,
    repeats: measured.length - seen.size, accuracy: measuredTotal ? Math.round((correct / measuredTotal) * 100) : null};
}

export function legacyQuestionMetrics<T extends {id: string; taskType?: DailyTask['taskType']}, R extends {dailyTaskId?: string}>(
  tasks: T[], records: R[], scopedTasks: ReadonlyArray<T> = tasks,
) {
  const testIds = new Set(scopedTasks.filter((task) => task.taskType === 'TEST_TARGET').map((task) => task.id));
  return {
    tasks: tasks.filter((task) => !testIds.has(task.id)),
    records: records.filter((record) => !record.dailyTaskId || !testIds.has(record.dailyTaskId)),
  };
}

export function getSchoolYearQuestionTotals(tasks: DailyTask[], records: StudyRecord[], today: string) {
  const year = Number(today.slice(0, 4));
  const startYear = today < `${year}-09-01` ? year - 1 : year;
  const start = `${startYear}-09-01`;
  const excluded = excludedMetricTaskIds(tasks);
  const yearRecords = records.filter((record) => record.recordDate >= start && record.recordDate <= today
    && isStudyRecordIncludedInMetrics(record, excluded));
  const tests = getTestHomeworkMetrics(tasks, yearRecords).questions;
  const legacy = legacyQuestionMetrics(tasks, yearRecords).records
    .reduce((total, record) => total + record.actualQuestionCount, 0);
  return {academicYear: `${startYear}–${startYear + 1}`, total: tests + legacy};
}
