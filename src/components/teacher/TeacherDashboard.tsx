import React from 'react';
import {ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CircleAlert, ClipboardCheck, ClipboardList, Clock3, Library, Pencil, Plus, Users} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {formatFullTurkishDate, getLocalToday} from '../../utils/dateUtils';
import {LgsCountdown} from '../common/LgsCountdown';

interface TeacherDashboardProps {
  onNavigateTab: (tab: string, taskFilter?: 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION') => void;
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
      taskFilter: undefined,
      Icon: CalendarDays,
      tone: 'student-link-icon-blue',
    },
    {
      title: 'Kaynaklarım',
      detail: `${myResources.length} kaynak`,
      tab: 'teacher-resources',
      taskFilter: undefined,
      Icon: Library,
      tone: 'student-link-icon-gold',
    },
    {
      title: 'Raporlar',
      detail: 'Öğrenci ilerlemesi',
      tab: 'teacher-reports',
      taskFilter: undefined,
      Icon: ClipboardCheck,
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
        <LgsCountdown today={today} />
      </header>

      <section className="student-homework-card tarhan-teacher-homework-card" aria-label="Ödevlerim özeti">
        <span className="student-homework-top">
          <span className="student-homework-icon"><BookOpen aria-hidden="true" /></span>
          <span className="tarhan-teacher-homework-actions">
            <button
              type="button"
              className="tarhan-teacher-create-button"
              onClick={() => onNavigateTab('teacher-given-assignments')}
            >
              <Pencil aria-hidden="true" />
              <span><strong>Ödevleri Yönet</strong><small>Düzenle veya sil</small></span>
              <ArrowUpRight aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tarhan-teacher-create-button"
              onClick={() => onNavigateTab('teacher-task-create')}
            >
              <Plus aria-hidden="true" />
              <span><strong>Ödev Ver</strong><small>Yeni ödev oluştur</small></span>
              <ArrowUpRight aria-hidden="true" />
            </button>
          </span>
        </span>
        <span className="student-homework-title">Ödevlerim</span>
        <span className="student-homework-caption">Verdiğiniz ödevleri görüntüleyin ve yönetin.</span>
        <span className="tarhan-teacher-summary-label">Ödev özeti</span>
        <span className="tarhan-teacher-task-metrics">
          <button
            type="button"
            className="tarhan-teacher-task-metric is-students"
            onClick={() => onNavigateTab('teacher-students')}
          >
            <span className="tarhan-teacher-task-metric-icon"><Users aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Öğrencilerim</span>
              <strong>{myStudents.length}</strong>
              <small>Öğrencileri aç</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className="tarhan-teacher-task-metric is-active"
            onClick={() => onNavigateTab('teacher-tasks', 'IN_PROGRESS')}
          >
            <span className="tarhan-teacher-task-metric-icon"><ClipboardList aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Aktif ödevler</span>
              <strong>{metrics.activeTasksCount}</strong>
              <small>Aktif ödevleri görüntüle</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className={`tarhan-teacher-task-metric is-pending${metrics.pendingVerificationCount !== null && metrics.pendingVerificationCount > 0 ? ' has-pending' : ''}`}
            onClick={() => onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')}
          >
            <span className="tarhan-teacher-task-metric-icon"><Clock3 aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Kontrol bekleyen</span>
              <strong>{metrics.pendingVerificationCount ?? '—'}</strong>
              <small>{metrics.pendingVerificationCount === null ? 'Veri doğrulanamadı' : 'Kontrole git'}</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className="tarhan-teacher-task-metric is-overdue"
            onClick={() => onNavigateTab('teacher-tasks', 'OVERDUE')}
          >
            <span className="tarhan-teacher-task-metric-icon"><CircleAlert aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Geciken ödevler</span>
              <strong>{metrics.overdueTasksCount}</strong>
              <small>Geciken ödevleri gör</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
        </span>
        <span className="tarhan-teacher-all-tasks-row">
          <button type="button" onClick={() => onNavigateTab('teacher-tasks')}>
            Tüm ödevlerim <ArrowRight aria-hidden="true" />
          </button>
        </span>
      </section>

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
