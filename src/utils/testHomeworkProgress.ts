import type {DailyTask} from '../types';

export function isSelfReportedTestHomework(task: DailyTask) {
  return task.taskType === 'TEST_TARGET' && task.verificationNote === 'SELF_REPORTED_TEST_HOMEWORK';
}

export function testHomeworkProgress(task: DailyTask) {
  const tests = (task.tests ?? []).filter((test) => test.origin === 'ASSIGNED');
  const completed = tests.filter((test) => test.progress && !test.progress.withdrawn).length;
  return {
    total: tests.length,
    completed,
    percent: tests.length ? Math.round((completed / tests.length) * 100) : 0,
  };
}
