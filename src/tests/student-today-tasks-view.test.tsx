import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentTodayTasksView} from '../components/student/StudentTodayTasksView';

afterEach(() => vi.useRealTimers());

function setup(
  studentProfiles = [{id: 'student', userId: 'student-user'}],
  additionalTasks: Array<Record<string, unknown>> = [],
) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-06T12:00:00'));
  state.value = {
    currentUser: {id: 'student-user', role: 'STUDENT'},
    studentProfiles,
    dailyTasks: [
      {
        id: 'page-homework', studentId: 'student', subjectId: 'science', resourceId: 'book',
        taskDate: '2026-10-05', startDate: '2026-10-05', dueDate: '2026-10-12',
        startPage: 10, endPage: 30, description: 'Tam ödev aralığı', isCompleted: false,
      },
      {
        id: 'today-questions', studentId: 'student', subjectId: 'science', taskDate: '2026-10-06',
        description: 'Bugünkü soru görevi', targetQuestionCount: 20, isCompleted: false,
      },
      {
        id: 'tomorrow-questions', studentId: 'student', subjectId: 'science', taskDate: '2026-10-07',
        description: 'Yarınki soru görevi', targetQuestionCount: 15, isCompleted: false,
      },
      {
        id: 'fallback-student', studentId: 'sp-mehmet', subjectId: 'science', taskDate: '2026-10-06',
        description: 'Başka öğrencinin görevi', isCompleted: false,
      },
      ...additionalTasks,
    ],
    resources: [{
      id: 'book', subjectId: 'science', title: 'Fen Kitabı', publisher: 'Tarhan',
      gradeLevel: 8, totalPages: 200, startPage: 1, endPage: 200, createdAt: '2026-10-01',
    }],
    subjects: [{id: 'science', name: 'Fen Bilimleri', colorHex: '#10B981'}],
    getTaskRealization: () => ({
      verificationStatus: 'PENDING', solvedPages: [], solvedPagesCount: 0,
      actualQuestions: 0, actualMinutes: 0,
    }),
    resourceTopics: [],
    studentResources: [],
    isTaskOverdue: () => false,
    saveStudyRecord: vi.fn(),
    completeLateDailyTask: vi.fn(),
  };
}

describe('student today tasks view', () => {
  it('shows only the portions scheduled for today by the weekly program', () => {
    setup();
    const html = renderToStaticMarkup(<StudentTodayTasksView />);

    expect(html).toContain('Bugünkü Görevlerim');
    expect(html).toContain('2 görev');
    expect(html).toContain('Bugünün hedefi: Sayfa 13 - 15');
    expect(html).toContain('(3 sayfa)');
    expect(html).toContain('Bugünkü soru görevi');
    expect(html).not.toContain('Tam ödev aralığı');
    expect(html).not.toContain('Yarınki soru görevi');
    expect(html).not.toContain('Başka öğrencinin görevi');
    expect(html).toContain('Günlük Çalışmayı Kaydet');
  });

  it('does not fall back to another student when the signed-in profile is missing', () => {
    setup([]);
    const html = renderToStaticMarkup(<StudentTodayTasksView />);

    expect(html).toContain('0 görev');
    expect(html).toContain('Bugün yapılacak görev bulunmuyor.');
    expect(html).not.toContain('Başka öğrencinin görevi');
  });

  it('uses the daily solved-page range to mark only today\'s entry complete', () => {
    setup();
    state.value.getTaskRealization = () => ({
      verificationStatus: 'PENDING', solvedPages: [13, 14, 15], solvedPagesCount: 3,
      actualQuestions: 0, actualMinutes: 0,
    });
    const html = renderToStaticMarkup(<StudentTodayTasksView />);

    expect(html).toContain('Günlük Hedef Yapıldı');
    expect(html).toContain('3/3 sayfa');
  });

  it('shows same-day page homework for the signed-in student only', () => {
    setup(undefined, [
      {
        id: 'same-day-pages', studentId: 'student', subjectId: 'science', resourceId: 'book',
        taskDate: '2026-10-06', startDate: '2026-10-06', dueDate: '2026-10-06',
        startPage: 31, endPage: 32, description: 'Aynı gün sayfa ödevi', isCompleted: false,
      },
      {
        id: 'other-same-day-pages', studentId: 'sp-mehmet', subjectId: 'science', resourceId: 'book',
        taskDate: '2026-10-06', startDate: '2026-10-06', dueDate: '2026-10-06',
        startPage: 40, endPage: 41, description: 'Başka öğrencinin aynı gün ödevi', isCompleted: false,
      },
    ]);
    const html = renderToStaticMarkup(<StudentTodayTasksView />);

    expect(html).toContain('Bugünün hedefi: Sayfa 31 - 32');
    expect(html).not.toContain('Bugünün hedefi: Sayfa 40 - 41');
  });
});
