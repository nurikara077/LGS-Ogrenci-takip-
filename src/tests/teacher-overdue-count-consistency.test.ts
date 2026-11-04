import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {countTeacherOverdueTasks, getTeacherTaskDisplayStatus, isTeacherTaskOverdue} from '../utils/teacherTaskStatus';
import type {DailyTask} from '../types';

const today = '2026-11-01';

function task(overrides: Partial<DailyTask> = {}): DailyTask {
  return {
    id: 'task-1',
    studentId: 'student-1',
    teacherId: 'teacher-1',
    subjectId: 'subject-1',
    taskDate: '2026-10-28',
    dueDate: '2026-10-30',
    taskType: 'FREE_TASK',
    isCompleted: false,
    verificationStatus: 'PENDING',
    createdAt: '2026-10-28T09:00:00.000Z',
    ...overrides,
  };
}

describe('teacher overdue count consistency', () => {
  it('counts late rejected completions consistently with incomplete overdue tasks', () => {
    const incompleteOverdue = Array.from({length: 75}, (_, index) =>
      task({id: `incomplete-${index + 1}`}),
    );
    const rejectedCompletion = task({
      id: 'rejected-completion',
      isCompleted: true,
      status: 'COMPLETED',
      verificationStatus: 'REJECTED',
    });
    const overdueTasks = [...incompleteOverdue, rejectedCompletion];

    const previousDashboardCount = overdueTasks.filter((item) =>
      (item.dueDate || item.taskDate) < today && !item.isCompleted && item.verificationStatus !== 'VERIFIED',
    ).length;
    const previousListCount = overdueTasks.filter((item) =>
      getTeacherTaskDisplayStatus(item, today) === 'NOT_DONE',
    ).length;

    expect(previousDashboardCount).toBe(75);
    expect(previousListCount).toBe(76);
    expect(countTeacherOverdueTasks(overdueTasks, today)).toBe(76);
    expect(overdueTasks.filter((item) => isTeacherTaskOverdue(item, today))).toHaveLength(76);
    expect(isTeacherTaskOverdue(rejectedCompletion, today)).toBe(true);
  });

  it('does not count due-today, future-due, or resubmitted tasks as overdue', () => {
    expect(isTeacherTaskOverdue(task({dueDate: today}), today)).toBe(false);
    expect(isTeacherTaskOverdue(task({dueDate: '2026-11-02'}), today)).toBe(false);

    const rejectedBeforeDeadline = task({
      dueDate: '2026-11-02',
      isCompleted: true,
      verificationStatus: 'REJECTED',
    });
    expect(getTeacherTaskDisplayStatus(rejectedBeforeDeadline, today)).toBe('NOT_DONE');
    expect(isTeacherTaskOverdue(rejectedBeforeDeadline, today)).toBe(false);

    const resubmitted = task({
      isCompleted: true,
      status: 'LATE_COMPLETED',
      verificationStatus: 'PENDING',
    });
    expect(getTeacherTaskDisplayStatus(resubmitted, today)).toBe('PENDING');
    expect(isTeacherTaskOverdue(resubmitted, today)).toBe(false);
  });

  it('keeps pending review and approved tasks out of the overdue count', () => {
    const pending = task({isCompleted: true, status: 'LATE_COMPLETED', verificationStatus: 'PENDING'});
    const approved = task({isCompleted: true, status: 'LATE_COMPLETED', verificationStatus: 'VERIFIED'});

    expect(isTeacherTaskOverdue(pending, today)).toBe(false);
    expect(isTeacherTaskOverdue(approved, today)).toBe(false);
    expect(countTeacherOverdueTasks([pending, approved], today)).toBe(0);
  });

  it('uses the same authorized task collection and shared overdue helper on dashboard and list', () => {
    const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    const tasksView = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'), 'utf8');

    expect(appContext).toContain('getTeacherVisibleTasks(effectiveUser.id).filter((task) => !task.isDeleted)');
    expect(appContext).toContain('countTeacherOverdueTasks(myTasks, asOfDate)');
    expect(tasksView).toContain('getTeacherVisibleTasks(currentUser.id).filter((task) => !task.isDeleted)');
    expect(tasksView).toContain('countTeacherOverdueTasks(myTasks, todayStr)');
    expect(tasksView).toContain("if (!isTeacherTaskOverdue(task, todayStr)) return false;");
  });
});
