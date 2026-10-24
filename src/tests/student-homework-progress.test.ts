import {describe, expect, it} from 'vitest';
import type {DailyTask} from '../types';
import {summarizeStudentHomeworkProgress} from '../utils/studentHomeworkProgress';

const task = (overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: 'task-1',
  studentId: 'student-1',
  teacherId: 'teacher-1',
  subjectId: 'math',
  taskDate: '2026-10-20',
  taskType: 'QUESTION_TARGET',
  isCompleted: false,
  createdAt: '2026-10-20T00:00:00Z',
  ...overrides,
});

const isVerified = (assignment: DailyTask) => assignment.verificationStatus === 'VERIFIED';
const summarize = (tasks: DailyTask[], studentId = 'student-1') =>
  summarizeStudentHomeworkProgress(tasks, studentId, '2026-10-24', isVerified);

describe('summarizeStudentHomeworkProgress', () => {
  it('counts each current student assignment once and includes overdue and ongoing incomplete tasks', () => {
    const duplicateCompleted = task({verificationStatus: 'VERIFIED'});
    expect(summarize([
      duplicateCompleted,
      {...duplicateCompleted},
      task({id:'overdue', taskDate:'2026-10-10', dueDate:'2026-10-15'}),
      task({id:'ongoing', taskDate:'2026-10-24', dueDate:'2026-10-30'}),
      task({id:'future', taskDate:'2026-10-25', verificationStatus:'VERIFIED'}),
      task({id:'future-start', taskDate:'2026-10-20', startDate:'2026-10-25', verificationStatus:'VERIFIED'}),
      task({id:'foreign', studentId:'student-2', verificationStatus:'VERIFIED'}),
      task({id:'deleted', isDeleted:true, verificationStatus:'VERIFIED'}),
    ])).toEqual({
      total: 3,
      completed: 1,
      incomplete: 2,
      completedPercent: 33,
      incompletePercent: 67,
    });
  });

  it('returns zero counts and percentages when there are no assigned tasks', () => {
    expect(summarize([])).toEqual({
      total: 0,
      completed: 0,
      incomplete: 0,
      completedPercent: 0,
      incompletePercent: 0,
    });
  });

  it('returns 100 percent completed when every assigned task is verified', () => {
    expect(summarize([
      task({id:'first', verificationStatus:'VERIFIED'}),
      task({id:'second', taskDate:'2026-10-24', verificationStatus:'VERIFIED'}),
    ])).toEqual({
      total: 2,
      completed: 2,
      incomplete: 0,
      completedPercent: 100,
      incompletePercent: 0,
    });
  });

  it('returns 100 percent incomplete when no assigned task is verified', () => {
    expect(summarize([
      task({id:'overdue', taskDate:'2026-10-10', dueDate:'2026-10-15'}),
      task({id:'ongoing', taskDate:'2026-10-24'}),
    ])).toEqual({
      total: 2,
      completed: 0,
      incomplete: 2,
      completedPercent: 0,
      incompletePercent: 100,
    });
  });

  it('keeps the rounded segment percentages summing to 100 for any non-empty task count', () => {
    for (let completed = 0; completed <= 7; completed += 1) {
      const tasks = Array.from({length: 7}, (_, index) => task({
        id: `task-${index}`,
        verificationStatus: index < completed ? 'VERIFIED' : 'PENDING',
      }));
      const result = summarize(tasks);
      expect(result.completedPercent + result.incompletePercent).toBe(100);
      expect(result.completed + result.incomplete).toBe(result.total);
    }
  });

  it('returns zero when no student identity or an invalid current date is supplied', () => {
    expect(summarizeStudentHomeworkProgress([task()], undefined, '2026-10-24', isVerified).total).toBe(0);
    expect(summarizeStudentHomeworkProgress([task()], 'student-1', '2026-02-30', isVerified).total).toBe(0);
  });
});
