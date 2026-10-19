import {describe, expect, it} from 'vitest';
import type {DailyTask, StudyRecord} from '../types';
import {summarizeStudentHomeworkPages} from '../utils/studentHomeworkPageSummary';

const task = (overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: 'task-1', studentId: 'student-1', teacherId: 'teacher-1', subjectId: 'math', resourceId: 'book-1',
  taskDate: '2026-10-10', dueDate: '2026-10-18', taskType: 'PAGE_TARGET', startPage: 1, endPage: 5,
  isCompleted: false, createdAt: '2026-10-10T00:00:00Z', ...overrides,
});
const record = (overrides: Partial<StudyRecord> = {}): StudyRecord => ({
  id: 'record-1', dailyTaskId: 'task-1', studentId: 'student-1', resourceId: 'book-1',
  recordDate: '2026-10-18', actualQuestionCount: 0, actualDurationMinutes: 20,
  completedStartPage: 1, completedEndPage: 2, createdAt: '2026-10-18T00:00:00Z', ...overrides,
});
const summarize = (tasks: DailyTask[], records: StudyRecord[] = []) =>
  summarizeStudentHomeworkPages(tasks, records, 'student-1', '2026-10-19');

describe('summarizeStudentHomeworkPages', () => {
  it('counts exact completed, overdue and ongoing pages', () => {
    expect(summarize([
      task(),
      task({id:'ongoing', resourceId:'book-2', startPage:10, endPage:12, dueDate:'2026-10-22'}),
    ], [record()])).toEqual({completed:2, overdue:3, ongoing:3, total:8, hasPageData:true});
  });

  it('deduplicates overlapping assignments and applies completed then overdue precedence', () => {
    expect(summarize([
      task({startPage:1, endPage:4}),
      task({id:'completed', startPage:3, endPage:6, isCompleted:true, status:'LATE_COMPLETED'}),
    ])).toEqual({completed:4, overdue:2, ongoing:0, total:6, hasPageData:true});
  });

  it('excludes future and foreign student tasks', () => {
    expect(summarize([
      task({taskDate:'2026-10-20'}),
      task({id:'foreign', studentId:'student-2'}),
    ])).toEqual({completed:0, overdue:0, ongoing:0, total:0, hasPageData:false});
  });

  it('ignores deleted/future records and never counts pages outside assigned homework', () => {
    expect(summarize([task({dueDate:'2026-10-22'})], [
      record({completedStartPage:1, completedEndPage:2, isDeleted:true}),
      record({id:'future', recordDate:'2026-10-20', completedStartPage:3, completedEndPage:4}),
      record({id:'outside', completedStartPage:20, completedEndPage:30}),
    ])).toEqual({completed:0, overdue:0, ongoing:5, total:5, hasPageData:true});
  });
});
