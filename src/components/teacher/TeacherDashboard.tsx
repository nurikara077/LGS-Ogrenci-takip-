import React from 'react';
import {ArrowUpRight, BookOpen, CalendarDays, Check, CheckCircle2, ClipboardCheck, Clock3, Library, Plus, Users} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {formatFullTurkishDate, getLocalToday} from '../../utils/dateUtils';

interface TeacherDashboardProps {
  onNavigateTab: (tab: string, taskFilter?: 'OVERDUE' | 'PENDING_VERIFICATION') => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({onNavigateTab}) => {
  const {
    currentUser,
    teacherProfiles,
    subjects,
    getTeacherStudents,
    getTeacherAssignedResources,
    getTeacherDashboardMetrics,
  } = useApp();

  const teacherProfile = teacherProfiles.find((profile) => profile.userId === currentUser.id);
  const subject = subjects.find((item) => item.id === teacherProfile?.branchSubjectId);
  const myStudents = getTeacherStudents(currentUser.id);
  const myResources = getTeacherAssignedResources(currentUser.id);
  const today = getLocalToday();
  const metrics = getTeacherDashboardMetrics(currentUser.id, today);

  const menuItems = [
    {
      title: 'Haftalık Plan',
      detail: 'Haftalık ödev dağılımını görüntüleyin.',
      tab: 'teacher-planner',
      Icon: CalendarDays,
      tone: 'student-link-icon-blue',
    },
    {
      title: 'Öğrencilerim',
      detail: `${myStudents.length} öğrenci`,
      tab: 'teacher-students',
      Icon: Users,
      tone: 'student-link-icon-blue',
    },
    {
      title: 'Ödevlerim',
      detail: `${metrics.myTasks.length} ödev · ${metrics.overdueTasksCount} geciken`,
      tab: 'teacher-tasks',
      Icon: Check,
      tone: 'student-link-icon-gold',
    },
    {
      title: 'Kaynaklarım',
      detail: `${myResources.length} kaynak`,
      tab: 'teacher-resources',
      Icon: Library,
      tone: 'student-link-icon-gold',
    },
    {
      title: 'Raporlar',
      detail: 'Öğrenci ilerlemesi',
      tab: 'teacher-reports',
      Icon: ClipboardCheck,
      tone: 'student-link-icon-purple',
    },
    {
      title: 'Kontrole git',
      detail: `${metrics.pendingVerificationCount} bekleyen kayıt`,
      tab: 'teacher-tasks',
      taskFilter: 'PENDING_VERIFICATION' as const,
      Icon: CheckCircle2,
      tone: 'student-link-icon-purple',
    },
  ];

  return (
    <section className="student-dashboard tarhan-teacher-dashboard">
      <header className="student-dashboard-heading">
        <div>
          <p className="student-dashboard-kicker">ÖĞRETMEN PORTALI</p>
          <h1>Merhaba, {currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName}</h1>
          <p className="student-dashboard-date">
            {formatFullTurkishDate(today)}{subject?.name ? ` · ${subject.name} öğretmeni` : ''}
          </p>
        </div>
        <span className="student-dashboard-greeting-mark" aria-hidden="true">
          <BookOpen />
        </span>
      </header>

      <section className="student-dashboard-stats tarhan-teacher-dashboard-stats" aria-label="Öğretmen özeti">
        <button
          type="button"
          className="student-stat-card student-stat-card-primary"
          onClick={() => onNavigateTab('teacher-students')}
        >
          <span className="student-stat-icon student-stat-icon-blue"><Users aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Öğrencilerim</span>
            <strong>{myStudents.length}</strong>
            <span className="student-stat-action">Öğrencileri aç</span>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="student-stat-card"
          onClick={() => onNavigateTab('teacher-tasks')}
        >
          <span className="student-stat-icon student-stat-icon-green"><Check aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Aktif ödevler</span>
            <strong>{metrics.activeTasksCount}</strong>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="student-stat-card"
          onClick={() => onNavigateTab('teacher-tasks', 'OVERDUE')}
        >
          <span className="student-stat-icon student-stat-icon-red"><Clock3 aria-hidden="true" /></span>
          <span className="student-stat-copy">
            <span>Geciken ödevler</span>
            <strong>{metrics.overdueTasksCount}</strong>
          </span>
          <ArrowUpRight className="student-stat-arrow" aria-hidden="true" />
        </button>
      </section>

      <button
        type="button"
        className="student-homework-card tarhan-teacher-homework-card"
        onClick={() => onNavigateTab('teacher-task-create')}
        aria-label="Ödev Ver. Sınıfa veya öğrenciye yeni ödev oluştur."
      >
        <span className="student-homework-top">
          <span className="student-homework-icon"><Plus aria-hidden="true" /></span>
          <span className="student-homework-link">Yeni ödev oluştur <ArrowUpRight aria-hidden="true" /></span>
        </span>
        <span className="student-homework-title">Ödev Ver</span>
        <span className="student-homework-caption">Sınıfa veya öğrenciye yeni ödev oluştur.</span>
      </button>

      <section className="student-dashboard-section" aria-labelledby="teacher-dashboard-links-title">
        <h2 id="teacher-dashboard-links-title">Öğretmen menüsü</h2>
        <div className="student-dashboard-links tarhan-teacher-dashboard-links">
          {menuItems.map(({title, detail, tab, taskFilter, Icon, tone}) => (
            <button
              key={title}
              type="button"
              className="student-dashboard-link-card"
              onClick={() => onNavigateTab(tab, taskFilter)}
            >
              <span className={`student-link-icon ${tone}`}><Icon aria-hidden="true" /></span>
              <span className="student-link-copy">
                <strong>{title}</strong>
                <span>{detail}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
            </button>
          ))}
        </div>
      </section>
    </section>
  );
};
