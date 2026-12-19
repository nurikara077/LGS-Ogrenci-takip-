import {distributeHomework, hasHomeworkPages, studentHomeworkScheduleEntries} from '../../utils/homeworkSchedule';
import { getLocalToday, formatFullTurkishDate } from '../../utils/dateUtils';
import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { DailyTask } from '../../types';
import { 
  CheckCircle2, 
  Calendar, 
  BookOpen, 
  AlertTriangle, 
  Check, 
  PlusCircle, 
  Filter,
  Search
} from 'lucide-react';
import { StudyRecordModal } from './StudyRecordModal';
import {TestHomeworkProgress} from '../common/TestHomeworkProgress';
import {testHomeworkProgress} from '../../utils/testHomeworkProgress';

interface StudentTasksViewProps {
  // Optional filter to pre-select on mount (e.g. navigating here from an overdue-tasks badge/notification)
  initialFilter?: 'ALL' | 'TODAY' | 'OVERDUE' | 'COMPLETED' | 'PENDING_APPROVAL';
}

export const StudentTasksView: React.FC<StudentTasksViewProps> = ({ initialFilter }) => {
  const { 
    currentUser, 
    studentProfiles, 
    dailyTasks, 
    classTaskExemptions,
    resources, 
    subjects,
    getTaskRealization,
    isTaskActiveOnDate,
    isTaskOverdue
  } = useApp();

  const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
  const studentId = currentStudent?.id;
  const todayStr = getLocalToday();

  // Filters: 'ALL' | 'TODAY' | 'OVERDUE' | 'COMPLETED' | 'PENDING_APPROVAL'
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'TODAY' | 'OVERDUE' | 'COMPLETED' | 'PENDING_APPROVAL'>(initialFilter || 'ALL');

  // Apply a requested initial filter (e.g. from the overdue-tasks badge navigation)
  useEffect(() => {
    setActiveFilter(initialFilter || 'ALL');
  }, [initialFilter]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('ALL');

  // Study record modal state
  const [selectedTaskForRecord, setSelectedTaskForRecord] = useState<DailyTask | null>(null);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);

  // Student's tasks
  const myTasks = useMemo(() => {
    return studentId ? dailyTasks.filter((t) =>
      t.studentId === studentId && !t.isDeleted && !t.isPreJoinExempt) : [];
  }, [dailyTasks, studentId]);
  const myPreJoinTasks = useMemo(() => studentId
    ? dailyTasks.filter((task) => task.studentId === studentId && !task.isDeleted && task.isPreJoinExempt)
    : [], [dailyTasks, studentId]);
  const myPreJoinExemptions = (classTaskExemptions ?? []).filter((item) => item.studentId === studentId);

  const todayEntries = useMemo(
    () => studentHomeworkScheduleEntries(dailyTasks, studentId, todayStr, todayStr),
    [dailyTasks, studentId, todayStr],
  );
  const todayEntryByTaskId = useMemo(
    () => new Map(todayEntries.map((entry) => [entry.task.id, entry])),
    [todayEntries],
  );

  // Counts for filter pills
  const counts = useMemo(() => {
    let overdue = 0;
    let completed = 0;
    let awaitingApproval = 0;

    myTasks.forEach((task) => {
      const calc = getTaskRealization(task.id);
      const isComp = calc.verificationStatus === 'VERIFIED';
      
      if (isComp) {
        completed++;
      } else if (task.isCompleted && calc.verificationStatus !== 'REJECTED') {
        awaitingApproval++;
      } else {
        if (isTaskOverdue(task, todayStr)) {
          overdue++;
        }

      }
    });

    return {
      all: myTasks.length,
      today: todayEntries.length,
      overdue,
      completed,
      awaitingApproval,
    };
  }, [myTasks, todayEntries, getTaskRealization, isTaskOverdue, todayStr]);

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return myTasks.filter((task) => {
      const calc = getTaskRealization(task.id);
      const isComp = calc.verificationStatus === 'VERIFIED';

      if (activeFilter === 'TODAY') {
        if (!todayEntryByTaskId.has(task.id)) return false;
      } else if (activeFilter === 'OVERDUE') {
        if (isComp || !isTaskOverdue(task, todayStr)) return false;
      } else if (activeFilter === 'PENDING_APPROVAL') {
        if (!task.isCompleted || calc.verificationStatus !== 'PENDING') return false;
      } else if (activeFilter === 'COMPLETED') {
        if (!isComp) return false;
      }

      if (selectedSubjectFilter !== 'ALL' && task.subjectId !== selectedSubjectFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const res = resources.find((r) => r.id === task.resourceId);
        const title = res?.title?.toLowerCase() || '';
        const desc = task.description?.toLowerCase() || '';
        if (!title.includes(q) && !desc.includes(q)) return false;
      }

      return true;
    }).sort((a, b) => {
      const priority = (task: DailyTask) => {
        const status = getTaskRealization(task.id).verificationStatus;
        if (status === 'VERIFIED') return 2;
        if (status === 'REJECTED' || !task.isCompleted) return 0;
        return 1;
      };
      return priority(a) - priority(b);
    });
  }, [myTasks, activeFilter, selectedSubjectFilter, searchQuery, resources, getTaskRealization, isTaskActiveOnDate, isTaskOverdue, todayEntryByTaskId, todayStr]);

  const handleOpenRecordModal = (task: DailyTask) => {
    setSelectedTaskForRecord(task);
    setIsRecordModalOpen(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Ödevlerim</h1>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Ödevini erken veya gecikmiş olsa da yaptım diye bildir. Öğretmenin onayladığında tamamlanmış sayılır.
          </p>
        </div>

        <div className="text-xs text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span>Bugün: <strong className="text-slate-800">{formatFullTurkishDate(todayStr)}</strong></span>
        </div>
      </div>

      {/* Filter Tabs */}
      {(myPreJoinTasks.length > 0 || myPreJoinExemptions.length > 0) && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-label="Katılım öncesi muaf ödevler">
          <h2 className="text-sm font-bold text-amber-900">Katılım Öncesi / Muaf</h2>
          <p className="mt-1 text-xs text-amber-800">
            Katılım öncesindeki sınıf çalışmaları muaf tutulur; performans ve gecikme hesaplarına dahil edilmez.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-amber-950">
            {myPreJoinExemptions.map((exemption) => {
              const resource = resources.find((item) => item.id === exemption.resourceId);
              const pages = exemption.startPage && exemption.endPage
                ? ` · Sayfa ${exemption.startPage}–${exemption.endPage}`
                : '';
              return (
                <li key={exemption.id}>
                  {getResourceDisplayName(resource)}{pages} · {formatFullTurkishDate(exemption.taskDate)}
                </li>
              );
            })}
            {myPreJoinTasks.map((task) => {
              const resource = resources.find((item) => item.id === task.resourceId);
              const pages = task.startPage && task.endPage ? ` · Sayfa ${task.startPage}–${task.endPage}` : '';
              return (
                <li key={task.id}>
                  {getResourceDisplayName(resource)}{pages} · {formatFullTurkishDate(task.taskDate)}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Filter Tabs */}
      {initialFilter !== 'OVERDUE' && <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: 'Tümü', count: counts.all },
          { id: 'TODAY', label: 'Bugün', count: counts.today },
          { id: 'OVERDUE', label: 'Gecikmiş', count: counts.overdue, alert: counts.overdue > 0 },
          { id: 'PENDING_APPROVAL', label: 'Onay Bekleyen', count: counts.awaitingApproval },
          { id: 'COMPLETED', label: 'Tamamlanan', count: counts.completed },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id as any)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
              activeFilter === tab.id
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeFilter === tab.id
                  ? 'bg-emerald-500 text-white'
                  : tab.alert
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>}

      {/* Search & Subject Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Ödev açıklaması veya kitap adı ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={selectedSubjectFilter}
            onChange={(e) => setSelectedSubjectFilter(e.target.value)}
            className="w-full sm:w-44 px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          >
            <option value="ALL">Tüm Dersler</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Task Cards Grid / List */}
      <div className="space-y-3">
        {filteredTasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="font-semibold text-slate-700">Seçili filtrede ödev bulunamadı.</p>
            <p className="text-xs text-slate-400 mt-1">Farklı bir filtre seçerek diğer ödevlerinizi kontrol edebilirsiniz.</p>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const res = resources.find((r) => r.id === task.resourceId);
            const sub = subjects.find((s) => s.id === task.subjectId);
            const calc = getTaskRealization(task.id);
            const schedule = distributeHomework(task);
            const todayAllocation = activeFilter === 'TODAY'
              ? todayEntryByTaskId.get(task.id)?.allocation
              : undefined;
            const startDate = task.startDate || task.taskDate;
            const dueDate = task.dueDate || task.taskDate;
            const isOverdue = isTaskOverdue(task, todayStr);
            const isCompleted = calc.verificationStatus === 'VERIFIED' || (task.isCompleted && calc.verificationStatus !== 'REJECTED');
            const pageTotal = todayAllocation?.pageCount
              ?? (hasHomeworkPages(task) ? Math.abs(task.endPage! - task.startPage!) + 1 : 0);
            const solvedPages = new Set(calc.solvedPages || []);
            const description = task.description
              || (todayAllocation ? '' : hasHomeworkPages(task) ? `Sayfa ${task.startPage} - ${task.endPage}` : '');
            const normalizedDescription = (task.description || '')
              .replace(/\s+/g, '')
              .replace(/[–—]/g, '-')
              .toLocaleLowerCase('tr-TR');
            const pageRangeInDescription = hasHomeworkPages(task)
              && normalizedDescription.includes(`${task.startPage}-${task.endPage}`);
            const completedPages = todayAllocation
              ? isCompleted
                ? pageTotal
                : Array.from(solvedPages).filter(
                    (page) => page >= todayAllocation.startPage && page <= todayAllocation.endPage,
                  ).length
              : Math.min(pageTotal, calc.solvedPagesCount || 0);
            const testProgress = task.taskType === 'TEST_TARGET' ? testHomeworkProgress(task) : undefined;
            const progressPercent = testProgress ? testProgress.percent : pageTotal
              ? Math.round(completedPages / pageTotal * 100)
              : task.targetQuestionCount && task.targetQuestionCount > 0
                ? Math.min(100, Math.round((calc.actualQuestions / task.targetQuestionCount) * 100))
                : (isCompleted ? 100 : 0);

            return (
              <div
                key={task.id}
                className={`bg-white rounded-2xl border p-5 transition-all shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isCompleted
                    ? 'border-slate-200 bg-slate-50/50'
                    : isOverdue
                    ? 'border-rose-200 bg-rose-50/30'
                    : 'border-slate-200 hover:border-emerald-300'
                }`}
              >
                {/* Left: Book & Scope Details */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2.5 py-0.5 rounded-md text-xs font-bold text-white"
                      style={{ backgroundColor: sub?.colorHex || '#10B981' }}
                    >
                      {sub?.name || 'Genel'}
                    </span>

                    <span className="font-bold text-slate-900 text-sm truncate">
                      {res ? getResourceDisplayName(res) : 'Serbest Çalışma'}
                    </span>

                    {/* Status Badge */}
                    {calc.verificationStatus === 'VERIFIED' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <Check className="w-3 h-3" />
                        Tamamlandı
                      </span>
                    ) : calc.verificationStatus === 'REJECTED' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                        Yapılmadı
                      </span>
                    ) : isOverdue ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 border border-rose-200">
                        <AlertTriangle className="w-3 h-3" />
                        Gecikmiş
                      </span>
                    ) : isCompleted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                        Öğretmen Onayı Bekliyor
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        Devam Ediyor
                      </span>
                    )}
                  </div>

                  {/* Task Description / Pages */}
                  {description && (
                    <div className="text-sm font-medium text-slate-800">
                      {description}
                    </div>
                  )}

                  {todayAllocation && (
                    <div className="text-sm font-medium text-slate-800">
                      Bugünün hedefi: Sayfa {todayAllocation.startPage} - {todayAllocation.endPage}
                    </div>
                  )}

                  {hasHomeworkPages(task) && schedule.length !== 1 && (
                    <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-slate-700">Günlük sayfa planı ({schedule.length} gün)</summary>
                      {schedule.length ? (
                        <ul className="mt-2 space-y-1">
                          {schedule.map(day => <li key={day.date}>{formatFullTurkishDate(day.date)}: Sayfa {day.startPage} - {day.endPage} ({day.pageCount} sayfa)</li>)}
                        </ul>
                      ) : <p className="mt-2">Kontrol gününden önce çalışma günü bulunmuyor. Öğretmeninizden tarihleri güncellemesini isteyiniz.</p>}
                      <p className="mt-2 text-slate-500">{task.dueDate ? `Kontrol günü: ${dueDate}. Bu güne çalışma dağıtılmaz.` : 'Kontrol tarihi belirtilmemiş.'}</p>
                    </details>
                  )}
                  <TestHomeworkProgress task={task} />
                  {/* Date Range & Target Info */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {startDate} - <strong className={isOverdue ? 'text-rose-600' : 'text-slate-900'}>{dueDate}</strong>
                    </span>

                    {hasHomeworkPages(task) && !todayAllocation && !pageRangeInDescription ? (
                      <span className="flex items-center gap-1 font-medium">
                        Sayfa: <strong>{task.startPage} - {task.endPage}</strong>
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Right: Progress & Action Button */}
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-bold text-slate-800">
                      {testProgress ? `${testProgress.completed} / ${testProgress.total} test`
                        : pageTotal ? `${completedPages} / ${pageTotal} sayfa` : `${calc.actualQuestions} / ${task.targetQuestionCount || 0} soru`}
                    </div>
                    <div className="w-24 bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          progressPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {calc.actualMinutes} dk kaydedildi
                    </div>
                  </div>

                  {task.taskType === 'TEST_TARGET' && calc.verificationStatus !== 'VERIFIED' && !task.isPreJoinExempt ? (
                    <button type="button" onClick={() => handleOpenRecordModal(task)} className="rounded-xl bg-blue-700 px-3 py-2 text-sm text-white">
                      Ödev teslimi
                    </button>
                  ) : isCompleted ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-xl border border-emerald-200 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>{calc.verificationStatus === 'VERIFIED' ? 'Tamamlandı' : 'Öğretmen Onayı Bekliyor'}</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => handleOpenRecordModal(task)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors shrink-0"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Ödevi Yaptım</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Study Record Modal */}
      {isRecordModalOpen && selectedTaskForRecord && (
        <StudyRecordModal
          isOpen={isRecordModalOpen}
          onClose={() => setIsRecordModalOpen(false)}
          task={selectedTaskForRecord}
        />
      )}
    </div>
  );
};
