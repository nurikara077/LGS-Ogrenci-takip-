import {describe, expect, it, vi} from 'vitest';
import {persistCompletedTaskBeforeStudyRecord} from '../utils/homeworkCompletionPersistence';
import {getTeacherTaskDisplayStatus} from '../utils/teacherTaskStatus';
import type {DailyTask} from '../types';

describe('homework completion persistence ordering', () => {
  it('keeps persisted completion in the review queue when the later study-record write fails', async () => {
    const task: DailyTask = {
      id: 'task-1',
      studentId: 'student-1',
      teacherId: 'teacher-1',
      subjectId: 'subject-1',
      taskType: 'FREE_TASK',
      taskDate: '2026-10-20',
      dueDate: '2026-10-24',
      status: 'LATE_COMPLETED',
      isCompleted: true,
      verificationStatus: 'PENDING',
      completionDate: '2026-10-29',
      createdAt: '2026-10-20T00:00:00.000Z',
    };
    const events: string[] = [];
    const applyPersistedTask = vi.fn((persisted: DailyTask) => {
      events.push('task-state-updated');
      Object.assign(task, persisted);
    });

    await expect(persistCompletedTaskBeforeStudyRecord(
      async () => {
        events.push('task-persisted');
        return task;
      },
      applyPersistedTask,
      async () => {
        events.push('study-record-failed');
        throw new Error('Çalışma kaydı kaydedilemedi.');
      },
    )).rejects.toThrow('Çalışma kaydı kaydedilemedi.');

    expect(events).toEqual(['task-persisted', 'task-state-updated', 'study-record-failed']);
    expect(applyPersistedTask).toHaveBeenCalledOnce();
    expect(task).toMatchObject({
      isCompleted: true,
      verificationStatus: 'PENDING',
      status: 'LATE_COMPLETED',
      completionDate: '2026-10-29',
    });
    expect(getTeacherTaskDisplayStatus(task, '2026-10-29')).toBe('PENDING');
  });
});
