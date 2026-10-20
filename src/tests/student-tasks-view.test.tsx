import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentTasksView} from '../components/student/StudentTasksView';

describe('student homework list', () => {
  it('keeps the task filters wrapped and gives each filter a 44px touch target', () => {
    state.value = {
      currentUser: {id: 'student-user', role: 'STUDENT'},
      studentProfiles: [{id: 'student', userId: 'student-user'}],
      dailyTasks: [],
      resources: [],
      subjects: [],
      getTaskRealization: () => ({
        verificationStatus: 'PENDING',
        actualQuestions: 0,
        actualMinutes: 0,
      }),
      isTaskActiveOnDate: () => true,
      isTaskOverdue: () => false,
    };

    const html = renderToStaticMarkup(<StudentTasksView />);

    expect(html.match(/min-h-\[44px\]/g)).toHaveLength(5);
    expect(html).toContain('flex-wrap gap-1.5');
  });

  it('does not show another student tasks when the signed-in profile is missing', () => {
    state.value = {
      currentUser: {id: 'student-user', role: 'STUDENT'},
      studentProfiles: [],
      dailyTasks: [{
        id: 'other-student-task',
        studentId: 'sp-mehmet',
        subjectId: 'subject',
        taskDate: '2026-10-01',
        description: 'Other student homework',
        isCompleted: false,
        createdAt: '',
      }],
      resources: [],
      subjects: [{id: 'subject', name: 'Matematik', colorHex: '#10B981'}],
      getTaskRealization: () => ({
        verificationStatus: 'PENDING',
        actualQuestions: 0,
        actualMinutes: 0,
      }),
      isTaskActiveOnDate: () => true,
      isTaskOverdue: () => false,
    };

    const html = renderToStaticMarkup(<StudentTasksView initialFilter="COMPLETED" />);

    expect(html).not.toContain('Other student homework');
  });

  it('keeps the existing task order except for moving verified tasks to the end and locking their action', () => {
    const tasks = [
      {id: 'waiting', studentId: 'student', subjectId: 'subject', taskDate: '2026-10-01', description: 'Waiting homework', isCompleted: true, createdAt: ''},
      {id: 'rejected', studentId: 'student', subjectId: 'subject', taskDate: '2026-10-01', description: 'Rejected homework', isCompleted: true, verificationStatus: 'REJECTED', createdAt: ''},
      {id: 'first', studentId: 'student', subjectId: 'subject', taskDate: '2026-10-01', description: 'First homework', isCompleted: false, createdAt: ''},
      {id: 'verified', studentId: 'student', subjectId: 'subject', taskDate: '2026-10-02', description: 'Verified homework', isCompleted: true, verificationStatus: 'VERIFIED', createdAt: ''},
      {id: 'last', studentId: 'student', subjectId: 'subject', taskDate: '2026-10-03', description: 'Last homework', isCompleted: false, createdAt: ''},
    ];
    state.value = {
      currentUser: {id: 'student-user', role: 'STUDENT'},
      studentProfiles: [{id: 'student', userId: 'student-user'}],
      dailyTasks: tasks,
      resources: [],
      subjects: [{id: 'subject', name: 'Matematik', colorHex: '#10B981'}],
      getTaskRealization: (id: string) => ({
        verificationStatus: id === 'verified' ? 'VERIFIED' : id === 'rejected' ? 'REJECTED' : 'PENDING',
        actualQuestions: 0,
        actualMinutes: 0,
      }),
      isTaskActiveOnDate: () => true,
      isTaskOverdue: () => false,
    };

    const html = renderToStaticMarkup(<StudentTasksView />);
    const firstPosition = html.indexOf('First homework');
    const lastPosition = html.indexOf('Last homework');
    const verifiedPosition = html.indexOf('Verified homework');

    expect(html.indexOf('Rejected homework')).toBeLessThan(firstPosition);
    expect(lastPosition).toBeLessThan(html.indexOf('Waiting homework'));
    expect(html.indexOf('Waiting homework')).toBeLessThan(verifiedPosition);
    expect(firstPosition).toBeLessThan(lastPosition);
    expect(lastPosition).toBeLessThan(verifiedPosition);
    expect(html.match(/Ödevi Yaptım/g)).toHaveLength(3);
    expect(html).toContain('>Tamamlandı</span>');
  });

  it('shows a homework page range only once when the description already contains it', () => {
    state.value = {
      currentUser: {id: 'student-user', role: 'STUDENT'},
      studentProfiles: [{id: 'student', userId: 'student-user'}],
      dailyTasks: [{
        id: 'pages',
        studentId: 'student',
        subjectId: 'subject',
        taskDate: '2026-10-16',
        startDate: '2026-10-16',
        dueDate: '2026-10-17',
        startPage: 10,
        endPage: 15,
        description: 'Sayfa 10 - 15',
        isCompleted: false,
        createdAt: '',
      }],
      resources: [],
      subjects: [{id: 'subject', name: 'Matematik', colorHex: '#10B981'}],
      getTaskRealization: () => ({
        verificationStatus: 'PENDING',
        actualQuestions: 0,
        actualMinutes: 0,
      }),
      isTaskActiveOnDate: () => true,
      isTaskOverdue: () => false,
    };

    const html = renderToStaticMarkup(<StudentTasksView />);

    expect(html.match(/Sayfa 10 - 15/g)).toHaveLength(1);
    expect(html).not.toContain('📖 Sayfa:');
  });
});
