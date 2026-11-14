import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {getLocalToday, getMondayOfWeek, shiftDate} from '../utils/dateUtils';

const filterState = vi.hoisted(() => ({timeRange: 'weekly', selectedClass: 'ALL'}));
const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: (initial: unknown) => [
      initial === 'weekly' ? filterState.timeRange : initial === 'ALL' ? filterState.selectedClass : initial,
      vi.fn(),
    ],
  };
});

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));
vi.mock('../utils/dateUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/dateUtils')>();
  return {...actual, getLocalToday: () => '2026-11-12'};
});

import {TeacherReports} from '../components/teacher/TeacherReports';

const today = getLocalToday();
const weekStart = getMondayOfWeek(today);
const weekEnd = shiftDate(weekStart, 6);
const monthStart = `${today.slice(0, 7)}-01`;
const previousMonthEnd = shiftDate(monthStart, -1);
const tasks = [
  {id: 'today', studentId: 'student-a', taskDate: today, targetQuestionCount: 10, targetDurationMinutes: 10, isCompleted: true},
  {id: 'pre-join', studentId: 'student-a', taskDate: today, targetQuestionCount: 100, targetDurationMinutes: 100, isCompleted: false, isPreJoinExempt: true},
  {id: 'week-start', studentId: 'student-b', taskDate: weekStart, targetQuestionCount: 20, targetDurationMinutes: 20, isCompleted: false},
  {id: 'week-end', studentId: 'student-a', taskDate: weekEnd, targetQuestionCount: 30, targetDurationMinutes: 30, isCompleted: false},
  {id: 'month-start', studentId: 'student-b', taskDate: monthStart, targetQuestionCount: 50, targetDurationMinutes: 50, isCompleted: false},
  {id: 'previous-month', studentId: 'student-b', taskDate: previousMonthEnd, targetQuestionCount: 40, targetDurationMinutes: 40, isCompleted: false},
];
const records = tasks.map((task, index) => ({
  id: `record-${task.id}`,
  studentId: task.studentId,
  dailyTaskId: task.id,
  recordDate: task.taskDate,
  actualQuestionCount: task.isPreJoinExempt ? 1000 : (tasks.slice(0, index).filter((previousTask) => !previousTask.isPreJoinExempt).length + 1) * 2,
  actualDurationMinutes: task.isPreJoinExempt ? 1000 : (tasks.slice(0, index).filter((previousTask) => !previousTask.isPreJoinExempt).length + 1) * 5,
}));
const students = [
  {id: 'student-a', userId: 'user-a', classId: 'class-a'},
  {id: 'student-b', userId: 'user-b', classId: 'class-b'},
];

function renderReport(timeRange: 'daily' | 'weekly' | 'monthly', selectedClass = 'ALL') {
  filterState.timeRange = timeRange;
  filterState.selectedClass = selectedClass;
  appState.value = {
    currentUser: {id: 'teacher-user', role: 'TEACHER'},
    studentProfiles: students,
    users: [
      {id: 'user-a', fullName: 'Öğrenci A'},
      {id: 'user-b', fullName: 'Öğrenci B'},
    ],
    dailyTasks: tasks,
    studyRecords: records,
    subjects: [],
    classes: [
      {id: 'class-a', name: '8-A'},
      {id: 'class-b', name: '8-B'},
    ],
    getTeacherStudents: () => students,
    getTeacherClasses: () => [
      {id: 'class-a', name: '8-A'},
      {id: 'class-b', name: '8-B'},
    ],
    getTeacherVisibleTasks: () => tasks,
  };
  return renderToStaticMarkup(<TeacherReports onSelectStudent={() => undefined} />);
}

function expectKpis(html: string, planned: number, actual: number, totalTasks: number) {
  expect(html).toContain(`Hedef: ${planned}</span>`);
  expect(html).toContain(`class="text-2xl font-bold text-slate-900">${actual}</span>`);
  expect(html).toContain(`Toplam: ${totalTasks}</span>`);
}

describe('teacher report filters', () => {
  it('filters daily KPIs and student ranking to today', () => {
    const html = renderReport('daily');
    expectKpis(html, 10, 2, 1);
    expect(html).toContain('Öğrenci A');
    expect(html).toContain('2 / 10 Soru • 5 dk');
  });

  it('includes Monday and Sunday and excludes tasks outside the current week', () => {
    const html = renderReport('weekly');
    expectKpis(html, 60, 12, 3);
    expect(html).toContain('8 / 40 Soru • 20 dk');
  });

  it('includes the first day of the month and excludes the previous month', () => {
    const html = renderReport('monthly');
    const monthlyTasks = tasks.filter((task) =>
      !task.isPreJoinExempt && task.taskDate.slice(0, 7) === today.slice(0, 7)
    );
    const monthlyTaskIds = new Set(monthlyTasks.map((task) => task.id));
    const monthlyRecords = records.filter((record) => monthlyTaskIds.has(record.id.replace('record-', '')));
    expectKpis(
      html,
      monthlyTasks.reduce((sum, task) => sum + task.targetQuestionCount, 0),
      monthlyRecords.reduce((sum, record) => sum + record.actualQuestionCount, 0),
      monthlyTasks.length,
    );
  });

  it('filters the student list, tasks, records, and KPIs to the selected class', () => {
    const html = renderReport('weekly', 'class-a');
    expectKpis(html, 40, 8, 2);
    expect(html).toContain('alt="Öğrenci A"');
    expect(html).not.toContain('alt="Öğrenci B"');
    expect(html).toContain('8 / 40 Soru • 20 dk');
  });

  it('offers only the teacher’s available classes in the class filter', () => {
    const html = renderReport('weekly');
    expect(html).toContain('id="teacher-report-class-filter"');
    expect(html).toContain('<option value="class-a">8-A</option>');
    expect(html).toContain('<option value="class-b">8-B</option>');
  });
});
