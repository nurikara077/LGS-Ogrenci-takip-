import React from 'react';
import {ArrowUpRight, BookOpen, CalendarDays, Check, Clock3, TrendingUp} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {assignedStudentBookIds} from '../../utils/activeStudentBooks';
import {formatFullTurkishDate, getLocalToday, getMondayOfWeek, shiftDate} from '../../utils/dateUtils';
import {distributeHomework, hasHomeworkPages} from '../../utils/homeworkSchedule';
import {summarizeStudentHomeworkPages} from '../../utils/studentHomeworkPageSummary';
import type {DailyTask} from '../../types';

interface StudentDashboardProps {
  onNavigateTab: (tab: string) => void;
}

function isTaskCompleted(task: DailyTask): boolean {
  return task.isCompleted
    || task.verificationStatus === 'VERIFIED'
    || task.status === 'COMPLETED'
    || task.status === 'LATE_COMPLETED';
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
    isTaskActiveOnDate,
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
  const todayTasks = studentTasks.filter((task) => (
    hasHomeworkPages(task)
      ? distributeHomework(task).some((day) => day.date === today)
      : isTaskActiveOnDate(task, today)
  ));
  const overdueTasks = studentTasks.filter((task) => isTaskOverdue(task, today));
  const completedToday = todayTasks.filter(isTaskCompleted).length;
  const completedTasks = studentTasks.filter(isTaskCompleted).length;
  const thisWeekTasks = studentTasks.filter((task) => {
    const assignedDate = task.startDate || task.taskDate;
    return assignedDate >= weekStart && assignedDate <= weekEnd;
  });
  const todayRecordCount = studentId
    ? studyRecords.filter((record) => record.studentId === studentId && record.recordDate === today).length
    : 0;

  const assignedBookIds = assignedStudentBookIds(
    studentResources,
    classResourceAssignments,
    resources,
    studentId || '',
    currentStudent?.classId,
  );
  const assignedBooks = resources.filter((resource) => assignedBookIds.has(resource.id));

  const pageSummary = studentId
    ? summarizeStudentHomeworkPages(dailyTasks, studyRecords, studentId, today)
    : null;
  const firstName = currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName;
  const pageWidth = (count: number) => (
    pageSummary && pageSummary.total > 0 ? `${(count / pageSummary.total) * 100}%` : '0%'
  );
  const pageCardLabel = pageSummary?.hasPageData
    ? `Ödevlerim. Tamamlanan ${pageSummary.completed}, geciken ${pageSummary.overdue}, devam eden ${pageSummary.ongoing} sayfa.`
    : 'Ödevlerim. Henüz sayfa verisi yok.';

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

      <section className="student-dashboard-stats" aria-label="Günlük görev özeti">
        <button
          type="button"
          className="student-stat-card"
          onClick={() => onNavigateTab('student-tasks')}
        >
          <span className="student-stat-icon student-stat-icon-blue"><CalendarDays aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Bugünkü görevler</span>
            <strong>{todayTasks.length}</strong>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="student-stat-card"
          onClick={() => onNavigateTab('student-completed')}
        >
          <span className="student-stat-icon student-stat-icon-green"><Check aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Tamamlanan görevler</span>
            <strong>{completedToday}</strong>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="student-stat-card"
          onClick={() => onNavigateTab('student-overdue')}
        >
          <span className="student-stat-icon student-stat-icon-red"><Clock3 aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Geciken ödevler</span>
            <strong>{overdueTasks.length}</strong>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
      </section>

      <button
        type="button"
        className="student-homework-card"
        onClick={() => onNavigateTab('student-tasks')}
        aria-label={pageCardLabel}
      >
        <span className="student-homework-top">
          <span className="student-homework-icon"><BookOpen aria-hidden="true" /></span>
          <span className="student-homework-link">Ödevlerime git <ArrowUpRight aria-hidden="true" /></span>
        </span>
        <span className="student-homework-title">Ödevlerim</span>
        <span className="student-homework-caption">Atanan ödev sayfalarındaki ilerlemen</span>

        {pageSummary?.hasPageData ? (
          <>
            <span
              className="student-page-progress"
              role="img"
              aria-label={`${pageSummary.total} sayfanın ilerleme durumu`}
            >
              <span className="student-page-progress-completed" style={{width: pageWidth(pageSummary.completed)}} />
              <span className="student-page-progress-overdue" style={{width: pageWidth(pageSummary.overdue)}} />
              <span className="student-page-progress-ongoing" style={{width: pageWidth(pageSummary.ongoing)}} />
            </span>
            <span className="student-page-legend" role="group" aria-label="Ödev sayfalarının tamamlanma durumu">
              <span role="img" aria-label={`Tamam: ${pageSummary.completed} sayfa`}>
                <i className="student-page-dot is-completed" aria-hidden="true" />
                Tamamlanan <strong>{pageSummary.completed}</strong>
              </span>
              <span role="img" aria-label={`Geciken: ${pageSummary.overdue} sayfa`}>
                <i className="student-page-dot is-overdue" aria-hidden="true" />
                Geciken <strong>{pageSummary.overdue}</strong>
              </span>
              <span role="img" aria-label={`Devam: ${pageSummary.ongoing} sayfa`}>
                <i className="student-page-dot is-ongoing" aria-hidden="true" />
                Devam eden <strong>{pageSummary.ongoing}</strong>
              </span>
            </span>
          </>
        ) : (
          <span className="student-homework-empty">Sayfa verisi yok</span>
        )}
      </button>

      <section className="student-dashboard-section" aria-labelledby="student-dashboard-links-title">
        <h2 id="student-dashboard-links-title">Öğrenci menüsü</h2>
        <div className="student-dashboard-links">
          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-weekly')}
          >
            <span className="student-link-icon student-link-icon-blue"><CalendarDays aria-hidden="true" /></span>
            <span className="student-link-copy">
              <strong>Haftalık Programım</strong>
              <span>Bu hafta <b>{thisWeekTasks.length}</b> görev planlandı</span>
            </span>
            <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
          </button>
          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-resources')}
          >
            <span className="student-link-icon student-link-icon-gold"><BookOpen aria-hidden="true" /></span>
            <span className="student-link-copy">
              <strong>Kaynaklarım</strong>
              <span><b>{assignedBooks.length}</b> atanmış kaynak</span>
            </span>
            <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
          </button>
          <button
            type="button"
            className="student-dashboard-link-card"
            onClick={() => onNavigateTab('student-performance')}
          >
            <span className="student-link-icon student-link-icon-purple"><TrendingUp aria-hidden="true" /></span>
            <span className="student-link-copy">
              <strong>Performansım</strong>
              <span><b>{completedTasks}</b> tamamlanan görev · {todayRecordCount} bugünkü kayıt</span>
            </span>
            <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
          </button>
        </div>
      </section>
    </section>
  );
};
