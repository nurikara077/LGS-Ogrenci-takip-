import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {getLocalToday, shiftDate} from '../utils/dateUtils';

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

import {TeacherReports} from '../components/teacher/TeacherReports';

const today = getLocalToday();
const yesterday = shiftDate(today, -1);
const tomorrow = shiftDate(today, 1);
const outsideReportRange = shiftDate(today, -45);
const students = [
  {id: 'student-a', userId: 'user-a', classId: 'class-a'},
  {id: 'student-b', userId: 'user-b', classId: 'class-b'},
];
const tasks = [
  {id: 'overdue', studentId: 'student-a', subjectId: 'subject', taskDate: outsideReportRange, dueDate: yesterday, description: 'Expired task', isCompleted: false},
  {id: 'due-today', studentId: 'student-a', subjectId: 'subject', taskDate: outsideReportRange, dueDate: today, description: 'Today task', isCompleted: false},
  {id: 'due-tomorrow', studentId: 'student-a', subjectId: 'subject', taskDate: outsideReportRange, dueDate: tomorrow, description: 'Future task', isCompleted: false},
  {id: 'missing-due-today', studentId: 'student-a', subjectId: 'subject', taskDate: today, description: 'Missing due date today', isCompleted: false},
  {id: 'completed', studentId: 'student-a', subjectId: 'subject', taskDate: outsideReportRange, dueDate: yesterday, description: 'Completed task', isCompleted: true},
  {id: 'verified', studentId: 'student-a', subjectId: 'subject', taskDate: outsideReportRange, dueDate: yesterday, description: 'Verified task', isCompleted: false, verificationStatus: 'VERIFIED'},
  {id: 'fallback-date', studentId: 'student-a', subjectId: 'subject', taskDate: yesterday, description: 'Fallback date task', isCompleted: false},
  {id: 'other-class', studentId: 'student-b', subjectId: 'subject', taskDate: outsideReportRange, dueDate: yesterday, description: 'Other class task', isCompleted: false},
  {id: 'unauthorized', studentId: 'student-unauthorized', subjectId: 'subject', taskDate: outsideReportRange, dueDate: yesterday, description: 'Unauthorized task', isCompleted: false},
];

function renderReport(selectedClass = 'ALL') {
  filterState.timeRange = 'weekly';
  filterState.selectedClass = selectedClass;
  appState.value = {
    currentUser: {id: 'teacher-user', role: 'TEACHER'},
    studentProfiles: students,
    users: [
      {id: 'user-a', fullName: 'Öğrenci A'},
      {id: 'user-b', fullName: 'Öğrenci B'},
    ],
    dailyTasks: tasks,
    studyRecords: [],
    subjects: [{id: 'subject', name: 'Matematik'}],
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
  const html = renderToStaticMarkup(<TeacherReports onSelectStudent={() => undefined} />);
  return html.split('Dikkat Gerektiren Görevler')[1];
}

describe('teacher report overdue tasks', () => {
  it('uses due dates, completion state, and local today independently of the report period', () => {
    const panel = renderReport();
    expect(panel).toContain('Expired task');
    expect(panel).toContain('Fallback date task');
    expect(panel).not.toContain('Today task');
    expect(panel).not.toContain('Future task');
    expect(panel).not.toContain('Missing due date today');
    expect(panel).not.toContain('Completed task');
    expect(panel).not.toContain('Verified task');
  });

  it('limits overdue tasks to the selected class and authorized students', () => {
    const panel = renderReport('class-a');
    expect(panel).toContain('Expired task');
    expect(panel).toContain('Fallback date task');
    expect(panel).not.toContain('Other class task');
    expect(panel).not.toContain('Unauthorized task');
  });

  it('includes overdue tasks from other classes when all classes are selected', () => {
    const panel = renderReport();
    expect(panel).toContain('Other class task');
    expect(panel).not.toContain('Unauthorized task');
  });
});
