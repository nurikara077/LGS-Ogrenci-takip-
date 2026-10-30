import React from 'react';
import {AlertCircle, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, TrendingUp} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {assignedStudentBookIds} from '../../utils/activeStudentBooks';
import {formatFullTurkishDate, getLocalToday, getMondayOfWeek, shiftDate, TURKISH_MONTHS} from '../../utils/dateUtils';
import {studentHomeworkScheduleEntries} from '../../utils/homeworkSchedule';
import {summarizeStudentHomeworkProgress} from '../../utils/studentHomeworkProgress';
import type {DailyTask} from '../../types';

interface StudentDashboardProps {
  onNavigateTab: (tab: string) => void;
}

function formatUpcomingHomeworkNotice(targetDate: string): string {
  const parts = targetDate.split('-');
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = TURKISH_MONTHS[monthIdx] || '';

  let suffix = "'de";
  if (['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Ağustos', 'Kasım', 'Aralık'].includes(monthName)) {
    suffix = "'ta";
  } else if (['Haziran', 'Temmuz'].includes(monthName)) {
    suffix = "'da";
  } else if (['Eylül', 'Ekim'].includes(monthName)) {
    suffix = "'de";
  }
  return `Tüm görevlerin tamamlandı. Sıradaki ödevin ${day} ${monthName}${suffix}.`;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({onNavigateTab}) => {
  const {
    currentUser,
    studentProfiles,
    dailyTasks,
    studyRecords: _studyRecords,
    resources,
    studentResources,
    classResourceAssignments,
    getTaskRealization,
    isTaskOverdue,
  } = useApp();

  const currentStudent = studentProfiles.find((profile) => profile.userId === currentUser.id);
  const studentId = currentStudent?.id;
  const today = getLocalToday();
  const weekStart = getMondayOfWeek(today);
  const weekEnd = shiftDate(weekStart, 6);

  const studentTasks = studentId
    ? dailyTasks.filter((task) => task.studentId === studentId && !task.isDeleted)
    : [];

  const todayEntries = studentHomeworkScheduleEntries(dailyTasks, studentId, today, today);
  const todayTasksCount = todayEntries.length;
  const todayCompletedCount = todayEntries.filter(
    (entry) => entry.task.isCompleted || getTaskRealization(entry.task.id).verificationStatus === 'VERIFIED',
  ).length;

  const overdueTasks = studentTasks.filter((task) => isTaskOverdue(task, today));

  const isTaskVerified = (task: DailyTask) => (
    getTaskRealization(task.id).verificationStatus === 'VERIFIED'
  );

  const thisWeekEntries = studentHomeworkScheduleEntries(dailyTasks, studentId, weekStart, weekEnd);
  const thisWeekTasksMap = new Map<string, DailyTask>();
  for (const entry of thisWeekEntries) {
    thisWeekTasksMap.set(entry.task.id, entry.task);
  }
  const thisWeekTasks = [...thisWeekTasksMap.values()];
  const thisWeekCompletedCount = thisWeekTasks.filter(isTaskVerified).length;
  const thisWeekTotal = thisWeekTasks.length;
  const thisWeekPercent = thisWeekTotal > 0 ? Math.round((thisWeekCompletedCount / thisWeekTotal) * 100) : 0;
  const thisWeekRemaining = thisWeekTotal - thisWeekCompletedCount;

  const homeworkProgress = summarizeStudentHomeworkProgress(
    dailyTasks,
    studentId,
    today,
    isTaskVerified,
  );

  const hasWeekData = thisWeekTotal > 0;
  const progressTotal = hasWeekData ? thisWeekTotal : homeworkProgress.total;
  const progressCompleted = hasWeekData ? thisWeekCompletedCount : homeworkProgress.completed;
  const progressPercent = hasWeekData ? thisWeekPercent : homeworkProgress.completedPercent;
  const progressRemaining = hasWeekData ? thisWeekRemaining : homeworkProgress.incomplete;

  const completedOverallCount = studentTasks.filter(isTaskVerified).length;
  const overallCompletionRate = studentTasks.length > 0
    ? Math.round((completedOverallCount / studentTasks.length) * 100)
    : 0;

  const assignedBookIds = assignedStudentBookIds(
    studentResources,
    classResourceAssignments,
    resources,
    studentId || '',
    currentStudent?.classId,
  );
  const assignedBooks = resources.filter((resource) => assignedBookIds.has(resource.id));

  // Find next upcoming task date
  const futureDates = studentTasks
    .filter((task) => !task.isCompleted && getTaskRealization(task.id).verificationStatus !== 'VERIFIED')
    .map((task) => task.dueDate || task.taskDate || task.startDate)
    .filter((date): date is string => Boolean(date && date > today))
    .sort();
  const nextTaskNotice = futureDates[0]
    ? formatUpcomingHomeworkNotice(futureDates[0])
    : 'Tüm görevlerin tamamlandı.';

  const firstName = currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName;
  const pageCardLabel = `Ödevlerim. Bugünkü görevler ${todayTasksCount}, bu hafta tamamlanan ${thisWeekCompletedCount}, geciken ödevler ${overdueTasks.length}. Bu haftaki ${progressTotal} ödevin ${progressCompleted} tanesi tamamlandı.`;

  return (
    <section className="student-dashboard">
      <header className="student-dashboard-heading">
        <div>
          <p className="student-dashboard-kicker">ÖĞRENCİ PORTALI</p>
          <h1>Merhaba, {firstName}</h1>
          <p className="student-dashboard-date">{formatFullTurkishDate(today)}</p>
        </div>
        <span className="student-dashboard-greeting-mark" aria-hidden="true">
          <BookOpen />
        </span>
      </header>

      <button
        type="button"
        className="student-homework-card"
        onClick={() => onNavigateTab('student-all-tasks')}
        aria-label={pageCardLabel}
      >
        <span className="student-homework-top">
          <span className="student-homework-icon"><BookOpen aria-hidden="true" /></span>
          <span className="student-homework-link">Ödevlerime git <ArrowUpRight aria-hidden="true" /></span>
        </span>
        <span className="student-homework-title">Ödevlerim</span>
        <span className="student-homework-caption">Atanan ödevlerdeki haftalık ilerlemen</span>

        <span className="student-homework-content">
          <span className="student-task-summary" role="group" aria-label="Görev özeti">
            <span className="student-homework-group-title">Görev özeti</span>
            <span className="student-homework-metrics">
              <span className="student-homework-metric-card">
                <span className="student-homework-metric-icon"><CalendarDays aria-hidden="true" /></span>
                <span className="student-homework-metric-copy">
                  <span>Bugünkü görevler</span><strong>{todayTasksCount}</strong>
                </span>
              </span>
              <span className="student-homework-metric-card">
                <span className="student-homework-metric-icon is-completed"><CheckCircle2 aria-hidden="true" /></span>
                <span className="student-homework-metric-copy">
                  <span>Bu hafta tamamlanan</span><strong>{thisWeekCompletedCount}</strong>
                </span>
              </span>
              <span className="student-homework-metric-card">
                <span className="student-homework-metric-icon is-overdue"><AlertCircle aria-hidden="true" /></span>
                <span className="student-homework-metric-copy">
                  <span>Geciken ödevler</span><strong>{overdueTasks.length}</strong>
                </span>
              </span>
            </span>
          </span>

          <span className="student-homework-notice">
            {todayTasksCount === 0 ? (
              <>
                <span className="student-homework-notice-title">Bugün için atanmış görev yok</span>
                <span className="student-homework-notice-subtitle">{nextTaskNotice}</span>
              </>
            ) : (
              <>
                <span className="student-homework-notice-title">
                  {todayCompletedCount === todayTasksCount
                    ? 'Bugünkü tüm görevlerin tamamlandı!'
                    : `Bugün ${todayTasksCount} görevin var`}
                </span>
                <span className="student-homework-notice-subtitle">
                  {todayCompletedCount === todayTasksCount
                    ? 'Harika iş çıkardın, tebrikler!'
                    : `${todayCompletedCount} tanesi tamamlandı, ${todayTasksCount - todayCompletedCount} görev seni bekliyor.`}
                </span>
              </>
            )}
          </span>

          <span className="student-homework-progress" role="group" aria-label="Ödev tamamlama durumu">
            <span className="student-homework-progress-heading">
              <span className="student-homework-group-title">Bu haftaki ödev tamamlama</span>
              {progressTotal > 0 && (
                <span className="student-homework-progress-total">
                  {hasWeekData
                    ? `${progressCompleted} / ${progressTotal} tamamlandı`
                    : `Bugüne kadar verilen ${progressTotal} ödev`}
                </span>
              )}
            </span>
            {progressTotal > 0 ? (
              <>
                <span
                  className="student-homework-progress-bar"
                  role="progressbar"
                  aria-label="Bugüne kadar verilen ödevlerin tamamlanma oranı"
                  aria-valuemin={0}
                  aria-valuemax={progressTotal}
                  aria-valuenow={progressCompleted}
                >
                  <span
                    className="student-homework-progress-completed"
                    style={{width: `${progressPercent}%`}}
                  />
                  <span
                    className="student-homework-progress-incomplete"
                    style={{width: `${100 - progressPercent}%`}}
                  />
                </span>
                <span className="student-homework-progress-legend">
                  <span className="is-completed">
                    Tamamlanan <strong>{progressCompleted}</strong> · %{progressPercent}
                  </span>
                  <span className={progressRemaining === 0 ? 'is-completed' : 'is-incomplete'}>
                    {progressRemaining === 0 ? (
                      'Kalan görev yok'
                    ) : (
                      <>Tamamlanmayan <strong>{progressRemaining}</strong> · %{100 - progressPercent}</>
                    )}
                  </span>
                </span>
              </>
            ) : (
              <span className="student-homework-empty">Henüz ödev yok</span>
            )}
          </span>
        </span>
      </button>

      <section className="student-dashboard-section" aria-labelledby="student-dashboard-links-title">
        <h2 id="student-dashboard-links-title">Öğrenci menüsü</h2>
        <div className="student-dashboard-links">
          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-weekly')}
          >
            <span className="student-link-badge student-link-badge-blue">
              {thisWeekTotal} ödev
            </span>
            <span className="student-link-card-body">
              <span className="student-link-icon student-link-icon-blue"><CalendarDays aria-hidden="true" /></span>
              <span className="student-link-copy">
                <strong>Haftalık Programım</strong>
                <span>Bu haftanın çalışma planını görüntüle</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
            </span>
          </button>

          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-resources')}
          >
            <span className="student-link-badge student-link-badge-gold">
              {assignedBooks.length} kaynak
            </span>
            <span className="student-link-card-body">
              <span className="student-link-icon student-link-icon-gold"><BookOpen aria-hidden="true" /></span>
              <span className="student-link-copy">
                <strong>Kaynaklarım</strong>
                <span>Atanmış içerik ve çalışma dosyaları</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
            </span>
          </button>

          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-performance')}
          >
            <span className="student-link-badge student-link-badge-purple">
              %{overallCompletionRate} tamamlandı
            </span>
            <span className="student-link-card-body">
              <span className="student-link-icon student-link-icon-purple"><TrendingUp aria-hidden="true" /></span>
              <span className="student-link-copy">
                <strong>Performansım</strong>
                <span>Haftalık gelişimini ve sonuçlarını incele</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
            </span>
          </button>
        </div>
      </section>
    </section>
  );
};
