import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  AlertCircle
} from 'lucide-react';
import {
  getLocalToday,
  getMondayOfWeek,
  getWeekDates,
  formatDateRange,
  shiftDate
} from '../../utils/dateUtils';

interface WeeklyPlannerProps {
  initialStudentId?: string;
}

const DAYS_OF_WEEK = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] as const;

export const WeeklyPlanner: React.FC<WeeklyPlannerProps> = ({ initialStudentId }) => {
  const {
    studentProfiles,
    users,
    classes,
    dailyTasks,
    subjects,
    resources,
    currentUser,
    getTaskRealization,
    getTeacherStudents,
    verifyDailyTask,
    rejectDailyTask,
    canTeacherAccessTask
  } = useApp();

  const accessibleStudents = currentUser.role === 'TEACHER'
    ? getTeacherStudents(currentUser.id)
    : studentProfiles;

  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (initialStudentId && accessibleStudents.some(s => s.id === initialStudentId)) {
      return initialStudentId;
    }
    return accessibleStudents[0]?.id || '';
  });

  // Week navigation state (defaults to simulation week 2026-08-31)
  const [currentWeekStart, setCurrentWeekStart] = useState<string>(getMondayOfWeek(getLocalToday()));
  const [showPastTasksBanner, setShowPastTasksBanner] = useState<boolean>(true);

  // Rejection note modal state
  const [rejectModalTaskId, setRejectModalTaskId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>('');
  const [toastMessage, setToastMessage] = useState('');

  // Sync if accessibleStudents change
  React.useEffect(() => {
    if (!accessibleStudents.some((s) => s.id === selectedStudentId)) {
      if (accessibleStudents.length > 0) {
        setSelectedStudentId(accessibleStudents[0].id);
      }
    }
  }, [accessibleStudents, selectedStudentId]);

  // Dynamic week days based on currentWeekStart
  const weekDays = React.useMemo(() => getWeekDates(currentWeekStart), [currentWeekStart]);
  const weekDatesMap: Record<string, string> = React.useMemo(() => {
    const map: Record<string, string> = {};
    weekDays.forEach((d) => {
      map[d.dayOfWeek] = d.dateStr;
    });
    return map;
  }, [weekDays]);

  const isCurrentWeek = currentWeekStart === getMondayOfWeek(getLocalToday());
  const isPastWeek = currentWeekStart < getMondayOfWeek(getLocalToday());
  const currentWeekEnd = shiftDate(currentWeekStart, 6);
  const weekRangeFormatted = formatDateRange(currentWeekStart, currentWeekEnd);

  // Active week's dates list
  const activeWeekDateStrings = React.useMemo(() => Object.values(weekDatesMap), [weekDatesMap]);

  // Tasks for this student in the currently selected week (Teacher sees only authorized tasks)
  const studentTasks = dailyTasks.filter(
    (t) => t.studentId === selectedStudentId &&
      activeWeekDateStrings.includes(t.taskDate) &&
      (currentUser.role !== 'TEACHER' || canTeacherAccessTask(currentUser.id, t.id))
  );

  // Incomplete / overdue past tasks (before simulation date 2026-09-03)
  const pastIncompleteTasks = dailyTasks.filter(
    (t) => t.studentId === selectedStudentId &&
      !t.isCompleted &&
      t.taskDate < getLocalToday() &&
      (currentUser.role !== 'TEACHER' || canTeacherAccessTask(currentUser.id, t.id))
  );

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center justify-between text-sm shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
          <button type="button" onClick={() => setToastMessage('')} className="text-emerald-600 hover:text-emerald-900" aria-label="Bildirimi kapat">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Header & Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Haftalık Çalışma Programlayıcı</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              Pazartesi - Pazar
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Ana ödev akışında atanan görevlerin öğrenci bazlı haftalık dağılımı
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Student Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Öğrenci:</span>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {accessibleStudents.map((sp) => {
                const u = users.find((user) => user.id === sp.userId);
                const cls = classes.find((c) => c.id === sp.classId);
                return (
                  <option key={sp.id} value={sp.id}>
                    {u?.fullName} ({cls ? cls.name : 'Özel Ders'})
                  </option>
                );
              })}
            </select>
          </div>

        </div>
      </div>

      {/* Week Navigation Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-slate-100/90 px-4 py-3 rounded-2xl border border-slate-200 text-xs gap-3 shadow-2xs">
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCurrentWeekStart((prev) => shiftDate(prev, -7))}
            className="p-2 bg-white hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition-colors shadow-2xs flex items-center gap-1 font-semibold"
            title="Önceki Hafta"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Önceki Hafta</span>
          </button>

          <div className="flex items-center gap-2 font-bold text-slate-800 px-2 py-1 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <Calendar className="w-4 h-4 text-blue-600" />
            <span>{weekRangeFormatted}</span>
            {isCurrentWeek ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                Bu Hafta (Aktif)
              </span>
            ) : isPastWeek ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Geçmiş Hafta
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Gelecek Hafta
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCurrentWeekStart((prev) => shiftDate(prev, 7))}
            className="p-2 bg-white hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition-colors shadow-2xs flex items-center gap-1 font-semibold"
            title="Sonraki Hafta"
          >
            <span className="hidden sm:inline">Sonraki Hafta</span>
            <ChevronRight className="w-4 h-4" />
          </button>

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => setCurrentWeekStart(getMondayOfWeek(getLocalToday()))}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors"
            >
              Bugüne Dön
            </button>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-3 text-slate-600 font-medium">
          <span>Bu Haftada: <strong className="text-slate-900 font-bold">{studentTasks.length}</strong> Görev</span>
          {pastIncompleteTasks.length > 0 && (
            <span className="text-rose-700 font-bold flex items-center gap-1 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
              <AlertCircle className="w-3.5 h-3.5" />
              {pastIncompleteTasks.length} Gecikmiş / Geçmiş Görev
            </span>
          )}
        </div>
      </div>

      {/* Past Incomplete Tasks Notification / Action Drawer */}
      {pastIncompleteTasks.length > 0 && showPastTasksBanner && (
        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <h4 className="text-xs font-bold text-rose-950">
                Geçmiş Tarihli Tamamlanmamış / Gecikmiş Görevler ({pastIncompleteTasks.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowPastTasksBanner(false)}
              className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
            >
              Gizle
            </button>
          </div>
          <p className="text-[11px] text-rose-800 leading-relaxed">
            Geçmiş tarihlerde kalan görevler, öğrenci kendi hesabından gecikmeli olarak tamamlandığında orijinal tarihi korunarak <strong>LATE_COMPLETED</strong> durumuna geçer.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {pastIncompleteTasks.map((pt) => {
              const sub = subjects.find((s) => s.id === pt.subjectId);
              const res = resources.find((r) => r.id === pt.resourceId);
              return (
                <div key={pt.id} className="bg-white p-3 rounded-xl border border-rose-200 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-white px-2 py-0.5 rounded" style={{ backgroundColor: sub?.colorHex || '#dc2626' }}>
                      {sub?.name}
                    </span>
                    <span className="text-[10px] font-bold text-rose-600">
                      {pt.taskDate} ({pt.dayOfWeek})
                    </span>
                  </div>
                  <div className="font-semibold text-slate-800 text-xs line-clamp-1">
                    {res ? getResourceDisplayName(res) : 'Ödev'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Hedef: {pt.targetQuestionCount || 0} Soru • {pt.targetDurationMinutes || 0} dk
                  </div>
                  <div className="pt-1 border-t border-slate-100">
                    <span className="block py-1.5 px-2 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold rounded-lg text-center">
                      Öğrencinin tamamlaması bekleniyor
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 7-DAY PAZARTESİ - PAZAR GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3.5 items-start">
        {DAYS_OF_WEEK.map((day) => {
          const dayDate = weekDatesMap[day];
          const tasksForDay = studentTasks.filter((task) => task.taskDate === dayDate);

          const totalQuestionsPlanned = tasksForDay.reduce((s, t) => s + (t.targetQuestionCount || 0), 0);
          const totalMinutesPlanned = tasksForDay.reduce((s, t) => s + (t.targetDurationMinutes || 0), 0);

          return (
            <div
              key={day}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col min-h-[420px]"
            >
              {/* Day Column Header */}
              <div className="p-3 bg-slate-50/90 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">{day}</span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {getWeekDates(currentWeekStart).find((day) => day.dateStr === dayDate)?.formattedShort}
                  </span>
                </div>

                {/* Daily Total Summary Badge */}
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 font-medium">
                  <span>{totalQuestionsPlanned} Soru</span>
                  <span>{totalMinutesPlanned} dk</span>
                </div>
              </div>

              {/* Tasks List */}
              <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto">
                {tasksForDay.length === 0 ? (
                  <div className="h-32 flex flex-col items-center justify-center text-center p-3 border-2 border-dashed border-slate-100 rounded-xl">
                    <p className="text-[11px] text-slate-400">Görev yok</p>
                  </div>
                ) : (
                  tasksForDay.map((task) => {
                    const subject = subjects.find((s) => s.id === task.subjectId);
                    const resource = resources.find((r) => r.id === task.resourceId);
                    const realization = getTaskRealization(task.id);

                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border transition-all text-xs relative group ${realization.status === 'COMPLETED'
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : realization.status === 'LATE_COMPLETED'
                              ? 'bg-amber-50/40 border-amber-200'
                              : realization.status === 'OVERDUE'
                                ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300'
                                : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                          }`}
                      >
                        {/* Subject Badge, Status Badge & Action Controls */}
                        <div className="flex items-center justify-between mb-1.5 gap-1">
                          <span
                            className="font-bold text-[10px] px-2 py-0.5 rounded text-white shrink-0"
                            style={{ backgroundColor: subject?.colorHex || '#2563EB' }}
                          >
                            {subject?.name}
                          </span>

                          <div className="flex items-center gap-1">
                            {/* Status Badge */}
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${realization.statusColor.badgeBg} ${realization.statusColor.badgeText} ${realization.statusColor.badgeBorder}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${realization.statusColor.dotColor}`} />
                              {realization.statusLabel}
                            </span>

                          </div>
                        </div>

                        {/* Title & Resource */}
                        <div className="font-bold text-slate-900 text-xs line-clamp-1">
                          {resource ? getResourceDisplayName(resource) : task.description || 'Ödev Görevi'}
                        </div>

                        {/* Page Range if any */}
                        {task.startPage && task.endPage && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Sayfa: {task.startPage} - {task.endPage}
                          </div>
                        )}

                        {/* Targets Badge */}
                        <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-slate-800">{task.targetQuestionCount || 0} Soru</span>
                          <span className="text-slate-500">{task.targetDurationMinutes || 0} dk</span>
                        </div>

                        {/* Overdue alert badge if overdue and not done */}
                        {realization.status === 'OVERDUE' && (
                          <div className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100/70 px-2 py-0.5 rounded border border-rose-200">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            Gecikmiş (Teslim Edilmedi)
                          </div>
                        )}

                        {/* Realization Progress Details (Capped at 100% with extra badge) */}
                        {(realization.actualQuestions > 0 || realization.actualMinutes > 0 || task.isCompleted) && (
                          <div className="mt-2 pt-1.5 border-t border-slate-100 space-y-1">
                            <div className="flex items-center justify-between text-[10px] gap-1">
                              <span className="text-slate-500 font-medium">Gerçekleşme:</span>
                              <span className="font-bold text-slate-800">
                                {realization.actualQuestions}/{task.targetQuestionCount || 0} Soru ({realization.questionDisplayText})
                              </span>
                            </div>
                            {realization.isQuestionOverTarget && (
                              <div className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-block">
                                {realization.questionExtraBadgeText}
                              </div>
                            )}
                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${realization.questionPercent >= 100
                                    ? 'bg-emerald-500'
                                    : realization.questionPercent >= 70
                                      ? 'bg-blue-500'
                                      : 'bg-amber-500'
                                  }`}
                                style={{ width: `${realization.displayQuestionPercent}%` }}
                              />
                            </div>
                            {realization.actualMinutes > 0 && (
                              <div className="text-[10px] text-slate-500 flex flex-wrap justify-between gap-1">
                                <span>
                                  {realization.actualMinutes}
                                  {task.targetDurationMinutes ? `/${task.targetDurationMinutes}` : ''} dk çalışıldı
                                  {realization.isTimeOverTarget && (
                                    <span className="ml-1 text-emerald-600 font-bold">({realization.timeExtraBadgeText})</span>
                                  )}
                                </span>
                                {realization.solvedPagesCount > 0 && <span>{realization.solvedPagesCount} sayfa çözüldü</span>}
                              </div>
                            )}
                          </div>
                        )}

                        {/* FAZ 4: Verification Status & Teacher Actions on Weekly Card */}
                        <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1.5">
                          <div className="text-[10px] space-y-0.5">
                            <div className="text-slate-500 font-medium truncate" title={realization.studentDeclarationText}>
                              {realization.studentDeclarationText}
                            </div>
                            <div className="font-semibold text-slate-800 flex items-center gap-1 truncate">
                              <span className={`w-1.5 h-1.5 rounded-full ${realization.statusColor.dotColor}`} />
                              <span>{realization.teacherVerificationText}</span>
                            </div>
                          </div>

                          {/* Controls for Teacher / Admin */}
                          {(currentUser.role === 'TEACHER' || currentUser.role === 'INSTITUTE_ADMIN') && (
                            <div className="flex items-center gap-1 pt-1">
                              {task.verificationStatus !== 'VERIFIED' ? (
                                <button
                                  type="button"
                                  onClick={() => verifyDailyTask(task.id, currentUser.id)}
                                  className="flex-1 py-1 px-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition-colors text-center shadow-2xs"
                                  title="Doğrula"
                                >
                                  ✓ Doğrula
                                </button>
                              ) : (
                                <span className="flex-1 py-0.5 px-1 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded text-[10px] font-semibold text-center">
                                  ✓ Doğrulandı
                                </span>
                              )}

                              {task.verificationStatus !== 'REJECTED' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModalTaskId(task.id);
                                    setRejectNote('');
                                  }}
                                  className="py-1 px-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[10px] font-bold transition-colors"
                                  title="Yapılmadı olarak işaretle"
                                >
                                  ✕
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => verifyDailyTask(task.id, currentUser.id)}
                                  className="py-1 px-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded text-[10px] font-semibold"
                                  title="Yeniden Doğrula"
                                >
                                  Düzelt
                                </button>
                              )}

                              {/* Late completion button if task is past and not completed */}
                              {!task.isCompleted && task.taskDate < getLocalToday() && (
                                <span className="py-1 px-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] font-semibold" title="Öğrenci hesabından gecikmeli tamamlama bekleniyor">
                                  Öğrenci Bekliyor
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

            </div>
          );
        })}
      </div>

      {/* FAZ 4: Rejection Note Modal */}
      {rejectModalTaskId && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-600" />
                Görevi "Yapılmadı" Olarak İşaretle
              </h3>
              <button
                type="button"
                onClick={() => setRejectModalTaskId(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Öğrencinin beyan ettiği çalışma kaydı korunacaktır. Ancak görev "Yapılmadı" (REJECTED) olarak işaretlenir ve doğrulanmamış sayılır.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Açıklama / Sebep Notu (İsteğe bağlı)
              </label>
              <textarea
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Örn: Ödev teslim edilmedi veya eksik çözülmüş..."
                className="w-full text-xs p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-hidden resize-none h-24"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalTaskId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectDailyTask(rejectModalTaskId, currentUser.id, rejectNote);
                  setRejectModalTaskId(null);
                  setToastMessage('Görev "Yapılmadı" olarak işaretlendi.');
                  setTimeout(() => setToastMessage(''), 3000);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                Yapılmadı Olarak Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
