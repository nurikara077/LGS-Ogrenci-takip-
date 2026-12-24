import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Library,
  TrendingUp,
} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {assignedStudentBookIds} from '../../utils/activeStudentBooks';
import {formatFullTurkishDate, getLocalToday, getMondayOfWeek, shiftDate} from '../../utils/dateUtils';
import {studentHomeworkScheduleEntries} from '../../utils/homeworkSchedule';
import {summarizeStudentHomeworkProgress} from '../../utils/studentHomeworkProgress';
import {LgsCountdown} from '../common/LgsCountdown';
import {excludedMetricTaskIds, isStudyRecordIncludedInMetrics, isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';
import './StudentDashboard.css';

interface StudentDashboardProps {
  onNavigateTab: (tab: string) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({onNavigateTab}) => {
  const {
    currentUser,
    studentProfiles,
    dailyTasks,
    studyRecords,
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
    ? dailyTasks.filter((task) => task.studentId === studentId && isTaskIncludedInMetrics(task))
    : [];
  const todayTasks = studentHomeworkScheduleEntries(dailyTasks, studentId, today, today);
  const overdueTasks = studentTasks.filter((task) => isTaskOverdue(task, today));
  const completedTasks = studentTasks.filter(
    (task) => getTaskRealization(task.id).verificationStatus === 'VERIFIED',
  ).length;
  const thisWeekEntries = studentHomeworkScheduleEntries(dailyTasks, studentId, weekStart, weekEnd);
  const thisWeekTaskCount = new Set(thisWeekEntries.map((entry) => entry.task.id)).size;
  const excludedPreJoinTaskIds = excludedMetricTaskIds(
    dailyTasks.filter((task) => task.studentId === studentId),
  );
  const todayRecordCount = studentId
    ? studyRecords.filter((record) => record.studentId === studentId
      && record.recordDate === today
      && isStudyRecordIncludedInMetrics(record, excludedPreJoinTaskIds)).length
    : 0;

  const assignedBookIds = assignedStudentBookIds(
    studentResources,
    classResourceAssignments,
    resources,
    studentId || '',
    currentStudent?.classId,
  );
  const assignedBooks = resources.filter((resource) => assignedBookIds.has(resource.id));

  const homeworkProgress = summarizeStudentHomeworkProgress(
    dailyTasks.filter(isTaskIncludedInMetrics),
    studentId,
    today,
    (task) => getTaskRealization(task.id).verificationStatus === 'VERIFIED',
  );
  const weeklyProgress = summarizeStudentHomeworkProgress(
    thisWeekEntries.map(({task}) => task).filter(isTaskIncludedInMetrics),
    studentId,
    today,
    (task) => getTaskRealization(task.id).verificationStatus === 'VERIFIED',
  );
  const weeklyLabel = weeklyProgress.total
    ? weeklyProgress.completed + ' / ' + weeklyProgress.total + ' onaylandı · %' + weeklyProgress.completedPercent
    : 'Bu hafta ödev yok';
  const firstName = currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName;
  const pageCardLabel = `Ödevlerim. Bugünkü görevler ${todayTasks.length}, tamamlanan görevler ${completedTasks}, geciken ödevler ${overdueTasks.length}. Bugüne kadar verilen ${homeworkProgress.total} ödevin ${homeworkProgress.completed} tanesi öğretmen tarafından onaylandı, ${homeworkProgress.incomplete} tanesi tamamlanmadı veya onay bekliyor. Haftalık ilerleme: ${weeklyLabel}.`;

  return (
    <section className="student-dashboard" data-arena-student-dashboard>
      <header className="arena-student-heading">
        <div className="arena-student-greeting">
          <p className="arena-student-kicker">ÖĞRENCİ PORTALI</p>
          <h1>Merhaba, {firstName}</h1>
          <p className="arena-student-date">{formatFullTurkishDate(today)}</p>
        </div>

        <LgsCountdown today={today} />
      </header>

      <button
        type="button"
        className="student-homework-card"
        onClick={() => onNavigateTab('student-all-tasks')}
        aria-label={pageCardLabel}
      >
        <span className="arena-student-homework-glow" aria-hidden="true" />
        <span className="arena-student-homework-inner">
          <span className="arena-student-homework-heading">
            <span>
              <span className="arena-student-homework-eyebrow">ÖDEV TAKİBİ</span>
              <span className="arena-student-homework-title">Ödevlerim</span>
              <span className="arena-student-homework-caption">Atanan ödevlerindeki ilerlemeni görüntüle</span>
            </span>
            <span className="arena-student-homework-action">
              <span>Ödevlerime git</span>
              <ArrowRight aria-hidden="true" />
            </span>
          </span>

          <span className="arena-student-summary-heading">
            <span>Görev özeti</span>
            <span className="arena-student-summary-rule" aria-hidden="true" />
          </span>

          <span className="arena-student-metrics" role="group" aria-label="Görev özeti">
            <span className="arena-student-metric">
              <span className="arena-student-metric-icon is-today"><CalendarDays aria-hidden="true" /></span>
              <span className="arena-student-metric-copy">
                <span>Bugünkü görevler</span>
                <strong>{todayTasks.length}</strong>
              </span>
            </span>
            <span className="arena-student-metric">
              <span className="arena-student-metric-icon is-complete"><CheckCircle2 aria-hidden="true" /></span>
              <span className="arena-student-metric-copy">
                <span>Tamamlanan görevler</span>
                <strong>{completedTasks}</strong>
              </span>
            </span>
            <span className="arena-student-metric">
              <span className="arena-student-metric-icon is-overdue"><AlertCircle aria-hidden="true" /></span>
              <span className="arena-student-metric-copy">
                <span>Geciken ödevler</span>
                <strong>{overdueTasks.length}</strong>
              </span>
            </span>
          </span>

          <span className="arena-student-progress" role="group" aria-label="Haftalık ilerleme">
            <span className="arena-student-progress-heading">
              <span className="arena-student-progress-title">Haftalık ilerleme</span>
              <span className="arena-student-progress-total">{weeklyLabel}</span>
            </span>
            {weeklyProgress.total > 0 && (
              <span className="arena-student-progress-bar" role="progressbar" aria-label="Haftalık onay oranı"
                aria-valuemin={0} aria-valuemax={weeklyProgress.total} aria-valuenow={weeklyProgress.completed}>
                <span className="arena-student-progress-complete" style={{width:weeklyProgress.completedPercent+'%'}} />
                <span className="arena-student-progress-incomplete" style={{width:weeklyProgress.incompletePercent+'%'}} />
              </span>
            )}
          </span>
          <span className="arena-student-progress" role="group" aria-label="Ödev tamamlama durumu">
            <span className="arena-student-progress-heading">
              <span className="arena-student-progress-title">Genel ilerleme</span>
              {homeworkProgress.total > 0 && (
                <span className="arena-student-progress-total">Bugüne kadar verilen {homeworkProgress.total} ödev</span>
              )}
            </span>
            {homeworkProgress.total > 0 ? (
              <>
                <span
                  className="arena-student-progress-bar"
                  role="progressbar"
                  aria-label="Bugüne kadar verilen ödevlerin öğretmen onaylı tamamlanma oranı"
                  aria-valuemin={0}
                  aria-valuemax={homeworkProgress.total}
                  aria-valuenow={homeworkProgress.completed}
                >
                  <span
                    className="arena-student-progress-complete"
                    style={{width: `${homeworkProgress.completedPercent}%`}}
                  />
                  <span
                    className="arena-student-progress-incomplete"
                    style={{width: `${homeworkProgress.incompletePercent}%`}}
                  />
                </span>
                <span className="arena-student-progress-legend">
                  <span className="is-complete">
                    <CheckCircle2 aria-hidden="true" />
                    Onaylandı <strong>{homeworkProgress.completed}</strong> · %{homeworkProgress.completedPercent}
                  </span>
                  <span className="is-incomplete">
                    <Clock3 aria-hidden="true" />
                    Tamamlanmadı / onay bekliyor <strong>{homeworkProgress.incomplete}</strong> · %{homeworkProgress.incompletePercent}
                  </span>
                </span>
              </>
            ) : (
              <span className="arena-student-empty">Henüz ödev yok</span>
            )}
          </span>
        </span>
      </button>

      <section className="arena-student-menu" aria-labelledby="arena-student-menu-title">
        <div className="arena-student-menu-heading">
          <h2 id="arena-student-menu-title">Öğrenci menüsü</h2>
          <p>Çalışmalarına hızlıca ulaş</p>
        </div>
        <div className="arena-student-menu-grid">
          <button
            type="button"
            className="arena-student-menu-card"
            onClick={() => onNavigateTab('student-weekly')}
          >
            <span className="arena-student-menu-card-top">
              <span className="arena-student-menu-icon is-blue"><CalendarDays aria-hidden="true" /></span>
              <span className="arena-student-menu-badge">{thisWeekTaskCount} ödev</span>
            </span>
            <span className="arena-student-menu-card-bottom">
              <span className="arena-student-menu-copy">
                <strong>Haftalık Programım</strong>
                <span>Bu haftanın programında <b>{thisWeekTaskCount}</b> ödev</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="arena-student-menu-arrow" />
            </span>
          </button>

          <button
            type="button"
            className="arena-student-menu-card"
            onClick={() => onNavigateTab('student-resources')}
          >
            <span className="arena-student-menu-card-top">
              <span className="arena-student-menu-icon is-amber"><Library aria-hidden="true" /></span>
              <span className="arena-student-menu-badge">{assignedBooks.length} kaynak</span>
            </span>
            <span className="arena-student-menu-card-bottom">
              <span className="arena-student-menu-copy">
                <strong>Kaynaklarım</strong>
                <span><b>{assignedBooks.length}</b> atanmış kaynak</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="arena-student-menu-arrow" />
            </span>
          </button>

          <button
            type="button"
            className="arena-student-menu-card"
            onClick={() => onNavigateTab('student-performance')}
          >
            <span className="arena-student-menu-card-top">
              <span className="arena-student-menu-icon is-violet"><TrendingUp aria-hidden="true" /></span>
              <span className="arena-student-menu-badge">{completedTasks} onaylı görev</span>
            </span>
            <span className="arena-student-menu-card-bottom">
              <span className="arena-student-menu-copy">
                <strong>Performansım</strong>
                <span><b>{completedTasks}</b> tamamlanan görev · {todayRecordCount} bugünkü kayıt</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="arena-student-menu-arrow" />
            </span>
          </button>
        </div>
      </section>
    </section>
  );
};
