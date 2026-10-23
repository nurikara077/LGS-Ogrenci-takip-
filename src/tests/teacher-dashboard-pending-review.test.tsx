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
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

function renderDashboard() {
  return renderToStaticMarkup(
    <TeacherDashboard onSelectStudent={() => undefined} onNavigateTab={() => undefined} />,
  );
}

function setDashboardState(pendingTasks: Array<Record<string, unknown>>) {
  const authorizedTasks = pendingTasks.filter((task) => task.studentId === 'student-authorized');
  appState.value = {
    currentUser: {id: 'teacher-user', fullName: 'Öğretmen Test', role: 'TEACHER'},
    teacherProfiles: [{userId: 'teacher-user', branchSubjectId: 'subject'}],
    subjects: [{id: 'subject', name: 'Matematik'}],
    studentProfiles: [
      {id: 'student-authorized', userId: 'user-authorized'},
      {id: 'student-other', userId: 'user-other'},
    ],
    users: [
      {id: 'user-authorized', fullName: 'Yetkili Öğrenci'},
      {id: 'user-other', fullName: 'Başka Öğrenci'},
    ],
    resources: [],
    getTeacherStudents: () => [{id: 'student-authorized'}],
    getTeacherAssignedResources: () => [],
    getTeacherDashboardMetrics: () => ({myTasks: authorizedTasks, overdueTasksCount: 2}),
    getTaskRealization: (taskId: string) => ({
      verificationStatus: taskId.startsWith('pending-') ? 'PENDING' : 'VERIFIED',
    }),
  };
}

describe('teacher dashboard pending review section', () => {
  it('keeps one standard assignment action and shows dashboard counts only in their functional tiles', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, description: 'Bekleyen kayıt açıklaması'},
    ]);
    const html = renderDashboard();

    expect(html.match(/class="tarhan-home-tile(?: |")/g)).toHaveLength(5);
    expect(html).toContain('Ödev Ver');
    expect(html).toContain('Sınıfa veya öğrenciye yeni ödev oluştur.');
    expect(html).toContain('1 onay bekleyen');
    expect(html).toContain('2 geciken');
    expect(html).toContain('1 öğrenci');
    expect(html).not.toContain('tarhan-home-chip');
    expect(html).not.toContain('Hızlı işlem');
    expect(html).not.toContain('Plan oluştur');
    expect(html).not.toContain('kayıt onay bekliyor');
    expect(dashboardSource).toContain("tab: 'teacher-task-create'");
    expect(dashboardSource).not.toContain("title: 'Ödev Oluştur'");
  });

  it('keeps a compact teacher navigation route to the weekly planner', () => {
    const navbarSource = readFileSync(resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
    expect(navbarSource).toContain('onOpenTeacherPlanner');
    expect(navbarSource).toContain('aria-label="Haftalık Plan"');
    expect(appSource).toContain("setActiveTab('teacher-planner')");
  });

  it('keeps the pending section visible below the home tiles without the page-only hiding class', () => {
    setDashboardState([]);
    expect(dashboardSource).toContain('className="tarhan-teacher-home space-y-6"');
    expect(dashboardSource).not.toContain('className="tarhan-home-page-only space-y-6"');
    expect(styles).toContain('.tarhan-home-page-only > :not(.tarhan-home-hub) { display: none; }');
    expect(styles).not.toContain('.tarhan-dashboard-shell .tarhan-home-page-only > :not(.tarhan-home-hub)');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home {');
    expect(renderDashboard()).toContain('Kontrol bekleyen kayıtlar');
  });

  it('shows authorized completed tasks pending verification and excludes other students', () => {
    setDashboardState([
      {id: 'pending-task', studentId: 'student-authorized', isCompleted: true, description: 'Bekleyen kayıt açıklaması'},
      {id: 'other-student-task', studentId: 'student-other', isCompleted: true, description: 'Yetkisiz kayıt açıklaması'},
      {id: 'not-completed-task', studentId: 'student-authorized', isCompleted: false, description: 'Tamamlanmamış kayıt'},
      {id: 'verified-task', studentId: 'student-authorized', isCompleted: true, description: 'Doğrulanmış kayıt'},
    ]);
    const html = renderDashboard();

    expect(html).toContain('Kontrole git');
    expect(html).toContain('1 onay bekleyen');
    expect(html).not.toMatch(/Kontrole git \(\d+\)/);
    expect(html).toContain('Yetkili Öğrenci');
    expect(html).toContain('Bekleyen kayıt açıklaması');
    expect(html).not.toContain('Başka Öğrenci');
    expect(html).not.toContain('Yetkisiz kayıt açıklaması');
    expect(html).not.toContain('Tamamlanmamış kayıt');
    expect(html).not.toContain('Doğrulanmış kayıt');
  });

  it('shows an empty state when there are no pending records', () => {
    setDashboardState([]);
    const html = renderDashboard();

    expect(html).toContain('Kontrole git');
    expect(html).toContain('Şu an bekleyen kayıt yok');
  });

  it('counts and lists multiple authorized tasks awaiting verification', () => {
    setDashboardState([
      {id: 'pending-first', studentId: 'student-authorized', isCompleted: true, description: 'İlk bekleyen kayıt'},
      {id: 'pending-second', studentId: 'student-authorized', isCompleted: true, description: 'İkinci bekleyen kayıt'},
      {id: 'pending-other-student', studentId: 'student-other', isCompleted: true, description: 'Yetkisiz bekleyen kayıt'},
    ]);
    const html = renderDashboard();

    expect(html).toContain('Kontrole git');
    expect(html).toContain('2 onay bekleyen');
    expect(html).toContain('İlk bekleyen kayıt');
    expect(html).toContain('İkinci bekleyen kayıt');
    expect(html).not.toContain('Yetkisiz bekleyen kayıt');
  });

  it('opens the tasks page with pending verification selected from the review action', () => {
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')");
    expect(appSource).toContain('teacherTasksInitialFilter');
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
    expect(appSource).toContain('initialFilter={teacherTasksInitialFilter}');
    expect(tasksSource).toContain("initialFilter = 'ALL'");
    expect(tasksSource).toContain('useState<TeacherTasksFilter>(initialFilter)');
  });

  it('keeps normal tasks navigation on the all-tasks filter', () => {
    expect(dashboardSource).toContain("tab: 'teacher-tasks'");
    expect(dashboardSource).toContain("onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION')");
    expect(appSource).toContain("setTeacherTasksInitialFilter(taskFilter ?? 'ALL')");
  });

  it('keeps the review list scrollable and home tiles responsive at phone, tablet, and desktop widths', () => {
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home {');
    expect(styles).toContain('overflow-y: auto;');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home .tarhan-home-tiles {');
    expect(styles).toContain('grid-template-rows: none;');
    expect(styles).toContain('@media (min-width: 768px)');
    expect(styles).toContain('@media (max-width: 1023px)');
    expect(styles).toContain('@media (max-width: 639px)');
  });
});
