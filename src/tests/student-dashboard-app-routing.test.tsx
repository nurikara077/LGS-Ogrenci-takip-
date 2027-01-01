import React from 'react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {prerender} from 'react-dom/static';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));

vi.mock('../context/AppContext', () => ({
  AppProvider: ({children}: {children: React.ReactNode}) => children,
  useApp: () => state.value,
}));
vi.mock('../components/Navbar', () => ({Navbar: () => null}));
vi.mock('../components/common/NotificationsModal', () => ({NotificationsModal: () => null}));

import App from '../App';

describe('student dashboard application routing', () => {
  it('routes the tasks tab to the today-only weekly-program view', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(appSource).toMatch(/activeTab === 'student-tasks'[\s\S]*?<StudentTodayTasksView \/>/);
  });

  it('routes the all-tasks tab to the unfiltered student task list', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(appSource).toMatch(/activeTab === 'student-all-tasks'[\s\S]*?<StudentTasksView key="all" initialFilter="ALL" \/>/);
  });

  it('routes overdue and completed tabs to their matching task filters', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(appSource).toMatch(/activeTab === 'student-overdue'[\s\S]*?<StudentTasksView key="overdue" initialFilter="OVERDUE" \/>/);
    expect(appSource).toMatch(/activeTab === 'student-completed'[\s\S]*?<StudentTasksView key="completed" initialFilter="COMPLETED" \/>/);
  });

  it('keeps the dashboard homework card on the all-tasks route and the daily card on the today route', () => {
    const dashboardSource = readFileSync(resolve(process.cwd(), 'src/components/student/StudentDashboard.tsx'), 'utf8');
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(dashboardSource).toMatch(/student-homework-card[\s\S]*?onClick=\{\(\) => onNavigateTab\('student-all-tasks'\)\}/);
    expect(appSource).toMatch(/activeTab === 'student-tasks'[\s\S]*?<StudentTodayTasksView \/>/);
    expect(appSource).toMatch(/activeTab === 'student-all-tasks'[\s\S]*?<StudentTasksView key="all" initialFilter="ALL" \/>/);
  });

  it('renders the new dashboard route and desktop layout from App', async () => {
    state.value = {
      currentUser: {id: 'student-user', fullName: 'Deniz Öğrenci', role: 'STUDENT'},
      isAuthenticated: true,
      legacyPortalOpen: true,
      educationPortal: {status: {kind: 'idle'}},
      isRestoringSession: false,
      hasSessionPreview: false,
      syncStatus: 'ONLINE_SYNCED',
      classResourceAssignmentsStatus: 'LOADED',
      dailyTasks: [],
      studentProfiles: [],
      studyRecords: [],
      resources: [],
      studentResources: [],
      classResourceAssignments: [],
      isTaskActiveOnDate: () => false,
      isTaskOverdue: () => false,
    };

    // Wait for the lazy dashboard inside Suspense before checking its layout.
    const {prelude} = await prerender(<App />);
    const markup = await new Response(prelude).text();
    const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const dashboardStyles = readFileSync(resolve(process.cwd(), 'src/components/student/StudentDashboard.css'), 'utf8');

    expect(markup).toContain('data-active-tab="student-dashboard"');
    expect(markup).toContain('class="student-dashboard"');
    expect(markup).toContain('data-arena-student-dashboard');
    expect(markup).toContain('Görev özeti');
    expect(markup).toContain('Ödev tamamlama durumu');
    expect(markup).not.toContain('student-dashboard-stats');
    expect(markup).toContain('Ödevlerim');
    expect(markup).toContain('Haftalık Programım');
    expect(markup).toContain('Kaynaklarım');
    expect(markup).toContain('Performansım');
    expect(markup.match(/class="arena-student-menu-card"/g)).toHaveLength(3);
    expect(markup).not.toContain('tarhan-home-hub');
    expect(markup).not.toContain('tarhan-dashboard-shell');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-progress-bar { display: flex; width: 100%; height: 12px;');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-metric-card { display: flex; min-width: 0; min-height: 92px;');
    expect(styles).not.toMatch(/\.student-dashboard\s*\{[^}]*display:\s*none/);
    expect(dashboardStyles).toContain('.tarhan-panel .student-dashboard[data-arena-student-dashboard]');
    expect(dashboardStyles).toContain('.arena-student-menu-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));');
  });
});

it.each(['STUDENT', 'TEACHER', 'INSTITUTE_ADMIN'])('keeps the %s panel closed until verification', async role => {
  state.value = {
    currentUser: {id: 'pending', role}, isAuthenticated: false, isRestoringSession: true,
    hasSessionPreview: true, educationPortal: {status: {kind: 'idle'}}, legacyPortalOpen: true,
  };
  const pending = await new Response((await prerender(<App />)).prelude).text();
  expect(pending).toContain('role="status"');
  expect(pending).not.toContain('tarhan-panel');
  state.value = {...state.value, isRestoringSession: false, retrySession: () => {}};
  const failed = await new Response((await prerender(<App />)).prelude).text();
  expect(failed).toContain('Tekrar dene');
  expect(failed).not.toContain('tarhan-panel');
});
