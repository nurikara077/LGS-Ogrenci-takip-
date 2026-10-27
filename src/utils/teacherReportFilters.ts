import type {DailyTask, StudyRecord, StudentProfile} from '../types';

export type TeacherReportTimeRange = 'daily' | 'weekly' | 'monthly';

type ReportStudent = Pick<StudentProfile, 'id' | 'classId'>
  & Partial<Pick<StudentProfile, 'userId'>>;
type ReportTask = Pick<DailyTask, 'id' | 'studentId' | 'taskDate' | 'startDate' | 'dueDate' | 'isCompleted'>
  & Partial<Pick<DailyTask, 'targetQuestionCount' | 'targetDurationMinutes' | 'subjectId' | 'dayOfWeek' | 'description' | 'verificationStatus'>>;
type ReportStudyRecord = Pick<StudyRecord, 'studentId' | 'recordDate'>
  & Partial<Pick<StudyRecord, 'id' | 'actualQuestionCount' | 'actualDurationMinutes'>>
  & {completedAt?: string};

interface FilterTeacherReportDataOptions<
  TStudent extends ReportStudent,
  TTask extends ReportTask,
  TStudyRecord extends ReportStudyRecord,
> {
  students: TStudent[];
  tasks: TTask[];
  studyRecords: TStudyRecord[];
  selectedClass: string;
  timeRange: TeacherReportTimeRange;
  today: string;
}

function matchesTimeRange(value: string, timeRange: TeacherReportTimeRange, today: string): boolean {
  if (timeRange === 'daily') return value === today;

  if (timeRange === 'weekly') {
    const current = new Date(`${today}T12:00:00Z`);
    const dayOfWeek = current.getUTCDay();
    const daysSinceMonday = (dayOfWeek + 6) % 7;
    current.setUTCDate(current.getUTCDate() - daysSinceMonday);
    const weekStart = current.toISOString().slice(0, 10);
    current.setUTCDate(current.getUTCDate() + 6);
    const weekEnd = current.toISOString().slice(0, 10);
    return value >= weekStart && value <= weekEnd;
  }

  return value.slice(0, 7) === today.slice(0, 7);
}

export function filterTeacherReportData<
  TStudent extends ReportStudent,
  TTask extends ReportTask,
  TStudyRecord extends ReportStudyRecord,
>({
  students,
  tasks,
  studyRecords,
  selectedClass,
  timeRange,
  today,
}: FilterTeacherReportDataOptions<TStudent, TTask, TStudyRecord>) {
  const filteredStudents = selectedClass === 'ALL'
    ? students
    : students.filter((student) => student.classId === selectedClass);
  const filteredStudentIds = new Set(filteredStudents.map((student) => student.id));
  const classTasks = selectedClass === 'ALL'
    ? tasks
    : tasks.filter((task) => filteredStudentIds.has(task.studentId));
  const classStudyRecords = selectedClass === 'ALL'
    ? studyRecords
    : studyRecords.filter((record) => filteredStudentIds.has(record.studentId));
  const filteredTasks = classTasks.filter((task) => (
    matchesTimeRange(task.taskDate || task.startDate || task.dueDate || today, timeRange, today)
  ));
  const filteredStudyRecords = classStudyRecords.filter((record) => (
    matchesTimeRange(record.recordDate || record.completedAt?.slice(0, 10) || today, timeRange, today)
  ));
  const overdueTasks = classTasks.filter((task) => (
    !task.isCompleted
    && task.verificationStatus !== 'VERIFIED'
    && (task.dueDate || task.taskDate || today) < today
  ));

  return {filteredStudents, filteredTasks, filteredStudyRecords, overdueTasks};
}

export function getTeacherReportStudentSummary(
  studentId: string,
  tasks: ReportTask[],
  studyRecords: ReportStudyRecord[],
) {
  const studentTasks = tasks.filter((task) => task.studentId === studentId);
  const studentRecords = studyRecords.filter((record) => record.studentId === studentId);
  const plannedQuestions = studentTasks.reduce((sum, task) => sum + (task.targetQuestionCount || 0), 0);
  const actualQuestions = studentRecords.reduce((sum, record) => sum + (record.actualQuestionCount || 0), 0);
  const questionSuccessRate = plannedQuestions > 0
    ? Math.round((actualQuestions / plannedQuestions) * 100)
    : 0;
  const isQuestionOverTarget = plannedQuestions > 0 && actualQuestions > plannedQuestions;
  const extraQuestions = Math.max(0, actualQuestions - plannedQuestions);

  return {
    plannedQuestions,
    actualQuestions,
    actualMinutes: studentRecords.reduce((sum, record) => sum + (record.actualDurationMinutes || 0), 0),
    questionSuccessRate,
    displayQuestionSuccessRate: Math.min(100, questionSuccessRate),
    isQuestionOverTarget,
    questionDisplayText: isQuestionOverTarget
      ? '%100 Tamamlandı'
      : (plannedQuestions > 0 && actualQuestions === plannedQuestions ? '%100' : `%${questionSuccessRate}`),
    questionExtraBadgeText: isQuestionOverTarget ? `+${extraQuestions} ekstra soru` : undefined,
  };
}
