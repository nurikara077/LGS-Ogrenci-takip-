import {describe, expect, it} from 'vitest';
import type {DailyTask, StudyRecord} from '../types';
import {studentMatrixSummary} from '../utils/studentMatrixSummary';

const task = (overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: 'task-1', studentId: 'student-1', teacherId: 'teacher-1', subjectId: 'math', resourceId: 'book-1',
  taskDate: '2026-10-11', dueDate: '2026-10-20', taskType: 'QUESTION_TARGET', startPage: 3, endPage: 7,
  isCompleted: false, createdAt: '2026-10-11T00:00:00Z', ...overrides,
});

const record = (overrides: Partial<StudyRecord> = {}): StudyRecord => ({
  id: 'record-1', studentId: 'student-1', resourceId: 'book-1', recordDate: '2026-10-11',
  actualQuestionCount: 5, actualDurationMinutes: 20, completedStartPage: 3, completedEndPage: 5,
  createdAt: '2026-10-11T00:00:00Z', ...overrides,
});

const summarize = (tasks: DailyTask[] = [], records: StudyRecord[] = []) =>
  studentMatrixSummary(tasks, records, 'student-1', 'book-1', 1, 10, '2026-10-11');

describe('studentMatrixSummary', () => {
  it('uses the matrix page assignments and counts overlapping homework pages once', () => {
    expect(summarize([task(), task({id: 'task-2', startPage: 6, endPage: 10})])).toEqual({
      assignedPages: 8, completedPages: 0, totalPages: 10, assignedPercentage: 80, completedPercentage: 0,
    });
  });

  it('matches matrix completion colors for student work and teacher verification', () => {
    const result = summarize([
      task({id: 'verified', startPage: 3, endPage: 4, isCompleted: true, verificationStatus: 'VERIFIED'}),
      task({id: 'pending', startPage: 5, endPage: 6, isCompleted: true, verificationStatus: 'PENDING'}),
    ], [record({completedStartPage: 5, completedEndPage: 6})]);
    expect(result).toEqual({assignedPages: 4, completedPages: 4, totalPages: 10, assignedPercentage: 40, completedPercentage: 40});
  });

  it('does not treat a class or book assignment as homework', () => {
    expect(summarize()).toEqual({
      assignedPages: 0, completedPages: 0, totalPages: 10, assignedPercentage: 0, completedPercentage: 0,
    });
  });

  it('ignores deleted tasks, other students, other books and clips to the displayed range', () => {
    expect(summarize([
      task({id: 'deleted', isDeleted: true}),
      task({id: 'other-student', studentId: 'student-2'}),
      task({id: 'other-book', resourceId: 'book-2'}),
      task({id: 'valid', startPage: 0, endPage: 3}),
    ])).toMatchObject({assignedPages: 3, totalPages: 10, assignedPercentage: 30});
  });
});
