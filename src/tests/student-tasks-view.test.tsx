import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentTasksView} from '../components/student/StudentTasksView';

describe('student homework list', () => {
  it('keeps the existing task order except for moving verified tasks to the end and locking their action', () => {
    const tasks = [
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
        verificationStatus: id === 'verified' ? 'VERIFIED' : 'PENDING',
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

    expect(firstPosition).toBeLessThan(lastPosition);
    expect(lastPosition).toBeLessThan(verifiedPosition);
    expect(html.match(/Çalışmayı Kaydet/g)).toHaveLength(2);
    expect(html).toContain('>Doğrulandı</span>');
  });
});
