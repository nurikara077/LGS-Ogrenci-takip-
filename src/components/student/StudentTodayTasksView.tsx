import React, {useMemo, useState} from 'react';
import {BookOpen, Calendar, Check, CheckCircle2, PlusCircle} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {formatFullTurkishDate, getLocalToday} from '../../utils/dateUtils';
import {
  studentHomeworkScheduleEntries,
  type HomeworkAllocation,
  type HomeworkScheduleEntry,
} from '../../utils/homeworkSchedule';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import {StudyRecordModal} from './StudyRecordModal';
import {TestHomeworkProgress} from '../common/TestHomeworkProgress';
import {testHomeworkProgress} from '../../utils/testHomeworkProgress';

type SelectedEntry = Pick<HomeworkScheduleEntry, 'task' | 'allocation'> | null;

export const StudentTodayTasksView: React.FC = () => {
  const {
    currentUser,
    studentProfiles,
    dailyTasks,
    resources,
    subjects,
    getTaskRealization,
  } = useApp();
  const currentStudent = studentProfiles.find((profile) => profile.userId === currentUser.id);
  const studentId = currentStudent?.id;
  const today = getLocalToday();
  const [selectedEntry, setSelectedEntry] = useState<SelectedEntry>(null);

  const todayEntries = useMemo(() => {
    return studentHomeworkScheduleEntries(dailyTasks, studentId, today, today);
  }, [dailyTasks, studentId, today]);

  const allocationProgress = (taskId: string, allocation?: HomeworkAllocation) => {
    const realization = getTaskRealization(taskId);
    if (!allocation) return {completed: 0, total: 0};
    const solvedPages = new Set(realization.solvedPages || []);
    let completed = 0;
    for (let page = allocation.startPage; page <= allocation.endPage; page += 1) {
      if (solvedPages.has(page)) completed += 1;
    }
    return {completed, total: allocation.pageCount};
  };

  const isEntryComplete = (entry: HomeworkScheduleEntry) => {
    const realization = getTaskRealization(entry.task.id);
    if (entry.task.isCompleted || realization.verificationStatus === 'VERIFIED') return true;
    if (!entry.allocation) return false;
    const progress = allocationProgress(entry.task.id, entry.allocation);
    return progress.total > 0 && progress.completed === progress.total;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Bugünkü Görevlerim</h1>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Haftalık programından yalnızca bugün yapman gereken çalışmalar burada gösterilir.
          </p>
        </div>
        <div className="text-xs text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span><strong className="text-slate-800">{formatFullTurkishDate(today)}</strong></span>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden" aria-labelledby="today-tasks-title">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 id="today-tasks-title" className="font-bold text-slate-900 text-base">Bugünün çalışma planı</h2>
            <p className="mt-0.5 text-xs text-slate-500">Haftalık program ile aynı günlük dağılım kullanılır.</p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            {todayEntries.length} görev
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {todayEntries.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="font-semibold text-slate-700">Bugün yapılacak görev bulunmuyor.</p>
              <p className="text-xs text-slate-400 mt-1">Haftalık programında bugün için planlanmış bir çalışma yok.</p>
            </div>
          ) : todayEntries.map((entry) => {
            const {task, allocation} = entry;
            const resource = resources.find((item) => item.id === task.resourceId);
            const subject = subjects.find((item) => item.id === task.subjectId);
            const realization = getTaskRealization(task.id);
            const verified = realization.verificationStatus === 'VERIFIED';
            const submitted = task.isCompleted && realization.verificationStatus !== 'REJECTED';
            const entryComplete = isEntryComplete(entry);
            const progress = allocationProgress(task.id, allocation);
            const completedPages = verified || submitted ? progress.total : progress.completed;
            const testProgress = task.taskType === 'TEST_TARGET' ? testHomeworkProgress(task) : undefined;
            const progressPercent = testProgress ? testProgress.percent : allocation && progress.total > 0
              ? Math.round(completedPages / progress.total * 100)
              : task.targetQuestionCount && task.targetQuestionCount > 0
                ? Math.min(100, Math.round((realization.actualQuestions / task.targetQuestionCount) * 100))
                : (entryComplete ? 100 : 0);
            const statusLabel = verified
              ? 'Tamamlandı'
              : submitted
                ? 'Öğretmen Onayı Bekliyor'
                : entryComplete
                  ? 'Günlük Hedef Yapıldı'
                  : 'Yapılacak';
            const statusClasses = submitted && !verified
              ? 'bg-amber-100 text-amber-800 border-amber-300'
              : entryComplete
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'bg-slate-100 text-slate-700 border-slate-200';

            return (
              <article
                key={`${task.id}:${entry.date}:${allocation?.startPage ?? 'task'}`}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  entryComplete ? 'bg-emerald-50/20' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2.5 py-0.5 rounded-md text-xs font-bold text-white"
                      style={{backgroundColor: subject?.colorHex || '#10B981'}}
                    >
                      {subject?.name || 'Genel'}
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {resource ? getResourceDisplayName(resource) : task.description || 'Ödev Görevi'}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusClasses}`}>
                      {entryComplete && !submitted && <Check className="w-3 h-3" />}
                      {statusLabel}
                    </span>
                  </div>

                  {allocation ? (
                    <div className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900">
                      Bugünün hedefi: Sayfa {allocation.startPage} - {allocation.endPage}
                      <span className="ml-1 text-xs font-medium text-blue-700">({allocation.pageCount} sayfa)</span>
                    </div>
                  ) : task.description ? (
                    <p className="text-sm font-medium text-slate-800">{task.description}</p>
                  ) : null}

                  <TestHomeworkProgress task={task} />
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {task.dueDate && <span>Kontrol günü: <strong className="text-slate-700">{task.dueDate}</strong></span>}
                    {allocation && <span>İlerleme: <strong className="text-slate-700">{completedPages}/{progress.total} sayfa</strong></span>}
                    {!allocation && task.targetQuestionCount ? (
                      <span>Hedef: <strong className="text-slate-700">{task.targetQuestionCount} soru</strong></span>
                    ) : null}
                  </div>
                  <div className="h-1.5 max-w-sm overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${progressPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
                      style={{width: `${progressPercent}%`}}
                    />
                  </div>
                </div>

                <div className="shrink-0">
                  {task.taskType === 'TEST_TARGET' && !verified ? (
                    <button type="button" onClick={() => setSelectedEntry({task, allocation})}
                      className="rounded-xl bg-blue-700 px-3 py-2 text-sm text-white">
                      Ödev teslimi
                    </button>
                  ) : entryComplete ? (
                    <span className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border ${
                      submitted && !verified
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {statusLabel}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedEntry({task, allocation})}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      {allocation ? 'Günlük Çalışmayı Kaydet' : 'Ödevi Yaptım'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <StudyRecordModal
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        task={selectedEntry?.task ?? null}
        plannedPages={selectedEntry?.allocation}
      />
    </div>
  );
};
