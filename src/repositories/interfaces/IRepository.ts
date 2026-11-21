/**
 * Repository Pattern Interfaces for Ogrenci Takip Platformu
 * 
 * Provides unified data access contracts for both LocalStorage and Supabase,
 * completely decoupling React Components and Business Logic from underlying persistence.
 */

import {
  Organization,
  User,
  TeacherProfile,
  StudentProfile,
  TeacherStudentRelation,
  TeacherClassRelation,
  Class,
  ClassResourceAssignment,
  Subject,
  Resource,
  ResourceDeletionPreview,
  ResourceDeletionResult,
  ResourceTopic,
  TeacherResource,
  StudentResource,
  StudentResourceBatchResult,
  StudentCompletedPage,
  TaskPageAssignmentLock,
  ClassTaskAssignment,
  ClassTaskAssignmentPatch,
  WeeklyPlan,
  ClassTaskExemption,
  DailyTask,
  StudyRecord,
  Notification,
  AuditLog,
} from '../../types';

/**
 * Generic Base Repository Contract
 */
export interface IRepository<T, TId = string> {
  getAll(filter?: (item: T) => boolean): Promise<T[]>;
  getById(id: TId): Promise<T | null>;
  create(item: Omit<T, 'id'> & { id?: TId }): Promise<T>;
  update(id: TId, updates: Partial<T>): Promise<T>;
  delete(id: TId): Promise<boolean>;
  batchCreate?(items: (Omit<T, 'id'> & { id?: TId })[]): Promise<T[]>;
  batchUpdate?(items: { id: TId; updates: Partial<T> }[]): Promise<T[]>;
}

/**
 * Domain-Specific Repository Contracts
 */

export interface IOrganizationRepository extends IRepository<Organization> {
  getDefaultOrganization(): Promise<Organization | null>;
}

export interface IUserRepository extends IRepository<User> {
  findByUsername(username: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  setActiveStatus(userId: string, isActive: boolean): Promise<boolean>;
}

export interface ITeacherProfileRepository extends IRepository<TeacherProfile> {
  getByUserId(userId: string): Promise<TeacherProfile | null>;
  getByBranch(branch: string): Promise<TeacherProfile[]>;
}

export interface IStudentProfileRepository extends IRepository<StudentProfile> {
  getByUserId(userId: string): Promise<StudentProfile | null>;
  getByClassId(classId: string): Promise<StudentProfile[]>;
}

export interface ITeacherStudentRelationRepository extends IRepository<TeacherStudentRelation> {
  getRelationsForTeacher(teacherId: string): Promise<TeacherStudentRelation[]>;
  getRelationsForStudent(studentId: string): Promise<TeacherStudentRelation[]>;
  isTeacherLinkedToStudent(teacherId: string, studentId: string): Promise<boolean>;
}

export interface ITeacherClassRelationRepository extends IRepository<TeacherClassRelation> {
  getAllFresh(): Promise<TeacherClassRelation[]>;
  getByTeacherId(teacherId: string): Promise<TeacherClassRelation[]>;
  getByClassId(classId: string): Promise<TeacherClassRelation[]>;
}

export interface IClassRepository extends IRepository<Class> {
  getByGradeLevel(gradeLevel: number): Promise<Class[]>;
}

export interface ISubjectRepository extends IRepository<Subject> {
  getByCode(code: string): Promise<Subject | null>;
}

export interface IResourceRepository extends IRepository<Resource> {
  getBySubjectId(subjectId: string): Promise<Resource[]>;
  getActiveResources(): Promise<Resource[]>;
  archive(resourceId: string): Promise<Resource>;
  getDeletionPreview(resourceId: string, actorUserId: string): Promise<ResourceDeletionPreview>;
  deleteSafely(resourceId: string, actorUserId: string): Promise<ResourceDeletionResult>;
}

export interface IResourceTopicRepository extends IRepository<ResourceTopic> {
  getByResourceId(resourceId: string): Promise<ResourceTopic[]>;
}

export interface ITeacherResourceRepository extends IRepository<TeacherResource> {
  getByTeacherId(teacherId: string): Promise<TeacherResource[]>;
  isResourceAssignedToTeacher(teacherId: string, resourceId: string): Promise<boolean>;
}

export type IClassResourceAssignmentRepository = IRepository<ClassResourceAssignment>;

export interface IStudentResourceRepository extends IRepository<StudentResource> {
  getByStudentId(studentId: string): Promise<StudentResource[]>;
  getByStudentAndResource(studentId: string, resourceId: string): Promise<StudentResource | null>;
  createBatch(
    resourceId: string,
    studentIds: string[],
    data: Omit<StudentResource, 'id' | 'studentId' | 'resourceId'>,
    actorUserId: string,
  ): Promise<StudentResourceBatchResult>;
}

export interface IStudentCompletedPageRepository extends IRepository<StudentCompletedPage> {
  getByStudentResourceId(studentResourceId: string): Promise<StudentCompletedPage[]>;
  getByStudentId(studentId: string): Promise<StudentCompletedPage[]>;
  getCompletedPageNumbers(studentResourceId: string): Promise<number[]>;
  addUniquePages(studentResourceId: string, studentId: string, pages: number[], studyRecordId?: string): Promise<StudentCompletedPage[]>;
}

export interface IWeeklyPlanRepository extends IRepository<WeeklyPlan> {
  getByStudentAndDate(studentId: string, dateIso: string): Promise<WeeklyPlan | null>;
}

export type ClassDailyTaskAssignmentInput = {
  classId: string;
  idempotencyKey: string;
  studentIds?: string[];
  assignments: Array<Pick<
    DailyTask,
    | 'teacherId'
    | 'subjectId'
    | 'resourceId'
    | 'resourceTopicId'
    | 'taskDate'
    | 'dueDate'
    | 'taskType'
    | 'targetQuestionCount'
    | 'targetDurationMinutes'
    | 'startPage'
    | 'endPage'
    | 'description'
  >>;
};

export type ClassDailyTaskAssignmentResult = {
  tasks: DailyTask[];
  studentCount: number;
  createdCount: number;
  replayed: boolean;
};

export interface IDailyTaskRepository extends IRepository<DailyTask> {
  getByStudentId(studentId: string): Promise<DailyTask[]>;
  getByTeacherId(teacherId: string): Promise<DailyTask[]>;
  getByWeeklyPlanId(weeklyPlanId: string): Promise<DailyTask[]>;
  createForClass?(input: ClassDailyTaskAssignmentInput): Promise<ClassDailyTaskAssignmentResult>;
  listClassAssignments?(): Promise<ClassTaskAssignment[]>;
  updateClassAssignment?(
    assignmentId: string,
    patches: ClassTaskAssignmentPatch[],
  ): Promise<DailyTask[]>;
  deleteClassAssignment?(assignmentId: string): Promise<string[]>;
  getAssignedPageLocks?(
    studentIds: string[],
    resourceId: string,
    classId?: string,
  ): Promise<TaskPageAssignmentLock[]>;
  verifyTask(taskId: string, verifiedByUserId: string, note?: string): Promise<DailyTask>;
  rejectTask(taskId: string, rejectedByUserId: string, note?: string): Promise<DailyTask>;
}

export interface IStudyRecordRepository extends IRepository<StudyRecord> {
  getByDailyTaskId(dailyTaskId: string): Promise<StudyRecord | null>;
  getByStudentId(studentId: string): Promise<StudyRecord[]>;
  deleteForTask?(id: string, dailyTaskId: string): Promise<boolean>;
}

export interface INotificationRepository extends IRepository<Notification> {
  getByUserId(userId: string): Promise<Notification[]>;
  markAsRead(notificationId: string): Promise<boolean>;
  markAllAsRead(userId: string): Promise<boolean>;
}

export interface IAuditLogRepository extends IRepository<AuditLog> {
  getRecentLogs(limit?: number): Promise<AuditLog[]>;
  logAction(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog>;
}

export interface AppSettingItem {
  key: string;
  value: string;
  description?: string;
  updatedAt: string;
}

export interface IAppSettingsRepository extends IRepository<AppSettingItem, string> {
  getValue(key: string, defaultValue?: string): Promise<string>;
  setValue(key: string, value: string, description?: string): Promise<boolean>;

  /**
   * Optional post-mutation hook used by data stores to invalidate read
   * caches. Implementations that do not cache reads may omit it.
   */
  setMutationSuccessHandler?(handler: () => void): void;
}

/**
 * Role-Scoped Bootstrap V3 Contracts
 *
 * Bootstrap V3 loads role-owned collections through one role-scoped request.
 * Supabase owns tasks, study records, and completed-page projections.
 */
export type DataStoreScope = {
  role: 'INSTITUTE_ADMIN' | 'TEACHER' | 'STUDENT';
  userId: string;
  organizationId?: string;
};

export type ScopedBootstrapData = {
  completedPagesSource?: 'SUPABASE';
  // Absent in older providers and persisted snapshots.
  classResourceAssignments?: ClassResourceAssignment[];
  teacherClassRelations?: TeacherClassRelation[];
  teacherStudentRelations: TeacherStudentRelation[];
  teacherResources: TeacherResource[];
  studentCompletedPages: StudentCompletedPage[];
  weeklyPlans: WeeklyPlan[];
  dailyTasks: DailyTask[];
  classTaskExemptions?: ClassTaskExemption[];
  studyRecords: StudyRecord[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  appSettings: AppSettingItem[];
};

export interface IScopedSnapshotProvider {
  getScopedSnapshot(
    scope: DataStoreScope,
    options?: {forceRefresh?: boolean},
  ): Promise<ScopedBootstrapData>;
}

/**
 * Master Data Store Contract (Unit of Work / Repository Registry)
 */
export interface IDataStore {
  organizations: IOrganizationRepository;
  users: IUserRepository;
  teacherProfiles: ITeacherProfileRepository;
  studentProfiles: IStudentProfileRepository;
  teacherStudentRelations: ITeacherStudentRelationRepository;
  teacherClassRelations: ITeacherClassRelationRepository;
  classes: IClassRepository;
  subjects: ISubjectRepository;
  resources: IResourceRepository;
  resourceTopics: IResourceTopicRepository;
  teacherResources: ITeacherResourceRepository;
  studentResources: IStudentResourceRepository;
  classResourceAssignments: IClassResourceAssignmentRepository;
  studentCompletedPages: IStudentCompletedPageRepository;
  weeklyPlans: IWeeklyPlanRepository;
  dailyTasks: IDailyTaskRepository;
  studyRecords: IStudyRecordRepository;
  notifications: INotificationRepository;
  auditLogs: IAuditLogRepository;
  appSettings: IAppSettingsRepository;

  /**
   * Role-scoped Bootstrap V3 loader. Supabase provider implements this so
   * the browser only receives the rows that belong to the signed-in role.
   */
  getScopedSnapshot?(
    scope: DataStoreScope,
    options?: {forceRefresh?: boolean},
  ): Promise<ScopedBootstrapData>;

  /**
   * Status and sync mechanisms
   */
  isReady(): Promise<boolean>;
  sync?(): Promise<{ success: boolean; syncedAt: string }>;
  resetToInitial?(): Promise<boolean>;

  dataManagementPreview?(
    operation: import('../../types').DataManagementOperation,
    options?: {
      teacherId?: string;
      studentId?: string;
      relationId?: string;
      studentIds?: string[];
    },
  ): Promise<import('../../types').DataManagementPreview>;
  dataManagementExecute?(
    operation: import('../../types').DataManagementOperation,
    confirmation: string,
    planToken: string,
    options?: {
      teacherId?: string;
      studentId?: string;
      relationId?: string;
      studentIds?: string[];
    },
  ): Promise<import('../../types').DataManagementResult>;
}
