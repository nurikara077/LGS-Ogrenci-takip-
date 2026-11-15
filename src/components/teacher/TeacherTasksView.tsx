import { getLocalToday } from '../../utils/dateUtils';
import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Check, 
  Search, 
  Plus, 
  BookOpen, 
  Calendar, 
  User,
  Filter
} from 'lucide-react';
import { TaskModal } from './TaskModal';
import {TaskApprovalSwitch} from '../common/TaskApprovalSwitch';
import {countTeacherOverdueTasks, getTeacherTaskDisplayStatus, isTeacherTaskOverdue} from '../../utils/teacherTaskStatus';
import {isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';

interface TeacherTasksViewProps {
  onSelectStudent?: (studentId: string) => void;
  initialFilter?: TeacherTasksFilter;
}

type TeacherTasksFilter = 'ALL' | 'IN_PROGRESS' | 'DUE_TODAY' | 'UPCOMING' | 'OVERDUE' | 'PENDING_VERIFICATION' | 'REJECTED';

export const TeacherTasksView: React.FC<TeacherTasksViewProps> = ({ onSelectStudent, initialFilter = 'ALL' }) => {
  const { 
    currentUser, 
    studentProfiles, 
    users, 
    resources, 
    getTeacherVisibleTasks,
    getTaskRealization,
    setDailyTaskApproval,
    getTeacherStudents,
    classes
  } = useApp();

  // Filters state
  const [activeFilter, setActiveFilter] = useState<TeacherTasksFilter>(initialFilter);
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentFilter, setSelectedStudentFilter] = useState<string>('ALL');

  // Modal states for Add & Edit
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [targetStudentId, setTargetStudentId] = useState<string>('');

  // Today reference date (matching mock platform timeline)
  const todayStr = getLocalToday();

  // Allowed students for this teacher
  const myStudents = getTeacherStudents(currentUser.id);

  // Strictly isolated tasks: only tasks created by this teacher
  const myTasks = getTeacherVisibleTasks(currentUser.id).filter(isTaskIncludedInMetrics);

  // Tab counts
  const counts = useMemo(() => {
    let inProgress = 0;
    let dueToday = 0;
    let upcoming = 0;
    const overdue = countTeacherOverdueTasks(myTasks, todayStr);
    let pendingVerification = 0;
    let rejected = 0;

    myTasks.forEach((task) => {
      const calc = getTaskRealization(task.id);
      const start = task.startDate || task.taskDate;
      const due = task.dueDate || task.taskDate;

      const displayStatus = getTeacherTaskDisplayStatus(task, todayStr);
      if (displayStatus === 'NOT_DONE') {
        rejected++;
      } else if (displayStatus === 'PENDING') {
        pendingVerification++;
      }

      if (!isTeacherTaskOverdue(task, todayStr)
        && !task.isCompleted && calc.verificationStatus !== 'VERIFIED') {
        if (due === todayStr) {
          dueToday++;
        } else if (due > todayStr && start <= todayStr) {
          inProgress++;
        } else if (start > todayStr) {
          upcoming++;
        }
      }
    });

    return {
      all: myTasks.length,
      inProgress,
      dueToday,
      upcoming,
      overdue,
      pendingVerification,
      rejected,
    };
  }, [myTasks, getTaskRealization, todayStr]);

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    const verificationPriority = new Map<string, number>();
    const filtered = myTasks.filter((task) => {
      const calc = getTaskRealization(task.id);
      const displayStatus = getTeacherTaskDisplayStatus(task, todayStr);
      verificationPriority.set(
        task.id,
        displayStatus === 'APPROVED' ? 2 : displayStatus === 'PENDING' ? 0 : 1,
      );
      const start = task.startDate || task.taskDate;
      const due = task.dueDate || task.taskDate;

      if (approvalFilter !== 'ALL' && displayStatus !== approvalFilter) return false;

      // Filter by status tab
      if (activeFilter === 'IN_PROGRESS') {
        if (task.isCompleted || calc.verificationStatus === 'VERIFIED') return false;
        if (start > todayStr || due < todayStr) return false;
      } else if (activeFilter === 'DUE_TODAY') {
        if (due !== todayStr) return false;
      } else if (activeFilter === 'UPCOMING') {
        if (start <= todayStr || due < todayStr) return false;
      } else if (activeFilter === 'OVERDUE') {
        if (!isTeacherTaskOverdue(task, todayStr)) return false;
      } else if (activeFilter === 'PENDING_VERIFICATION') {
        if (displayStatus !== 'PENDING') return false;
      } else if (activeFilter === 'REJECTED') {
        if (displayStatus !== 'NOT_DONE') return false;
      }

      // Filter by selected student
      if (selectedStudentFilter !== 'ALL' && task.studentId !== selectedStudentFilter) {
        return false;
      }

      // Filter by search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const studentProfile = studentProfiles.find((s) => s.id === task.studentId);
        const studentUser = users.find((u) => u.id === studentProfile?.userId);
        const res = resources.find((r) => r.id === task.resourceId);
        const studentName = studentUser?.fullName?.toLowerCase() || '';
        const bookTitle = res?.title?.toLowerCase() || '';
        const desc = task.description?.toLowerCase() || '';

        if (!studentName.includes(q) && !bookTitle.includes(q) && !desc.includes(q)) {
          return false;
        }
      }

      return true;
    });
    return filtered.sort((a, b) => verificationPriority.get(a.id)! - verificationPriority.get(b.id)!);
  }, [myTasks, activeFilter, approvalFilter, selectedStudentFilter, searchQuery, getTaskRealization, studentProfiles, users, resources, todayStr]);

  const handleOpenNewTask = () => {
    setTargetStudentId(selectedStudentFilter === 'ALL' ? '' : (
      myStudents.some((student) => student.id === selectedStudentFilter) ? selectedStudentFilter : ''
    ));
    setIsTaskModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <CheckCircle2 className="w-6 h-6 text-blue-600" />
            Ödevlerim / Takip
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Öğrencilerinize verdiğiniz tüm ödevleri tek ekranda izleyin, düzenleyin ve çalışmalarını doğrulayın.
          </p>
        </div>


      </div>

      {/* Filter Tabs */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: 'Tümü', count: counts.all },
          { id: 'IN_PROGRESS', label: 'Devam Eden', count: counts.inProgress },
          { id: 'DUE_TODAY', label: 'Bugün Teslim', count: counts.dueToday },
          { id: 'UPCOMING', label: 'Yaklaşan', count: counts.upcoming },
          { id: 'OVERDUE', label: 'Gecikenler', count: counts.overdue, alert: counts.overdue > 0 },
          { id: 'PENDING_VERIFICATION', label: 'Kontrol Bekleyenler', count: counts.pendingVerification, highlight: counts.pendingVerification > 0 },
          { id: 'REJECTED', label: 'Yapılmayanlar', count: counts.rejected },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
              activeFilter === tab.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                activeFilter === tab.id
                  ? 'bg-blue-500 text-white'
                  : tab.alert
                  ? 'bg-rose-100 text-rose-700'
                  : tab.highlight
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search & Student Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Öğrenci adı, kitap adı veya ödev içeriği ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            aria-label="Öğrenci filtresi"
            value={selectedStudentFilter}
            onChange={(e) => setSelectedStudentFilter(e.target.value)}
            className="w-full sm:w-48 px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
          >
            <option value="ALL">Tüm Öğrenciler ({myStudents.length})</option>
            {myStudents.map((s) => {
              const u = users.find((usr) => usr.id === s.userId);
              return (
                <option key={s.id} value={s.id}>
                  {u?.fullName || s.id}
                </option>
              );
            })}
          </select>
        </div>
        <select aria-label="Onay durumu filtresi" value={approvalFilter} onChange={e => setApprovalFilter(e.target.value)} className="w-full sm:w-auto px-3 py-2 border border-slate-200 rounded-xl text-sm">
          <option value="ALL">Tüm Onay Durumları</option>
          <option value="APPROVED">Onaylandı</option>
          <option value="PENDING">Kontrol Bekliyor</option>
          <option value="NOT_DONE">Yapılmadı</option>
        </select>
      </div>

      {/* Tasks Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-500">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="font-semibold text-slate-700">Seçilen kriterlere uygun ödev bulunamadı.</p>
            <p className="text-xs text-slate-500 mt-1">Farklı bir filtre seçerek ödevlerinizi kontrol edebilirsiniz.</p>
          </div>
        ) : (
          <>
            {/* Responsive card view for mobile and tablet */}
            <div className="lg:hidden divide-y divide-slate-100">
              {filteredTasks.map((task) => {
                const studentProfile = studentProfiles.find((s) => s.id === task.studentId);
                const studentUser = users.find((u) => u.id === studentProfile?.userId);
                const res = resources.find((r) => r.id === task.resourceId);
                const studentClass = classes.find((classItem) => classItem.id === studentProfile?.classId);
                const calc = getTaskRealization(task.id);
                const dueDate = task.dueDate || task.taskDate;
                const displayStatus = getTeacherTaskDisplayStatus(task, todayStr);
                const isOverdue = displayStatus === 'NOT_DONE';
                const resourceDisplayName = res
                  ? getResourceDisplayName(res)
                  : '';

                return (
                  <div key={task.id} className="p-4 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={studentUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                        alt={studentUser?.fullName || 'Öğrenci'}
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          onClick={() => onSelectStudent && onSelectStudent(task.studentId)}
                          className="font-semibold text-slate-900 hover:text-blue-600 transition-colors text-left text-sm truncate block w-full"
                        >
                          {studentUser?.fullName || 'Öğrenci'}
                        </button>
                        <div className="text-[11px] text-slate-500">
                          {studentClass?.name || 'Özel Öğrenci'}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {displayStatus === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <Check className="w-3 h-3" />
                            Onaylandı
                          </span>
                        ) : displayStatus === 'NOT_DONE' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                            <AlertTriangle className="w-3 h-3" />
                            Yapılmadı
                          </span>
                        ) : displayStatus === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                            <Clock className="w-3 h-3" />
                            Kontrol Bekliyor
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {displayStatus === 'IN_PROGRESS' ? 'Devam Ediyor' : 'Planlandı'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      {res ? (
                        <div className="font-medium text-slate-800 text-sm whitespace-normal break-words" title={resourceDisplayName}>
                          {resourceDisplayName}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Serbest Görev</span>
                      )}
                      {task.startPage !== undefined && task.endPage !== undefined && (
                        <div className="text-xs font-medium text-slate-700 mt-0.5">
                          Sayfa {Math.min(task.startPage, task.endPage)}–{Math.max(task.startPage, task.endPage)}
                        </div>
                      )}
                      {task.description && (
                        <div className="text-xs text-slate-600 mt-0.5 whitespace-normal break-words">
                          {task.description}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className={isOverdue ? 'text-rose-600 font-bold flex items-center gap-1' : ''}>
                        {isOverdue && <AlertTriangle className="w-3.5 h-3.5" />}
                        Son Tarih: {dueDate}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {calc.actualQuestions}{task.targetQuestionCount ? ` / ${task.targetQuestionCount}` : ''} soru
                      </span>
                    </div>

                    <div className="flex items-center">
                      <TaskApprovalSwitch
                        taskLabel={task.description || resourceDisplayName || task.id}
                        isCompleted={task.isCompleted}
                        isApproved={displayStatus === 'APPROVED'}
                        onChange={(approved) => setDailyTaskApproval(task.id, currentUser.id, approved)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table view */}
            <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Öğrenci</th>
                <th className="px-5 py-3.5">Kaynak</th>
                <th className="px-5 py-3.5">Ödev / Kapsam</th>
                <th className="px-5 py-3.5">Veriliş</th>
                <th className="px-5 py-3.5">Son Tarih</th>
                <th className="px-5 py-3.5">Gerçekleşme</th>
                <th className="px-5 py-3.5">Durum</th>
                <th className="px-5 py-3.5 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.map((task) => {
                  const studentProfile = studentProfiles.find((s) => s.id === task.studentId);
                  const studentUser = users.find((u) => u.id === studentProfile?.userId);
                  const res = resources.find((r) => r.id === task.resourceId);
                  const studentClass = classes.find((classItem) => classItem.id === studentProfile?.classId);
                  const calc = getTaskRealization(task.id);
                  const startDate = task.startDate || task.taskDate;
                  const dueDate = task.dueDate || task.taskDate;
                  const displayStatus = getTeacherTaskDisplayStatus(task, todayStr);
                  const isOverdue = displayStatus === 'NOT_DONE';
                  const resourceDisplayName = res
                  ? getResourceDisplayName(res)
                    : '';

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Öğrenci */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={studentUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                            alt={studentUser?.fullName || 'Öğrenci'}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200"
                          />
                          <div>
                            <button
                              onClick={() => onSelectStudent && onSelectStudent(task.studentId)}
                              className="font-semibold text-slate-900 hover:text-blue-600 transition-colors text-left"
                            >
                              {studentUser?.fullName || 'Öğrenci'}
                            </button>
                            <div className="text-[11px] text-slate-500">
                              {studentClass?.name || 'Özel Öğrenci'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Kaynak */}
                      <td className="px-5 py-4">
                        {res ? (
                          <div className="font-medium text-slate-800 max-w-[min(28rem,30vw)] whitespace-normal break-words" title={resourceDisplayName}>
                            {resourceDisplayName}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Serbest Görev</span>
                        )}
                      </td>

                      {/* Ödev / Kapsam */}
                      <td className="px-5 py-4">
                        {task.startPage !== undefined && task.endPage !== undefined && (
                          <div className="font-medium text-slate-900">
                            Sayfa {Math.min(task.startPage, task.endPage)}–{Math.max(task.startPage, task.endPage)}
                          </div>
                        )}
                        {task.description && (
                          <div className="text-xs text-slate-600 mt-0.5 whitespace-normal break-words">
                            {task.description}
                          </div>
                        )}
                        {!task.description && task.startPage === undefined && (
                          <div className="font-medium text-slate-900">Ödev</div>
                        )}
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {task.targetQuestionCount ? <span>🎯 {task.targetQuestionCount} soru</span> : null}
                          {task.targetDurationMinutes ? <span>⏱️ {task.targetDurationMinutes} dk</span> : null}
                        </div>
                      </td>

                      {/* Veriliş */}
                      <td className="px-5 py-4 text-xs text-slate-600 whitespace-nowrap">
                        {startDate}
                      </td>

                      {/* Son Tarih */}
                      <td className="px-5 py-4 text-xs whitespace-nowrap">
                        <span className={isOverdue ? 'text-rose-600 font-bold flex items-center gap-1' : 'text-slate-700 font-medium'}>
                          {isOverdue && <AlertTriangle className="w-3.5 h-3.5" />}
                          {dueDate}
                        </span>
                      </td>

                      {/* Gerçekleşme */}
                      <td className="px-5 py-4">
                        <div className="text-xs font-semibold text-slate-800">
                          {calc.actualQuestions}{task.targetQuestionCount ? ` / ${task.targetQuestionCount}` : ''} soru
                        </div>
                        {Boolean(task.targetQuestionCount) && <div className="w-24 bg-slate-100 h-1.5 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              calc.actualQuestions >= (task.targetQuestionCount || 1)
                                ? 'bg-emerald-500'
                                : 'bg-blue-500'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((calc.actualQuestions / (task.targetQuestionCount || 1)) * 100)
                              )}%`,
                            }}
                          />
                        </div>}
                        <div className="text-[11px] text-slate-500 mt-0.5">{calc.actualMinutes} dk çalışma</div>
                      </td>

                      {/* Durum */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        {displayStatus === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <Check className="w-3 h-3" />
                            Onaylandı
                          </span>
                        ) : displayStatus === 'NOT_DONE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                            <AlertTriangle className="w-3 h-3" />
                            Yapılmadı
                          </span>
                        ) : displayStatus === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                            <Clock className="w-3 h-3" />
                            Kontrol Bekliyor
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {displayStatus === 'IN_PROGRESS' ? 'Devam Ediyor' : 'Planlandı'}
                          </span>
                        )}
                      </td>

                      {/* Onay */}
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex justify-end">
                          <TaskApprovalSwitch
                            taskLabel={task.description || resourceDisplayName || task.id}
                            isCompleted={task.isCompleted}
                            isApproved={displayStatus === 'APPROVED'}
                            onChange={(approved) => setDailyTaskApproval(task.id, currentUser.id, approved)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
            </div>
          </>
        )}
      </div>

      {/* Task Creation Modal */}
      {isTaskModalOpen && (
        <TaskModal
          isOpen={isTaskModalOpen}
          onClose={() => setIsTaskModalOpen(false)}
          selectedStudentId={targetStudentId}
          onStudentChange={setTargetStudentId}
          editTask={null}
        />
      )}
    </div>
  );
};
