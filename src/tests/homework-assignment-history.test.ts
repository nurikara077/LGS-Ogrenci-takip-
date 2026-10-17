import { describe, expect, it } from 'vitest';
import {
  findOverlappingHomeworkAssignment,
  findPreviousHomeworkAssignment,
  listPreviouslyAssignedStudentIds,
} from '../utils/homeworkAssignmentHistory';
import { initialDailyTasks } from '../data/mockData';

describe('homework assignment history', () => {
  const task = {
    id: 'task-1',
    studentId: 'student-1',
    resourceId: 'resource-1',
    startPage: 12,
    endPage: 18,
  };

  it('finds a previous assignment only for the same student, resource, and page range', () => {
    expect(findPreviousHomeworkAssignment([task], 'student-1', 'resource-1', 12, 18)).toEqual(task);
    expect(findPreviousHomeworkAssignment([task], 'student-1', 'resource-1', 18, 12)).toEqual(task);
    expect(findPreviousHomeworkAssignment([task], 'student-2', 'resource-1', 12, 18)).toBeUndefined();
    expect(findPreviousHomeworkAssignment([task], 'student-1', 'resource-2', 12, 18)).toBeUndefined();
    expect(findPreviousHomeworkAssignment([task], 'student-1', 'resource-1', 13, 18)).toBeUndefined();
  });

  it('detects prior page overlap without requiring the old task to match the full topic range', () => {
    expect(findOverlappingHomeworkAssignment([task], 'student-1', 'resource-1', 9, 42)).toEqual(task);
    expect(findOverlappingHomeworkAssignment([task], 'student-1', 'resource-1', 19, 42)).toBeUndefined();
  });

  it('ignores deleted tasks and the task being edited', () => {
    expect(findPreviousHomeworkAssignment([{...task, isDeleted: true}], 'student-1', 'resource-1', 12, 18))
      .toBeUndefined();
    expect(findPreviousHomeworkAssignment([task], 'student-1', 'resource-1', 12, 18, task.id))
      .toBeUndefined();
  });

  it('lists prior recipients for a page range when no target has been selected yet', () => {
    const tasks = [
      task,
      {...task, id: 'task-2'},
      {...task, id: 'task-3', studentId: 'student-2'},
      {...task, id: 'task-4', studentId: 'student-3', startPage: 20, endPage: 24},
      {...task, id: 'task-5', studentId: 'student-4', isDeleted: true},
    ];

    expect(listPreviouslyAssignedStudentIds(tasks, 'resource-1', 12, 18))
      .toEqual(['student-1', 'student-2']);
    expect(listPreviouslyAssignedStudentIds(tasks, 'resource-1', 9, 42))
      .toEqual(['student-1', 'student-2', 'student-3']);
  });

  it('marks a full topic when earlier assignments cover only pages inside that topic', () => {
    expect(findOverlappingHomeworkAssignment(
      initialDailyTasks,
      'sp-mehmet',
      'res-fen-sb',
      9,
      42,
    )).toBeDefined();
  });
});
