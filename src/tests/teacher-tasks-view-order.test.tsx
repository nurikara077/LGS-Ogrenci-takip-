import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {getLocalToday, shiftDate} from '../utils/dateUtils';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {TeacherTasksView} from '../components/teacher/TeacherTasksView';

describe('teacher homework ordering', () => {
  it('prioritizes submitted tasks over unstarted pending tasks and preserves order within groups', () => {
    const tasks = [
      {id: 'unstarted', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-01', description: 'Unstarted task', isCompleted: false, verificationStatus: 'PENDING', createdAt: ''},
      {id: 'verified-first', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-01', description: 'Verified first', isCompleted: true, verificationStatus: 'VERIFIED', createdAt: ''},
      {id: 'pending-first', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-02', description: 'Pending first', isCompleted: false, verificationStatus: 'PENDING', createdAt: ''},
      {id: 'rejected', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-03', description: 'Rejected task', isCompleted: false, verificationStatus: 'REJECTED', createdAt: ''},
      {id: 'pending-second', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-04', description: 'Pending second', isCompleted: false, verificationStatus: 'PENDING', createdAt: ''},
      {id: 'submitted', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-04', description: 'Submitted task', isCompleted: true, verificationStatus: 'PENDING', createdAt: ''},
      {id: 'verified-second', studentId: 'student', teacherId: 'teacher', subjectId: 'subject', taskDate: '2027-10-05', description: 'Verified second', isCompleted: true, verificationStatus: 'VERIFIED', createdAt: ''},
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
      getTeacherVisibleTasks: () => tasks,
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
      'Submitted task',
      'Unstarted task',
      'Pending first',
      'Rejected task',
      'Pending second',
      'Verified first',
      'Verified second',
    ].map((description) => html.indexOf(`aria-label="Onay Şalteri: ${description}"`));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(tasks.map(task => task.id)).toEqual([
      'unstarted', 'verified-first', 'pending-first', 'rejected',
      'pending-second', 'submitted', 'verified-second',
    ]);
  });

  it('enables direct approval of overdue work in mobile and desktop views', () => {
    const tasks = [
      {
        id: 'overdue-task',
        studentId: 'student',
        teacherId: 'teacher',
        subjectId: 'subject',
        taskDate: shiftDate(getLocalToday(), -2),
        dueDate: shiftDate(getLocalToday(), -1),
        description: 'Gecikmiş görev',
        isCompleted: false,
        createdAt: '',
      },
      {
        id: 'pending-task',
        studentId: 'student',
        teacherId: 'teacher',
        subjectId: 'subject',
        taskDate: shiftDate(getLocalToday(), -2),
        dueDate: shiftDate(getLocalToday(), -1),
        description: 'Tamamlanan görev',
        isCompleted: true,
        verificationStatus: 'PENDING',
        createdAt: '',
      },
    ];
    state.value = {
      currentUser: {id: 'teacher-user', role: 'TEACHER'},
      dailyTasks: tasks,
      studentProfiles: [{id: 'student', userId: 'student-user', classId: 'class'}],
      users: [{id: 'student-user', fullName: 'Student'}],
      resources: [],
      subjects: [],
      getTeacherVisibleTasks: () => tasks,
      getTaskRealization: (id: string) => ({
        verificationStatus: id === 'pending-task' ? 'PENDING' : 'PENDING',
        actualQuestions: 0,
        actualMinutes: 0,
      }),
      setDailyTaskApproval: vi.fn(),
      getTeacherStudents: () => [{id: 'student', userId: 'student-user'}],
      deleteDailyTask: vi.fn(),
      studyRecords: [],
      classes: [{id: 'class', name: 'Class'}],
    };

    const html = renderToStaticMarkup(<TeacherTasksView />);
    expect(html).toContain('Ödevlerim / Takip');
    expect(html).toContain('Öğrencilerinize verdiğiniz ödevleri takip edin ve tamamlanan çalışmaları onaylayın.');
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain('Onay durumu filtresi');
    expect(html).toContain('Yapılmadı');
    expect(html).toContain('Kontrol Bekliyor');
    expect(html.match(/role="switch"/g)).toHaveLength(4);
    expect(html.match(/Yaptı olarak onayla/g)).toHaveLength(2);
    expect(html).not.toMatch(/<button[^>]*role="switch"[^>]*\sdisabled=""/);
    expect(html).not.toContain('Öğrenci tamamladığında etkinleşir.');
    expect(html).not.toContain('Doğrula</button>');
    expect(html).not.toContain('Düzenle');
    expect(html).not.toContain('Siliniyor');
    expect(html).not.toContain('>Sil</button>');
    expect(html).toContain('class="lg:hidden divide-y divide-slate-100"');
    expect(html).toContain('class="hidden lg:block overflow-x-auto"');
  });

  it('renders given assignments separately without tracking or approval controls', () => {
    const tasks: Array<Record<string, unknown>> = [];
    state.value = {
      currentUser: {id: 'teacher-user', role: 'TEACHER'},
      dailyTasks: tasks,
      studentProfiles: [],
      users: [],
      resources: [],
      subjects: [],
      getTeacherVisibleTasks: () => tasks,
      getTaskRealization: () => ({verificationStatus: 'PENDING', actualQuestions: 0, actualMinutes: 0}),
      setDailyTaskApproval: vi.fn(),
      getTeacherStudents: () => [],
      deleteDailyTask: vi.fn(),
      listClassTaskAssignments: vi.fn().mockResolvedValue([]),
      deleteClassDailyTasks: vi.fn(),
      studyRecords: [],
      classes: [],
    };

    const html = renderToStaticMarkup(<TeacherTasksView mode="GIVEN_ONLY" />);

    expect(html).toContain('aria-label="Ödevleri Yönet"');
    expect(html).toContain('<h2 class="font-semibold text-slate-900">Ödevleri Yönet</h2>');
    expect(html).toContain('Yenile');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('Ödevlerim / Takip');
    expect(html).not.toContain('Onay Şalteri');
    expect(html).not.toContain('Ödev Ver');
  });
});
