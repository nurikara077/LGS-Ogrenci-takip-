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
const contextSource = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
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
  it('renders the student access and three actionable task summaries, assignment action, and three teacher menu actions', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'PENDING', description: 'Bekleyen kayıt açıklaması'},
    ]);
    const html = renderDashboard();

    expect(html.match(/class="tarhan-teacher-task-metric [^"]+"/g)).toHaveLength(4);
    expect(html.match(/class="student-dashboard-link-card"/g)).toHaveLength(3);
    expect(html).toContain('Aktif ödevler');
    expect(html).toContain('Kontrol bekleyen');
    expect(html).toContain('Geciken ödevler');
    expect(html).toContain('Tüm ödevlerim');
    expect(html).toContain('Öğretmen menüsü');
    expect(html).toContain('Ödev Ver');
    expect(html).toContain('Haftalık Plan');
    expect(html).toContain('Öğrencilerim');
    expect(html).toContain('Öğrencileri aç');
    expect(html).toContain('Kaynaklarım');
    expect(html).toContain('Raporlar');
    expect(html).toContain('Verdiğiniz ödevleri görüntüleyin ve yönetin.');
    expect(html).toContain('aria-label="LGS geri sayımı"');
    expect(html).toContain('13 Haziran 2027');
    expect(html).toContain('student-homework-icon');
    expect(html).not.toContain('student-dashboard-greeting-mark');
    expect(html).not.toContain('Bekleyen kayıt açıklaması');
    expect(html).not.toContain('student-page-progress');
    expect(html).toContain('>3</strong>');
    expect(html).toContain('>1</strong>');
    expect(html).toContain('>2</strong>');
    expect(dashboardSource).toContain("onNavigateTab('teacher-task-create')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-students')");
    expect(dashboardSource).toContain('myStudents.length');
    expect(dashboardSource).toContain('metrics.activeTasksCount');
    expect(dashboardSource).toContain('metrics.pendingVerificationCount');
    expect(dashboardSource).toContain('metrics.overdueTasksCount');
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'IN_PROGRESS')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'OVERDUE')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks')");
  });

  it('keeps the dashboard planner route without a top-navigation shortcut', () => {
    expect(navbarSource).not.toContain('onOpenTeacherPlanner');
    expect(navbarSource).not.toContain('aria-label="Haftalık Plan"');
    expect(appSource).toContain("activeTab === 'teacher-planner'");
    expect(dashboardSource).toContain("tab: 'teacher-planner'");
  });

  it('routes each dashboard task metric to its corresponding task filter', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'PENDING'},
      {id: 'other-student-task', studentId: 'student-other', isCompleted: true, verificationStatus: 'PENDING'},
      {id: 'not-completed-task', studentId: 'student-authorized', isCompleted: false, verificationStatus: 'PENDING'},
      {id: 'verified-task', studentId: 'student-authorized', isCompleted: true, verificationStatus: 'VERIFIED'},
    ]);
    const html = renderDashboard();

    expect(html.match(/class="tarhan-teacher-task-metric [^"]+"/g)).toHaveLength(4);
    expect(html).toContain('>1</strong>');
    expect(html).not.toContain('pending-task');
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'IN_PROGRESS')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'OVERDUE')");
    expect(appSource).toContain("useState<'ALL' | 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION'>('ALL')");
    expect(dashboardSource).toContain('onNavigateTab(tab, taskFilter)');
    expect(appSource).toContain('teacherTasksInitialFilter');
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
    expect(appSource).toContain("useState<'ALL' | 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION'>('ALL')");
    expect(appSource).toContain('initialFilter={teacherTasksInitialFilter}');
    expect(tasksSource).toContain("initialFilter = 'ALL'");
    expect(tasksSource).toContain("useState<TeacherTasksFilter>(initialFilter)");
    expect(tasksSource).toContain("if (displayStatus !== 'PENDING') return false;");
    expect(dashboardSource).toContain('getTeacherDashboardMetrics(currentUser.id, today)');
    expect(contextSource).toContain('const myTasks = getTeacherVisibleTasks(effectiveUser.id).filter');
    expect(contextSource).toContain('pendingVerification = myTasks.filter(isTeacherTaskPendingVerification)');
  });

  it('opens the complete teacher task list without applying a filter', () => {
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks')");
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
  });

  it('places a separate assignment-management card before task creation and routes it independently', () => {
    setDashboardState([]);
    const html = renderDashboard();
    const manageAssignmentsIndex = html.indexOf('<strong>Ödevleri Yönet</strong>');
    const createTaskIndex = html.indexOf('<strong>Ödev Ver</strong>');

    expect(manageAssignmentsIndex).toBeGreaterThanOrEqual(0);
    expect(manageAssignmentsIndex).toBeLessThan(createTaskIndex);
    expect(html).toContain('Düzenle veya sil');
    expect(dashboardSource).toContain("onNavigateTab('teacher-given-assignments')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-task-create')");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks')");
    expect(appSource).toContain("activeTab === 'teacher-given-assignments'");
    expect(appSource).toContain('<TeacherTasksView mode="GIVEN_ONLY"');
  });

  it('renders zero metrics without hiding labels or navigation actions', () => {
    setDashboardState([], {activeTasksCount: 0, overdueTasksCount: 0});
    const html = renderDashboard();

    expect(html).toContain('Aktif ödevler');
    expect(html).toContain('Kontrol bekleyen');
    expect(html).toContain('Geciken ödevler');
    expect(html).toContain('Tüm ödevlerim');
    expect(html.match(/<strong>0<\/strong>/g)).toHaveLength(3);
    expect(html).not.toContain('has-pending');
  });

  it('does not present an unavailable pending count as zero', () => {
    setDashboardState([]);
    appState.value = {...appState.value, getTeacherDashboardMetrics: () => ({
      myTasks: [],
      activeTasksCount: 0,
      overdueTasksCount: 0,
      pendingVerificationCount: null,
    })};
    const html = renderDashboard();

    expect(html).toContain('<strong>—</strong>');
    expect(html).toContain('Veri doğrulanamadı');
    expect(html).not.toContain('class="tarhan-teacher-task-metric is-pending has-pending"');
  });

  it('reuses student dashboard cards and keeps teacher layout responsive and scrollable', () => {
    expect(styles).toContain('.student-dashboard { width: 100%; max-width: 1180px; margin: 0 auto; padding: 34px 0 48px; }');
    expect(styles).not.toMatch(/\.student-dashboard\.tarhan-teacher-dashboard\s*\{[^}]*max-width:/);
    expect(styles).toContain('@media (min-width:640px) and (max-width:1199px)');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(2,minmax(0,1fr)); }');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(3,minmax(0,1fr)); }');
    expect(styles).toContain('@media (max-width: 639px)');
    expect(styles).toContain('.student-dashboard-links { grid-template-columns: 1fr; gap: 10px; }');
    expect(styles).toContain('.tarhan-dashboard-shell .student-dashboard.tarhan-teacher-dashboard { flex:1 1 auto; min-height:0; overflow-y:auto;');
    expect(styles).toContain('.student-dashboard-link-card { min-height: 82px; }');
    expect(styles).toContain('.tarhan-teacher-task-metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr));');
    expect(styles).toContain('.tarhan-teacher-task-metric.is-students');
    expect(styles).toContain('.tarhan-teacher-task-metric.is-pending.has-pending');
    expect(styles).toContain('.tarhan-teacher-task-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); }');
    expect(styles).toContain('.tarhan-teacher-create-button:focus-visible');
    expect(styles).toContain('.tarhan-teacher-homework-actions { display:flex; align-items:center; gap:10px; }');
    expect(styles).toContain('.tarhan-teacher-homework-actions { width:100%; flex-direction:column; align-items:stretch; }');
    expect(styles).toContain('.tarhan-teacher-homework-actions .tarhan-teacher-create-button { width:100%; min-width:0; justify-content:flex-start; }');
    expect(styles).toContain('.tarhan-teacher-task-metric:focus-visible');
    expect(styles).toContain('.tarhan-teacher-all-tasks-row button:focus-visible');
    expect(styles).toContain('.tarhan-teacher-task-metrics { grid-template-columns:minmax(0,1fr);');
  });
});
