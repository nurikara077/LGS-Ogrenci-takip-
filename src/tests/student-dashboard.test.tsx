import React from 'react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {DailyTask} from '../types';
import {resolveStudentNavigationTab} from '../utils/studentNavigation';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentDashboard} from '../components/student/StudentDashboard';
import {StudentTasksView} from '../components/student/StudentTasksView';
import {StudentTodayTasksView} from '../components/student/StudentTodayTasksView';

afterEach(() => vi.useRealTimers());

function dashboardTasks(): DailyTask[] {
  return [
    {
      id: 'completed-pages',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-10',
      dueDate: '2026-10-18',
      taskType: 'PAGE_TARGET',
      startPage: 1,
      endPage: 2,
      isCompleted: true,
      createdAt: '2026-10-10T00:00:00Z',
    },
    {
      id: 'overdue-pages',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-10',
      dueDate: '2026-10-18',
      taskType: 'PAGE_TARGET',
      startPage: 3,
      endPage: 4,
      isCompleted: false,
      createdAt: '2026-10-10T00:00:00Z',
    },
    {
      id: 'ongoing-pages',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-18',
      dueDate: '2026-10-22',
      taskType: 'PAGE_TARGET',
      startPage: 5,
      endPage: 6,
      isCompleted: false,
      createdAt: '2026-10-18T00:00:00Z',
    },
    {
      id: 'completed-today',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      taskDate: '2026-10-19',
      dueDate: '2026-10-19',
      taskType: 'QUESTION_TARGET',
      isCompleted: true,
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'open-today',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      taskDate: '2026-10-19',
      dueDate: '2026-10-19',
      taskType: 'QUESTION_TARGET',
      isCompleted: false,
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'future-task',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      taskDate: '2026-10-30',
      dueDate: '2026-10-30',
      taskType: 'QUESTION_TARGET',
      isCompleted: false,
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'another-students-pages',
      studentId: 'student-2',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-10',
      dueDate: '2026-10-18',
      taskType: 'PAGE_TARGET',
      startPage: 7,
      endPage: 99,
      isCompleted: false,
      createdAt: '2026-10-10T00:00:00Z',
    },
  ];
}

function setupDashboard(studentProfiles = [{id: 'student-1', userId: 'user-1', classId: 'class-1'}]) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-19T12:00:00'));
  state.value = {
    currentUser: {id: 'user-1', fullName: 'Deniz Öğrenci', role: 'STUDENT'},
    studentProfiles,
    dailyTasks: dashboardTasks(),
    getTaskRealization: (taskId: string) => ({
      verificationStatus: taskId === 'completed-today' ? 'VERIFIED' : 'PENDING',
    }),
    studyRecords: [{
      id: 'record-1',
      dailyTaskId: 'overdue-pages',
      studentId: 'student-1',
      resourceId: 'book-1',
      recordDate: '2026-10-19',
      actualQuestionCount: 0,
      actualDurationMinutes: 15,
      completedStartPage: 3,
      completedEndPage: 3,
      createdAt: '2026-10-19T08:00:00Z',
    }],
    resources: [{
      id: 'book-1',
      subjectId: 'math',
      title: 'Matematik çalışma kitabı',
      publisher: 'Tarhan',
      gradeLevel: 8,
      totalPages: 100,
      startPage: 1,
      endPage: 100,
      createdAt: '2026-10-01T00:00:00Z',
      isDeleted: false,
      isArchived: false,
    }],
    subjects: [{id: 'math', name: 'Matematik', colorHex: '#10B981'}],
    studentResources: [{
      id: 'assignment-1',
      studentId: 'student-1',
      resourceId: 'book-1',
      assignedStartPage: 1,
      assignedEndPage: 6,
      status: 'ACTIVE',
      assignedAt: '2026-10-01T00:00:00Z',
    }],
    classResourceAssignments: [],
    isTaskActiveOnDate: (task: DailyTask, date: string) => (
      (task.startDate || task.taskDate) <= date && (task.dueDate || task.taskDate) >= date
    ),
    isTaskOverdue: (task: DailyTask, date: string) => (
      !task.isCompleted && (task.dueDate || task.taskDate) < date
    ),
  };
}

function collectButtons(node: React.ReactNode): React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>>[] {
  if (Array.isArray(node)) return node.flatMap(collectButtons);
  if (!React.isValidElement(node)) return [];

  const element = node as React.ReactElement<{
    children?: React.ReactNode;
  } & React.ButtonHTMLAttributes<HTMLButtonElement>>;
  const nested = collectButtons(element.props.children);
  return element.type === 'button' ? [element, ...nested] : nested;
}

describe('student dashboard', () => {
  it('restores students to a student view instead of a stale teacher or admin tab', () => {
    expect(resolveStudentNavigationTab('STUDENT', 'teacher-dashboard', 'student-dashboard'))
      .toBe('student-dashboard');
    expect(resolveStudentNavigationTab('STUDENT', 'admin-dashboard', 'student-dashboard'))
      .toBe('student-dashboard');
    expect(resolveStudentNavigationTab('STUDENT', 'student-weekly', 'student-dashboard'))
      .toBe('student-weekly');
    expect(resolveStudentNavigationTab('STUDENT', 'student-all-tasks', 'student-dashboard'))
      .toBe('student-all-tasks');
    expect(resolveStudentNavigationTab('STUDENT', 'student-completed', 'student-dashboard'))
      .toBe('student-completed');
    expect(resolveStudentNavigationTab('TEACHER', 'teacher-dashboard', 'teacher-dashboard'))
      .toBe('teacher-dashboard');
  });

  it('routes today tasks and completed tasks to separate student views', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(appSource).toMatch(/activeTab === 'student-tasks'[\s\S]*?<StudentTodayTasksView \/>/);
    expect(appSource).toMatch(/activeTab === 'student-all-tasks'[\s\S]*?<StudentTasksView key="all" initialFilter="ALL" \/>/);
    expect(appSource).toMatch(/activeTab === 'student-completed'[\s\S]*?<StudentTasksView key="completed" initialFilter="COMPLETED" \/>/);
  });

  it('renders task counts and verified homework completion in the homework card', () => {
    setupDashboard();
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);

    expect(html).toContain('Merhaba, Deniz');
    expect(html).toContain('19 Ekim 2026 Pazartesi');
    expect(html).toContain('13 Haziran 2027');
    expect(html).toContain('<strong>237</strong>');
    expect(html).toContain('aria-label="Görev özeti"');
    expect(html).toMatch(/Bugünkü görevler<\/span><strong>2<\/strong>/);
    expect(html).toMatch(/Tamamlanan görevler<\/span><strong>1<\/strong>/);
    expect(html).toMatch(/Geciken ödevler<\/span><strong>1<\/strong>/);
    expect(html).toContain('aria-label="Ödev tamamlama durumu"');
    expect(html).toContain('aria-valuemax="5"');
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('Bugüne kadar verilen 5 ödev');
    expect(html).toContain('Onaylandı <strong>1</strong> · %20');
    expect(html).toContain('Tamamlanmadı / onay bekliyor <strong>4</strong> · %80');
    expect(html).toContain('width:20%');
    expect(html).toContain('width:80%');
    expect(html).not.toContain('Sayfa ilerlemesi');
    expect(html).not.toContain('student-dashboard-stats');
    expect(html).toContain('Haftalık Programım');
    expect(html).toContain('Bu haftanın programında <b>2</b> ödev');
    expect(html).toContain('Kaynaklarım');
    expect(html).toContain('<b>1</b> atanmış kaynak');
    expect(html).toContain('Performansım');
    expect(html).toContain('aria-valuemax="5"');
    expect(html).not.toContain('Merhaba, Eren');
  });

  it('does not fabricate task counts or progress when the student profile is missing', () => {
    setupDashboard([]);
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);

    expect(html).toContain('Henüz ödev yok');
    expect(html).toMatch(/Bugünkü görevler<\/span><strong>0<\/strong>/);
    expect(html).toMatch(/Tamamlanan görevler<\/span><strong>0<\/strong>/);
    expect(html).toMatch(/Geciken ödevler<\/span><strong>0<\/strong>/);
    expect(html).not.toContain('role="progressbar"');
    expect(html).toContain('<b>0</b> atanmış kaynak');
  });

  it('routes every dashboard button to the matching student view', () => {
    setupDashboard();
    const destinations: string[] = [];
    const tree = StudentDashboard({onNavigateTab: (tab) => destinations.push(tab)});

    for (const button of collectButtons(tree)) {
      button.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);
    }

    expect(destinations).toEqual([
      'student-all-tasks',
      'student-weekly',
      'student-resources',
      'student-performance',
    ]);
  });

  it('counts distinct current-week schedule tasks, including assignments started earlier that week span into this week', () => {
    setupDashboard();
    (state.value.dailyTasks as DailyTask[]).push({
      id: 'started-last-week-spans-into-this-week',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-16',
      startDate: '2026-10-16',
      dueDate: '2026-10-23',
      taskType: 'PAGE_TARGET',
      startPage: 1,
      endPage: 20,
      description: 'Spanning assigned pages',
      isCompleted: false,
      createdAt: '2026-10-16T00:00:00Z',
    }, {
      id: 'another-students-current-week-task',
      studentId: 'student-2',
      teacherId: 'teacher-1',
      subjectId: 'math',
      taskDate: '2026-10-19',
      dueDate: '2026-10-21',
      taskType: 'QUESTION_TARGET',
      isCompleted: false,
      createdAt: '2026-10-19T00:00:00Z',
    });
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);

    expect(html).toContain('Bu haftanın programında <b>3</b> ödev');
  });

  it('routes the Ödevlerim card to all tasks', () => {
    setupDashboard();
    const destinations: string[] = [];
    const tree = StudentDashboard({onNavigateTab: (tab) => destinations.push(tab)});
    const homeworkCard = collectButtons(tree).find((button) => button.props.className === 'student-homework-card');

    homeworkCard?.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);

    expect(destinations).toEqual(['student-all-tasks']);
  });

  it('keeps task counts informational while the homework card opens all tasks', () => {
    setupDashboard();
    const destinations: string[] = [];
    const tree = StudentDashboard({onNavigateTab: (tab) => destinations.push(tab)});
    const buttons = collectButtons(tree);
    const allHomework = buttons[0];

    allHomework?.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);

    expect(destinations).toEqual(['student-all-tasks']);
  });

  it('counts today entries and verified completions using the destination views\' filters', () => {
    setupDashboard();
    (state.value.dailyTasks as DailyTask[]).push(
      {
        id: 'active-but-not-scheduled-today',
        studentId: 'student-1',
        teacherId: 'teacher-1',
        subjectId: 'math',
        taskType: 'QUESTION_TARGET',
        taskDate: '2026-10-18',
        dueDate: '2026-10-22',
        isCompleted: false,
        createdAt: '2026-10-18T00:00:00Z',
      },
      {
        id: 'awaiting-approval-today',
        studentId: 'student-1',
        teacherId: 'teacher-1',
        subjectId: 'math',
        taskType: 'QUESTION_TARGET',
        taskDate: '2026-10-19',
        dueDate: '2026-10-19',
        isCompleted: true,
        createdAt: '2026-10-19T00:00:00Z',
      },
    );
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);

    expect(html).toMatch(/Bugünkü görevler<\/span><strong>3<\/strong>/);
    expect(html).toMatch(/Tamamlanan görevler<\/span><strong>1<\/strong>/);
  });

  it('keeps the dashboard, today view, and Today filter on the same student schedule entries', () => {
    setupDashboard();
    (state.value.dailyTasks as DailyTask[]).push({
      id: 'pages-scheduled-for-today',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'math',
      resourceId: 'book-1',
      taskDate: '2026-10-16',
      startDate: '2026-10-16',
      dueDate: '2026-10-23',
      taskType: 'PAGE_TARGET',
      startPage: 1,
      endPage: 20,
      description: 'Spanning assigned pages',
      isCompleted: false,
      createdAt: '2026-10-16T00:00:00Z',
    });

    const dashboard = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);
    const todayView = renderToStaticMarkup(<StudentTodayTasksView />);
    const taskList = renderToStaticMarkup(<StudentTasksView initialFilter="TODAY" />);

    expect(dashboard).toMatch(/Bugünkü görevler<\/span><strong>3<\/strong>/);
    expect(todayView).toContain('3 görev');
    expect(taskList).toMatch(/Bugün<\/span><span[^>]*>3<\/span>/);
    expect(todayView).toContain('Bugünün hedefi: Sayfa 10 - 12');
    expect(taskList).toContain('Spanning assigned pages');
    expect(taskList).toContain('Bugünün hedefi: Sayfa 10 - 12');
  });

  it('keeps homework completion styling responsive and separate from teacher styles', () => {
    const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const dashboardStyles = readFileSync(resolve(process.cwd(), 'src/components/student/StudentDashboard.css'), 'utf8');

    expect(dashboardStyles).toContain('.arena-student-progress-complete { height: 100%; background: linear-gradient(90deg, #34d399, #22d37f);');
    expect(dashboardStyles).toContain('.arena-student-progress-incomplete { height: 100%; background: linear-gradient(90deg, #fb7185, #ef4444);');
    expect(dashboardStyles).toContain('.tarhan-panel .student-dashboard[data-arena-student-dashboard]');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard');
    expect(dashboardStyles).toContain('@media (min-width: 640px) and (max-width: 1023px)');
    expect(dashboardStyles).toContain('@media (max-width: 639px)');
    expect(dashboardStyles).toContain('@media (max-width: 380px)');
    expect(dashboardStyles).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
