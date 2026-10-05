import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {TeacherTasksView} from '../components/teacher/TeacherTasksView';

describe('teacher homework ordering', () => {
  it('prioritizes submitted tasks over unstarted pending tasks and preserves order within groups', () => {
    const tasks = [
      {id: 'unstarted', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-01', description: 'Unstarted task', isCompleted: false, createdAt: ''},
      {id: 'verified-first', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-01', description: 'Verified first', isCompleted: true, createdAt: ''},
      {id: 'pending-first', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-02', description: 'Pending first', isCompleted: false, createdAt: ''},
      {id: 'rejected', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-03', description: 'Rejected task', isCompleted: false, createdAt: ''},
      {id: 'pending-second', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-04', description: 'Pending second', isCompleted: false, createdAt: ''},
      {id: 'submitted', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-04', description: 'Submitted task', isCompleted: true, createdAt: ''},
      {id: 'verified-second', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2026-10-05', description: 'Verified second', isCompleted: true, createdAt: ''},
    ];
    const statuses: Record<string, string> = {
      unstarted: 'PENDING',
      submitted: 'PENDING',
      'verified-first': 'VERIFIED',
      'pending-first': 'PENDING',
      rejected: 'REJECTED',
      'pending-second': 'PENDING',
      'verified-second': 'VERIFIED',
    };
    state.value = {
      currentUser: {id: 'teacher-user', role: 'TEACHER'},
      dailyTasks: tasks,
      studentProfiles: [{id: 'student', userId: 'student-user', classId: 'class'}],
      users: [{id: 'student-user', fullName: 'Student'}],
      resources: [],
      subjects: [],
      teacherProfiles: [{id: 'teacher', userId: 'teacher-user'}],
      getTeacherAssignedResources: () => [],
      getTaskRealization: (id: string) => ({
        verificationStatus: statuses[id],
        actualQuestions: id === 'pending-first' ? 10 : 0,
        actualMinutes: id === 'pending-second' ? 15 : 0,
      }),
      verifyDailyTask: vi.fn(),
      rejectDailyTask: vi.fn(),
      getTeacherStudents: () => [{id: 'student', userId: 'student-user'}],
      deleteDailyTask: vi.fn(),
      studyRecords: [],
      classes: [{id: 'class', name: 'Class'}],
    };

    const html = renderToStaticMarkup(<TeacherTasksView />);
    const positions = [
      'Pending first',
      'Pending second',
      'Submitted task',
      'Unstarted task',
      'Rejected task',
      'Verified first',
      'Verified second',
    ].map((description) => html.indexOf(description));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(tasks.map(task => task.id)).toEqual([
      'unstarted', 'verified-first', 'pending-first', 'rejected',
      'pending-second', 'submitted', 'verified-second',
    ]);
  });
});
