import {describe, expect, it} from 'vitest';
import type {DailyTask, ResourceTopic, StudyRecord} from '../types';
import {studentMatrixSummary} from '../utils/studentMatrixSummary';

const task = (overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: 'task-1', studentId: 'student-1', teacherId: 'teacher-1', subjectId: 'math', resourceId: 'book-1',
  taskDate: '2026-10-11', dueDate: '2026-10-20', taskType: 'QUESTION_TARGET', startPage: 3, endPage: 7,
  isCompleted: false, createdAt: '2026-10-11T00:00:00Z', ...overrides,
});
const record = (overrides: Partial<StudyRecord> = {}): StudyRecord => ({
  id: 'record-1', studentId: 'student-1', resourceId: 'book-1', recordDate: '2026-10-11',
  actualQuestionCount: 5, actualDurationMinutes: 20, completedStartPage: 5, completedEndPage: 6,
  createdAt: '2026-10-11T00:00:00Z', ...overrides,
});
const summarize = (tasks: DailyTask[] = [], records: StudyRecord[] = [], topics: ResourceTopic[] = []) =>
  studentMatrixSummary(tasks, records, 'student-1', 'book-1', 1, 10, '2026-10-11', topics);

describe('studentMatrixSummary', () => {
  it('counts unique pages assigned by student homework, excluding book availability', () => {
    expect(summarize([task(), task({id: 'task-2', startPage: 6, endPage: 10})])).toMatchObject({
      assignedCount: 8, totalBookPages: 10, assignedPercentage: 80,
    });
    expect(summarize()).toMatchObject({assignedCount: 0, completedCount: 0, assignedPercentage: 0});
  });

  it('uses matrix colors for verified, pending, rejected and overdue pages', () => {
    const result = summarize([
      task({id: 'verified', startPage: 1, endPage: 2, isCompleted: true, verificationStatus: 'VERIFIED'}),
      task({id: 'pending', startPage: 3, endPage: 4, isCompleted: true, verificationStatus: 'PENDING'}),
      task({id: 'rejected', startPage: 5, endPage: 5, isCompleted: true, verificationStatus: 'REJECTED'}),
      task({id: 'overdue', startPage: 6, endPage: 6, dueDate: '2026-10-10'}),
    ], [record()]);
    expect(result).toMatchObject({
      assignedCount: 6, completedCount: 5, verifiedCount: 2, pendingCount: 3,
      assignedPercentage: 60, completedPercentage: 83,
    });
  });

  it('resolves topic-only task assignments just like the visible matrix', () => {
    const topic: ResourceTopic = {id: 'topic-1', resourceId: 'book-1', title: 'Topic', startPage: 1, endPage: 10, orderIndex: 0};
    const topicTask = task({resourceId: undefined, resourceTopicId: 'topic-1', startPage: 2, endPage: 4});
    expect(summarize([topicTask], [], [topic])).toMatchObject({assignedCount: 3, assignedPercentage: 30});
  });

  it('ignores deleted tasks and records attached to deleted tasks', () => {
    expect(summarize([
      task({isDeleted: true, isCompleted: true, verificationStatus: 'VERIFIED'}),
    ], [record({dailyTaskId: 'deleted'})])).toMatchObject({assignedCount: 0, completedCount: 0});
  });
});
