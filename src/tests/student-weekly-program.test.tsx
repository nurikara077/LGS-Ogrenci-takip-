import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {getLocalToday, shiftDate} from '../utils/dateUtils';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentWeeklyProgram} from '../components/student/StudentWeeklyProgram';

describe('student weekly program page progress', () => {
  function renderProgramWithPartialMultiDayHomework(completedStartPage: number, completedEndPage: number) {
    const today = getLocalToday();
    const startDate = shiftDate(today, -3);
    const dueDate = shiftDate(today, 3);
    state.value = {
      currentUser: {id: 'student-user', fullName: 'Test Öğrenci', role: 'STUDENT'},
      studentProfiles: [{id: 'student-1', userId: 'student-user'}],
      dailyTasks: [{
        id: 'task-1',
        studentId: 'student-1',
        teacherId: 'teacher-1',
        subjectId: 'math',
        taskDate: startDate,
        startDate,
        dueDate,
        taskType: 'PAGE_TARGET',
        startPage: 1,
        endPage: 18,
        isCompleted: false,
        createdAt: '',
      }],
      studyRecords: [{
        id: 'record-1',
        dailyTaskId: 'task-1',
        studentId: 'student-1',
        subjectId: 'math',
        recordDate: today,
        actualQuestionCount: 0,
        actualDurationMinutes: 0,
        completedStartPage,
        completedEndPage,
        createdAt: '',
      }],
      subjects: [],
      resources: [],
      getTaskRealization: () => ({
        pagePercent: Number((((completedEndPage - completedStartPage + 1) / 18) * 100).toFixed(1)),
        questionDisplayText: '%0',
        solvedPages: Array.from(
          {length: completedEndPage - completedStartPage + 1},
          (_, index) => completedStartPage + index,
        ),
        verificationStatus: 'PENDING',
        status: 'PLANNED',
        statusColor: {badgeBg: '', badgeText: '', badgeBorder: '', dotColor: ''},
      }),
    };

    return renderToStaticMarkup(<StudentWeeklyProgram />);
  }

  it('shows 100% when today’s allocation is complete even though the whole homework is partial', () => {
    const html = renderProgramWithPartialMultiDayHomework(10, 12);

    expect(html).toContain('Sayfa ilerlemesi %100');
    expect(html).toContain('Gerçekleşen:</span> 0 Soru • 0 dk');
    expect(html).not.toContain('Sayfa ilerlemesi %16,7');
    expect(html).toContain('Günlük Hedef Yapıldı');
  });

  it('calculates a partial daily allocation percentage independently of the whole homework', () => {
    const html = renderProgramWithPartialMultiDayHomework(10, 11);

    expect(html).toContain('Sayfa ilerlemesi %66,7');
    expect(html).not.toContain('Sayfa ilerlemesi %11,1');
    expect(html).toContain('Gerçekleşen:</span> 0 Soru • 0 dk');
  });

  it('shows same-day page homework in the weekly program and excludes another student', () => {
    const today = getLocalToday();
    state.value = {
      currentUser: {id: 'student-user', fullName: 'Test Öğrenci', role: 'STUDENT'},
      studentProfiles: [{id: 'student-1', userId: 'student-user'}],
      dailyTasks: [
        {
          id: 'same-day-task', studentId: 'student-1', teacherId: 'teacher-1', subjectId: 'math',
          taskDate: today, startDate: today, dueDate: today, taskType: 'PAGE_TARGET',
          startPage: 31, endPage: 32, description: 'Aynı gün sayfa ödevi', isCompleted: false, createdAt: '',
        },
        {
          id: 'other-student-task', studentId: 'student-2', teacherId: 'teacher-1', subjectId: 'math',
          taskDate: today, startDate: today, dueDate: today, taskType: 'PAGE_TARGET',
          startPage: 41, endPage: 42, description: 'Başka öğrenci ödevi', isCompleted: false, createdAt: '',
        },
      ],
      studyRecords: [],
      subjects: [],
      resources: [],
      getTaskRealization: () => ({
        pagePercent: 0,
        questionDisplayText: '%0',
        solvedPages: [],
        verificationStatus: 'PENDING',
        status: 'PLANNED',
        statusColor: {badgeBg: '', badgeText: '', badgeBorder: '', dotColor: ''},
      }),
    };
    const html = renderToStaticMarkup(<StudentWeeklyProgram />);

    expect(html).toContain('Sayfa 31 - 32');
    expect(html).not.toContain('Sayfa 41 - 42');
  });
});
