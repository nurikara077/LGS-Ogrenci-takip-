import {describe, expect, it} from 'vitest';
import {filterTeacherReportData, getTeacherReportStudentSummary} from '../utils/teacherReportFilters';

const today = '2026-10-26';
const students = [
  {id: 'student-a', classId: 'class-a'},
  {id: 'student-b', classId: 'class-b'},
];
const tasks = [
  {id: 'a-today', studentId: 'student-a', taskDate: today, isCompleted: false, targetQuestionCount: 10, targetDurationMinutes: 10},
  {id: 'a-week', studentId: 'student-a', taskDate: '2026-10-22', isCompleted: true, targetQuestionCount: 20, targetDurationMinutes: 20},
  {id: 'a-old', studentId: 'student-a', taskDate: '2026-10-18', isCompleted: false, targetQuestionCount: 40, targetDurationMinutes: 40},
  {id: 'b-today', studentId: 'student-b', taskDate: today, isCompleted: false, targetQuestionCount: 100, targetDurationMinutes: 100},
];
const studyRecords = [
  {id: 'a-today-record', studentId: 'student-a', recordDate: today, actualQuestionCount: 5, actualDurationMinutes: 15},
  {id: 'a-week-record', studentId: 'student-a', recordDate: '2026-10-22', actualQuestionCount: 10, actualDurationMinutes: 30},
  {id: 'a-old-record', studentId: 'student-a', recordDate: '2026-10-18', actualQuestionCount: 30, actualDurationMinutes: 45},
  {id: 'b-today-record', studentId: 'student-b', recordDate: today, actualQuestionCount: 90, actualDurationMinutes: 90},
];

describe('teacher report class and date filters', () => {
  it.each([
    {
      name: 'daily class filter',
      selectedClass: 'class-a',
      timeRange: 'daily' as const,
      expectedTasks: ['a-today'],
      expectedRecords: ['a-today-record'],
      expectedOverdue: ['a-today', 'a-old'],
    },
    {
      name: 'weekly class filter',
      selectedClass: 'class-a',
      timeRange: 'weekly' as const,
      expectedTasks: ['a-today', 'a-week'],
      expectedRecords: ['a-today-record', 'a-week-record'],
      expectedOverdue: ['a-today', 'a-old'],
    },
    {
      name: 'monthly different class filter',
      selectedClass: 'class-b',
      timeRange: 'monthly' as const,
      expectedTasks: ['b-today'],
      expectedRecords: ['b-today-record'],
      expectedOverdue: ['b-today'],
    },
    {
      name: 'monthly all-classes filter',
      selectedClass: 'ALL',
      timeRange: 'monthly' as const,
      expectedTasks: ['a-today', 'a-week', 'a-old', 'b-today'],
      expectedRecords: ['a-today-record', 'a-week-record', 'a-old-record', 'b-today-record'],
      expectedOverdue: ['a-today', 'a-old', 'b-today'],
    },
  ])('$name applies the same scope to task and study data', ({
    selectedClass,
    timeRange,
    expectedTasks,
    expectedRecords,
    expectedOverdue,
  }) => {
    const result = filterTeacherReportData({
      students,
      tasks,
      studyRecords,
      selectedClass,
      timeRange,
      today,
    });

    expect(result.filteredStudents.map((student) => student.id)).toEqual(
      selectedClass === 'ALL' ? ['student-a', 'student-b'] : [selectedClass === 'class-a' ? 'student-a' : 'student-b'],
    );
    expect(result.filteredTasks.map((task) => task.id)).toEqual(expectedTasks);
    expect(result.filteredStudyRecords.map((record) => record.id)).toEqual(expectedRecords);
    expect(result.overdueTasks.map((task) => task.id)).toEqual(expectedOverdue);
  });

  it('uses the filtered tasks and records for each student ranking summary', () => {
    const {filteredTasks, filteredStudyRecords} = filterTeacherReportData({
      students,
      tasks,
      studyRecords,
      selectedClass: 'class-a',
      timeRange: 'weekly',
      today,
    });
    const summary = getTeacherReportStudentSummary('student-a', filteredTasks, filteredStudyRecords);

    expect(summary).toMatchObject({
      plannedQuestions: 30,
      actualQuestions: 15,
      actualMinutes: 45,
      questionSuccessRate: 50,
    });
  });
});
