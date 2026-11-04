import type {DailyTask, StudentProfile, StudentResource, StudyRecord, Resource, ClassResourceAssignment, User} from '../types';
import {getLocalToday, shiftDate} from '../utils/dateUtils';

const previewUserId = 'local-preview-student-user';
const previewStudentId = 'local-preview-student';
const today = getLocalToday();
const yesterday = shiftDate(today, -1);
const tomorrow = shiftDate(today, 1);

const currentUser: User = {
  id: previewUserId,
  email: 'preview@example.invalid',
  fullName: 'Örnek Öğrenci',
  role: 'STUDENT',
  createdAt: `${today}T00:00:00.000Z`,
  isActive: true,
};

const studentProfiles: StudentProfile[] = [{
  id: previewStudentId,
  userId: previewUserId,
  classId: 'local-preview-class',
}];

const dailyTasks: DailyTask[] = [
  {
    id: 'preview-verified-homework',
    studentId: previewStudentId,
    teacherId: 'local-preview-teacher',
    subjectId: 'local-preview-math',
    taskDate: yesterday,
    dueDate: yesterday,
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 20,
    isCompleted: true,
    verificationStatus: 'VERIFIED',
    createdAt: `${yesterday}T08:00:00.000Z`,
  },
  {
    id: 'preview-pending-homework',
    studentId: previewStudentId,
    teacherId: 'local-preview-teacher',
    subjectId: 'local-preview-turkish',
    taskDate: yesterday,
    dueDate: today,
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 15,
    isCompleted: true,
    verificationStatus: 'PENDING',
    createdAt: `${yesterday}T09:00:00.000Z`,
  },
  {
    id: 'preview-overdue-homework',
    studentId: previewStudentId,
    teacherId: 'local-preview-teacher',
    subjectId: 'local-preview-science',
    taskDate: yesterday,
    dueDate: yesterday,
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 12,
    isCompleted: false,
    verificationStatus: 'PENDING',
    createdAt: `${yesterday}T10:00:00.000Z`,
  },
  {
    id: 'preview-today-homework',
    studentId: previewStudentId,
    teacherId: 'local-preview-teacher',
    subjectId: 'local-preview-math',
    taskDate: today,
    dueDate: today,
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 18,
    isCompleted: false,
    verificationStatus: 'PENDING',
    createdAt: `${today}T08:00:00.000Z`,
  },
  {
    id: 'preview-future-homework',
    studentId: previewStudentId,
    teacherId: 'local-preview-teacher',
    subjectId: 'local-preview-science',
    taskDate: tomorrow,
    dueDate: tomorrow,
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 10,
    isCompleted: false,
    verificationStatus: 'PENDING',
    createdAt: `${today}T09:00:00.000Z`,
  },
];

const resources: Resource[] = [{
  id: 'local-preview-book',
  subjectId: 'local-preview-math',
  title: 'Örnek Matematik Kaynağı',
  publisher: 'Örnek Yayın',
  gradeLevel: 8,
  totalPages: 120,
  startPage: 1,
  endPage: 120,
  createdAt: `${today}T00:00:00.000Z`,
}];

const studentResources: StudentResource[] = [{
  id: 'local-preview-book-assignment',
  studentId: previewStudentId,
  resourceId: 'local-preview-book',
  assignedStartPage: 1,
  assignedEndPage: 30,
  status: 'ACTIVE',
  assignedAt: `${yesterday}T00:00:00.000Z`,
}];

const classResourceAssignments: ClassResourceAssignment[] = [];
const studyRecords: StudyRecord[] = [{
  id: 'local-preview-study-record',
  studentId: previewStudentId,
  subjectId: 'local-preview-math',
  resourceId: 'local-preview-book',
  recordDate: today,
  actualQuestionCount: 12,
  actualDurationMinutes: 25,
  createdAt: `${today}T11:00:00.000Z`,
}];

const verificationByTaskId = new Map(
  dailyTasks.map((task) => [task.id, task.verificationStatus || 'PENDING']),
);

export function useApp() {
  return {
    currentUser,
    studentProfiles,
    dailyTasks,
    studyRecords,
    resources,
    studentResources,
    classResourceAssignments,
    getTaskRealization: (taskId: string) => ({
      verificationStatus: verificationByTaskId.get(taskId) || 'PENDING',
    }),
    isTaskOverdue: (task: DailyTask, asOfDate: string) => (
      !task.isDeleted
      && !task.isCompleted
      && (task.dueDate || task.taskDate) < asOfDate
    ),
  };
}
