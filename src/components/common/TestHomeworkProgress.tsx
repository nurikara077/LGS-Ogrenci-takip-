import type {DailyTask} from '../../types';
import {isSelfReportedTestHomework} from '../../utils/testHomeworkProgress';

export function TestHomeworkProgress({task}: {task: DailyTask}) {
  const tests = task.tests ?? [];
  if (!tests.length) return null;
  const submitted = tests.flatMap(({progress}) => progress && !progress.withdrawn ? [progress] : []);
  const solved = submitted.reduce((total, score) => total + (score.actualQuestionCount
    ?? (score.correct ?? 0) + (score.incorrect ?? 0)), 0);
  const questionCount = tests.reduce((total, test) => total + test.questionCount, 0);
  return <div className="space-y-1 text-sm">
    <p className="font-medium">{task.taskType === 'TEST_TARGET'
      ? `${solved} / ${questionCount} soru çözüldü · ${submitted.length} / ${tests.length} test teslim edildi`
      : 'Doğrulanan tarihsel test eşleştirmesi'}</p>
    {isSelfReportedTestHomework(task)
      && <p className="text-slate-600">Öğrenci tamamladığını bildirdi.</p>}
    <ul className="space-y-1">
      {tests.map((test) => <li key={test.id}>{[test.unitName, test.topicName, `Test ${test.testNumber}`].filter(Boolean).join(' · ')} · {test.questionCount} soru
        {test.startPage != null && test.endPage != null ? ` · s. ${test.startPage}–${test.endPage}` : ''}
        {test.progress && !test.progress.withdrawn && test.progress.correct != null
          ? ` · ${test.progress.correct}D / ${test.progress.incorrect}Y / ${test.progress.blank}B` : ''}</li>)}
    </ul>
  </div>;
}
