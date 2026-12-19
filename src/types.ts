export type Role = 'TEACHER' | 'STUDENT' | 'INSTITUTE_ADMIN' | 'COORDINATOR';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  username?: string;
  mustChangePassword?: boolean;
  phone?: string;
  avatarUrl?: string;
  organizationId?: string; // Optional if independent tutor/student
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}

export interface Organization {
  id: string;
  name: string;
  code: string;
  logoUrl?: string;
  createdAt: string;
}

export interface Class {
  id: string;
  organizationId: string;
  name: string; // e.g. "8-A", "12-SAY"
  gradeLevel: number; // 8, 12, etc.
  academicYear: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TeacherProfile {
  id: string;
  userId: string;
  branchSubjectId: string; // Primary subject
  isIndependent: boolean; // Özel ders veren öğretmen
  bio?: string;
  organizationId?: string;
  branch?: string;
  title?: string;
  generatedEmail?: string;
  initialPassword?: string;
}

export interface StudentProfile {
  id: string;
  userId: string;
  classId?: string; // Kurum sınıfı (e.g. 8-A) veya undefined (bireysel)
  studentNumber?: string;
  parentPhone?: string;
  notes?: string;
  organizationId?: string;
  generatedEmail?: string;
  initialPassword?: string;
}

export type RelationType = 'PRIVATE_TUTOR' | 'INSTITUTIONAL';

export interface TeacherStudentRelation {
  id: string;
  teacherId: string;
  studentId: string;
  organizationId?: string;
  relationType: RelationType;
  isActive: boolean;
}

export interface TeacherClassRelation {
  id: string;
  teacherId: string;
  classId: string;
  subjectId: string;
  organizationId?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArchivedTeacherSummary {
  id: string;
  userId: string;
  branchSubjectId: string;
  fullName: string;
  email: string;
}

export interface Subject {
  id: string;
  name: string; // e.g. "Matematik", "Türkçe", "Fen Bilimleri"
  code: string;
  colorHex: string; // Used for UI tags & borders
  isCustom?: boolean;
}

export interface StudentExamResultSubject {
  subjectId: string;
  subjectName: string;
  correct: number;
  incorrect: number;
  questionCount?: number;
}

export interface ExamResultRankings {
  classRank: number | null;
  classParticipantCount: number;
  institutionRank: number | null;
  institutionParticipantCount: number;
  institutionPercentile: number | null;
}

export interface StudentExamResult {
  id: string;
  importId: string;
  title: string;
  examDate: string;
  subjects: StudentExamResultSubject[];
  createdAt: string;
}

export interface ExamResultReviewRow {
  id: string;
  importId: string;
  title: string;
  examDate: string;
  studentLabel: string;
  subjects: StudentExamResultSubject[];
  manuallyCorrected?: boolean;
}

export interface ExamResultImportSummary {
  importId: string;
  matchedCount: number;
  pendingCount: number;
}

export interface ExamResultImportMetadata {
  importId: string;
  title: string;
  examDate: string;
  uploadedAt?: string;
  registeredStudentCount?: number;
}

export type ExamSubjectKey = 'turkish' | 'social' | 'religion' | 'english' | 'math' | 'science';
export type ExamSocialSubjectVariant = 'socialStudies' | 'revolutionHistory';

export type ExamSubjectScores = {
  correct: number;
  incorrect: number;
  questionCount?: number;
};

export type ParsedExamExcelRow = {
  rowNumber: number;
  studentNumber: string;
  studentName: string;
  className?: string;
  socialSubjectVariant?: ExamSocialSubjectVariant;
  subjects: Partial<Record<ExamSubjectKey, ExamSubjectScores>>;
};

export type ExamPreviewManualCorrection = {
  manuallyCorrected: boolean;
  fields?: string[];
};

export type ExamResultExcelPreviewRow = ParsedExamExcelRow & {
  matchedStudentId?: string;
  matchedStudentName?: string;
  excluded?: boolean;
  warning?: string;
  manuallyCorrected?: boolean;
  correctedFields?: string[];
  correctionReason?: string;
};

export type ExamResultExcelPreview = {
  previewToken: string;
  rows: ExamResultExcelPreviewRow[];
  matchedCount: number;
  pendingCount: number;
  excludedCount?: number;
  subjectQuestionCounts?: Partial<Record<ExamSubjectKey, number>>;
  corrected?: boolean;
};

export type ExamResultPdfPreviewSubject = {
  subjectId: string;
  subjectName: string;
  correct: number;
  incorrect: number;
  questionCount?: number;
};

export type ExamResultPdfPreviewRow = {
  index: number;
  studentLabel: string;
  studentName: string;
  studentNumber?: string;
  subjects: ExamResultPdfPreviewSubject[];
  matchedStudentId?: string;
  matchedStudentName?: string;
  warning?: string;
  excluded?: boolean;
  manuallyCorrected?: boolean;
  correctedFields?: string[];
  correctionReason?: string;
};

export type ExamResultPdfPreview = {
  previewToken?: string;
  detectedExamName?: string;
  detectedExamDate?: string;
  rows: ExamResultPdfPreviewRow[];
  matchedCount: number;
  pendingCount: number;
  excludedCount?: number;
};

export type ExamPdfTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height?: number;
};

export type ExamPdfPage = {
  items: ExamPdfTextItem[];
};

export interface Resource {
  id: string;
  createdByTeacherId?: string;
  createdBy?: string;
  organizationId?: string;
  institutionId?: string;
  subjectId: string;
  title: string; // e.g. "Fenomen Fasikül 3"
  publisher: string; // e.g. "Fenomen Yayınları"
  imageUrl?: string;
  gradeLevel: number;
  totalPages: number;
  startPage: number;
  endPage: number;
  description?: string;
  isArchived?: boolean;
  status?: 'ACTIVE' | 'ARCHIVED';
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ResourceDeletionPreview {
  resourceId: string;
  resourceTitle: string;
  topicCount: number;
  teacherAssignmentCount: number;
  studentAssignmentCount: number;
  taskCount: number;
  completedPageCount: number;
  studyRecordCount: number;
  action: 'DELETE' | 'ARCHIVE';
}

export interface ResourceDeletionResult extends ResourceDeletionPreview {
  deleted: boolean;
  archived: boolean;
}

export type DataManagementOperation =
  | 'STUDENT_RESOURCE_ASSIGNMENTS'
  | 'STUDENT_DEACTIVATE'
  | 'STUDENT_PASSWORD_RESET'
  | 'TEACHER_PASSWORD_RESET'
  | 'INSTITUTIONAL_RELATIONS_BY_TEACHER'
  | 'INSTITUTIONAL_RELATIONS_ALL'
  | 'INSTITUTIONAL_RELATION_BY_ID'
  | 'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS'
  | 'TEACHER_ARCHIVE';

export interface DataManagementPreview {
  operation: DataManagementOperation;
  organizationId: string;
  teacherId?: string;
  studentId?: string;
  relationId?: string;
  studentIds?: string[];
  targetCount: number;
  protectedPrivateTutorCount: number;
  // Teacher archive uses teacherArchiveEffects instead of organization-wide counts.
  protectedRecords?: {
    users: number;
    teachers: number;
    students: number;
    classes: number;
    organizations: number;
    subjects: number;
    resources: number;
    resourceTopics: number;
    teacherClassRelations: number;
    studentResourceAssignments: number;
  };
  planToken: string;
  teacherArchiveEffects?: {
    deactivated: {
      users: number;
      teachers: number;
      activeTeacherClassRelations: number;
    };
    preserved: {
      activeInstitutionalRelations: number;
      activePrivateTutorRelations: number;
      activeTeacherResourceAssignments: number;
      tasks: number;
    };
    completedPagesAttribution: 'UNAVAILABLE';
  };
  studentAccountEffects?: {
    userId: string;
    fullName: string;
    email: string;
    currentStatus: 'ACTIVE' | 'INACTIVE';
    action: 'DEACTIVATE' | 'RESET_PASSWORD';
    requiresPasswordChange: boolean;
  };
  teacherAccountEffects?: {
    userId: string;
    fullName: string;
    email: string;
    requiresPasswordChange: true;
  };
  dependencyCounts?: {
    user: number;
    teacherProfile: number;
    institutionalRelations: number;
    privateTutorRelations: number;
    teacherClassRelations: number;
    teacherResourceAssignments: number;
    tasks: number;
    activeTasksToArchive: number;
    completedVerifiedTasks: number;
    studyRecords: number;
    weeklyPlans: number;
    completedPages: number;
    studentResourceAssignments: number;
    studentAccounts: number;
    studentProfiles: number;
    classes: number;
    resources: number;
    preservedStudyRecords: number;
    preservedCompletedPages: number;
  };
  blocked?: boolean;
  blockedReason?: string;
}

export interface DataManagementResult extends DataManagementPreview {
  cleanedCount: number;
  residualCount: number;
  diagnosticTiming?: {
    operation: 'TEACHER_ARCHIVE';
    phases: {
      authorization: number;
      lockAcquisition: number;
      initialPlan: number;
      prepareUsers: number;
      prepareRelations: number;
      prepareClassRelations: number;
      prepareResourceAssignments: number;
      prepareTasks: number;
      prepareTotal: number;
      writeUsers: number;
      writeRelations: number;
      writeClassRelations: number;
      writeResourceAssignments: number;
      writeTasks: number;
      writeTotal: number;
      residualPlan: number;
      residualVerification: number;
      cacheInvalidation: number;
      audit: number;
      total: number;
    };
  };
}

export interface TeacherResource {
  id: string;
  institutionId: string;
  organizationId?: string;
  teacherId: string;
  resourceId: string;
  assignedBy: string | null;
  assignedAt: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ResourceTopic {
  id: string;
  resourceId: string;
  title: string; // e.g. "Köklü İfadeler"
  startPage: number;
  endPage: number;
  orderIndex: number;
}

export interface ClassResourceAssignment {
  id: string;
  organizationId: string;
  classId: string;
  resourceId: string;
  assignedBy: string | null;
  isActive: boolean;
  assignedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentResource {
  id: string;
  studentId: string;
  resourceId: string;
  // Optional attribution for older assignment records.
  assignedByTeacherId?: string;
  // Production assignment metadata is optional for existing assignment/cache rows.
  organizationId?: string;
  teacherId?: string | null;
  assignedBy?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  assignedStartPage: number;
  assignedEndPage: number;
  targetDate?: string;
  dailyQuestionTarget?: number;
  description?: string;
  status: 'ACTIVE' | 'COMPLETED' | 'PAUSED';
  assignedAt: string;
}

export interface StudentResourceBatchResult {
  createdStudentIds: string[];
  skippedStudentIds: string[];
  createdCount: number;
  skippedCount: number;
  createdAssignments: StudentResource[];
  skippedAssignments: StudentResource[];
}

// Separate table for unique page completions to avoid duplicate counting
export interface StudentCompletedPage {
  id: string;
  studentResourceId: string;
  studentId: string;
  pageNumber: number;
  completedAt: string;
  studyRecordId?: string;
}

export interface WeeklyPlan {
  id: string;
  studentId: string;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  weekEndDate: string; // YYYY-MM-DD (Sunday)
  title?: string;
  createdAt: string;
}

export interface ClassTaskExemption {
  id: string;
  studentId: string;
  classId: string;
  classAssignmentBatchId: string;
  subjectId: string;
  resourceId?: string;
  resourceTopicId?: string;
  assignedAt: string;
  joinedAt: string;
  taskDate: string;
  dueDate?: string;
  taskType: string;
  title?: string;
  startPage?: number;
  endPage?: number;
  status: 'PRE_JOIN_EXEMPT';
}

export type TaskType = 
  | 'QUESTION_TARGET'
  | 'PAGE_TARGET'
  | 'DURATION_TARGET'
  | 'PERCENT_TARGET'
  | 'TOPIC_TARGET'
  | 'TEST_TARGET'
  | 'FREE_TASK';

export interface ResourceTestSelection {
  resourceTestId: string;
  expectedRevision: number;
}

export interface ResourceTest {
  id: string;
  resourceTopicId: string;
  topicName: string;
  topicStartPage?: number;
  topicEndPage?: number;
  unitName?: string | null;
  testNumber: number;
  questionCount: number;
  startPage?: number | null;
  endPage?: number | null;
  revision: number;
  state: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}

export interface TaskTest {
  id: string;
  taskId: string;
  resourceTestId: string;
  resourceTopicId: string;
  topicName: string;
  unitName?: string | null;
  testNumber: number;
  questionCount: number;
  startPage?: number | null;
  endPage?: number | null;
  origin: 'ASSIGNED' | 'LEGACY_REVIEWED';
  conversionId?: string | null;
  progress?: {
    revision: number;
    studyRecordId: string;
    completedAt: string;
    withdrawn: boolean;
    actualQuestionCount?: number;
    correct: number | null;
    incorrect: number | null;
    blank: number | null;
  } | null;
}

export interface TestHomeworkSubmission {
  taskTestId: string;
  expectedRevision: number;
  withdraw?: boolean;
  correct?: number;
  incorrect?: number;
  blank?: number;
  minutes?: number;
  notes?: string;
}

export type TaskStatus = 
  | 'PLANNED'         // Planlandı
  | 'IN_PROGRESS'     // Devam Ediyor
  | 'COMPLETED'       // Tamamlandı
  | 'LATE_COMPLETED'  // Geç Tamamlandı
  | 'INCOMPLETE'      // Eksik
  | 'OVERDUE';        // Gecikmiş

export type VerificationStatus = 
  | 'PENDING'         // Öğrenci tamamladı / Öğretmen kontrolü bekliyor
  | 'VERIFIED'        // Öğretmen tarafından doğrulandı
  | 'REJECTED';       // Öğretmen kontrolü: Yapılmadı

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  timestamp: string;
  previousValue?: any;
  newValue?: any;
  note?: string;
}

export interface TaskRevision {
  revisionNumber: number;
  editedBy: string;
  editedByName?: string;
  editedAt: string;
  previousValue: Partial<DailyTask>;
  newValue: Partial<DailyTask>;
  note?: string;
}

export interface DailyTask {
  id: string;
  tests?: TaskTest[];
  testConversionId?: string;
  classAssignmentId?: string;
  classAssignmentClassId?: string;
  weeklyPlanId?: string;
  studentId: string;
  teacherId: string;
  subjectId: string;
  resourceId?: string;
  resourceTopicId?: string;
  taskDate: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD (alias for taskDate)
  dueDate?: string; // YYYY-MM-DD (Due date)
  /** Legacy display field; new tasks are determined by taskDate. */
  dayOfWeek?: 'Pazartesi' | 'Salı' | 'Çarşamba' | 'Perşembe' | 'Cuma' | 'Cumartesi' | 'Pazar';
  taskType: TaskType;
  targetQuestionCount?: number;
  targetDurationMinutes?: number;
  startPage?: number;
  endPage?: number;
  description?: string;
  status?: TaskStatus;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  originalTaskDate?: string;
  completionDate?: string;
  copiedFromTaskId?: string;
  assignmentKind?: 'CLASS' | 'INDIVIDUAL' | 'MAKEUP';
  classAssignmentBatchId?: string;
  isPreJoinExempt?: boolean;
  revisionCount?: number;
  revisionHistory?: TaskRevision[];
  isCompleted: boolean;
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: string;
}

export interface ClassTaskAssignmentPart {
  taskIds: string[];
  task: DailyTask;
}

export interface ClassTaskAssignment {
  assignmentId: string;
  classId: string;
  studentCount: number;
  taskIds: string[];
  parts: ClassTaskAssignmentPart[];
  createdAt?: string;
}

export interface ClassTaskAssignmentPatch {
  taskIds: string[];
  updates: Partial<DailyTask>;
}

export interface TaskPageAssignmentLock {
  taskId: string;
  studentId: string;
  resourceId: string;
  startPage: number;
  endPage: number;
  taskDate: string;
  isCompleted: boolean;
}

export interface StudyRecord {
  id: string;
  dailyTaskId?: string;
  studentId: string;
  subjectId?: string;
  resourceId?: string;
  recordDate: string; // YYYY-MM-DD, the study calendar date
  actualQuestionCount: number;
  actualDurationMinutes: number;
  completedStartPage?: number;
  completedEndPage?: number;
  studentNotes?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'NEW_TASK' | 'TASK_COMPLETED' | 'TASK_OVERDUE' | 'STUDY_RECORD_ENTERED' | 'ANNOUNCEMENT';
  isRead: boolean;
  createdAt: string;
  relatedTaskId?: string;
  relatedStudentId?: string;
}
