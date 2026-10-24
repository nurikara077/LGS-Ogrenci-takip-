import React from 'react';
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));

import {TeacherDashboard} from '../components/teacher/TeacherDashboard';

const dashboardSource = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherDashboard.tsx'), 'utf8');
const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const tasksSource = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'), 'utf8');
const navbarSource = readFileSync(resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

function renderDashboard() {
  return renderToStaticMarkup(
    <TeacherDashboard onNavigateTab={() => undefined} />,
  );
}

function setDashboardState(
  tasks: Array<Record<string, unknown>>,
  metrics: {activeTasksCount?: number; overdueTasksCount?: number} = {},
) {
  const authorizedTasks = tasks.filter((task) => task.studentId === 'student-authorized');
  const pendingVerificationCount = authorizedTasks.filter(
    (task) => task.isCompleted === true && task.verificationStatus === 'PENDING',
  ).length;
  appState.value = {
    currentUser: {id: 'teacher-user', fullName: 'Öğretmen Test', role: 'TEACHER'},
    teacherProfiles: [{userId: 'teacher-user', branchSubjectId: 'subject'}],
    subjects: [{id: 'subject', name: 'Matematik'}],
    getTeacherStudents: () => [{id: 'student-authorized'}],
    getTeacherAssignedResources: () => [],
    getTeacherDashboardMetrics: () => ({
      myTasks: authorizedTasks,
      activeTasksCount: metrics.activeTasksCount ?? 3,
      overdueTasksCount: metrics.overdueTasksCount ?? 2,
      pendingVerificationCount,
    }),
  };
}

describe('teacher dashboard summary and pending review navigation', () => {
  it('renders the three actionable summaries, assignment action, and four teacher navigation actions', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'PENDING', description: 'Bekleyen kayıt açıklaması'},
    ]);
    const html = renderDashboard();

    expect(html.match(/class="student-stat-card(?: student-stat-card-primary)?"/g)).toHaveLength(3);
    expect(html.match(/class="student-dashboard-link-card"/g)).toHaveLength(4);
    expect(html).toContain('Öğrencileri aç');
    expect(html).toContain('Aktif ödevler');
    expect(html).toContain('Toplam 1 ödev');
    expect(html).toContain('Geciken ödevler');
    expect(html).toContain('Gecikenleri incele');
    expect(html).toContain('Öğretmen menüsü');
    expect(html).toContain('Ödev Ver');
    expect(html).toContain('Haftalık Plan');
    expect(html).not.toContain('>Öğrencilerim</strong>');
    expect(html).not.toContain('>Ödevlerim</strong>');
    expect(html).toContain('Kaynaklarım');
    expect(html).toContain('Raporlar');
    expect(html).toContain('Kontrole git');
    expect(html).toContain('Sınıfa veya öğrenciye yeni ödev oluştur.');
    expect(html).not.toContain('Bekleyen kayıt açıklaması');
    expect(html).not.toContain('Hızlı işlem');
    expect(html).not.toContain('Plan oluştur');
    expect(html).not.toContain('Kontrol bekleyenler');
    expect(html).not.toContain('Ödevlerime git');
    expect(html).not.toContain('student-page-progress');
    expect(html).toContain('>3</strong>');
    expect(dashboardSource).toContain("onNavigateTab('teacher-task-create')");
    expect(dashboardSource).toContain('metrics.activeTasksCount');
    expect(dashboardSource).toContain('metrics.myTasks.length');
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'IN_PROGRESS')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'OVERDUE')");
  });

  it('keeps a compact teacher navigation route to the weekly planner', () => {
    expect(navbarSource).toContain('onOpenTeacherPlanner');
    expect(navbarSource).toContain('aria-label="Haftalık Plan"');
    expect(appSource).toContain("setActiveTab('teacher-planner')");
    expect(dashboardSource).toContain("tab: 'teacher-planner'");
  });

  it('routes the review action to the pending filter where completed pending records remain visible', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'PENDING'},
      {id: 'other-student-task', studentId: 'student-other', isCompleted: true, verificationStatus: 'PENDING'},
      {id: 'not-completed-task', studentId: 'student-authorized', isCompleted: false, verificationStatus: 'PENDING'},
      {id: 'verified-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'VERIFIED'},
    ]);
    const html = renderDashboard();

    expect(html).toContain('1 bekleyen kayıt');
    expect(html.match(/bekleyen kayıt/g)).toHaveLength(1);
    expect(html).not.toContain('pending-task');
    expect(dashboardSource).toContain("taskFilter: 'PENDING_VERIFICATION' as const");
    expect(appSource).toContain("useState<'ALL' | 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION'>('ALL')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'OVERDUE')");
    expect(dashboardSource).toContain('onNavigateTab(tab, taskFilter)');
    expect(appSource).toContain('teacherTasksInitialFilter');
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
    expect(appSource).toContain("useState<'ALL' | 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION'>('ALL')");
    expect(appSource).toContain('initialFilter={teacherTasksInitialFilter}');
    expect(tasksSource).toContain("initialFilter = 'ALL'");
    expect(tasksSource).toContain("useState<TeacherTasksFilter>(initialFilter)");
    expect(tasksSource).toContain("calc.verificationStatus !== 'PENDING' || !task.isCompleted");
  });

  it('keeps normal task navigation on the all-tasks filter', () => {
    expect(dashboardSource).toContain("tab: 'teacher-tasks'");
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
  });

  it('renders zero metrics without hiding summary labels or secondary actions', () => {
    setDashboardState([], {activeTasksCount: 0, overdueTasksCount: 0});
    const html = renderDashboard();

    expect(html).toContain('Toplam 0 ödev');
    expect(html).toContain('Gecikenleri incele');
    expect(html).toContain('0 bekleyen kayıt');
    expect(html.match(/<strong>0<\/strong>/g)).toHaveLength(2);
  });

  it('reuses student dashboard cards and keeps teacher layout responsive and scrollable', () => {
    expect(styles).toContain('.student-dashboard { width: 100%; max-width: 1180px; margin: 0 auto; padding: 34px 0 48px; }');
    expect(styles).not.toMatch(/\.student-dashboard\.tarhan-teacher-dashboard\s*\{[^}]*max-width:/);
    expect(styles).toContain('@media (min-width:640px) and (max-width:1199px)');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(2,minmax(0,1fr)); }');
    expect(styles).toContain('@media (min-width:1200px)');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(4,minmax(0,1fr)); }');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(4,minmax(0,1fr)); }');
    expect(styles).toContain('@media (max-width: 639px)');
    expect(styles).toContain('.student-dashboard-links { grid-template-columns: 1fr; gap: 10px; }');
    expect(styles).toContain('.tarhan-dashboard-shell .student-dashboard.tarhan-teacher-dashboard { flex:1 1 auto; min-height:0; overflow-y:auto;');
    expect(styles).toContain('.student-dashboard-link-card { min-height: 82px; }');
  });
});
