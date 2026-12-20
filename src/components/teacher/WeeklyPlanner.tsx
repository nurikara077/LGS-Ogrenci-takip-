import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WeeklyPlanControls } from './WeeklyPlanControls';
import {TestHomeworkProgress} from '../common/TestHomeworkProgress';
import {
  getLocalToday,
  getMondayOfWeek,
  getWeekDates,
  formatDateRange,
  shiftDate,
} from '../../utils/dateUtils';
import {homeworkControls, isScheduleEntryComplete, studentHomeworkScheduleEntries} from '../../utils/homeworkSchedule';
import {isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';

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
    getTaskRealization,
    currentUser,
    getTeacherStudents,
    canTeacherAccessTask,
  } = useApp();

  const accessibleStudents = currentUser.role === 'TEACHER'
    ? getTeacherStudents(currentUser.id)
    : studentProfiles;

  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (initialStudentId && accessibleStudents.some((student) => student.id === initialStudentId)) {
      return initialStudentId;
    }
    return accessibleStudents[0]?.id || '';
  });

  const [currentWeekStart, setCurrentWeekStart] = useState<string>(() => getMondayOfWeek(getLocalToday()));

  React.useEffect(() => {
    if (!accessibleStudents.some((student) => student.id === selectedStudentId)) {
      if (accessibleStudents.length > 0) {
        setSelectedStudentId(accessibleStudents[0].id);
      }
    }
  }, [accessibleStudents, selectedStudentId]);

  const weekDays = useMemo(() => getWeekDates(currentWeekStart), [currentWeekStart]);
  const isCurrentWeek = currentWeekStart === getMondayOfWeek(getLocalToday());
  const isPastWeek = currentWeekStart < getMondayOfWeek(getLocalToday());
  const currentWeekEnd = shiftDate(currentWeekStart, 6);
  const weekRangeFormatted = formatDateRange(currentWeekStart, currentWeekEnd);

  const visibleTasks = dailyTasks.filter((t) =>
    isTaskIncludedInMetrics(t) &&
    t.studentId === selectedStudentId &&
    (currentUser.role !== 'TEACHER' || canTeacherAccessTask(currentUser.id, t.id)),
  );
  const studentTasks = studentHomeworkScheduleEntries(visibleTasks, selectedStudentId, currentWeekStart, currentWeekEnd);

  return (
    <div className="space-y-6">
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Öğrenci:</span>
            <select
              value={selectedStudentId}
              onChange={(event) => setSelectedStudentId(event.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {accessibleStudents.map((studentProfile) => {
                const user = users.find((item) => item.id === studentProfile.userId);
                const classItem = classes.find((item) => item.id === studentProfile.classId);
                return (
                  <option key={studentProfile.id} value={studentProfile.id}>
                    {user?.fullName || studentProfile.id} ({classItem ? classItem.name : 'Özel Ders'})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentWeekStart((previous) => shiftDate(previous, -7))}
              className="p-2 bg-white hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition-colors shadow-2xs flex items-center gap-1 font-semibold"
              title="Önceki Hafta"
              aria-label="Önceki Hafta"
            >
              <ChevronLeft className="w-4 h-4" />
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
              onClick={() => setCurrentWeekStart((previous) => shiftDate(previous, 7))}
              className="p-2 bg-white hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition-colors shadow-2xs flex items-center gap-1 font-semibold"
              title="Sonraki Hafta"
              aria-label="Sonraki Hafta"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {currentUser.role === 'TEACHER' && accessibleStudents.some((student) => student.id === selectedStudentId) && (
        <div key={`${currentUser.id}:${selectedStudentId}:${currentWeekStart}`}>
          <WeeklyPlanControls studentId={selectedStudentId} start={currentWeekStart} end={currentWeekEnd} />
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {weekDays.map((day) => {
          const dayDate = day.dateStr;
          const tasksForDay = studentTasks.filter((t) => t.date === dayDate);
          const controls = homeworkControls(visibleTasks, selectedStudentId, dayDate);

          return (
            <div key={day.dayOfWeek} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{day.dayOfWeek}</p>
                  <p className="text-sm font-bold text-slate-800">{day.dateLabel}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                  {tasksForDay.length} görev
                </span>
              </div>

              {controls.map(task => (
                <p key={task.id} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  <strong>Kontrol günü</strong> · {task.description || 'Ödev'} · Sayfa {task.startPage} - {task.endPage}
                </p>
              ))}
              {tasksForDay.length === 0 ? controls.length ? null : (
                <p className="text-sm text-slate-500">Bu güne ait ödev yok.</p>
              ) : (
                <div className="space-y-2">
                  {tasksForDay.map(({task, allocation, date}) => (
                    <div key={task.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">{task.description || 'Ödev Görevi'}</p>
                        {isScheduleEntryComplete({task, allocation, date}, getTaskRealization(task.id)) ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Tamamlandı
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            Bekliyor
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-xs text-slate-600 space-y-1">
                        {allocation ? <div>Bugünün hedefi: Sayfa {allocation.startPage} - {allocation.endPage} ({allocation.pageCount} sayfa)</div>
                          : task.taskType === 'TEST_TARGET' ? <TestHomeworkProgress task={task} />
                          : <div>Hedef: {task.targetQuestionCount ?? 0} soru</div>}
                        {task.targetDurationMinutes ? <div>{allocation ? 'Ödev süresi' : 'Süre'}: {task.targetDurationMinutes} dk</div> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
