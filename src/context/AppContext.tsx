import {isHomeworkCompleted} from '../utils/homeworkSchedule';
import {legacyQuestionMetrics} from '../utils/testHomeworkMetrics';
import {useTestHomeworkCapability} from '../hooks/useTestHomeworkEnabled';
import {educationLevelPortalEnabled, useEducationLevelPortal} from '../hooks/useEducationLevelPortal';
import {testHomeworkRequest} from '../repositories/supabase/TestHomeworkRepository';
import {resolveTeacherClassSnapshot} from '../utils/teacherClassSnapshot';
import {resolveTeacherDirectorySnapshot} from '../utils/teacherDirectorySnapshot';
import { assertResourceAssignmentAdmin, assignmentMetadata, assertAssignmentStudent, createClassAssignment } from '../utils/resourceAssignmentPolicy';
import {resolveResourcePageRange} from '../utils/resourcePageRange';
import {findPreviousHomeworkAssignment} from '../utils/homeworkAssignmentHistory';
import {selectActiveClassTaskRecipientIds} from '../utils/classTaskRecipients';
import {excludedMetricTaskIds, isStudyRecordIncludedInMetrics, isTaskIncludedInMetrics} from '../utils/taskMetricEligibility';
import type {
  ClassResourceAssignment,
  ClassTaskAssignment,
  ClassTaskAssignmentPatch,
} from '../types';
import {sessionScopeKey, SessionGeneration, SESSION_CHANGE_KEY, listenSessionChanges} from '../utils/sessionScope';
import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  bootstrapStatusReducer,
  getVerifiedPendingCount,
  initialBootstrapStatuses,
} from './bootstrapStatus';
import {
  User,
  Organization,
  ArchivedTeacherSummary,
  Class,
  Subject,
  TeacherProfile,
  StudentProfile,
  TeacherStudentRelation,
  TeacherClassRelation,
  Resource,
  ResourceDeletionPreview,
  ResourceDeletionResult,
  TeacherResource,
  ResourceTopic,
  StudentResource,
  StudentCompletedPage,
  TaskPageAssignmentLock,
  WeeklyPlan,
  ClassTaskExemption,
  DailyTask,
  StudyRecord,
  Notification,
  TaskStatus,
  VerificationStatus,
  AuditLog,
  TaskRevision,
  DataManagementOperation,
  DataManagementPreview,
  DataManagementResult,
} from '../types';
import { MigrationService, MigrationSummary, BackupData } from '../services/migrationService';
import { formatDateInputTR, getLocalToday } from '../utils/dateUtils';
import { createSupabaseStudyRecordId } from '../utils/studyRecordIds';
import {
  getDataStore,
  supabaseDataStore,
  ClassDailyTaskAssignmentInput,
  ClassDailyTaskAssignmentResult,
  DataStoreScope,
  IDataStore,
  IRepository,
  ScopedBootstrapData,
} from '../repositories';
import type { SupabaseInitialSnapshot } from '../repositories/supabase/SupabaseDataStore';
import { createUniqueUserEmail, normalizeEmail } from '../utils/accountUtils';
import { CANONICAL_ORGANIZATION_ID, isResourceVisibleForOrganization, normalizeOrganizationId, organizationIdsMatch, resolveWriteOrganizationId } from '../utils/organizationUtils';
import { collectLocalWritesSince, mergeRemoteCollectionById } from '../utils/collectionUtils';
import { canTeacherAssignResourceToStudent, createTeacherLibraryAccess } from '../utils/teacherLibraryVisibility';
import {countTeacherOverdueTasks, isTeacherTaskPendingVerification} from '../utils/teacherTaskStatus';
import {
  getClassTaskAssignmentEditLockReason,
  getTaskEditLockReason,
} from '../utils/taskAssignmentEditLock';
import {persistCompletedTaskBeforeStudyRecord} from '../utils/homeworkCompletionPersistence';

export interface TaskRealization {
  actualQuestions: number;
  actualMinutes: number;
  targetQuestions: number;
  targetMinutes: number;
  plannedPagesCount: number;
  solvedPagesCount: number;
  solvedPages: number[];
  questionPercent: number;
  timePercent: number;
  pagePercent: number;
  // UI Display Capping & Over-Target fields
  displayQuestionPercent: number;
  isQuestionOverTarget: boolean;
  extraQuestions: number;
  questionDisplayText: string;
  questionExtraBadgeText?: string;
  displayTimePercent: number;
  isTimeOverTarget: boolean;
  extraMinutes: number;
  timeDisplayText: string;
  timeExtraBadgeText?: string;
  status: TaskStatus;
  verificationStatus: VerificationStatus;
  statusLabel: string;
  statusColor: {
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    dotColor: string;
  };
  matrixColor: 'WHITE' | 'GREEN' | 'RED' | 'YELLOW' | 'BLUE' | 'ORANGE' | 'GRAY';
  matrixText: string;
  matrixBadgeClass: string;
  studentDeclarationText: string;
  teacherVerificationText: string;
}
import {
  initialUsers,
  initialOrganizations,
  initialClasses,
  initialSubjects,
  initialTeacherProfiles,
  initialStudentProfiles,
  initialTeacherClassRelations,
  initialTeacherStudentRelations,
  initialResources,
  initialTeacherResources,
  initialResourceTopics,
  initialStudentResources,
  initialStudentCompletedPages,
  initialWeeklyPlans,
  initialDailyTasks,
  initialStudyRecords,
  initialNotifications,
  initialAuditLogs,
  PROTECTED_ADMIN_USER_ID,
} from '../data/productionSeed';

interface AppContextType {
  isAuthenticated: boolean;
  isRestoringSession: boolean;
  isLoggingOut: boolean;
  educationPortal: ReturnType<typeof useEducationLevelPortal>;
  legacyPortalOpen: boolean;
  examResultsEnabled: boolean | null;
  loginNotice: string | null;
  hasSessionPreview: boolean;
  currentUser: User;
  login: (email: string, password?: string, userId?: string, rememberMe?: boolean) => Promise<{ success: boolean; message?: string; mustChangePassword?: boolean }>;
  changePassword: (newPassword: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  switchUser: (userId: string) => void;
  users: User[];
  organizations: Organization[];
  classes: Class[];
  subjects: Subject[];
  teacherProfiles: TeacherProfile[];
  archivedTeachers: ArchivedTeacherSummary[];
  studentProfiles: StudentProfile[];
  teacherClassRelations: TeacherClassRelation[];
  teacherStudentRelations: TeacherStudentRelation[];
  resources: Resource[];
  teacherResources: TeacherResource[];
  resourceTopics: ResourceTopic[];
  studentResources: StudentResource[];
  classResourceAssignments: ClassResourceAssignment[];
  classResourceAssignmentsStatus?: 'IDLE' | 'LOADING' | 'READY' | 'FAILED';
  studentCompletedPages: StudentCompletedPage[];
  weeklyPlans: WeeklyPlan[];
  dailyTasks: DailyTask[];
  classTaskExemptions: ClassTaskExemption[];
  studyRecords: StudyRecord[];
  notifications: Notification[];
  auditLogs: AuditLog[];

  // Mutators & Core Business Logic
  addStudent: (studentData: {
    fullName: string;
    email?: string;
    phone?: string;
    parentPhone?: string;
    classId?: string;
    studentNumber?: string;
    notes?: string;
    isIndependent: boolean;
  }) => Promise<StudentProfile>;
  addTeacher: (teacherData: {
    firstName: string;
    lastName: string;
    branch: string;
    phone?: string;
    status: 'ACTIVE' | 'INACTIVE';
  }) => Promise<TeacherProfile>;
  archiveTeacher: (teacherId: string) => Promise<void>;
  refreshArchivedTeachers: () => Promise<void>;
  reactivateTeacher: (teacherId: string) => Promise<void>;
  updateStudentProfile: (studentId: string, updates: {
    classId?: string | null;
    studentNumber?: string;
    phone?: string | null;
    parentPhone?: string | null;
    notes?: string | null;
  }) => Promise<void>;
  assignTeacherToStudent: (teacherId: string, studentId: string) => Promise<TeacherStudentRelation>;
  unassignTeacherFromStudent: (relationId: string) => Promise<void>;

  addResource: (resourceData: {
    subjectId: string;
    title: string;
    publisher: string;
    gradeLevel: number;
    totalPages: number;
    startPage: number;
    endPage: number;
    description?: string;
    topics?: { title: string; startPage: number; endPage: number }[];
  }) => Promise<Resource>;
  updateResource: (resourceId: string, updates: Partial<Resource>) => Promise<void>;
  getResourceDeletionPreview: (resourceId: string) => Promise<ResourceDeletionPreview>;
  deleteResource: (resourceId: string) => Promise<ResourceDeletionResult>;
  archiveResource: (resourceId: string) => Promise<Resource>;
  dataManagementPreview: (
    operation: DataManagementOperation,
    teacherId?: string,
    options?: { studentId?: string; relationId?: string; studentIds?: string[] },
  ) => Promise<DataManagementPreview>;
  dataManagementExecute: (
    operation: DataManagementOperation,
    confirmation: string,
    planToken: string,
    teacherId?: string,
    options?: { studentId?: string; relationId?: string; studentIds?: string[] },
  ) => Promise<DataManagementResult>;
  assignResourceToTeacher: (resourceId: string, teacherId: string, assignedBy?: string) => Promise<TeacherResource>;
  unassignResourceFromTeacher: (resourceId: string, teacherId: string) => void;
  canTeacherAccessResource: (teacherUserIdOrId: string, resourceId: string) => boolean;
  getTeacherAssignedResources: (teacherUserIdOrId: string) => Resource[];
  canTeacherAccessTask: (teacherUserIdOrId: string, taskId: string) => boolean;
  getTeacherVisibleTasks: (teacherUserIdOrId: string, studentId?: string) => DailyTask[];
  isTaskActiveOnDate: (task: DailyTask, dateStr: string) => boolean;
  isTaskOverdue: (task: DailyTask, asOfDate: string) => boolean;
  getTeacherDashboardMetrics: (
    teacherUserIdOrId: string,
    asOfDate?: string
  ) => {
    assignedStudentsCount: number;
    activeTasksCount: number;
    pendingVerificationCount: number | null;
    overdueTasksCount: number;
    myTasks: DailyTask[];
  };

  addResourceTopic: (
    resourceId: string,
    topic: { title: string; startPage: number; endPage: number }
  ) => Promise<ResourceTopic>;
  updateResourceTopic: (topicId: string, updates: Partial<ResourceTopic>) => Promise<void>;
  deleteResourceTopic: (topicId: string) => Promise<void>;

  assignResourceToClass: (resourceId: string, classId: string) => Promise<ClassResourceAssignment>;
  getClassResourceAssignments: (resourceId: string) => Promise<ClassResourceAssignment[]>;
  removeClassResourceAssignment: (assignmentId: string) => Promise<void>;
  assignResourceToStudent: (
    resourceId: string,
    studentId: string,
    startPage?: number,
    endPage?: number,
    targetDate?: string,
    dailyQuestionTarget?: number,
    description?: string
  ) => Promise<StudentResource>;
  assignResourceToMultipleStudents: (
    resourceId: string,
    studentIds: string[],
    options: {
      startPage: number;
      endPage: number;
      targetDate?: string;
      dailyQuestionTarget?: number;
      description?: string;
    }
  ) => Promise<{ assigned: StudentResource[]; skipped: number }>;
  updateStudentResource: (studentResourceId: string, updates: Partial<StudentResource>) => Promise<void>;
  removeStudentResource: (studentResourceId: string) => Promise<void>;

  addDailyTask: (taskData: Omit<DailyTask, 'id' | 'createdAt' | 'isCompleted'> & { autoExpandScope?: boolean }) => Promise<DailyTask>;
  createClassDailyTasks: (input: ClassDailyTaskAssignmentInput) => Promise<ClassDailyTaskAssignmentResult>;
  listClassTaskAssignments: () => Promise<ClassTaskAssignment[]>;
  updateClassDailyTasks: (assignmentId: string, patches: ClassTaskAssignmentPatch[]) => Promise<DailyTask[]>;
  deleteClassDailyTasks: (assignmentId: string) => Promise<void>;
  getTaskPageLocks: (studentIds: string[], resourceId: string, classId?: string) => Promise<TaskPageAssignmentLock[]>;
  updateDailyTask: (taskId: string, updates: Partial<DailyTask> & { autoExpandScope?: boolean; revisionNote?: string }) => void;
  deleteDailyTask: (taskId: string) => Promise<void>;
  copyDailyTask: (
    taskId: string,
    targetDate: string,
    targetDayOfWeek: 'Pazartesi' | 'Salı' | 'Çarşamba' | 'Perşembe' | 'Cuma' | 'Cumartesi' | 'Pazar',
    targetStudentId?: string
  ) => DailyTask;
  addBatchDailyTasks: (
    studentIds: string[],
    taskData: Omit<DailyTask, 'id' | 'createdAt' | 'isCompleted' | 'studentId'>
  ) => { createdTasks: DailyTask[]; errors: string[] };

  saveStudyRecord: (recordData: {
    dailyTaskId: string;
    actualQuestionCount: number;
    actualDurationMinutes: number;
    completedStartPage?: number;
    completedEndPage?: number;
    studentNotes?: string;
    completeTask?: boolean;
  }) => Promise<StudyRecord>;
  updateStudyRecord: (
    recordId: string,
    updates: Partial<StudyRecord>
  ) => Promise<StudyRecord>;
  deleteStudyRecord: (recordId: string) => Promise<void>;

  // Task Verification & Late Completion (FAZ 4)
  setDailyTaskApproval: (taskId: string, teacherId: string, approved: boolean) => Promise<{ success: boolean; error?: string }>;
  verifyDailyTask: (taskId: string, teacherId: string) => Promise<{ success: boolean; error?: string }>;
  rejectDailyTask: (taskId: string, teacherId: string, note?: string) => Promise<{ success: boolean; error?: string }>;
  completeLateDailyTask: (
    taskId: string,
    studentId: string,
    actualQuestions: number,
    actualMinutes: number,
    completedStartPage?: number,
    completedEndPage?: number,
    studentNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  addAuditLog: (log: Omit<AuditLog, 'id' | 'timestamp'>) => void;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markNotificationsAsRead: (notificationIds: string[]) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;

  addClass: (classData: {
    name: string;
    gradeLevel: number;
    academicYear: string;
    organizationId?: string;
  }) => Promise<Class>;
  addSubject: (subjectData: { name: string; code: string; colorHex: string }) => Subject;
  assignTeacherToClass: (teacherId: string, classId: string, subjectId: string) => TeacherClassRelation;
  removeTeacherFromClass: (relationId: string) => Promise<void>;

  // Authorization & Permissions (RBAC)
  canTeacherAccessStudent: (teacherUserId: string, studentId: string) => boolean;
  canTeacherModifyStudent: (teacherUserId: string, studentId: string) => boolean;
  canTeacherAssignSubject: (teacherUserId: string, subjectId: string) => boolean;
  getTeacherAllowedSubjects: (teacherUserId: string) => Subject[];
  validateTaskCreation: (
    teacherUserId: string,
    taskData: {
      studentId: string;
      subjectId: string;
      resourceId?: string;
      startPage?: number;
      endPage?: number;
      targetQuestionCount?: number;
      targetDurationMinutes?: number;
      taskType?: DailyTask['taskType'];
      description?: string;
      taskDate?: string;
    }
  ) => { isValid: boolean; error?: string };
  canModifyTask: (userId: string, task: DailyTask) => boolean;
  canModifyStudyRecord: (userId: string, record: StudyRecord) => boolean;
  canManageClass: (userId: string, classId: string) => boolean;
  canManageOrganization: (userId: string, orgId?: string) => boolean;
  getTeacherStudents: (teacherUserId: string) => StudentProfile[];
  getTeacherClasses: (teacherUserId: string) => Class[];

  // Calculators
  getTaskRealization: (taskId: string) => TaskRealization;
  getResourceProgress: (studentId: string, resourceId: string) => {
    completedCount: number;
    totalCount: number;
    remainingCount: number;
    percentage: number;
    completedPages: number[];
    assignedStartPage: number;
    assignedEndPage: number;
    targetDate?: string;
    dailyQuestionTarget?: number;
    description?: string;
  };

  getStudentSummary: (studentId: string) => {
    plannedQuestions: number;
    actualQuestions: number;
    questionSuccessRate: number;
    displayQuestionSuccessRate: number;
    isQuestionOverTarget: boolean;
    extraQuestions: number;
    questionDisplayText: string;
    questionExtraBadgeText?: string;
    plannedMinutes: number;
    actualMinutes: number;
    timeSuccessRate: number;
    displayTimeSuccessRate: number;
    isTimeOverTarget: boolean;
    extraMinutes: number;
    timeDisplayText: string;
    timeExtraBadgeText?: string;
    completedTasksCount: number;
    totalTasksCount: number;
    taskSuccessRate: number;
    overdueTasksCount: number;
  };

  // Production Infrastructure & Multi-tenant (FAZ 4)
  syncStatus: 'ONLINE_SYNCED' | 'SYNCING' | 'OFFLINE_FALLBACK';
  dataStoreError?: string;
  runDataMigration: () => MigrationSummary;
  exportBackup: () => BackupData;
  restoreBackup: () => boolean;
  checkTenantAccess: (targetOrgId?: string) => boolean;

  dataStore: IDataStore;

  resetToInitialData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY = 'ogrenci_takip_state_v3';
const IS_SUPABASE_PROVIDER = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_DATA_STORE_PROVIDER !== 'LOCAL_STORAGE';
const publishSessionChange = () => localStorage.setItem(SESSION_CHANGE_KEY, `${Date.now()}:${Math.random()}`);
const SESSION_USER_STORAGE_KEY = `${STORAGE_KEY}_sessionUser`;
const SUPABASE_SNAPSHOT_STORAGE_KEY = `${STORAGE_KEY}_supabaseSnapshot_v1`;
const SUPABASE_SNAPSHOT_VERSION = 1;
export const SUPABASE_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const LOGIN_BOOTSTRAP_STORAGE_KEY = `${STORAGE_KEY}_supabaseLoginBootstrap_v1`;
const LOGIN_BOOTSTRAP_VERSION = 1;

type LoginBootstrapSnapshot = {
  version: 1;
  savedAt: string;
  organizationId: string;
  organizations: Organization[];
  users: User[];
  studentProfiles: StudentProfile[];
  teacherProfiles: TeacherProfile[];
  classes: Class[];
  subjects: Subject[];
  resources: Resource[];
  resourceTopics: ResourceTopic[];
};

/**
 * Role-Scoped Bootstrap V3 cache. The last good role-scoped payload is kept in
 * the browser so a reload paints instantly, while the fresh scoped snapshot is
 * requested from Supabase in the background.
 */
const SCOPED_SNAPSHOT_STORAGE_KEY = `${STORAGE_KEY}_supabaseScopedSnapshot_v2`;
const LEGACY_SCOPED_SNAPSHOT_STORAGE_KEY = `${STORAGE_KEY}_supabaseScopedSnapshot_v1`;
const SCOPED_SNAPSHOT_VERSION = 3;
/**
 * Each scope (ROLE:userId) owns its own cache entry so switching between two
 * accounts no longer destroys the previous account's warm cache. The LRU cap
 * bounds localStorage usage; security isolation comes from the per-scope key,
 * not from the cap.
 */
const SCOPED_SNAPSHOT_MAX_SCOPES = 3;

export function scopedSnapshotStorageKey(scopeKey: string): string {
  return `${SCOPED_SNAPSHOT_STORAGE_KEY}:${scopeKey}`;
}

export type SupabaseSnapshot = {
  version: 1;
  savedAt: string;
  stale?: boolean;
  organizations: Organization[];
  users: User[];
  studentProfiles: StudentProfile[];
  teacherProfiles: TeacherProfile[];
  teacherClassRelations: TeacherClassRelation[];
  classes: Class[];
  subjects: Subject[];
  resources: Resource[];
  resourceTopics: ResourceTopic[];
  studentResources?: StudentResource[];
};

/**
 * Role-scoped Bootstrap V3 payload: the collections that belong to exactly one
 * role. Unlike the shared snapshot these are never seeded with demo rows in
 * Supabase mode, because Supabase is their source of truth.
 */
export type ScopedBootstrapSnapshot = {
  version: 1 | 2 | 3;
  savedAt: string;
  scopeKey: string;
  stale?: boolean;
  completedPagesSource?: 'SUPABASE';
  classResourceAssignments: ClassResourceAssignment[];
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
};

export type ScopedBootstrapPayload = Omit<ScopedBootstrapSnapshot, 'version' | 'savedAt' | 'stale' | 'scopeKey'>;

export const SCOPED_COLLECTION_SUFFIX_KEYS = {
  tsr: 'teacherStudentRelations',
  teacherResources: 'teacherResources',
  completedPages: 'studentCompletedPages',
  weeklyPlans: 'weeklyPlans',
  dailyTasks: 'dailyTasks',
  studyRecords: 'studyRecords',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
} as const satisfies Record<string, keyof ScopedBootstrapPayload>;

export type ScopedWriteCollection =
  | 'teacherStudentRelations'
  | 'teacherResources'
  | 'studentCompletedPages'
  | 'weeklyPlans'
  | 'dailyTasks'
  | 'studyRecords'
  | 'notifications'
  | 'auditLogs';

/** Bootstrap V3 only scopes the three production roles. */
export function buildBootstrapScope(user?: Pick<User, 'id' | 'role' | 'organizationId'>): DataStoreScope | undefined {
  if (!user) return undefined;
  if (user.role !== 'INSTITUTE_ADMIN' && user.role !== 'TEACHER' && user.role !== 'STUDENT') return undefined;
  return { role: user.role, userId: user.id, organizationId: user.organizationId };
}

export function buildBootstrapScopeKey(scope?: DataStoreScope): string {
  return sessionScopeKey(scope);
}

/**
 * Parse + validate a serialized scoped snapshot. A snapshot missing any of the
 * required collections, or with an unknown version, is rejected so the caller
 * keeps its last known good data instead of hydrating garbage.
 */
function parseScopedSnapshot(raw: string): ScopedBootstrapSnapshot | undefined {
  try {
    const parsed = JSON.parse(raw) as Partial<ScopedBootstrapSnapshot> & {version?: number};
    const collections = [
      parsed.teacherStudentRelations,
      parsed.teacherResources,
      parsed.studentCompletedPages,
      parsed.weeklyPlans,
      parsed.dailyTasks,
      ...(parsed.classTaskExemptions === undefined ? [] : [parsed.classTaskExemptions]),
      parsed.studyRecords,
      parsed.notifications,
      parsed.auditLogs,
    ];
    if (
      (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== SCOPED_SNAPSHOT_VERSION) ||
      typeof parsed.savedAt !== 'string' ||
      typeof parsed.scopeKey !== 'string' ||
      (parsed.classResourceAssignments !== undefined && !Array.isArray(parsed.classResourceAssignments)) ||
      (parsed.teacherClassRelations !== undefined && !Array.isArray(parsed.teacherClassRelations)) ||
      collections.some((collection) => !Array.isArray(collection))
    ) {
      return undefined;
    }
    return {
      version: SCOPED_SNAPSHOT_VERSION,
      savedAt: parsed.savedAt,
      scopeKey: parsed.scopeKey,
      stale: isSupabaseSnapshotStale({ savedAt: parsed.savedAt }),
      classResourceAssignments: parsed.classResourceAssignments ?? [],
      teacherClassRelations: parsed.teacherClassRelations as TeacherClassRelation[] | undefined,
      teacherStudentRelations: parsed.teacherStudentRelations as TeacherStudentRelation[],
      teacherResources: parsed.teacherResources as TeacherResource[],
      studentCompletedPages: parsed.completedPagesSource === 'SUPABASE'
        ? parsed.studentCompletedPages as StudentCompletedPage[]
        : [],
      ...(parsed.completedPagesSource === 'SUPABASE' ? {completedPagesSource: 'SUPABASE' as const} : {}),
      weeklyPlans: parsed.weeklyPlans as WeeklyPlan[],
      dailyTasks: parsed.dailyTasks as DailyTask[],
      classTaskExemptions: Array.isArray(parsed.classTaskExemptions)
        ? parsed.classTaskExemptions as ClassTaskExemption[]
        : [],
      studyRecords: parsed.version === 1 ? [] : parsed.studyRecords as StudyRecord[],
      notifications: parsed.notifications as Notification[],
      auditLogs: parsed.auditLogs as AuditLog[],
    };
  } catch {
    return undefined;
  }
}

/**
 * Reads the scoped snapshot of exactly one scope key. Each scope owns its own
 * localStorage entry (TEACHER:A → logout → STUDENT:B no longer destroys A's
 * cache), and the pre-V3.1 single-key entry is still honored as a fallback for
 * browsers that already hold a warm cache, provided its recorded scope
 * matches. An empty scope key never reads anything: isolation is enforced at
 * the read boundary, not only at the write boundary.
 */
export function readStoredScopedSnapshot(scopeKey?: string): ScopedBootstrapSnapshot | undefined {
  try {
    if (typeof scopeKey === 'string') {
      if (!scopeKey) return undefined;
      const raw = localStorage.getItem(scopedSnapshotStorageKey(scopeKey))
        ?? localStorage.getItem(`${LEGACY_SCOPED_SNAPSHOT_STORAGE_KEY}:${scopeKey}`)
        ?? localStorage.getItem(SCOPED_SNAPSHOT_STORAGE_KEY)
        ?? localStorage.getItem(LEGACY_SCOPED_SNAPSHOT_STORAGE_KEY);
      if (!raw) return undefined;
      const parsed = parseScopedSnapshot(raw);
      if (!parsed || parsed.scopeKey !== scopeKey) return undefined;
      return parsed;
    }
    const raw = localStorage.getItem(SCOPED_SNAPSHOT_STORAGE_KEY)
      ?? localStorage.getItem(LEGACY_SCOPED_SNAPSHOT_STORAGE_KEY);
    return raw ? parseScopedSnapshot(raw) : undefined;
  } catch {
    return undefined;
  }
}

function listScopedSnapshotScopes(): Array<{ scopeKey: string; savedAt: number }> {
  const prefix = `${SCOPED_SNAPSHOT_STORAGE_KEY}:`;
  const scopes: Array<{ scopeKey: string; savedAt: number }> = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key || !key.startsWith(prefix) || key.endsWith('_pending')) continue;
    const scopeKey = key.slice(prefix.length);
    let savedAt = 0;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '{}') as { savedAt?: string };
      const parsedTime = Date.parse(parsed.savedAt || '');
      if (Number.isFinite(parsedTime)) savedAt = parsedTime;
    } catch {
      // Unparsable entries are treated as the oldest and pruned first.
    }
    scopes.push({ scopeKey, savedAt });
  }
  return scopes;
}

function pruneScopedSnapshotScopes(keepScopeKeys: readonly string[]): void {
  const prefix = `${SCOPED_SNAPSHOT_STORAGE_KEY}:`;
  listScopedSnapshotScopes()
    .filter((scope) => !keepScopeKeys.includes(scope.scopeKey))
    .forEach((scope) => {
      try {
        localStorage.removeItem(prefix + scope.scopeKey);
      } catch {
        // Pruning must never throw.
      }
    });
}

export function storeScopedSnapshot(payload: ScopedBootstrapPayload, scopeKey: string): void {
  if (!scopeKey) return;
  const snapshot: ScopedBootstrapSnapshot = {
    ...payload,
    scopeKey,
    version: SCOPED_SNAPSHOT_VERSION,
    savedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(snapshot);
  const storageKey = scopedSnapshotStorageKey(scopeKey);
  const temporaryKey = `${storageKey}_pending`;
  try {
    localStorage.setItem(temporaryKey, serialized);
    localStorage.setItem(storageKey, serialized);
    localStorage.removeItem(temporaryKey);
    const keepers = listScopedSnapshotScopes()
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, SCOPED_SNAPSHOT_MAX_SCOPES)
      .map((scope) => scope.scopeKey);
    pruneScopedSnapshotScopes(keepers);
  } catch {
    localStorage.removeItem(temporaryKey);
    // Quota exceeded: drop every other scope and retry once so the signed-in
    // user always keeps a warm cache for the next reload.
    try {
      pruneScopedSnapshotScopes([scopeKey]);
      localStorage.setItem(storageKey, serialized);
    } catch {
      // Legacy behavior: storage failures never break the app.
    }
  }
}

/** Maintenance helper: removes every persisted scoped cache (all scopes). */
export function clearStoredScopedSnapshot(): void {
  try {
    const doomed = [
      SCOPED_SNAPSHOT_STORAGE_KEY,
      `${SCOPED_SNAPSHOT_STORAGE_KEY}_pending`,
      ...listScopedSnapshotScopes().map((scope) => `${SCOPED_SNAPSHOT_STORAGE_KEY}:${scope.scopeKey}`),
    ];
    doomed.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage access errors are ignored.
  }
}

export async function persistBeforeCompletedPagesSync<T>(
  persist: () => Promise<T>,
  sync: (persisted: T) => void,
): Promise<T> {
  const persisted = await persist();
  sync(persisted);
  return persisted;
}

/**
 * Cache-first hydration source for the role-scoped collections: the last
 * known good snapshot, or clean empty collections when no cache exists. A
 * reload and a fresh login read from exactly the same source, so a returning
 * user never waits for the scopedSnapshot network round trip and a different
 * account never inherits the previous account's in-memory rows.
 */
export function scopedCollectionsFromSnapshot(
  snapshot: ScopedBootstrapSnapshot | undefined,
): ScopedBootstrapPayload {
  if (!snapshot) {
    return {
      classResourceAssignments: [],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [],
      weeklyPlans: [],
      dailyTasks: [],
      classTaskExemptions: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    };
  }
  return {
    classResourceAssignments: snapshot.classResourceAssignments ?? [],
    teacherStudentRelations: snapshot.teacherStudentRelations,
    teacherResources: snapshot.teacherResources,
    studentCompletedPages: snapshot.completedPagesSource === 'SUPABASE'
      ? snapshot.studentCompletedPages
      : [],
    ...(snapshot.completedPagesSource === 'SUPABASE' ? {completedPagesSource: 'SUPABASE' as const} : {}),
    weeklyPlans: snapshot.weeklyPlans,
    dailyTasks: snapshot.dailyTasks,
    classTaskExemptions: snapshot.classTaskExemptions ?? [],
    studyRecords: snapshot.studyRecords,
    notifications: snapshot.notifications,
    auditLogs: snapshot.auditLogs,
  };
}

export function isSupabaseSnapshotStale(snapshot: Pick<SupabaseSnapshot, 'savedAt'>, now = Date.now()): boolean {
  const savedAt = Date.parse(snapshot.savedAt);
  return !Number.isFinite(savedAt) || now - savedAt > SUPABASE_SNAPSHOT_MAX_AGE_MS;
}

export function resolveSupabaseSyncResults(
  organizationsResult: PromiseSettledResult<Organization[]>,
  usersResult: PromiseSettledResult<User[]>,
  studentsResult: PromiseSettledResult<StudentProfile[]>,
  seedAdmin: User,
  classesResult?: PromiseSettledResult<Class[]>,
  subjectsResult?: PromiseSettledResult<Subject[]>,
  teachersResult?: PromiseSettledResult<TeacherProfile[]>,
  teacherClassRelationsResult?: PromiseSettledResult<TeacherClassRelation[]>,
  resourcesResult?: PromiseSettledResult<Resource[]>,
  resourceTopicsResult?: PromiseSettledResult<ResourceTopic[]>,
): {
  organizations?: Organization[];
  users?: User[];
  studentProfiles?: StudentProfile[];
  classes?: Class[];
  subjects?: Subject[];
  teacherProfiles?: TeacherProfile[];
  teacherClassRelations?: TeacherClassRelation[];
  resources?: Resource[];
  resourceTopics?: ResourceTopic[];
  error?: unknown;
} {
  const organizations = organizationsResult.status === 'fulfilled'
    ? organizationsResult.value
    : undefined;
  let users: User[] | undefined;
  let studentProfiles: StudentProfile[] | undefined;
  const classes = classesResult?.status === 'fulfilled' ? classesResult.value : undefined;
  const subjects = subjectsResult?.status === 'fulfilled' ? subjectsResult.value : undefined;
  const resources = resourcesResult?.status === 'fulfilled' ? resourcesResult.value : undefined;
  const resourceTopics = resourceTopicsResult?.status === 'fulfilled' ? resourceTopicsResult.value : undefined;

  if (usersResult.status === 'fulfilled') {
    const activeRemoteUsers = usersResult.value.filter((user) => user.isActive !== false);
    users = [seedAdmin, ...activeRemoteUsers.filter((user) => user.id !== PROTECTED_ADMIN_USER_ID)];

    if (studentsResult.status === 'fulfilled') {
      const activeUserIds = new Set(users.map((user) => user.id));
      studentProfiles = studentsResult.value.filter((student) => activeUserIds.has(student.userId));
    }

    if (teachersResult?.status === 'fulfilled') {
      const teacherUserIds = new Set(teachersResult.value.map((teacher) => teacher.userId));
      users = users.filter((user) => user.role !== 'TEACHER' || teacherUserIds.has(user.id));
    }
  }

  const teacherProfiles = teachersResult?.status === 'fulfilled' && users
    ? reconcileTeacherProfiles(users, teachersResult.value)
    : undefined;
  const teacherClassRelations = teacherClassRelationsResult?.status === 'fulfilled'
    ? teacherClassRelationsResult.value.filter((relation) => relation.isActive !== false)
    : undefined;

  const rejectedResult = [organizationsResult, usersResult, studentsResult, classesResult, subjectsResult, teachersResult, teacherClassRelationsResult, resourcesResult, resourceTopicsResult]
    .find((result) => result?.status === 'rejected') as PromiseRejectedResult | undefined;

  return { organizations, users, studentProfiles, classes, subjects, teacherProfiles, teacherClassRelations, resources, resourceTopics, error: rejectedResult?.reason };
}

export function reconcileTeacherProfiles(users: User[], profiles: TeacherProfile[]): TeacherProfile[] {
  const activeTeacherUserIds = new Set(
    users.filter((user) => user.role === 'TEACHER' && user.isActive !== false).map((user) => user.id)
  );
  const seenUserIds = new Set<string>();
  return profiles.filter((profile) => {
    if (!activeTeacherUserIds.has(profile.userId) || seenUserIds.has(profile.userId)) return false;
    seenUserIds.add(profile.userId);
    return true;
  });
}

export function sanitizeUsersForStorage(users: User[]): User[] {
  return users.map((user) => {
    const {
      password: _password,
      passwordHash: _passwordHash,
      password_hash: _passwordHashSnake,
      passwordSalt: _passwordSalt,
      password_salt: _passwordSaltSnake,
      auth_credentials: _authCredentials,
      authCredentials: _authCredentialsCamel,
      credential: _credential,
      credentials: _credentials,
      token: _token,
      tokens: _tokens,
      accessToken: _accessToken,
      refreshToken: _refreshToken,
      apiToken: _apiToken,
      secret: _secret,
      sessionSecret: _sessionSecret,
      resetSecret: _resetSecret,
      resetToken: _resetToken,
      ...safeUser
    } = user as User & Record<string, unknown>;
    return safeUser;
  });
}

export function readStoredSupabaseSnapshot(scopeKey = ''): SupabaseSnapshot | undefined {
  try {
    if (!scopeKey) return undefined;
    const raw = localStorage.getItem(`${SUPABASE_SNAPSHOT_STORAGE_KEY}:${scopeKey}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<SupabaseSnapshot>;
    const collections = [
      parsed.organizations,
      parsed.users,
      parsed.studentProfiles,
      parsed.teacherProfiles,
      parsed.teacherClassRelations,
      parsed.classes,
      parsed.subjects,
      parsed.resources,
      parsed.resourceTopics,
    ];
    if (parsed.version !== SUPABASE_SNAPSHOT_VERSION || typeof parsed.savedAt !== 'string' || collections.some((collection) => !Array.isArray(collection))) {
      return undefined;
    }
    return {
      version: SUPABASE_SNAPSHOT_VERSION,
      savedAt: parsed.savedAt,
      stale: isSupabaseSnapshotStale({ savedAt: parsed.savedAt }),
      organizations: parsed.organizations!,
      users: sanitizeUsersForStorage(parsed.users!),
      studentProfiles: parsed.studentProfiles!,
      teacherProfiles: parsed.teacherProfiles!,
      teacherClassRelations: parsed.teacherClassRelations!,
      classes: parsed.classes!,
      subjects: parsed.subjects!,
      resources: parsed.resources!,
      resourceTopics: parsed.resourceTopics!,
      studentResources: Array.isArray(parsed.studentResources) ? parsed.studentResources : undefined,
    };
  } catch {
    return undefined;
  }
}

export function storeSupabaseSnapshot(snapshot: Omit<SupabaseSnapshot, 'version' | 'savedAt'>, scopeKey = ''): void {
  if (!scopeKey) return;
  const storageKey = `${SUPABASE_SNAPSHOT_STORAGE_KEY}:${scopeKey}`;
  const payload: SupabaseSnapshot = {
    ...snapshot,
    users: sanitizeUsersForStorage(snapshot.users),
    version: SUPABASE_SNAPSHOT_VERSION,
    savedAt: new Date().toISOString(),
  };
  const temporaryKey = `${storageKey}_pending`;
  try {
    localStorage.setItem(temporaryKey, JSON.stringify(payload));
    localStorage.setItem(storageKey, JSON.stringify(payload));
    localStorage.removeItem(temporaryKey);
  } catch {
    localStorage.removeItem(temporaryKey);
  }
}

function loginBootstrapStorageKey(organizationId: string): string {
  return `${LOGIN_BOOTSTRAP_STORAGE_KEY}:${normalizeOrganizationId(organizationId) ?? CANONICAL_ORGANIZATION_ID}`;
}

export function readStoredLoginBootstrap(organizationId = CANONICAL_ORGANIZATION_ID): LoginBootstrapSnapshot | undefined {
  try {
    const raw = localStorage.getItem(loginBootstrapStorageKey(organizationId));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<LoginBootstrapSnapshot>;
    if (
      parsed.version !== LOGIN_BOOTSTRAP_VERSION ||
      typeof parsed.savedAt !== 'string' ||
      typeof parsed.organizationId !== 'string' ||
      normalizeOrganizationId(parsed.organizationId) !== normalizeOrganizationId(organizationId) ||
      !Array.isArray(parsed.organizations) ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.studentProfiles) ||
      !Array.isArray(parsed.teacherProfiles) ||
      !Array.isArray(parsed.classes) ||
      !Array.isArray(parsed.subjects) ||
      !Array.isArray(parsed.resources) ||
      !Array.isArray(parsed.resourceTopics)
    ) {
      return undefined;
    }
    return {
      version: LOGIN_BOOTSTRAP_VERSION,
      savedAt: parsed.savedAt,
      organizationId: normalizeOrganizationId(parsed.organizationId) ?? CANONICAL_ORGANIZATION_ID,
      organizations: parsed.organizations,
      users: sanitizeUsersForStorage(parsed.users),
      studentProfiles: parsed.studentProfiles,
      teacherProfiles: parsed.teacherProfiles,
      classes: parsed.classes,
      subjects: parsed.subjects,
      resources: parsed.resources,
      resourceTopics: parsed.resourceTopics,
    };
  } catch {
    return undefined;
  }
}

export function storeLoginBootstrap(
  snapshot: Pick<SupabaseSnapshot, 'organizations' | 'users' | 'studentProfiles' | 'teacherProfiles' | 'classes' | 'subjects' | 'resources' | 'resourceTopics'>,
): void {
  const organizationIds = new Set(
    snapshot.organizations
      .map((organization) => normalizeOrganizationId(organization.id))
      .filter((organizationId): organizationId is string => Boolean(organizationId)),
  );
  if (organizationIds.size === 0) organizationIds.add(CANONICAL_ORGANIZATION_ID);

  organizationIds.forEach((organizationId) => {
    const users = snapshot.users.filter((user) =>
      user.isActive !== false && normalizeOrganizationId(user.organizationId) === organizationId,
    );
    const userIds = new Set(users.map((user) => user.id));
    const classes = snapshot.classes.filter((studentClass) =>
      normalizeOrganizationId(studentClass.organizationId) === organizationId,
    );
    const classIds = new Set(classes.map((studentClass) => studentClass.id));
    const studentProfiles = snapshot.studentProfiles.filter((profile) =>
      userIds.has(profile.userId) &&
      (!profile.classId || classIds.has(profile.classId)),
    );
    const teacherProfiles = snapshot.teacherProfiles.filter((profile) =>
      userIds.has(profile.userId) && normalizeOrganizationId(profile.organizationId) === organizationId,
    );
    const resources = snapshot.resources.filter((resource) =>
      normalizeOrganizationId(resource.organizationId || resource.institutionId) === organizationId,
    );
    const resourceIds = new Set(resources.map((resource) => resource.id));
    const payload: LoginBootstrapSnapshot = {
      version: LOGIN_BOOTSTRAP_VERSION,
      savedAt: new Date().toISOString(),
      organizationId,
      organizations: snapshot.organizations.filter((organization) =>
        normalizeOrganizationId(organization.id) === organizationId,
      ),
      users: sanitizeUsersForStorage(users),
      studentProfiles,
      teacherProfiles,
      classes,
      subjects: snapshot.subjects,
      resources,
      resourceTopics: snapshot.resourceTopics.filter((topic) => resourceIds.has(topic.resourceId)),
    };
    try {
      localStorage.setItem(loginBootstrapStorageKey(organizationId), JSON.stringify(payload));
    } catch {
      // A full browser cache must not block authentication or remote refresh.
    }
  });
}

/** A missing or empty remote Dersler sheet must not leave assignment forms unusable. */
export function resolveSubjectsForUi(remoteSubjects?: Subject[]): Subject[] {
  if (!remoteSubjects) return initialSubjects;
  if (remoteSubjects.some((subject) => subject.id.startsWith('sub-'))) return initialSubjects;
  return remoteSubjects;
}

export function buildResourceCreatePayload(data: {
  subjectId: string;
  title: string;
  publisher: string;
  totalPages: number;
  startPage: number;
  endPage: number;
  topics?: {title: string; startPage: number; endPage: number}[];
}): Record<string, unknown> {
  return {
    subjectId: data.subjectId,
    title: data.title,
    publisher: data.publisher,
    totalPages: data.totalPages,
    startPage: data.startPage,
    endPage: data.endPage,
    imageUrl: undefined,
    topics: (data.topics || []).map((topic, index) => ({
      title: topic.title,
      startPage: topic.startPage,
      endPage: topic.endPage,
      orderIndex: index + 1,
    })),
  };
}

export function resolveStudentResourcesFromSnapshot(
  remoteStudentResources: StudentResource[] | undefined,
  currentStudentResources: StudentResource[],
): StudentResource[] {
  return remoteStudentResources ?? currentStudentResources;
}

/**
 * Authentication is verified by /api/auth at login time.  Keep only the
 * password-free user snapshot needed to restore that browser session after a
 * reload; Supabase remains the source of truth and refreshes it on boot.
 */
export function readStoredSessionUser(): User | undefined {
  try {
    const raw = localStorage.getItem(SESSION_USER_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<User>;
    if (
      typeof parsed.id !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.fullName !== 'string' ||
      (parsed.role !== 'INSTITUTE_ADMIN' && parsed.role !== 'TEACHER' && parsed.role !== 'STUDENT') ||
      parsed.isActive === false
    ) {
      return undefined;
    }
    return parsed as User;
  } catch {
    return undefined;
  }
}

export function storeSessionUser(user: User): void {
  localStorage.setItem(SESSION_USER_STORAGE_KEY, JSON.stringify(sanitizeUsersForStorage([user])[0]));
}

export function clearStoredSession(): void {
  localStorage.removeItem(`${STORAGE_KEY}_isAuthenticated`);
  localStorage.removeItem(`${STORAGE_KEY}_currentUserId`);
  localStorage.removeItem(SESSION_USER_STORAGE_KEY);
  try {
    const navigationKeys: string[] = [];
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith('lgs-navigation:')) navigationKeys.push(key);
    }
    navigationKeys.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Storage may be unavailable in privacy-restricted browser contexts.
  }
}

export async function preventSilentCredentialReuse(): Promise<void> {
  try {
    await navigator.credentials?.preventSilentAccess?.();
  } catch {
    // Credential Management API support varies; logout must still complete.
  }
}

/**
 * Applies an authenticated user (from `/api/auth` login or session restore) to
 * the local user list.
 *
 * The legacy Supabase `Kullanicilar` row of the protected admin has no
 * organizationId cell, so the server response can carry `""` (or the old
 * `org-1` alias). Replacing the seed admin with that payload used to wipe the
 * canonical `kurum-1`, which made the whole session fall back to the legacy
 * `org-1` tenant and hid every `kurum-1` teacher/resource. A missing or legacy
 * organization is therefore resolved to the canonical one instead of
 * overwriting an already known good value.
 */
export function upsertAuthenticatedUser(users: User[], authenticatedUser: User): User[] {
  const previousUser = users.find((user) => user.id === authenticatedUser.id);
  const organizationId = normalizeOrganizationId(authenticatedUser.organizationId)
    ?? normalizeOrganizationId(previousUser?.organizationId);
  return [
    ...users.filter((user) => user.id !== authenticatedUser.id),
    { ...authenticatedUser, organizationId },
  ];
}

type ApiPayload = {
  success?: boolean;
  error?: string;
  examResultsEnabled?: boolean;
  user?: User;
  studentProfile?: StudentProfile;
  relation?: TeacherStudentRelation;
  created?: boolean;
  recovery?: boolean;
  data?: unknown;
};

export async function readApiPayload(response: Response): Promise<ApiPayload> {
  const contentType = response.headers.get('content-type') || '';
  const body = await response.text();
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error(`Kimlik doğrulama API'si JSON yerine ${contentType || 'Content-Type belirtilmemiş bir yanıt'} döndürdü (HTTP ${response.status}). Uygulamayı Express API sunucusu üzerinden çalıştırın ve /api yollarının SPA yönlendirmesine düşmediğini kontrol edin.`);
  }
  if (!body.trim()) {
    throw new Error(`Kimlik doğrulama API'si boş yanıt döndürdü (HTTP ${response.status}).`);
  }
  try {
    const parsed = JSON.parse(body) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('invalid payload');
    }
    return parsed as ApiPayload;
  } catch {
    throw new Error(`Kimlik doğrulama API'si geçersiz JSON döndürdü (HTTP ${response.status}).`);
  }
}

// Clear legacy / cached student data and keep only admin as requested
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const keysToPurge = [
      'ogrenci_takip_state_v2_users',
      'ogrenci_takip_state_v2_studentProfiles',
      'ogrenci_takip_state_v2_studentResources',
      'ogrenci_takip_state_v2_completedPages',
      'ogrenci_takip_state_v2_weeklyPlans',
      'ogrenci_takip_state_v2_dailyTasks',
      'ogrenci_takip_state_v2_studyRecords',
      'ogrenci_takip_state_v2_tsr',
      'ogrenci_takip_state_v2_tcr',
      'ogrenci_takip_state_v2_classes',
      'ogrenci_takip_state_v2_teacherProfiles',
      'ogrenci_takip_state_v2_currentUserId',
    ];
    keysToPurge.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

/**
 * The scope key the current browser session is allowed to read from the local
 * Bootstrap V3 cache. A session user that does not match the stored current
 * user id yields an empty key so another role's cached data is never hydrated.
 */
export function readLocalBootstrapScopeKey(): string {
  const sessionUser = readStoredSessionUser();
  const storedUserId = localStorage.getItem(`${STORAGE_KEY}_currentUserId`);
  if (!sessionUser || !storedUserId || sessionUser.id !== storedUserId) return '';
  return buildBootstrapScopeKey(buildBootstrapScope(sessionUser));
}

export function readSessionBootstrap(): SupabaseSnapshot | LoginBootstrapSnapshot | undefined {
  const scope = readLocalBootstrapScopeKey();
  return (scope ? readStoredSupabaseSnapshot(scope) : undefined) ?? readStoredLoginBootstrap();
}

function loadLocalArray<T>(suffix: string, seed: T[]): T[] {
  if (IS_SUPABASE_PROVIDER) {
    const scopeKey = readLocalBootstrapScopeKey();
    const shared = scopeKey ? readStoredSupabaseSnapshot(scopeKey) : undefined;
    const scoped = scopeKey ? readStoredScopedSnapshot(scopeKey) : undefined;
    const key = (SCOPED_COLLECTION_SUFFIX_KEYS as Record<string, string>)[suffix] || ({tcr:'teacherClassRelations', tsr:'teacherStudentRelations', topics:'resourceTopics', completedPages:'studentCompletedPages'} as Record<string,string>)[suffix] || suffix;
    const cached = (scoped as unknown as Record<string, unknown>)?.[key] ?? (shared as unknown as Record<string, unknown>)?.[key];
    if (Array.isArray(cached)) return cached as T[];
    return suffix in SCOPED_COLLECTION_SUFFIX_KEYS ? [] : [...seed];
  }
  const saved = localStorage.getItem(`${STORAGE_KEY}_${suffix}`);
  if (!saved) return [...seed];
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [...seed];
  } catch {
    return [...seed];
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dataStore = getDataStore();
  const localClassAssignmentCacheRef = useRef(new Map<string, ClassDailyTaskAssignmentResult>());
  const [users, setUsers] = useState<User[]>(() => {
    const loginBootstrap = readSessionBootstrap();
    if (loginBootstrap) return loginBootstrap.users;
    const loaded = loadLocalArray('users', initialUsers);
    const userMap = new Map<string, User>();
    initialUsers.forEach((u) => userMap.set(u.id, u));
    loaded.forEach((u) => {
      if (!userMap.has(u.id)) {
        userMap.set(u.id, u);
      } else {
        const seedUser = userMap.get(u.id)!;
        // A legacy snapshot row with a blank organizationId (e.g. the Nuri Kara
        // Kullanicilar row) must never wipe the seed admin's canonical kurum-1.
        userMap.set(u.id, {
          ...seedUser,
          ...u,
          organizationId: normalizeOrganizationId(u.organizationId) ?? seedUser.organizationId,
        });
      }
    });
    const sessionUser = readStoredSessionUser();
    if (sessionUser) {
      const seedOrganizationId = userMap.get(sessionUser.id)?.organizationId;
      userMap.set(sessionUser.id, {
        ...sessionUser,
        organizationId: normalizeOrganizationId(sessionUser.organizationId) ?? seedOrganizationId,
      });
    }
    return Array.from(userMap.values());
  });

  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_currentUserId`);
    return saved || PROTECTED_ADMIN_USER_ID;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [examResultsEnabled, setExamResultsEnabled] = useState<boolean | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [verifiedUser, setVerifiedUser] = useState<User>();
  const educationPortal = useEducationLevelPortal(
    educationLevelPortalEnabled && isAuthenticated && !isRestoringSession && !verifiedUser?.mustChangePassword
      ? verifiedUser : undefined,
  );
  const legacyPortalOpen = !educationLevelPortalEnabled || (
    educationPortal.status.kind === 'ready' && educationPortal.status.selection.activeLevel === 'MIDDLE_SCHOOL'
  );
  const sessionGeneration = useRef(new SessionGeneration());
  const verifiedScopeKey = buildBootstrapScopeKey(buildBootstrapScope(verifiedUser));
  const [sharedHydratedScope, setSharedHydratedScope] = useState('');
  const [hydratedScopedKey, setHydratedScopedKey] = useState('');
  const logoutPending = useRef<Promise<void> | undefined>(undefined);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const [organizations, setOrganizations] = useState<Organization[]>(() => loadLocalArray('organizations', initialOrganizations));
  const [classes, setClasses] = useState<Class[]>(() => {
    const loginBootstrap = readSessionBootstrap();
    if (loginBootstrap) return loginBootstrap.classes;
    const loaded = loadLocalArray('classes', initialClasses);
    const classMap = new Map<string, Class>();
    initialClasses.forEach((c) => classMap.set(c.id, c));
    loaded.forEach((c) => {
      if (!classMap.has(c.id)) {
        classMap.set(c.id, c);
      }
    });
    return Array.from(classMap.values());
  });
  const [subjects, setSubjects] = useState<Subject[]>(() => resolveSubjectsForUi(loadLocalArray('subjects', initialSubjects)));
  const [teacherProfiles, setTeacherProfiles] = useState<TeacherProfile[]>(() => loadLocalArray('teacherProfiles', initialTeacherProfiles));
  const [archivedTeachers, setArchivedTeachers] = useState<ArchivedTeacherSummary[]>([]);
  const archivedTeacherRequestRevision = useRef(0);
  const teacherDirectoryMutationRevision = useRef(0);
  const [studentProfiles, setStudentProfiles] = useState<StudentProfile[]>(() => {
    const loginBootstrap = readSessionBootstrap();
    if (loginBootstrap) return loginBootstrap.studentProfiles;
    const loaded = loadLocalArray('studentProfiles', initialStudentProfiles);
    const profileMap = new Map<string, StudentProfile>();
    initialStudentProfiles.forEach((sp) => profileMap.set(sp.id, sp));
    loaded.forEach((sp) => {
      if (!profileMap.has(sp.id)) {
        profileMap.set(sp.id, sp);
      }
    });
    return Array.from(profileMap.values());
  });
  const [teacherClassRelations, setTeacherClassRelations] = useState<TeacherClassRelation[]>(() => loadLocalArray('tcr', initialTeacherClassRelations));
  const teacherClassRelationsMutationRevision = useRef(0);
  const classResourceMutationRevision = useRef(0);
  const [teacherStudentRelations, setTeacherStudentRelations] = useState<TeacherStudentRelation[]>(() => loadLocalArray('tsr', initialTeacherStudentRelations));
  const [classResourceAssignments, setClassResourceAssignments] = useState<ClassResourceAssignment[]>(() => loadLocalArray('classResourceAssignments', []));
  const [resources, setResources] = useState<Resource[]>(() => loadLocalArray('resources', initialResources));
  const [teacherResources, setTeacherResources] = useState<TeacherResource[]>(() => loadLocalArray('teacherResources', initialTeacherResources));
  const [resourceTopics, setResourceTopics] = useState<ResourceTopic[]>(() => loadLocalArray('topics', initialResourceTopics));
  const [studentResources, setStudentResources] = useState<StudentResource[]>(() => loadLocalArray('studentResources', initialStudentResources));
  const [studentCompletedPages, setStudentCompletedPages] = useState<StudentCompletedPage[]>(() => loadLocalArray('completedPages', initialStudentCompletedPages));
  const [weeklyPlans, setWeeklyPlans] = useState<WeeklyPlan[]>(() => loadLocalArray('weeklyPlans', initialWeeklyPlans));
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>(() => loadLocalArray('dailyTasks', initialDailyTasks));
  const [classTaskExemptions, setClassTaskExemptions] = useState<ClassTaskExemption[]>([]);
  const taskApprovalWritesInFlight = useRef(new Set<string>());
  const [studyRecords, setStudyRecords] = useState<StudyRecord[]>(() => loadLocalArray('studyRecords', initialStudyRecords));
  const [notifications, setNotifications] = useState<Notification[]>(() => loadLocalArray('notifications', initialNotifications));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => loadLocalArray('auditLogs', initialAuditLogs));
  const [supabaseSnapshotRevision, setSupabaseSnapshotRevision] = useState(0);

  /**
   * Live view of the shared (non role-scoped) collections for the boot
   * revalidation. It starts as the cache-hydrated state of the first render, so
   * the snapshot handler below can tell apart rows this session wrote while the
   * request was in flight from rows that were only cached.
   */
  const sharedCollectionsRef = useRef({ users, teacherProfiles, teacherClassRelations, resources });
  useEffect(() => {
    sharedCollectionsRef.current = { users, teacherProfiles, teacherClassRelations, resources };
  }, [users, teacherProfiles, teacherClassRelations, resources]);
  // Role-Scoped Bootstrap V3
  const [bootstrapStatuses, dispatchBootstrapStatus] = useReducer(bootstrapStatusReducer, initialBootstrapStatuses);
  const scopedBootstrapState = bootstrapStatuses.scoped;
  const scopedBootstrapScopeRef = useRef('');
  const scopedWritesInFlight = useRef(0);

  // Production Sync & Connection Status (FAZ 4)
  const [syncStatus, setSyncStatus] = useState<'ONLINE_SYNCED' | 'SYNCING' | 'OFFLINE_FALLBACK'>('ONLINE_SYNCED');
  const [dataStoreError, setDataStoreError] = useState<string>();

  const markSupabaseSnapshotDirty = () => {
    if (IS_SUPABASE_PROVIDER) setSupabaseSnapshotRevision((revision) => revision + 1);
  };

  const reportDataStoreFailure = (error: unknown, fallbackMessage: string) => {
    const message = error instanceof Error ? error.message : fallbackMessage;
    setDataStoreError(message);
    setSyncStatus('OFFLINE_FALLBACK');
  };

  /**
   * Write-through helpers for the role-scoped collections. Local state remains
   * the optimistic UI source of truth; every change is mirrored to Supabase
   * and rolled back when the remote write fails. Outside Supabase mode, and
   * until the role-scoped bootstrap has loaded real rows, these are no-ops.
   */
  const canWriteScopedCollections = legacyPortalOpen && IS_SUPABASE_PROVIDER && scopedBootstrapState === 'READY';
  const {legacySubmit: useServerLegacySubmit} = useTestHomeworkCapability(canWriteScopedCollections && verifiedUser?.role === 'STUDENT');
  const legacyHomeworkRequest = useRef<{body: string; key: string} | null>(null);

  /**
   * Cache-first hydrate (stale-while-revalidate): paints the last known good
   * scoped snapshot of the given scope synchronously, or a clean empty state
   * when that scope has no cache. Called on login and on every scope change so
   * a returning user never waits for the scopedSnapshot round trip and no
   * account can inherit another account's in-memory rows.
   */
  const applyScopedCollections = React.useCallback((scopeKey: string) => {
    setHydratedScopedKey(scopeKey);
    const snapshot = scopeKey ? readStoredScopedSnapshot(scopeKey) : undefined;
    const collections = scopedCollectionsFromSnapshot(snapshot);
    setClassResourceAssignments(collections.classResourceAssignments);
    if (scopeKey.startsWith('TEACHER:')) {
      setTeacherClassRelations(snapshot?.teacherClassRelations ?? []);
    } else if (snapshot?.teacherClassRelations) {
      setTeacherClassRelations(snapshot.teacherClassRelations);
    }
    setTeacherStudentRelations(collections.teacherStudentRelations);
    setTeacherResources(collections.teacherResources);
    setStudentCompletedPages(collections.studentCompletedPages);
    setWeeklyPlans(collections.weeklyPlans);
    setDailyTasks(collections.dailyTasks);
    setClassTaskExemptions(collections.classTaskExemptions);
    setStudyRecords(collections.studyRecords);
    setNotifications(collections.notifications);
    setAuditLogs(collections.auditLogs);
  }, []);

  const persistScopedCreate = (
    collection: ScopedWriteCollection,
    item: object,
    revert: () => void,
    onPersisted?: (persisted: object) => void,
  ) => {
    if (!canWriteScopedCollections) {
      if (IS_SUPABASE_PROVIDER) {
        revert();
        reportDataStoreFailure(
          new Error('Supabase kapsamı henüz hazır değil. Kayıt uzak veri kaynağına yazılmadı.'),
          'Supabase kapsamı hazır değil.',
        );
      }
      return;
    }
    void (async () => {
      try {
        const repository = dataStore[collection] as unknown as IRepository<object>;
        const persisted = await repository.create(item as never);
        onPersisted?.(persisted);
        markSupabaseSnapshotDirty();
      } catch (error) {
        revert();
        reportDataStoreFailure(error, 'Supabase kaydı oluşturulamadı.');
      }
    })();
  };

  const persistScopedCreateAndReturn = async <T extends object>(
    collection: ScopedWriteCollection,
    item: T,
    revert: () => void,
  ): Promise<T> => {
    if (!canWriteScopedCollections) {
      if (IS_SUPABASE_PROVIDER) {
        revert();
        const error = new Error('Supabase kapsamı henüz hazır değil. Kayıt uzak veri kaynağına yazılmadı.');
        reportDataStoreFailure(error, 'Supabase kapsamı hazır değil.');
        throw error;
      }
      return item;
    }

    scopedWritesInFlight.current++;
    try {
      const repository = dataStore[collection] as unknown as IRepository<T>;
      const persisted = await repository.create(item);
      markSupabaseSnapshotDirty();
      return persisted;
    } catch (error) {
      revert();
      reportDataStoreFailure(error, 'Supabase kaydı oluşturulamadı.');
      throw error;
    } finally { scopedWritesInFlight.current--; }
  };

  const persistScopedUpdateAndReturn = async <T extends object>(
    collection: ScopedWriteCollection,
    id: string,
    updates: Partial<T>,
    current: T,
    revert: () => void,
  ): Promise<T> => {
    if (!canWriteScopedCollections) {
      if (IS_SUPABASE_PROVIDER) {
        revert();
        const error = new Error('Supabase kapsamı henüz hazır değil. Kayıt uzak veri kaynağına yazılmadı.');
        reportDataStoreFailure(error, 'Supabase kapsamı hazır değil.');
        throw error;
      }
      return current;
    }

    scopedWritesInFlight.current++;
    try {
      const repository = dataStore[collection] as unknown as IRepository<T>;
      const persisted = await repository.update(id, updates);
      markSupabaseSnapshotDirty();
      return persisted;
    } catch (error) {
      revert();
      reportDataStoreFailure(error, 'Çalışma kaydı güncellenemedi.');
      throw error;
    } finally { scopedWritesInFlight.current--; }
  };

  const persistDailyTaskUpdateAndReturn = async (
    id: string,
    updates: Partial<DailyTask>,
  ): Promise<DailyTask> => {
    // The task API enforces actor scope; bootstrap readiness is only a client cache/write-through gate.
    scopedWritesInFlight.current++;
    try {
      const persisted = await dataStore.dailyTasks.update(id, updates);
      markSupabaseSnapshotDirty();
      return persisted;
    } catch (error) {
      reportDataStoreFailure(error, 'Ödev durumu kaydedilemedi.');
      throw error;
    } finally { scopedWritesInFlight.current--; }
  };

  const persistStudyRecordCreateAndReturn = async (record: StudyRecord): Promise<StudyRecord> => {
    // Study-record API authorization is independent from the scoped snapshot lifecycle.
    scopedWritesInFlight.current++;
    try {
      const persisted = await dataStore.studyRecords.create(record);
      markSupabaseSnapshotDirty();
      return persisted;
    } catch (error) {
      reportDataStoreFailure(error, 'Çalışma kaydı kaydedilemedi.');
      throw error;
    } finally { scopedWritesInFlight.current--; }
  };

  const persistScopedUpdate = (collection: ScopedWriteCollection, id: string, updates: object, revert: () => void, onPersisted?: () => void) => {
    if (!canWriteScopedCollections) {
      if (IS_SUPABASE_PROVIDER) {
        revert();
        reportDataStoreFailure(
          new Error('Supabase kapsamı henüz hazır değil. Kayıt uzak veri kaynağına yazılmadı.'),
          'Supabase kapsamı hazır değil.',
        );
      }
      return;
    }
    scopedWritesInFlight.current++;
    void (async () => {
      try {
        const repository = dataStore[collection] as unknown as IRepository<object>;
        await repository.update(id, updates as never);
        markSupabaseSnapshotDirty();
        onPersisted?.();
      } catch (error) {
        revert();
        reportDataStoreFailure(error, 'Supabase kaydı güncellenemedi.');
      } finally { scopedWritesInFlight.current--; }
    })();
  };

  const persistScopedDelete = async (
    collection: ScopedWriteCollection,
    id: string,
    revert: () => void,
    taskId?: string,
  ): Promise<void> => {
    if (!canWriteScopedCollections) {
      if (IS_SUPABASE_PROVIDER) {
        revert();
        const error = new Error('Supabase kapsamı henüz hazır değil. Kayıt uzak veri kaynağına yazılmadı.');
        reportDataStoreFailure(error, 'Supabase kapsamı hazır değil.');
        throw error;
      }
      return;
    }
    scopedWritesInFlight.current++;
    try {
      const repository = dataStore[collection] as unknown as IRepository<object>;
      const taskAwareRepository = repository as IRepository<object> & {
        deleteForTask?: (recordId: string, dailyTaskId: string) => Promise<boolean>;
      };
      if (collection === 'studyRecords' && taskId && taskAwareRepository.deleteForTask) {
        await taskAwareRepository.deleteForTask(id, taskId);
      } else {
        await repository.delete(id);
      }
      markSupabaseSnapshotDirty();
    } catch (error) {
      revert();
      reportDataStoreFailure(error, 'Supabase kaydı silinemedi.');
      throw error;
    } finally { scopedWritesInFlight.current--; }
  };

  useEffect(() => {
    if (IS_SUPABASE_PROVIDER
      || !legacyPortalOpen
      || !verifiedUser
      || (verifiedUser.role !== 'INSTITUTE_ADMIN' && verifiedUser.role !== 'TEACHER')) return;
    let disposed = false;
    const revisionAtRequest = teacherClassRelationsMutationRevision.current;
    void supabaseDataStore.teacherClassRelations.getAllFresh()
      .then((relations) => {
        if (disposed || revisionAtRequest !== teacherClassRelationsMutationRevision.current) return;
        setTeacherClassRelations(relations);
      })
      .catch((error: unknown) => {
        if (!disposed) reportDataStoreFailure(error, 'Supabase öğretmen-sınıf ilişkileri okunamadı.');
      });
    return () => {
      disposed = true;
    };
  }, [legacyPortalOpen, verifiedUser]);

  useEffect(() => {
    if (!legacyPortalOpen || !verifiedUser) return;
    let cancelled = false;
    if (dataStore === getDataStore() && (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_DATA_STORE_PROVIDER !== 'LOCAL_STORAGE') {
      const requestGeneration = sessionGeneration.current.next();
      const scope = buildBootstrapScope(verifiedUser)!;
      const scopeKey = buildBootstrapScopeKey(scope);
      const cached = readStoredSupabaseSnapshot(scopeKey);
      if (cached) {
        setOrganizations(cached.organizations); setUsers(upsertAuthenticatedUser(cached.users, verifiedUser));
        setStudentProfiles(cached.studentProfiles); setTeacherProfiles(cached.teacherProfiles);
        setTeacherClassRelations(cached.teacherClassRelations); setClasses(cached.classes);
        setSubjects(resolveSubjectsForUi(cached.subjects)); setResources(cached.resources); setResourceTopics(cached.resourceTopics);
        setStudentResources(cached.studentResources || []);
      } else {
        const bootstrap = readStoredLoginBootstrap(verifiedUser.organizationId);
        if (bootstrap) {
          setOrganizations(bootstrap.organizations);
          setUsers(upsertAuthenticatedUser(bootstrap.users, verifiedUser));
          setStudentProfiles(bootstrap.studentProfiles);
          setTeacherProfiles(bootstrap.teacherProfiles);
          setClasses(bootstrap.classes);
          setSubjects(resolveSubjectsForUi(bootstrap.subjects));
          setResources(bootstrap.resources);
          setResourceTopics(bootstrap.resourceTopics);
        }
      }
      setSharedHydratedScope(scopeKey);
      dispatchBootstrapStatus({source: 'shared', status: 'LOADING'});
      setSyncStatus('SYNCING');
      const loadWithRetry = async <T,>(load: () => Promise<T>, attempts = 2): Promise<T> => {
        let lastError: unknown;
        for (let attempt = 0; attempt < attempts; attempt += 1) {
          try {
            return await load();
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError;
      };

      const snapshotStore = dataStore as IDataStore & {
        getInitialSnapshot: (scope: DataStoreScope) => Promise<SupabaseInitialSnapshot>;
      };
      // Snapshot of the collections as they were hydrated before the request, so
      // the handler below can detect rows written while it is in flight.
      const collectionsAtRequest = cached || sharedCollectionsRef.current;
      const teacherClassRevisionAtRequest = teacherClassRelationsMutationRevision.current;
      const teacherDirectoryRevisionAtRequest = teacherDirectoryMutationRevision.current;
      Promise.allSettled([
        loadWithRetry(() => snapshotStore.getInitialSnapshot(scope)),
      ]).then(([snapshotResult]) => {
        if (cancelled || !sessionGeneration.current.current(requestGeneration)) return;
        const fulfilledSnapshot = snapshotResult.status === 'fulfilled' ? snapshotResult.value : undefined;
        const rejectedSnapshot = snapshotResult.status === 'rejected'
          ? { status: 'rejected', reason: snapshotResult.reason } as PromiseRejectedResult
          : undefined;
        const organizationsResult: PromiseSettledResult<Organization[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.organizations };
        const usersResult: PromiseSettledResult<User[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.users };
        const studentsResult: PromiseSettledResult<StudentProfile[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.studentProfiles };
        const teachersResult: PromiseSettledResult<TeacherProfile[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.teacherProfiles };
        const teacherClassRelationsResult: PromiseSettledResult<TeacherClassRelation[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.teacherClassRelations };
        const classesResult: PromiseSettledResult<Class[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.classes };
        const subjectsResult: PromiseSettledResult<Subject[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.subjects };
        const resourcesResult: PromiseSettledResult<Resource[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.resources };
        const resourceTopicsResult: PromiseSettledResult<ResourceTopic[]> = rejectedSnapshot || { status: 'fulfilled', value: fulfilledSnapshot!.resourceTopics };
        const seedAdmin = initialUsers.find((user) => user.id === PROTECTED_ADMIN_USER_ID)!;
        const syncResult = resolveSupabaseSyncResults(
          organizationsResult,
          usersResult,
          studentsResult,
          seedAdmin,
          classesResult,
          subjectsResult,
          teachersResult,
          teacherClassRelationsResult,
          resourcesResult,
          resourceTopicsResult,
        );
        syncResult.teacherClassRelations = resolveTeacherClassSnapshot(
          teacherClassRevisionAtRequest, teacherClassRelationsMutationRevision.current,
          syncResult.teacherClassRelations, sharedCollectionsRef.current.teacherClassRelations,
        );
        const teacherDirectorySnapshot = resolveTeacherDirectorySnapshot(
          teacherDirectoryRevisionAtRequest,
          teacherDirectoryMutationRevision.current,
          syncResult.users,
          sharedCollectionsRef.current.users,
          syncResult.teacherProfiles,
          sharedCollectionsRef.current.teacherProfiles,
        );
        // Cache-first hydration: persist the snapshot after EVERY successful
        // sync so teacherProfiles, resources and the other shared collections
        // hydrate instantly on the next load, exactly like studentProfiles.
        // The previous studentResources guard skipped the whole cache write
        // whenever the remote snapshot omitted that optional collection,
        // leaving the browser without a cache and delaying teachers/resources
        // until the slow retired transport snapshot answered.
        //
        // The cache always keeps the AUTHORITATIVE remote payload; rows written
        // by this session while the request was in flight are only merged into
        // the in-memory state below (and re-cached by the mutation effect), so a
        // row that was deleted from Supabase can never be resurrected by
        // the local cache.
        const localWritesDuringRequest = {
          users: collectLocalWritesSince<User>(collectionsAtRequest.users, sharedCollectionsRef.current.users),
          teacherProfiles: collectLocalWritesSince<TeacherProfile>(collectionsAtRequest.teacherProfiles, sharedCollectionsRef.current.teacherProfiles),
          resources: collectLocalWritesSince<Resource>(collectionsAtRequest.resources, sharedCollectionsRef.current.resources),
        };
        if (snapshotResult.status === 'fulfilled') {
          storeSupabaseSnapshot({
            organizations: syncResult.organizations!,
            users: syncResult.users!,
            studentProfiles: syncResult.studentProfiles!,
            teacherProfiles: syncResult.teacherProfiles!,
            teacherClassRelations: syncResult.teacherClassRelations!,
            classes: syncResult.classes!,
            subjects: resolveSubjectsForUi(syncResult.subjects),
            resources: syncResult.resources!,
            resourceTopics: syncResult.resourceTopics!,
            studentResources: fulfilledSnapshot?.studentResources,
          }, scopeKey);
          storeLoginBootstrap({
            organizations: syncResult.organizations!,
            users: syncResult.users!,
            studentProfiles: syncResult.studentProfiles!,
            teacherProfiles: syncResult.teacherProfiles!,
            classes: syncResult.classes!,
            subjects: resolveSubjectsForUi(syncResult.subjects),
            resources: syncResult.resources!,
            resourceTopics: syncResult.resourceTopics!,
          });
        }
        const remoteUsers = teacherDirectorySnapshot.users && localWritesDuringRequest.users.length > 0
          ? mergeRemoteCollectionById<User>(localWritesDuringRequest.users, teacherDirectorySnapshot.users) ?? teacherDirectorySnapshot.users
          : teacherDirectorySnapshot.users;
        const remoteTeacherProfiles = teacherDirectorySnapshot.teacherProfiles && localWritesDuringRequest.teacherProfiles.length > 0
          ? mergeRemoteCollectionById<TeacherProfile>(localWritesDuringRequest.teacherProfiles, teacherDirectorySnapshot.teacherProfiles) ?? teacherDirectorySnapshot.teacherProfiles
          : teacherDirectorySnapshot.teacherProfiles;
        const remoteResources = syncResult.resources && localWritesDuringRequest.resources.length > 0
          ? mergeRemoteCollectionById<Resource>(localWritesDuringRequest.resources, syncResult.resources) ?? syncResult.resources
          : syncResult.resources;
        if (syncResult.organizations) setOrganizations(syncResult.organizations);
        if (remoteUsers) {
          const refreshedCurrentUser = remoteUsers.find((user) => user.id === currentUserId);
          if (isAuthenticated && !refreshedCurrentUser) {
            // A Supabase read can temporarily lag just after a user is
            // created. Preserve the password-free session snapshot until
            // the next successful remote refresh, rather than bouncing the
            // user back to the login screen.
            const cachedSessionUser = readStoredSessionUser();
            setUsers(cachedSessionUser
              ? upsertAuthenticatedUser(remoteUsers, cachedSessionUser)
              : remoteUsers);
          } else {
            setUsers(remoteUsers);
            if (refreshedCurrentUser) storeSessionUser(refreshedCurrentUser);
          }
        }
        if (syncResult.studentProfiles) setStudentProfiles(syncResult.studentProfiles);
        if (syncResult.classes) setClasses(syncResult.classes);
        if (syncResult.subjects) setSubjects(resolveSubjectsForUi(syncResult.subjects));
        if (remoteTeacherProfiles) setTeacherProfiles(remoteTeacherProfiles);
        if (syncResult.teacherClassRelations) setTeacherClassRelations(syncResult.teacherClassRelations);
        if (remoteResources) setResources(remoteResources);
        if (syncResult.resourceTopics) setResourceTopics(syncResult.resourceTopics);
        if (snapshotResult.status === 'fulfilled') {
          setStudentResources((previous) => resolveStudentResourcesFromSnapshot(fulfilledSnapshot.studentResources, previous));
        }
        const syncError = syncResult.error;
        dispatchBootstrapStatus({source: 'shared', status: syncError ? 'FAILED' : 'READY'});
        setDataStoreError(syncError
          ? (syncError instanceof Error ? syncError.message : 'Supabase verilerinin bir bölümü alınamadı.')
          : undefined);
        setSyncStatus(syncError ? 'OFFLINE_FALLBACK' : 'ONLINE_SYNCED');
      });
    }
    return () => { cancelled = true; };
  }, [dataStore, legacyPortalOpen, verifiedUser]);

  // A cached UI session is provisional. The server cookie is the authority
  // after a reload, so disabled accounts and changed roles take effect before
  // the user can continue working.
  const resetSessionView = () => {
    setIsRestoringSession(false);
    setExamResultsEnabled(null);
    sessionGeneration.current.next();
    (dataStore as IDataStore & {resetSessionCaches?: () => void}).resetSessionCaches?.();
    setVerifiedUser(undefined); setIsAuthenticated(false); setSupabaseSnapshotRevision(0);
    scopedBootstrapScopeRef.current = ''; setSharedHydratedScope('');
    dispatchBootstrapStatus({source: 'shared', status: 'IDLE'});
    dispatchBootstrapStatus({source: 'scoped', status: 'IDLE'});
    applyScopedCollections('');
    const loginBootstrap = readStoredLoginBootstrap();
    setUsers(loginBootstrap?.users ?? initialUsers);
    setStudentProfiles(loginBootstrap?.studentProfiles ?? []);
    setTeacherProfiles([]);
    setOrganizations([]);
    setClasses(loginBootstrap?.classes ?? []);
    setTeacherClassRelations([]);
    setResources([]); setResourceTopics([]); setStudentResources([]);
  };
  const acceptSession = (user: User, featureEnabled: boolean | undefined) => {
    const scopeKey = buildBootstrapScopeKey(buildBootstrapScope(user));
    const cached = educationLevelPortalEnabled ? undefined : readStoredSupabaseSnapshot(scopeKey);
    if (cached) {
      setOrganizations(cached.organizations);
      setUsers(upsertAuthenticatedUser(cached.users, user));
      setStudentProfiles(cached.studentProfiles); setTeacherProfiles(cached.teacherProfiles);
      setClasses(cached.classes); setTeacherClassRelations(cached.teacherClassRelations);
      setSubjects(resolveSubjectsForUi(cached.subjects)); setResources(cached.resources);
      setResourceTopics(cached.resourceTopics); setStudentResources(cached.studentResources || []);
    }
    if (!educationLevelPortalEnabled) applyScopedCollections(scopeKey);
    setIsRestoringSession(false);
    setExamResultsEnabled(typeof featureEnabled === 'boolean' ? featureEnabled : null);
    setUsers((previous) => upsertAuthenticatedUser(previous, user));
    setCurrentUserId(user.id); setIsAuthenticated(true); setVerifiedUser(user);
    localStorage.setItem(`${STORAGE_KEY}_isAuthenticated`, 'true');
    localStorage.setItem(`${STORAGE_KEY}_currentUserId`, user.id);
    storeSessionUser(user);
  };
  useEffect(() => {
    let disposed = false;
    const restore = async () => {
      setIsRestoringSession(true);
      const generation = sessionGeneration.current.next();
      const hadStoredSession = localStorage.getItem(`${STORAGE_KEY}_isAuthenticated`) === 'true'
        && !!localStorage.getItem(`${STORAGE_KEY}_currentUserId`);
      try {
        const response = await fetch('/api/auth', {method: 'POST', credentials: 'same-origin',
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'restore-session'})});
        const payload = await readApiPayload(response);
        if (disposed || !sessionGeneration.current.current(generation)) return;
        if (response.ok && payload.success && payload.user && payload.user.isActive !== false) {
          acceptSession(payload.user, payload.examResultsEnabled);
        }
        else if (response.status === 401) {
          const expiredSession = hadStoredSession && payload.error === 'Oturum süresi dolmuş.';
          resetSessionView();
          clearStoredSession();
          setLoginNotice(expiredSession ? 'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.' : null);
        }
        else throw new Error('Oturum do\u011frulanamad\u0131.');
      } catch {
        if (!disposed && sessionGeneration.current.current(generation)) resetSessionView();
        if (!disposed && sessionGeneration.current.current(generation)) setDataStoreError('Oturum do?rulanamad?. L\u00fctfen tekrar giri\u015f yap\u0131n.');
      } finally {
        if (!disposed && sessionGeneration.current.current(generation)) setIsRestoringSession(false);
      }
    };
    void restore();
    const unsubscribe = listenSessionChanges(window, () => { void restore(); });
    return () => { disposed = true; sessionGeneration.current.next(); unsubscribe(); };
  }, []);

  // Reactive Data Flow Listener (Requirement 8 - TEST 13)
  useEffect(() => {
    const handleRealtimeEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (
        customEvent.detail?.eventType === 'TASK_REALIZATION_CREATED' ||
        customEvent.detail?.eventType === 'TASK_UPDATED'
      ) {
        setSyncStatus('SYNCING');
        setTimeout(() => setSyncStatus('ONLINE_SYNCED'), 200);
      }
    };
    window.addEventListener('ogrenci_takip_realtime_event', handleRealtimeEvent);
    return () => {
      window.removeEventListener('ogrenci_takip_realtime_event', handleRealtimeEvent);
    };
  }, []);

  // Sync state to localStorage
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_currentUserId`, currentUserId);
  }, [currentUserId]);

  useEffect(() => {
    const safeUsers = sanitizeUsersForStorage(users);
    localStorage.setItem(`${STORAGE_KEY}_users`, JSON.stringify(safeUsers));
    localStorage.setItem(`${STORAGE_KEY}_classes`, JSON.stringify(classes));
    localStorage.setItem(`${STORAGE_KEY}_studentProfiles`, JSON.stringify(studentProfiles));
    localStorage.setItem(`${STORAGE_KEY}_tcr`, JSON.stringify(teacherClassRelations));
    localStorage.setItem(`${STORAGE_KEY}_tsr`, JSON.stringify(teacherStudentRelations));
    localStorage.setItem(`${STORAGE_KEY}_resources`, JSON.stringify(resources));
    localStorage.setItem(`${STORAGE_KEY}_teacherResources`, JSON.stringify(teacherResources));
    localStorage.setItem(`${STORAGE_KEY}_topics`, JSON.stringify(resourceTopics));
    localStorage.setItem(`${STORAGE_KEY}_studentResources`, JSON.stringify(studentResources));
    localStorage.setItem(`${STORAGE_KEY}_completedPages`, JSON.stringify(studentCompletedPages));
    localStorage.setItem(`${STORAGE_KEY}_weeklyPlans`, JSON.stringify(weeklyPlans));
    localStorage.setItem(`${STORAGE_KEY}_dailyTasks`, JSON.stringify(dailyTasks));
    localStorage.setItem(`${STORAGE_KEY}_studyRecords`, JSON.stringify(studyRecords));
    localStorage.setItem(`${STORAGE_KEY}_notifications`, JSON.stringify(notifications));
    localStorage.setItem(`${STORAGE_KEY}_auditLogs`, JSON.stringify(auditLogs));
  }, [
    users,
    classes,
    studentProfiles,
    teacherClassRelations,
    teacherStudentRelations,
    resources,
    teacherResources,
    resourceTopics,
    studentResources,
    studentCompletedPages,
    weeklyPlans,
    dailyTasks,
    classTaskExemptions,
    studyRecords,
    notifications,
    auditLogs,
  ]);

  useEffect(() => {
    if (!IS_SUPABASE_PROVIDER || supabaseSnapshotRevision === 0 || !verifiedScopeKey || sharedHydratedScope !== verifiedScopeKey) return;
    if (!readStoredSupabaseSnapshot(verifiedScopeKey)) return;
    storeSupabaseSnapshot({
      organizations,
      users,
      studentProfiles,
      teacherProfiles,
      teacherClassRelations,
      classes,
      subjects,
      resources,
      resourceTopics,
      studentResources,
    }, verifiedScopeKey);
  }, [
    supabaseSnapshotRevision,
    verifiedScopeKey,
    sharedHydratedScope,
    organizations,
    users,
    studentProfiles,
    teacherProfiles,
    teacherClassRelations,
    classes,
    subjects,
    resources,
    resourceTopics,
    studentResources,
  ]);

  const currentUser = users.find((u) => u.id === currentUserId) || users[0];
  const archivedTeacherScopeKey = `${currentUser.id}:${currentUser.organizationId ?? ''}:${currentUser.role}`;
  const archivedTeacherScopeRef = useRef(archivedTeacherScopeKey);
  if (archivedTeacherScopeRef.current !== archivedTeacherScopeKey) {
    archivedTeacherScopeRef.current = archivedTeacherScopeKey;
    archivedTeacherRequestRevision.current++;
  }
  useEffect(() => {
    setArchivedTeachers([]);
  }, [archivedTeacherScopeKey]);

  // Role-Scoped Bootstrap V3 scope descriptor for the signed-in session.
  const bootstrapScope = useMemo(
    () => (legacyPortalOpen && isAuthenticated && verifiedUser ? buildBootstrapScope(verifiedUser) : undefined),
    [legacyPortalOpen, verifiedUser, isAuthenticated],
  );
  const bootstrapScopeKey = buildBootstrapScopeKey(bootstrapScope);

  /**
   * Role-Scoped Bootstrap V3 loader. One scoped request replaces eighteen
   * per-sheet list calls and never downloads another role's rows. The result is
   * cached per scope key for instant hydration on the next reload.
   */
  useEffect(() => {
    if (!legacyPortalOpen) {
      scopedBootstrapScopeRef.current = '';
      return;
    }
    if (!IS_SUPABASE_PROVIDER || !bootstrapScope || !bootstrapScopeKey) return;
    if (scopedBootstrapScopeRef.current === bootstrapScopeKey) return;

    const loadScopedSnapshot: ((scope: DataStoreScope) => Promise<ScopedBootstrapData>) | undefined =
      typeof dataStore.getScopedSnapshot === 'function' ? dataStore.getScopedSnapshot.bind(dataStore) : undefined;
    if (!loadScopedSnapshot) {
      dispatchBootstrapStatus({source: 'scoped', status: 'FAILED'});
      setDataStoreError('Bootstrap V3: aktif veri kaynağı rol bazlı özeti desteklemiyor.');
      return;
    }

    const requestedScopeKey = bootstrapScopeKey;
    let cancelled = false;
    scopedBootstrapScopeRef.current = requestedScopeKey;
    // Stale-while-revalidate: paint the persisted last-known-good snapshot
    // before the network revalidation starts. Without a cache this resets the
    // collections to empty so another account's rows can never linger.
    applyScopedCollections(requestedScopeKey);
    dispatchBootstrapStatus({source: 'scoped', status: 'LOADING'});

    const classResourceRevisionAtRequest = classResourceMutationRevision.current;
    const teacherClassRevisionAtRequest = teacherClassRelationsMutationRevision.current;
    void loadScopedSnapshot(bootstrapScope).then((snapshot) => {
      if (cancelled || scopedBootstrapScopeRef.current !== requestedScopeKey) return;
      snapshot = {...snapshot, teacherClassRelations: resolveTeacherClassSnapshot(
        teacherClassRevisionAtRequest, teacherClassRelationsMutationRevision.current,
        snapshot.teacherClassRelations, sharedCollectionsRef.current.teacherClassRelations,
      )};
      const scopedPages = snapshot.studentCompletedPages;
      if (classResourceRevisionAtRequest === classResourceMutationRevision.current) setClassResourceAssignments(snapshot.classResourceAssignments ?? []);
      if (snapshot.teacherClassRelations !== undefined) {
        setTeacherClassRelations(snapshot.teacherClassRelations);
      }
      setTeacherStudentRelations(snapshot.teacherStudentRelations);
      setTeacherResources(snapshot.teacherResources);
      setWeeklyPlans(snapshot.weeklyPlans);
      setDailyTasks(snapshot.dailyTasks);
      setClassTaskExemptions(snapshot.classTaskExemptions ?? []);
      setStudyRecords(snapshot.studyRecords);
      setNotifications(snapshot.notifications);
      setAuditLogs(snapshot.auditLogs);
      setStudentCompletedPages(scopedPages);
      storeScopedSnapshot({
        completedPagesSource: snapshot.completedPagesSource,
        classResourceAssignments: snapshot.classResourceAssignments ?? [],
        ...(snapshot.teacherClassRelations !== undefined
          ? {teacherClassRelations: snapshot.teacherClassRelations}
          : {}),
        teacherStudentRelations: snapshot.teacherStudentRelations,
        teacherResources: snapshot.teacherResources,
        studentCompletedPages: scopedPages,
        weeklyPlans: snapshot.weeklyPlans,
        dailyTasks: snapshot.dailyTasks,
        classTaskExemptions: snapshot.classTaskExemptions ?? [],
        studyRecords: snapshot.studyRecords,
        notifications: snapshot.notifications,
        auditLogs: snapshot.auditLogs,
      }, requestedScopeKey);
      dispatchBootstrapStatus({source: 'scoped', status: 'READY'});
      setSyncStatus('ONLINE_SYNCED');
      setDataStoreError(undefined);
    }).catch((error: unknown) => {
      if (cancelled || scopedBootstrapScopeRef.current !== requestedScopeKey) return;
      // Allow a retry on the next scope change instead of looping on failure.
      scopedBootstrapScopeRef.current = '';
      dispatchBootstrapStatus({source: 'scoped', status: 'FAILED'});
      setDataStoreError(error instanceof Error
        ? error.message
        : 'Rol bazlı Supabase özeti alınamadı.');
      setSyncStatus('OFFLINE_FALLBACK');
    });
    return () => { cancelled = true; };
  }, [applyScopedCollections, bootstrapScope, bootstrapScopeKey, dataStore, legacyPortalOpen]);

  // Refresh remote homework without replacing the visible page or crossing account scopes.
  const homeworkRefreshState = useRef({dailyTasks, studyRecords, notifications, studentCompletedPages});
  if (homeworkRefreshState.current.dailyTasks !== dailyTasks || homeworkRefreshState.current.studyRecords !== studyRecords
    || homeworkRefreshState.current.notifications !== notifications || homeworkRefreshState.current.studentCompletedPages !== studentCompletedPages) {
    homeworkRefreshState.current = {dailyTasks, studyRecords, notifications, studentCompletedPages};
  }
  useEffect(() => {
    if (!IS_SUPABASE_PROVIDER || !bootstrapScope || scopedBootstrapState !== 'READY' || !dataStore.getScopedSnapshot) return;
    let cancelled = false;
    let pending = false;
    const refresh = async () => {
      if (pending || scopedWritesInFlight.current > 0 || document.visibilityState === 'hidden') return;
      const before = homeworkRefreshState.current;
      pending = true;
      try {
        const snapshot = await dataStore.getScopedSnapshot!(bootstrapScope, {forceRefresh: true});
        if (cancelled || scopedBootstrapScopeRef.current !== bootstrapScopeKey || scopedWritesInFlight.current > 0 || before !== homeworkRefreshState.current) return;
        setDailyTasks(snapshot.dailyTasks);
        setStudyRecords(snapshot.studyRecords);
        setNotifications(snapshot.notifications);
        setStudentCompletedPages(snapshot.studentCompletedPages);
        markSupabaseSnapshotDirty();
      } catch (error) {
        reportDataStoreFailure(error, 'Ödev durumu yenilenemedi.');
      } finally { pending = false; }
    };
    const onFocus = () => { void refresh(); };
    const timer = window.setInterval(onFocus, 15000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('test-homework-updated', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('test-homework-updated', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [bootstrapScope, bootstrapScopeKey, dataStore, scopedBootstrapState]);

  // Keep the role-scoped cache warm so the next reload hydrates instantly.
  useEffect(() => {
    if (!IS_SUPABASE_PROVIDER || supabaseSnapshotRevision === 0) return;
    if (!bootstrapScopeKey || hydratedScopedKey !== bootstrapScopeKey || !readStoredScopedSnapshot(bootstrapScopeKey)) return;
    storeScopedSnapshot({
      completedPagesSource: readStoredScopedSnapshot(bootstrapScopeKey)?.completedPagesSource,
      classResourceAssignments,
      ...(bootstrapScope?.role === 'TEACHER' ? {teacherClassRelations} : {}),
      teacherStudentRelations,
      teacherResources,
      studentCompletedPages,
      weeklyPlans,
      dailyTasks,
      classTaskExemptions,
      studyRecords,
      notifications,
      auditLogs,
    }, bootstrapScopeKey);
  }, [
    supabaseSnapshotRevision,
    bootstrapScopeKey,
    bootstrapScope?.role,
    hydratedScopedKey,
    classResourceAssignments,
    teacherStudentRelations,
    teacherResources,
    studentCompletedPages,
    weeklyPlans,
    dailyTasks,
    studyRecords,
    notifications,
    auditLogs,
  ]);

  async function createRemoteStudent(input: {
    fullName: string;
    email?: string;
    phone?: string;
    parentPhone?: string;
    classId?: string;
    studentNumber?: string;
    notes?: string;
    isIndependent: boolean;
  }): Promise<{user: User; studentProfile: StudentProfile; relation?: TeacherStudentRelation}> {
    const response = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({action: 'create-student', ...input}),
    });
    const payload = await readApiPayload(response);
    if (!response.ok || payload.success !== true || !payload.user || !payload.studentProfile) {
      throw new Error(payload.error || 'Öğrenci Supabase kayıtları oluşturulamadı.');
    }
    return {
      user: payload.user,
      studentProfile: payload.studentProfile,
      relation: payload.relation,
    };
  }

  async function callSupabaseWrite(action: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await fetch('/api/data', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, data}),
    });
    const payload = await readApiPayload(response);
    if (!response.ok || payload.success !== true || !payload.data || typeof payload.data !== 'object') {
      throw new Error(payload.error || 'Supabase write işlemi başarısız oldu.');
    }
    return payload.data as Record<string, unknown>;
  }

  const switchUser = (userId: string) => {
    if (IS_SUPABASE_PROVIDER && userId !== verifiedUser?.id) throw new Error('Hesap değişimi için şifreyle giriş yapın.');
    const target = users.find((u) => u.id === userId);
    if (target) {
      setCurrentUserId(userId);
    }
  };

  // Add new student
  const addStudent = async (data: {
    fullName: string;
    email?: string;
    phone?: string;
    parentPhone?: string;
    classId?: string;
    studentNumber?: string;
    notes?: string;
    isIndependent: boolean;
  }): Promise<StudentProfile> => {
    const trimmedFullName = data.fullName.trim();
    if (!data.isIndependent && !data.classId) {
      throw new Error('Kurum sınıfı öğrencisi için sınıf seçimi zorunludur.');
    }
    // Defense-in-depth: teachers may only ever create their own PRIVATE_TUTOR student.
    // The API independently enforces this against the authenticated Supabase actor.
    if (currentUser.role === 'TEACHER' && !data.isIndependent) {
      throw new Error('Öğretmen yalnızca bireysel özel öğrenci ekleyebilir; kurum sınıfına öğrenci ekleyemez.');
    }
    const duplicateCheckEmail = data.email ? normalizeEmail(data.email) : undefined;

    // Check if an ACTIVE student already exists (Rule 9)
    const existingActiveUser = users.find(
      (u) => duplicateCheckEmail !== undefined
        && normalizeEmail(u.email) === duplicateCheckEmail
        && u.isActive
        && u.role === 'STUDENT'
    );
    if (existingActiveUser) {
      const existingProfile = studentProfiles.find((sp) => sp.userId === existingActiveUser.id);
      if (existingProfile) {
        throw new Error('Öğrenci zaten kayıtlı.');
      }
      throw new Error('Öğrenci zaten kayıtlı.');
    }

    try {
      const created = await createRemoteStudent({
        fullName: trimmedFullName,
        email: data.email ? normalizeEmail(data.email) : undefined,
        phone: data.phone,
        parentPhone: data.parentPhone,
        classId: data.isIndependent ? undefined : data.classId,
        studentNumber: data.studentNumber || `${Math.floor(100 + Math.random() * 900)}`,
        notes: data.notes,
        isIndependent: data.isIndependent,
      });
      const newUser = created.user;
      const newProfile = {...created.studentProfile, notes: data.notes};
      setUsers((prev) => [...prev, newUser]);
      setStudentProfiles((prev) => [...prev, newProfile]);
      const createdRelation = created.relation;
      if (createdRelation) {
        setTeacherStudentRelations((prev) => [...prev, createdRelation]);
      }
      setDataStoreError(undefined);
      setSyncStatus('ONLINE_SYNCED');
      return {
        ...newProfile,
        generatedEmail: newUser.email,
        initialPassword: '12345',
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Öğrenci Supabase kayıtlarına yazılamadı.';
      setDataStoreError(message);
      setSyncStatus('OFFLINE_FALLBACK');
      throw new Error(message);
    }
  };

  const addTeacher = async (data: {
    firstName: string;
    lastName: string;
    branch: string;
    phone?: string;
    status: 'ACTIVE' | 'INACTIVE';
  }): Promise<TeacherProfile> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') throw new Error('Yalnızca kurum yöneticisi öğretmen ekleyebilir.');
    if (resolveWriteOrganizationId(currentUser.organizationId) !== CANONICAL_ORGANIZATION_ID) throw new Error('Öğretmen yalnızca kurum-1 organizasyonunda oluşturulabilir.');
    const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();
    const normalizedTeacherEmail = normalizeEmail(createUniqueUserEmail(fullName, []));
    const existingLocalTeacher = users.find((user) =>
      user.role === 'TEACHER'
      && user.isActive !== false
      && resolveWriteOrganizationId(user.organizationId) === CANONICAL_ORGANIZATION_ID
      && normalizeEmail(user.email) === normalizedTeacherEmail
    );
    if (existingLocalTeacher) throw new Error('Bu e-posta ile aktif bir öğretmen zaten kayıtlı.');
    const userId = `user-teacher-${Date.now()}`;
    let newUser: User = {
      id: userId,
      email: createUniqueUserEmail(fullName, users.map((user) => user.email)),
      fullName,
      role: 'TEACHER',
      phone: data.phone,
      organizationId: 'kurum-1',
      createdAt: new Date().toISOString(),
      isActive: data.status === 'ACTIVE',
      mustChangePassword: true,
    };
    const profile: TeacherProfile = {
      id: `tp-${Date.now()}`,
      userId,
      branchSubjectId: subjects.find((subject) => subject.name === data.branch)?.id || subjects[0]?.id || '',
      branch: data.branch,
      isIndependent: false,
      organizationId: newUser.organizationId,
    };
    try {
      const result = await callSupabaseWrite('supabase-teacher-create', {
        email: newUser.email,
        fullName,
        initialPassword: '12345',
        branchSubjectId: profile.branchSubjectId,
      });
      const persistedProfile = result.teacher as TeacherProfile;
      const persistedUser = result.user as User;
      if (!persistedProfile || !persistedUser) throw new Error('Supabase öğretmen yanıtı geçersiz.');
      Object.assign(profile, persistedProfile);
      newUser = persistedUser;
      setUsers((prev) => upsertAuthenticatedUser(prev, newUser));
      setTeacherProfiles((prev) => [...prev.filter((candidate) => candidate.userId !== profile.userId), profile]);
      setDataStoreError(undefined);
      setSyncStatus('ONLINE_SYNCED');
      return {
        ...profile,
        generatedEmail: newUser.email,
        initialPassword: '12345',
      };
    } catch (error: unknown) {
      const message = error instanceof Error && !/is not a function/i.test(error.message)
        ? error.message
        : 'Öğretmen hesabı Supabase’e kaydedilemedi.';
      setDataStoreError(message);
      setSyncStatus('OFFLINE_FALLBACK');
      throw new Error(message);
    }
  };

  // Add new resource with topics
  const addResource = async (data: {
    subjectId: string;
    title: string;
    publisher: string;
    gradeLevel: number;
    totalPages: number;
    startPage: number;
    endPage: number;
    description?: string;
    topics?: { title: string; startPage: number; endPage: number }[];
  }): Promise<Resource> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi kurumsal kaynak ekleyebilir.');
    }

    const result = await callSupabaseWrite('supabase-resource-create', buildResourceCreatePayload(data));
    const persistedResource = result.resource as Resource;
    const persistedTopics = (result.topics || []) as ResourceTopic[];
    markSupabaseSnapshotDirty();

    setResources((prev) => [...prev.filter((resource) => resource.id !== persistedResource.id), persistedResource]);
    if (persistedTopics.length > 0) {
      setResourceTopics((prev) => [...prev.filter((topic) => topic.resourceId !== persistedResource.id), ...persistedTopics]);
    }

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'RESOURCE_CREATED',
      targetType: 'RESOURCE',
      targetId: persistedResource.id,
      newValue: { title: data.title, publisher: data.publisher, subjectId: data.subjectId },
      note: `"${data.title}" kurumsal kütüphaneye eklendi.`,
    });

    return persistedResource;
  };

  const archiveTeacher = async (teacherId: string): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi öğretmen silebilir.');
    }
    const profile = teacherProfiles.find((candidate) => candidate.id === teacherId);
    if (!profile) throw new Error('Öğretmen bulunamadı.');

    const response = await callSupabaseWrite('supabase-teacher-archive', { teacherId });
    if (response.archived !== true) {
      throw new Error('Öğretmen arşivlenemedi.');
    }

    teacherDirectoryMutationRevision.current++;
    archivedTeacherRequestRevision.current++;
    sharedCollectionsRef.current.users = sharedCollectionsRef.current.users.map((user) =>
      user.id === profile.userId ? {...user, isActive: false} : user
    );
    setUsers((prev) => {
      const next = prev.map((user) =>
        user.id === profile.userId ? {...user, isActive: false} : user
      );
      sharedCollectionsRef.current.users = next;
      return next;
    });
    teacherClassRelationsMutationRevision.current++;
    sharedCollectionsRef.current.teacherClassRelations =
      sharedCollectionsRef.current.teacherClassRelations.filter((relation) => relation.teacherId !== teacherId);
    setTeacherClassRelations((previous) => {
      const next = previous.filter((relation) => relation.teacherId !== teacherId);
      sharedCollectionsRef.current.teacherClassRelations = next;
      return next;
    });
    const archivedUser = users.find((user) => user.id === profile.userId);
    if (archivedUser) {
      const archivedSummary: ArchivedTeacherSummary = {
        id: profile.id,
        userId: profile.userId,
        branchSubjectId: profile.branchSubjectId,
        fullName: archivedUser.fullName,
        email: archivedUser.email,
      };
      setArchivedTeachers((previous) => [
        ...previous.filter((teacher) => teacher.id !== teacherId),
        archivedSummary,
      ]);
    }
    markSupabaseSnapshotDirty();
    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'TEACHER_ARCHIVED',
      targetType: 'TEACHER',
      targetId: teacherId,
      previousValue: { isActive: true },
      newValue: { isActive: false },
      note: `"${users.find((user) => user.id === profile.userId)?.fullName || 'Öğretmen'}" hesabı arşivlendi.`,
    });
  };

  const refreshArchivedTeachers = async (): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Arşivlenen öğretmenleri yalnızca kurum yöneticisi görüntüleyebilir.');
    }
    const requestRevision = ++archivedTeacherRequestRevision.current;
    const requestScope = archivedTeacherScopeKey;
    const response = await fetch('/api/data', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'supabase-teacher-archived-list'}),
    });
    const payload = await readApiPayload(response);
    if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
      throw new Error(payload.error || 'Arşivlenen öğretmenler okunamadı.');
    }
    const summaries: ArchivedTeacherSummary[] = [];
    for (const value of payload.data) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Arşivlenen öğretmen yanıtı geçersiz.');
      }
      const row = value as Record<string, unknown>;
      if (typeof row.id !== 'string'
        || typeof row.userId !== 'string'
        || typeof row.branchSubjectId !== 'string'
        || typeof row.fullName !== 'string'
        || typeof row.email !== 'string') {
        throw new Error('Arşivlenen öğretmen yanıtı geçersiz.');
      }
      summaries.push({
        id: row.id,
        userId: row.userId,
        branchSubjectId: row.branchSubjectId,
        fullName: row.fullName,
        email: row.email,
      });
    }
    if (requestRevision === archivedTeacherRequestRevision.current
      && requestScope === archivedTeacherScopeRef.current) {
      setArchivedTeachers(summaries);
    }
  };

  const reactivateTeacher = async (teacherId: string): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN' || currentUser.isActive === false) {
      throw new Error('Yalnızca aktif kurum yöneticisi öğretmeni yeniden aktifleştirebilir.');
    }
    const result = await callSupabaseWrite('supabase-teacher-reactivate', {teacherId});
    const teacherValue = result.teacher;
    const userValue = result.user;
    if (!teacherValue || typeof teacherValue !== 'object' || Array.isArray(teacherValue)
      || !userValue || typeof userValue !== 'object' || Array.isArray(userValue)) {
      throw new Error('Öğretmeni yeniden aktifleştirme yanıtı geçersiz.');
    }
    const teacherRow = teacherValue as Record<string, unknown>;
    const userRow = userValue as Record<string, unknown>;
    const organizationId = resolveWriteOrganizationId(currentUser.organizationId);
    if (typeof teacherRow.id !== 'string'
      || typeof teacherRow.userId !== 'string'
      || typeof teacherRow.branchSubjectId !== 'string'
      || typeof teacherRow.organizationId !== 'string'
      || !organizationIdsMatch(teacherRow.organizationId, organizationId)
      || typeof userRow.id !== 'string'
      || userRow.id !== teacherRow.userId
      || typeof userRow.organization_id !== 'string'
      || !organizationIdsMatch(userRow.organization_id, organizationId)
      || userRow.role !== 'TEACHER'
      || userRow.is_active !== true
      || typeof userRow.email !== 'string'
      || typeof userRow.display_name !== 'string') {
      throw new Error('Öğretmeni yeniden aktifleştirme yanıtı geçersiz.');
    }
    const profile: TeacherProfile = {
      id: teacherRow.id,
      userId: teacherRow.userId,
      branchSubjectId: teacherRow.branchSubjectId,
      isIndependent: false,
      organizationId,
    };
    const previousUser = users.find((user) => user.id === userRow.id);
    const user: User = {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.display_name,
      role: 'TEACHER',
      organizationId,
      createdAt: previousUser?.createdAt ?? '',
      isActive: true,
      mustChangePassword: previousUser?.mustChangePassword,
    };

    teacherDirectoryMutationRevision.current++;
    archivedTeacherRequestRevision.current++;
    sharedCollectionsRef.current.users = upsertAuthenticatedUser(sharedCollectionsRef.current.users, user);
    sharedCollectionsRef.current.teacherProfiles = [
      ...sharedCollectionsRef.current.teacherProfiles.filter((item) => item.id !== profile.id),
      profile,
    ];
    setUsers((previous) => {
      const next = upsertAuthenticatedUser(previous, user);
      sharedCollectionsRef.current.users = next;
      return next;
    });
    setTeacherProfiles((previous) => {
      const next = [...previous.filter((item) => item.id !== profile.id), profile];
      sharedCollectionsRef.current.teacherProfiles = next;
      return next;
    });
    setArchivedTeachers((previous) => previous.filter((teacher) => teacher.id !== teacherId));
    markSupabaseSnapshotDirty();
  };

  const updateResource = async (resourceId: string, updates: Partial<Resource>): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi kaynak bilgilerini güncelleyebilir.');
    }
    const res = resources.find((r) => r.id === resourceId);
    if (!res) throw new Error('Kaynak bulunamadı.');

    const result = await callSupabaseWrite('supabase-resource-update', {
      resourceId,
      subjectId: updates.subjectId ?? res.subjectId,
      title: updates.title ?? res.title,
      publisher: updates.publisher ?? res.publisher,
      totalPages: updates.totalPages ?? res.totalPages,
      startPage: updates.startPage ?? res.startPage,
      endPage: updates.endPage ?? res.endPage,
      imageUrl: updates.imageUrl ?? res.imageUrl,
    });
    const persistedResource = result.resource as Resource;
    setResources((prev) => prev.map((resource) => resource.id === resourceId ? persistedResource : resource));

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'RESOURCE_UPDATED',
      targetType: 'RESOURCE',
      targetId: resourceId,
      previousValue: res,
      newValue: updates,
      note: `"${res.title}" kaynak bilgileri güncellendi.`,
    });
  };

  const archiveResource = async (resourceId: string): Promise<Resource> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi kaynak arşivleyebilir.');
    }
    const res = resources.find((r) => r.id === resourceId);
    if (!res) throw new Error('Kaynak bulunamadı.');

    const result = await callSupabaseWrite('supabase-resource-archive', {resourceId});
    const persistedResource = result.resource as Resource;
    setResources((prev) => prev.map((resource) => (resource.id === resourceId ? persistedResource : resource)));

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'RESOURCE_ARCHIVED',
      targetType: 'RESOURCE',
      targetId: resourceId,
      previousValue: { isArchived: res.isArchived, status: res.status },
      newValue: { isArchived: true, status: 'ARCHIVED' },
      note: `"${res.title}" kaynağı arşivlendi.`,
    });

    return persistedResource;
  };

  const dataManagementPreview = async (
    operation: DataManagementOperation,
    teacherId?: string,
    options: { studentId?: string; relationId?: string; studentIds?: string[] } = {},
  ): Promise<DataManagementPreview> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Veri yönetimi işlemleri yalnızca kurum yöneticisine açıktır.');
    }
    if (!dataStore.dataManagementPreview) {
      throw new Error('Veri yönetimi Supabase sağlayıcısında kullanılabilir.');
    }
    return dataStore.dataManagementPreview(operation, { teacherId, ...options });
  };

  const dataManagementExecute = async (
    operation: DataManagementOperation,
    confirmation: string,
    planToken: string,
    teacherId?: string,
    options: { studentId?: string; relationId?: string; studentIds?: string[] } = {},
  ): Promise<DataManagementResult> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Veri yönetimi işlemleri yalnızca kurum yöneticisine açıktır.');
    }
    if (!dataStore.dataManagementExecute) {
      throw new Error('Veri yönetimi Supabase sağlayıcısında kullanılabilir.');
    }
    if (operation === 'TEACHER_ARCHIVE') {
      await archiveTeacher(teacherId ?? '');
      return {
        operation,
        organizationId: resolveWriteOrganizationId(currentUser.organizationId),
        teacherId,
        targetCount: 1,
        protectedPrivateTutorCount: 0,
        protectedRecords: {
          users: 0, teachers: 0, students: 0, classes: 0, organizations: 0,
          subjects: 0, resources: 0, resourceTopics: 0, teacherClassRelations: 0,
          studentResourceAssignments: 0,
        },
        planToken,
        cleanedCount: 1,
        residualCount: 0,
      };
    }
    const affectedStudent = options.studentId
      ? studentProfiles.find((student) => student.id === options.studentId)
      : undefined;
    const result = await dataStore.dataManagementExecute(operation, confirmation, planToken, {
      teacherId,
      ...options,
    });
    if (operation === 'STUDENT_DEACTIVATE' && affectedStudent) {
      setStudentProfiles((previous) => previous.filter((student) => student.id !== affectedStudent.id));
      setUsers((previous) => previous.filter((user) => user.id !== affectedStudent.userId));
    } else if (operation === 'STUDENT_PASSWORD_RESET' && affectedStudent) {
      setUsers((previous) => previous.map((user) => user.id === affectedStudent.userId
        ? {...user, mustChangePassword: true}
        : user));
    } else if (operation === 'TEACHER_PASSWORD_RESET' && teacherId) {
      const teacherUserId = teacherProfiles.find((profile) => profile.id === teacherId)?.userId;
      if (teacherUserId) {
        setUsers((previous) => previous.map((user) => user.id === teacherUserId
          ? {...user, mustChangePassword: true}
          : user));
      }
    }
    markSupabaseSnapshotDirty();
    return result;
  };

  const getResourceDeletionPreview = async (resourceId: string): Promise<ResourceDeletionPreview> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi kaynak silebilir.');
    }
    const resource = resources.find((item) => item.id === resourceId);
    if (!resource) throw new Error('Kaynak bulunamadı.');
    const topicIds = new Set((Array.isArray(resourceTopics) ? resourceTopics : [])
      .filter((topic) => topic.resourceId === resourceId)
      .map((topic) => topic.id));
    const studentResourceIds = new Set((Array.isArray(studentResources) ? studentResources : [])
      .filter((item) => item.resourceId === resourceId)
      .map((item) => item.id));
    const safeTeacherResources = Array.isArray(teacherResources) ? teacherResources : [];
    const safeStudentResources = Array.isArray(studentResources) ? studentResources : [];
    const safeDailyTasks = Array.isArray(dailyTasks) ? dailyTasks : [];
    const safeCompletedPages = Array.isArray(studentCompletedPages) ? studentCompletedPages : [];
    const safeStudyRecords = Array.isArray(studyRecords) ? studyRecords : [];
    const preview: ResourceDeletionPreview = {
      resourceId,
      resourceTitle: resource.title,
      topicCount: topicIds.size,
      teacherAssignmentCount: safeTeacherResources.filter((item) => item.resourceId === resourceId).length,
      studentAssignmentCount: safeStudentResources.filter((item) => item.resourceId === resourceId).length,
      taskCount: safeDailyTasks.filter((task) => task.resourceId === resourceId || (task.resourceTopicId && topicIds.has(task.resourceTopicId))).length,
      completedPageCount: safeCompletedPages.filter((page) => studentResourceIds.has(page.studentResourceId)).length,
      studyRecordCount: safeStudyRecords.filter((record) => record.resourceId === resourceId).length,
      action: 'DELETE',
    };
    preview.action = preview.teacherAssignmentCount > 0
      || preview.studentAssignmentCount > 0
      || preview.taskCount > 0
      || preview.completedPageCount > 0
      || preview.studyRecordCount > 0
      ? 'ARCHIVE'
      : 'DELETE';
    return preview;
  };

  const deleteResource = async (resourceId: string): Promise<ResourceDeletionResult> => {
    const preview = await getResourceDeletionPreview(resourceId);
    let result: ResourceDeletionResult;
    if (preview.action === 'ARCHIVE') {
      await callSupabaseWrite('supabase-resource-archive', {resourceId});
      result = {...preview, deleted: false, archived: true};
    } else {
      await callSupabaseWrite('supabase-resource-delete', {resourceId});
      result = {...preview, deleted: true, archived: false};
    }

    if (result.archived) {
      const resource = resources.find((item) => item.id === resourceId);
      if (resource) {
        setResources((prev) => prev.map((item) => item.id === resourceId
          ? { ...item, isArchived: true, status: 'ARCHIVED', updatedAt: new Date().toISOString() }
          : item));
      }
    } else if (result.deleted) {
      setResources((prev) => prev.filter((item) => item.id !== resourceId));
      setResourceTopics((prev) => prev.filter((topic) => topic.resourceId !== resourceId));
    }
    if (IS_SUPABASE_PROVIDER) markSupabaseSnapshotDirty();

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: result.archived ? 'RESOURCE_ARCHIVED' : 'RESOURCE_DELETED',
      targetType: 'RESOURCE',
      targetId: resourceId,
      previousValue: preview,
      newValue: { deleted: result.deleted, archived: result.archived },
      note: result.archived
        ? `"${preview.resourceTitle}" kullanılmış olduğu için geçmiş korunarak arşivlendi.`
        : `"${preview.resourceTitle}" ve bağlı konuları silindi.`,
    });
    return result;
  };

  // FAZ 4: Institutional Resource & Teacher Authorization
  const assignResourceToTeacher = async (
    resourceId: string,
    teacherId: string,
    assignedBy?: string
  ): Promise<TeacherResource> => {
    assertResourceAssignmentAdmin(currentUser);
    const assignerUser = assignedBy ? users.find((user) => user.id === assignedBy) : currentUser;
    if (assignerUser && assignerUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi öğretmenlere kaynak atayabilir.');
    }

    const resource = resources.find((item) => item.id === resourceId);
    if (!resource) throw new Error('Kaynak bulunamadı.');
    if (resource.isArchived || resource.isDeleted || resource.status === 'ARCHIVED') {
      throw new Error('Arşivlenmiş bir kaynak öğretmene atanamaz.');
    }

    const teacher = teacherProfiles.find((item) => item.id === teacherId || item.userId === teacherId);
    if (!teacher) throw new Error('Öğretmen profili bulunamadı.');
    const teacherUser = users.find((user) => user.id === teacher.userId);
    const targetOrganizationId = normalizeOrganizationId(teacher.organizationId ?? teacherUser?.organizationId)
      ?? normalizeOrganizationId(currentUser.organizationId)
      ?? CANONICAL_ORGANIZATION_ID;
    if (
      !isResourceVisibleForOrganization(resource, targetOrganizationId)
      || !organizationIdsMatch(targetOrganizationId, currentUser.organizationId)
    ) {
      throw new Error('Farklı bir kuruma ait kaynak atanamaz.');
    }
    if (teacher.branchSubjectId && resource.subjectId && teacher.branchSubjectId !== resource.subjectId) {
      throw new Error('Bir kaynak yalnızca kendi branşındaki öğretmenlere atanabilir.');
    }

    const existing = teacherResources.find((assignment) =>
      assignment.teacherId === teacher.id && assignment.resourceId === resourceId
    );
    const now = new Date().toISOString();
    const assignment: TeacherResource = existing
      ? {...existing, isActive: true, assignedBy: currentUser.id, assignedAt: now, updatedAt: now}
      : {
          id: `tr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          institutionId: targetOrganizationId,
          organizationId: targetOrganizationId,
          teacherId: teacher.id,
          resourceId,
          assignedBy: currentUser.id,
          assignedAt: now,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
    setTeacherResources((previous) => existing
      ? previous.map((item) => item.id === existing.id ? assignment : item)
      : [...previous, assignment]);

    const persisted = await persistScopedCreateAndReturn('teacherResources', assignment, () => {
      setTeacherResources((previous) => existing
        ? previous.map((item) => item.id === existing.id ? existing : item)
        : previous.filter((item) => item.id !== assignment.id));
    });
    setTeacherResources((previous) => existing
      ? previous.map((item) => item.id === existing.id ? persisted : item)
      : previous.map((item) => item.id === assignment.id ? persisted : item));

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'RESOURCE_ASSIGNED_TO_TEACHER',
      targetType: 'TEACHER_RESOURCE',
      targetId: resourceId,
      newValue: {teacherId: teacher.id, resourceId, assignedBy: currentUser.id},
      note: `"${resource.title}" kaynağı ${teacherUser?.fullName || 'öğretmene'} atandı.`,
    });
    return persisted;
  };

  const unassignResourceFromTeacher = (resourceId: string, teacherId: string) => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi kaynak atamasını kaldırabilir.');
    }
    const tp = teacherProfiles.find((t) => t.id === teacherId || t.userId === teacherId);
    const teacherProfileId = tp?.id || teacherId;
    const res = resources.find((r) => r.id === resourceId);

    const unassignTimestamp = new Date().toISOString();
    const affectedAssignments = teacherResources.filter(
      (tr) => tr.resourceId === resourceId && tr.teacherId === teacherProfileId
    );

    setTeacherResources((prev) =>
      prev.map((tr) =>
        tr.resourceId === resourceId && tr.teacherId === teacherProfileId
          ? { ...tr, isActive: false, updatedAt: unassignTimestamp }
          : tr
      )
    );

    // Bootstrap V3: pasifleştirme mevcut kapsamlı yazma yolundan Supabase'e gider.
    affectedAssignments
      .filter((assignment) => assignment.isActive !== false)
      .forEach((assignment) => {
        persistScopedUpdate('teacherResources', assignment.id, {
          isActive: false,
          updatedAt: unassignTimestamp,
        }, () => {
          setTeacherResources((prev) => prev.map((tr) => (tr.id === assignment.id ? assignment : tr)));
        });
      });

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'RESOURCE_UNASSIGNED_FROM_TEACHER',
      targetType: 'TEACHER_RESOURCE',
      targetId: resourceId,
      newValue: { teacherId: teacherProfileId, resourceId, isActive: false },
      note: `"${res?.title || resourceId}" kaynağının öğretmen ataması kaldırıldı.`,
    });
  };

  const canTeacherAccessResource = (teacherUserIdOrId: string, resourceId: string): boolean => {
    const user = users.find((u) => u.id === teacherUserIdOrId);
    const tp = teacherProfiles.find((t) => t.id === teacherUserIdOrId || t.userId === teacherUserIdOrId);
    const effectiveUser = user || (tp ? users.find((u) => u.id === tp.userId) : undefined);

    if (!effectiveUser) return false;

    const res = resources.find((r) => r.id === resourceId);
    if (!res) return false;

    const userOrgId = resolveWriteOrganizationId(effectiveUser.organizationId);
    if (!isResourceVisibleForOrganization(res, userOrgId)) {
      return false;
    }

    if (effectiveUser.role === 'INSTITUTE_ADMIN') {
      return true;
    }

    if (effectiveUser.role === 'TEACHER') {
      const teacherProfile = tp || teacherProfiles.find((t) => t.userId === effectiveUser.id);
      if (!teacherProfile) return false;

      const teacherLibraryAccess = createTeacherLibraryAccess({
        teacher: effectiveUser,
        teacherProfile,
        resources,
        classes,
        teacherClassRelations,
        classResourceAssignments,
        studentProfiles,
        users,
        studentResources,
        teacherStudentRelations,
      });
      return teacherLibraryAccess.resources.some((resource) => resource.id === res.id);
    }

    return false;
  };

  const getTeacherAssignedResources = (teacherUserIdOrId: string): Resource[] => {
    const user = users.find((u) => u.id === teacherUserIdOrId);
    const tp = teacherProfiles.find((t) => t.id === teacherUserIdOrId || t.userId === teacherUserIdOrId);
    const effectiveUser = user || (tp ? users.find((u) => u.id === tp.userId) : undefined);
    if (!effectiveUser) return [];

    const userOrgId = resolveWriteOrganizationId(effectiveUser.organizationId);

    if (effectiveUser.role === 'INSTITUTE_ADMIN') {
      return resources.filter(
        (r) => isResourceVisibleForOrganization(r, userOrgId) && !r.isArchived && r.status !== 'ARCHIVED'
      );
    }

    if (effectiveUser.role === 'TEACHER') {
      return resources.filter((r) => canTeacherAccessResource(effectiveUser.id, r.id));
    }

    return [];
  };

  const canTeacherAccessTask = (teacherUserIdOrId: string, taskId: string): boolean => {
    const user = users.find((u) => u.id === teacherUserIdOrId);
    const tp = teacherProfiles.find((t) => t.id === teacherUserIdOrId || t.userId === teacherUserIdOrId);
    const effectiveUser = user || (tp ? users.find((u) => u.id === tp.userId) : undefined);
    if (!effectiveUser) return false;

    const task = dailyTasks.find((t) => t.id === taskId);
    if (!task) return false;

    const userOrgId = resolveWriteOrganizationId(effectiveUser.organizationId);

    if (effectiveUser.role === 'INSTITUTE_ADMIN') {
      const taskTeacher = teacherProfiles.find((t) => t.id === task.teacherId);
      const taskTeacherUser = taskTeacher ? users.find((u) => u.id === taskTeacher.userId) : undefined;
      return organizationIdsMatch(taskTeacherUser?.organizationId, userOrgId);
    }

    if (effectiveUser.role === 'TEACHER') {
      const teacherProfileId = tp?.id || teacherProfiles.find((t) => t.userId === effectiveUser.id)?.id;
      if (!teacherProfileId) return false;

      if (task.teacherId !== teacherProfileId) {
        return false;
      }

      if (task.resourceId) {
        const teacherProfile = tp || teacherProfiles.find((profile) => profile.userId === effectiveUser.id);
        const teacherLibraryAccess = createTeacherLibraryAccess({
          teacher: effectiveUser,
          teacherProfile,
          resources,
          classes,
          teacherClassRelations,
          classResourceAssignments,
          studentProfiles,
          users,
          studentResources,
          teacherStudentRelations,
        });
        if (!canTeacherAssignResourceToStudent(teacherLibraryAccess, task.resourceId, task.studentId)) {
          return false;
        }
      }

      return true;
    }

    return false;
  };

  const getTeacherVisibleTasks = (teacherUserIdOrId: string, studentId?: string): DailyTask[] => {
    const user = users.find((u) => u.id === teacherUserIdOrId);
    const tp = teacherProfiles.find((t) => t.id === teacherUserIdOrId || t.userId === teacherUserIdOrId);
    const effectiveUser = user || (tp ? users.find((u) => u.id === tp.userId) : undefined);
    if (!effectiveUser) return [];

    let tasks = dailyTasks;
    if (studentId) {
      tasks = tasks.filter((t) => t.studentId === studentId);
    }

    const userOrgId = resolveWriteOrganizationId(effectiveUser.organizationId);

    if (effectiveUser.role === 'INSTITUTE_ADMIN') {
      return tasks.filter((task) => {
        const taskTeacher = teacherProfiles.find((t) => t.id === task.teacherId);
        const taskTeacherUser = taskTeacher ? users.find((u) => u.id === taskTeacher.userId) : undefined;
        return organizationIdsMatch(taskTeacherUser?.organizationId, userOrgId);
      });
    }

    if (effectiveUser.role === 'TEACHER') {
      return tasks.filter((task) => canTeacherAccessTask(effectiveUser.id, task.id));
    }

    return [];
  };

  const isTaskActiveOnDate = (task: DailyTask, dateStr: string): boolean => {
    if (!isTaskIncludedInMetrics(task)) return false;
    const start = task.startDate || task.taskDate;
    const due = task.dueDate || task.taskDate;
    return start <= dateStr && dateStr <= due;
  };

  const isTaskOverdue = (task: DailyTask, asOfDate: string): boolean => {
    if (!isTaskIncludedInMetrics(task)) return false;
    if (task.isCompleted || task.verificationStatus === 'VERIFIED') return false;
    const due = task.dueDate || task.taskDate;
    return asOfDate > due;
  };

  const getTeacherDashboardMetrics = (teacherUserIdOrId: string, asOfDate: string = getLocalToday()) => {
    const user = users.find((u) => u.id === teacherUserIdOrId);
    const tp = teacherProfiles.find((t) => t.id === teacherUserIdOrId || t.userId === teacherUserIdOrId);
    const effectiveUser = user || (tp ? users.find((u) => u.id === tp.userId) : undefined);
    const teacherProfile = tp || (effectiveUser ? teacherProfiles.find((t) => t.userId === effectiveUser.id) : undefined);

    if (!teacherProfile || !effectiveUser) {
      return {
        assignedStudentsCount: 0,
        activeTasksCount: 0,
        pendingVerificationCount: null,
        overdueTasksCount: 0,
        myTasks: [],
      };
    }

    // My tasks strictly isolated to this teacher
    const myTasks = getTeacherVisibleTasks(effectiveUser.id).filter(isTaskIncludedInMetrics);

    const myStudents = getTeacherStudents(effectiveUser.id);

    // Active tasks: tasks currently running (asOfDate <= due && !isCompleted), or in progress
    const activeTasks = myTasks.filter((t) => {
      const due = t.dueDate || t.taskDate;
      if (t.isCompleted || t.verificationStatus === 'VERIFIED') return false;
      return asOfDate <= due;
    });

    // Keep the dashboard count aligned with the task list's persisted status rule.
    const pendingVerification = myTasks.filter(isTeacherTaskPendingVerification);

    const overdueTasksCount = countTeacherOverdueTasks(myTasks, asOfDate);

    return {
      assignedStudentsCount: myStudents.length,
      activeTasksCount: activeTasks.length,
      pendingVerificationCount: getVerifiedPendingCount(
        pendingVerification.length,
        IS_SUPABASE_PROVIDER,
        scopedBootstrapState,
      ),
      overdueTasksCount,
      myTasks,
    };
  };

  // Topic Management (Requirement 2)
  const addResourceTopic = async (
    resourceId: string,
    topic: { title: string; startPage: number; endPage: number }
  ): Promise<ResourceTopic> => {
    const existingTopics = resourceTopics.filter((t) => t.resourceId === resourceId);
    const newTopic: ResourceTopic = {
      id: `rt-${Date.now()}-${existingTopics.length + 1}`,
      resourceId,
      title: topic.title,
      startPage: topic.startPage,
      endPage: topic.endPage,
      orderIndex: existingTopics.length + 1,
    };
    const result = await callSupabaseWrite('supabase-resource-topic-create', {
      resourceId,
      title: topic.title,
      startPage: topic.startPage,
      endPage: topic.endPage,
      orderIndex: newTopic.orderIndex,
    });
    const persistedTopic = result.topic as ResourceTopic;
    setResourceTopics((prev) => [...prev.filter((item) => item.id !== persistedTopic.id), persistedTopic]);
    return persistedTopic;
  };

  const updateResourceTopic = async (topicId: string, updates: Partial<ResourceTopic>): Promise<void> => {
    const topic = resourceTopics.find((item) => item.id === topicId);
    if (!topic) throw new Error('Konu bulunamadı.');
    const result = await callSupabaseWrite('supabase-resource-topic-update', {
      topicId,
      title: updates.title ?? topic.title,
      startPage: updates.startPage ?? topic.startPage,
      endPage: updates.endPage ?? topic.endPage,
    });
    const persistedTopic = result.topic as ResourceTopic;
    setResourceTopics((prev) => prev.map((item) => item.id === topicId ? persistedTopic : item));
  };

  const deleteResourceTopic = async (topicId: string): Promise<void> => {
    await callSupabaseWrite('supabase-resource-topic-delete', {topicId});
    setResourceTopics((prev) => prev.filter((t) => t.id !== topicId));
  };

  // Helper to recompute completed pages for a student & resource across all active study records
  const syncCompletedPagesForStudent = (
    currentStudentResources: StudentResource[],
    allRecords: StudyRecord[],
    studentId: string,
    resourceId: string
  ) => {
    const sr = currentStudentResources.find((s) => s.studentId === studentId && s.resourceId === resourceId);
    if (!sr) return;

    // Active records for this student & resource
    const activeRecords = allRecords.filter(
      (r) =>
        !r.isDeleted &&
        r.studentId === studentId &&
        r.resourceId === resourceId &&
        r.completedStartPage !== undefined &&
        r.completedEndPage !== undefined
    );

    const uniquePagesSet = new Set<number>();
    activeRecords.forEach((r) => {
      const s = Math.min(r.completedStartPage!, r.completedEndPage!);
      const e = Math.max(r.completedStartPage!, r.completedEndPage!);
      for (let p = s; p <= e; p++) {
        if (sr.assignedStartPage < 1 || sr.assignedEndPage < sr.assignedStartPage
          || (p >= sr.assignedStartPage && p <= sr.assignedEndPage)) {
          uniquePagesSet.add(p);
        }
      }
    });

    const nextPagesList: StudentCompletedPage[] = Array.from(uniquePagesSet)
      .sort((a, b) => a - b)
      .map((pNum) => ({
        id: `scp-${sr.id}-${pNum}`,
        studentResourceId: sr.id,
        studentId,
        pageNumber: pNum,
        completedAt: new Date().toISOString(),
      }));

    setStudentCompletedPages((previous) => [
      ...previous.filter((page) => page.studentResourceId !== sr.id),
      ...nextPagesList,
    ]);
  };

  const assignResourceToClass = async (resourceId: string, classId: string): Promise<ClassResourceAssignment> => {
    const assignment = createClassAssignment(currentUser, resources.find((r) => r.id === resourceId), classes.find((c) => c.id === classId));
    const existing = await dataStore.classResourceAssignments.getAll((item) =>
      item.organizationId === assignment.organizationId && item.classId === classId && item.resourceId === resourceId && item.isActive
    );
    if (existing.length) {
      setClassResourceAssignments((previous) => [
        ...previous.filter((item) => item.id !== existing[0].id),
        existing[0],
      ]);
      return existing[0];
    }
    const persisted = await dataStore.classResourceAssignments.create(assignment);
    classResourceMutationRevision.current++;
    markSupabaseSnapshotDirty();
    setClassResourceAssignments((previous) => [
      ...previous.filter((item) => item.id !== persisted.id),
      persisted,
    ]);
    return persisted;
  };

  const getClassResourceAssignments = async (resourceId: string): Promise<ClassResourceAssignment[]> => {
    assertResourceAssignmentAdmin(currentUser);
    const organizationId = resolveWriteOrganizationId(currentUser.organizationId);
    return dataStore.classResourceAssignments.getAll((item) =>
      item.resourceId === resourceId
      && item.isActive
      && organizationIdsMatch(item.organizationId, organizationId)
    );
  };

  const removeClassResourceAssignment = async (assignmentId: string): Promise<void> => {
    assertResourceAssignmentAdmin(currentUser);
    const assignment = await dataStore.classResourceAssignments.getById(assignmentId);
    if (!assignment) throw new Error('Sınıf kaynak ataması bulunamadı.');
    if (!assignment.isActive) throw new Error('Sınıf kaynak ataması zaten pasif.');
    if (!organizationIdsMatch(assignment.organizationId, currentUser.organizationId)) {
      throw new Error('Başka kuruma ait sınıf kaynak ataması kaldırılamaz.');
    }
    await dataStore.classResourceAssignments.update(assignmentId, { isActive: false });
    classResourceMutationRevision.current++;
    markSupabaseSnapshotDirty();
    setClassResourceAssignments((previous) => previous.filter((item) => item.id !== assignmentId));
  };

  // Assign resource to student with independent scope (Requirement 3)
  const assignResourceToStudentInternal = async (
    resourceId: string,
    studentId: string,
    startPage?: number,
    endPage?: number,
    targetDate?: string,
    dailyQuestionTarget?: number,
    description?: string
  ): Promise<{ assignment: StudentResource; created: boolean }> => {
    assertResourceAssignmentAdmin(currentUser);
    const res = resources.find((r) => r.id === resourceId);
    const metadata = assignmentMetadata(currentUser, res);
    if (!res) throw new Error('Kaynak bulunamadı.');
    if (res.isArchived || res.status === 'ARCHIVED') {
      throw new Error('Arşivlenmiş bir kaynak öğrenciye atanamaz.');
    }


    assertAssignmentStudent(currentUser, studentProfiles.find((s) => s.id === studentId), users);
    const range = resolveResourcePageRange(res, resourceTopics.filter(topic => topic.resourceId === resourceId));
    const sStart = startPage ?? range?.startPage;
    const sEnd = endPage ?? range?.endPage;
    if ((sStart === undefined) !== (sEnd === undefined)
      || (sStart !== undefined && sEnd !== undefined
        && (!Number.isInteger(sStart) || !Number.isInteger(sEnd) || sStart < 1 || sEnd < sStart
          || (range && (sStart < range.startPage || sEnd > range.endPage))))) {
      throw new Error(range
        ? `Atama sayfa aralığı ${range.startPage}-${range.endPage} dışında olamaz.`
        : 'Başlangıç ve bitiş sayfalarını birlikte girin.');
    }

    const assignmentData = {
      ...metadata,
      assignedStartPage: sStart === undefined ? 0 : Math.min(sStart, sEnd!),
      assignedEndPage: sEnd === undefined ? 0 : Math.max(sStart!, sEnd),
      targetDate,
      dailyQuestionTarget,
      description,
      status: 'ACTIVE',
      assignedAt: new Date().toISOString(),
    } as Omit<StudentResource, 'id' | 'studentId' | 'resourceId'>;

    const result = await dataStore.studentResources.createBatch(
      resourceId,
      [studentId],
      assignmentData,
      currentUser.id,
    );
    const persistedStudentResource = result.createdAssignments[0];
    if (!persistedStudentResource) {
      const existing = result.skippedAssignments[0];
      if (!existing) throw new Error('Kaynak ataması zaten mevcut ancak okunamadı.');
      setStudentResources((previous) => [
        ...previous.filter((assignment) => assignment.id !== existing.id),
        existing,
      ]);
      return { assignment: existing, created: false };
    }
    markSupabaseSnapshotDirty();
    setStudentResources((prev) => {
      const filtered = prev.filter((item) => !(item.studentId === studentId && item.resourceId === resourceId));
      return [...filtered, persistedStudentResource];
    });

    return { assignment: persistedStudentResource, created: true };
  };

  const assignResourceToStudent = async (
    resourceId: string,
    studentId: string,
    startPage?: number,
    endPage?: number,
    targetDate?: string,
    dailyQuestionTarget?: number,
    description?: string
  ): Promise<StudentResource> => {
    const result = await assignResourceToStudentInternal(
      resourceId,
      studentId,
      startPage,
      endPage,
      targetDate,
      dailyQuestionTarget,
      description,
    );
    return result.assignment;
  };

  // Multi-student assignment (Requirement 3)
  const assignResourceToMultipleStudents = async (
    resourceId: string,
    studentIds: string[],
    options: {
      startPage?: number;
      endPage?: number;
      targetDate?: string;
      dailyQuestionTarget?: number;
      description?: string;
    }
  ): Promise<{ assigned: StudentResource[]; skipped: number }> => {
    assertResourceAssignmentAdmin(currentUser);
    const res = resources.find((r) => r.id === resourceId);
    const metadata = assignmentMetadata(currentUser, res);
    if (!res) throw new Error('Kaynak bulunamadı.');
    if (res.isArchived || res.status === 'ARCHIVED') {
      throw new Error('Arşivlenmiş bir kaynak öğrenciye atanamaz.');
    }


    const uniqueStudentIds = Array.from(new Set(studentIds));
    uniqueStudentIds.forEach((id) => assertAssignmentStudent(currentUser, studentProfiles.find((s) => s.id === id), users));
    const range = resolveResourcePageRange(res, resourceTopics.filter(topic => topic.resourceId === resourceId));
    const sStart = options.startPage ?? range?.startPage;
    const sEnd = options.endPage ?? range?.endPage;
    if ((sStart === undefined) !== (sEnd === undefined)
      || (sStart !== undefined && sEnd !== undefined
        && (!Number.isInteger(sStart) || !Number.isInteger(sEnd) || sStart < 1 || sEnd < sStart
          || (range && (sStart < range.startPage || sEnd > range.endPage))))) {
      throw new Error(range
        ? `Atama sayfa aralığı ${range.startPage}-${range.endPage} dışında olamaz.`
        : 'Başlangıç ve bitiş sayfalarını birlikte girin.');
    }
    const assignmentData = {
      ...metadata,
      assignedStartPage: sStart === undefined ? 0 : Math.min(sStart, sEnd!),
      assignedEndPage: sEnd === undefined ? 0 : Math.max(sStart!, sEnd),
      targetDate: options.targetDate,
      dailyQuestionTarget: options.dailyQuestionTarget,
      description: options.description,
      status: 'ACTIVE',
      assignedAt: new Date().toISOString(),
    } as Omit<StudentResource, 'id' | 'studentId' | 'resourceId'>;

    const result = await dataStore.studentResources.createBatch(
      resourceId,
      uniqueStudentIds,
      assignmentData,
      currentUser.id,
    );
    const assigned = result.createdAssignments;
    const returnedAssignments = [...result.skippedAssignments, ...assigned];
    if (returnedAssignments.length > 0) {
      if (assigned.length > 0) markSupabaseSnapshotDirty();
      setStudentResources((previous) => {
        const returnedKeys = new Set(
          returnedAssignments.map((assignment) => `${assignment.studentId}|${assignment.resourceId}`)
        );
        return [
          ...previous.filter((assignment) => !returnedKeys.has(`${assignment.studentId}|${assignment.resourceId}`)),
          ...returnedAssignments,
        ];
      });
      const returnedKeys = new Set(
        returnedAssignments.map((assignment) => `${assignment.studentId}|${assignment.resourceId}`)
      );
      const assignmentsForSync = [
        ...studentResources.filter((assignment) =>
          !returnedKeys.has(`${assignment.studentId}|${assignment.resourceId}`)),
        ...returnedAssignments,
      ];
      returnedAssignments.forEach((assignment) =>
        syncCompletedPagesForStudent(
          assignmentsForSync,
          studyRecords,
          assignment.studentId,
          assignment.resourceId,
        ));
    }
    return {
      assigned,
      skipped: result.skippedCount,
    };
  };

  const updateStudentResource = async (studentResourceId: string, updates: Partial<StudentResource>): Promise<void> => {
    assertResourceAssignmentAdmin(currentUser);
    const assignment = studentResources.find((item) => item.id === studentResourceId);
    if (!assignment) throw new Error('Kaynak ataması bulunamadı.');
    assertAssignmentStudent(currentUser, studentProfiles.find((s) => s.id === assignment.studentId), users);
    const allowed = ['assignedStartPage', 'assignedEndPage', 'targetDate', 'dailyQuestionTarget', 'description', 'status'];
    if (Object.keys(updates).some((key) => !allowed.includes(key))) throw new Error('Atama kimliği ve hedefi değiştirilemez.');
    const persistedStudentResource = await dataStore.studentResources.update(studentResourceId, updates);
    markSupabaseSnapshotDirty();
    const updatedResources = studentResources.map((sr) =>
      sr.id === studentResourceId ? persistedStudentResource : sr);
    setStudentResources(updatedResources);
    syncCompletedPagesForStudent(
      updatedResources,
      studyRecords,
      persistedStudentResource.studentId,
      persistedStudentResource.resourceId,
    );
  };

  const removeStudentResource = async (studentResourceId: string): Promise<void> => {
    assertResourceAssignmentAdmin(currentUser);
    const assignment = studentResources.find((item) => item.id === studentResourceId);
    if (!assignment) throw new Error('Kaynak ataması bulunamadı.');
    assertAssignmentStudent(currentUser, studentProfiles.find((s) => s.id === assignment.studentId), users);
    await dataStore.studentResources.delete(studentResourceId);
    markSupabaseSnapshotDirty();
    setStudentResources((prev) => prev.filter((sr) => sr.id !== studentResourceId));
    setStudentCompletedPages((prev) => prev.filter((p) => p.studentResourceId !== studentResourceId));
  };

  // Daily task creation, validation, copying & batch
  const getTeacherAllowedSubjects = (teacherUserId: string): Subject[] => {
    const user = users.find((u) => u.id === teacherUserId);
    if (!user) return [];
    if (user.role === 'INSTITUTE_ADMIN') {
      return subjects;
    }
    if (user.role !== 'TEACHER') {
      return [];
    }

    const tp = teacherProfiles.find((t) => t.userId === teacherUserId);
    if (!tp) return [];

    return subjects.filter((subject) => subject.id === tp.branchSubjectId);
  };

  const canTeacherAssignSubject = (teacherUserId: string, subjectId: string): boolean => {
    const user = users.find((u) => u.id === teacherUserId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    if (user.role !== 'TEACHER') return false;

    const allowed = getTeacherAllowedSubjects(teacherUserId);
    return allowed.some((s) => s.id === subjectId);
  };

  const canTeacherAssignPrivateStudentResource = (
    teacherUserId: string,
    studentId: string,
    subjectId: string,
    resourceId?: string,
  ): boolean => {
    if (!resourceId) return false;
    const teacher = users.find((user) => user.id === teacherUserId);
    const teacherProfile = teacherProfiles.find((profile) => profile.userId === teacherUserId);
    const student = studentProfiles.find((profile) => profile.id === studentId);
    const resource = resources.find((item) => item.id === resourceId);
    if (!teacher || teacher.role !== 'TEACHER' || !teacherProfile || !student || student.classId
      || !resource || resource.subjectId !== subjectId) return false;

    const access = createTeacherLibraryAccess({
      teacher,
      teacherProfile,
      resources,
      classes,
      teacherClassRelations,
      classResourceAssignments,
      studentProfiles,
      users,
      studentResources,
      teacherStudentRelations,
    });
    return canTeacherAssignResourceToStudent(access, resourceId, studentId);
  };

  const validateTaskCreation = (
    teacherUserId: string,
    taskData: {
      studentId: string;
      subjectId: string;
      resourceId?: string;
      startPage?: number;
      endPage?: number;
      targetQuestionCount?: number;
      targetDurationMinutes?: number;
      taskType?: DailyTask['taskType'];
      description?: string;
      taskDate?: string;
      autoExpandScope?: boolean;
      excludeTaskId?: string;
    }
  ): { isValid: boolean; error?: string } => {
    // 0. Rol Kontrolü: Öğrenciler kesinlikle görev oluşturamaz
    const actorUser = users.find((u) => u.id === teacherUserId);
    if (actorUser?.role === 'STUDENT') {
      return {
        isValid: false,
        error: 'Öğrenciler görev oluşturamaz. Görev oluşturma yetkisi yalnızca öğretmen ve kurum yöneticilerine aittir.',
      };
    }

    // 1. Öğrenci Yetkisi (RBAC)
    if (!canTeacherAccessStudent(teacherUserId, taskData.studentId)) {
      return {
        isValid: false,
        error: 'Bu öğrenciye görev atama yetkiniz bulunmamaktadır.',
      };
    }

    // 2. Branş / Ders Yetkisi (RBAC)
    if (!canTeacherAssignSubject(teacherUserId, taskData.subjectId)
      && !canTeacherAssignPrivateStudentResource(
        teacherUserId,
        taskData.studentId,
        taskData.subjectId,
        taskData.resourceId,
      )) {
      const subject = subjects.find((s) => s.id === taskData.subjectId);
      const tp = teacherProfiles.find((t) => t.userId === teacherUserId);
      return {
        isValid: false,
        error: `Yetkiniz olmayan bir derse (${subject?.name || 'Seçilen Ders'}) görev atayamazsınız. ${tp?.branch ? `${tp.branch} branşı öğretmeni olarak yalnızca ${tp.branch} dersine görev atayabilirsiniz.` : ''}`,
      };
    }

    // 3. Tarih Geçerliliği
    if (!taskData.taskDate || isNaN(Date.parse(taskData.taskDate))) {
      return {
        isValid: false,
        error: 'Lütfen geçerli bir görev tarihi seçin.',
      };
    }

    // 4. Negatif ve Mantık Kontrolleri
    if (taskData.targetQuestionCount !== undefined && taskData.targetQuestionCount < 0) {
      return {
        isValid: false,
        error: 'Soru hedefi negatif olamaz.',
      };
    }

    if (taskData.targetDurationMinutes !== undefined && taskData.targetDurationMinutes < 0) {
      return {
        isValid: false,
        error: 'Süre hedefi negatif olamaz.',
      };
    }

    if (
      (taskData.targetQuestionCount || 0) <= 0 &&
      (taskData.targetDurationMinutes || 0) <= 0
      && !(taskData.resourceId && Number(taskData.startPage) > 0 && Number(taskData.endPage) >= Number(taskData.startPage))
      && !(taskData.taskType === 'FREE_TASK' && taskData.description?.trim())
    ) {
      return {
        isValid: false,
        error: 'Lütfen bir konu seçin veya serbest görev için yönerge yazın.',
      };
    }

    // 5. Kaynak ve Sayfa Kapsamı Kontrolleri
    if (taskData.resourceId) {
      const res = resources.find((r) => r.id === taskData.resourceId);
      if (!res) {
        return {
          isValid: false,
          error: 'Belirtilen kaynak sistemde bulunamadı.',
        };
      }

      // Öğretmen kaynak yetkilendirme kontrolü (FAZ 4)
      const actorUser = users.find((u) => u.id === teacherUserId);
      const isTeacher = actorUser?.role === 'TEACHER';
      if (isTeacher && actorUser) {
        const teacherProfile = teacherProfiles.find((profile) => profile.userId === actorUser.id);
        const access = createTeacherLibraryAccess({
          teacher: actorUser,
          teacherProfile,
          resources,
          classes,
          teacherClassRelations,
          classResourceAssignments,
          studentProfiles,
          users,
          studentResources,
          teacherStudentRelations,
        });
        if (!canTeacherAssignResourceToStudent(access, taskData.resourceId, taskData.studentId)) {
          return {
            isValid: false,
            error: 'Bu kaynak, seçilen öğrenci için size atanmış erişim kapsamında değildir.',
          };
        }
      }

      // Arşivlenmiş kaynak kontrolü
      if (res.isArchived || res.status === 'ARCHIVED') {
        return {
          isValid: false,
          error: 'Arşivlenmiş bir kaynak ile yeni görev oluşturulamaz.',
        };
      }

      // Öğrenciye atanmış kaynak kontrolü
      const studentRes = studentResources.find((sr) =>
        sr.studentId === taskData.studentId
        && sr.resourceId === taskData.resourceId
        && (!isTeacher || (
          sr.status === 'ACTIVE'
          && sr.isActive !== false
          && (sr.organizationId === undefined || organizationIdsMatch(sr.organizationId, actorUser?.organizationId))
        ))
      );

      if (!studentRes && !isTeacher) {
        return {
          isValid: false,
          error: `"${res.title}" kaynağı bu öğrenciye henüz atanmamıştır. Görev vermeden önce kaynağı öğrencinin kaynaklarına ekleyiniz.`,
        };
      }

      if (taskData.startPage !== undefined && taskData.endPage !== undefined) {
        if (taskData.startPage > taskData.endPage) {
          return {
            isValid: false,
            error: 'Başlangıç sayfası bitiş sayfasından büyük olamaz.',
          };
        }

        const hasAssignedPageScope = Boolean(studentRes
          && studentRes.assignedStartPage >= 1
          && studentRes.assignedEndPage >= studentRes.assignedStartPage);
        const resourcePageRange = resolveResourcePageRange(res, resourceTopics.filter((topic) => topic.resourceId === res.id));
        const scopeStartPage = hasAssignedPageScope ? studentRes!.assignedStartPage : resourcePageRange?.startPage;
        const scopeEndPage = hasAssignedPageScope ? studentRes!.assignedEndPage : resourcePageRange?.endPage;
        if (!taskData.autoExpandScope && scopeStartPage !== undefined && scopeEndPage !== undefined && (
          taskData.startPage < scopeStartPage || taskData.endPage > scopeEndPage
        )) {
          return {
            isValid: false,
            error: studentRes
              ? `Seçtiğiniz sayfa aralığı (${taskData.startPage}-${taskData.endPage}), öğrencinin atanmış kaynak kapsamı (${scopeStartPage}-${scopeEndPage}) dışındadır!`
              : `Seçtiğiniz sayfa aralığı (${taskData.startPage}-${taskData.endPage}), kaynağın sayfa aralığı (${scopeStartPage}-${scopeEndPage}) dışındadır!`,
          };
        }

      }

      if (taskData.startPage !== undefined && taskData.endPage !== undefined) {
        const previousTask = findPreviousHomeworkAssignment(
          dailyTasks,
          taskData.studentId,
          taskData.resourceId,
          taskData.startPage,
          taskData.endPage,
          taskData.excludeTaskId,
        );
        if (previousTask) {
          const existingStart = Math.min(previousTask.startPage!, previousTask.endPage!);
          const existingEnd = Math.max(previousTask.startPage!, previousTask.endPage!);
          return {
            isValid: false,
            error: `Bu öğrenciye bu kaynaktan Sayfa ${existingStart}-${existingEnd} daha önce ödev olarak verilmiş.`,
          };
        }
      }
    }

    return { isValid: true };
  };

  const getTaskRealization = (taskId: string): TaskRealization => {
    const task = dailyTasks.find((t) => t.id === taskId);
    if (!task) {
      return {
        actualQuestions: 0,
        actualMinutes: 0,
        targetQuestions: 0,
        targetMinutes: 0,
        plannedPagesCount: 0,
        solvedPagesCount: 0,
        solvedPages: [],
        questionPercent: 0,
        displayQuestionPercent: 0,
        isQuestionOverTarget: false,
        extraQuestions: 0,
        questionDisplayText: '%0',
        timePercent: 0,
        displayTimePercent: 0,
        isTimeOverTarget: false,
        extraMinutes: 0,
        timeDisplayText: '%0',
        pagePercent: 0,
        status: 'PLANNED',
        verificationStatus: 'PENDING',
        statusLabel: 'Planlandı',
        statusColor: {
          badgeBg: 'bg-slate-100',
          badgeText: 'text-slate-700',
          badgeBorder: 'border-slate-200',
          dotColor: 'bg-slate-400',
        },
        matrixColor: 'WHITE',
        matrixText: 'Görev Yok',
        matrixBadgeClass: 'bg-white text-slate-400 border border-dashed border-slate-300',
        studentDeclarationText: 'Görev Yok',
        teacherVerificationText: 'Görev Yok',
      };
    }

    const records = studyRecords.filter((r) => r.dailyTaskId === task.id && !r.isDeleted);
    const actualQuestions = records.reduce((s, r) => s + (r.actualQuestionCount || 0), 0);
    const actualMinutes = records.reduce((s, r) => s + (r.actualDurationMinutes || 0), 0);

    const targetQuestions = task.targetQuestionCount || 0;
    const targetMinutes = task.targetDurationMinutes || 0;

    let plannedPagesCount = 0;
    const collectedPages: number[] = [];

    if (task.startPage && task.endPage && task.startPage <= task.endPage) {
      plannedPagesCount = task.endPage - task.startPage + 1;

      for (const rec of records) {
        if (rec.completedStartPage && rec.completedEndPage) {
          const rMin = Math.min(rec.completedStartPage, rec.completedEndPage);
          const rMax = Math.max(rec.completedStartPage, rec.completedEndPage);
          for (let p = rMin; p <= rMax; p++) {
            if (p >= task.startPage && p <= task.endPage) {
              collectedPages.push(p);
            }
          }
        }
      }
    }

    const solvedPages = Array.from(new Set(collectedPages)).sort((a, b) => a - b);
    const solvedPagesCount = solvedPages.length;

    const questionPercent =
      targetQuestions > 0
        ? Number(((actualQuestions / targetQuestions) * 100).toFixed(1))
        : (actualQuestions > 0 ? 100 : 0);

    const isQuestionOverTarget = targetQuestions > 0 && actualQuestions > targetQuestions;
    const extraQuestions = Math.max(0, actualQuestions - targetQuestions);
    const displayQuestionPercent = Math.min(100, questionPercent);

    let questionDisplayText = `%${displayQuestionPercent.toString().replace('.', ',')}`;
    let questionExtraBadgeText: string | undefined = undefined;

    if (isQuestionOverTarget) {
      questionDisplayText = '%100 Tamamlandı';
      questionExtraBadgeText = `+${extraQuestions} ekstra soru`;
    } else if (targetQuestions > 0 && actualQuestions === targetQuestions) {
      questionDisplayText = '%100';
    } else if (targetQuestions === 0 && actualQuestions === 0) {
      questionDisplayText = '%0';
    }

    const timePercent =
      targetMinutes > 0
        ? Number(((actualMinutes / targetMinutes) * 100).toFixed(1))
        : (actualMinutes > 0 ? 100 : 0);

    const isTimeOverTarget = targetMinutes > 0 && actualMinutes > targetMinutes;
    const extraMinutes = Math.max(0, actualMinutes - targetMinutes);
    const displayTimePercent = Math.min(100, timePercent);

    let timeDisplayText = `%${displayTimePercent.toString().replace('.', ',')}`;
    let timeExtraBadgeText: string | undefined = undefined;

    if (isTimeOverTarget) {
      timeDisplayText = '%100 Tamamlandı';
      timeExtraBadgeText = `+${extraMinutes} dk ekstra çalışma`;
    } else if (targetMinutes > 0 && actualMinutes === targetMinutes) {
      timeDisplayText = '%100';
    } else if (targetMinutes === 0 && actualMinutes === 0) {
      timeDisplayText = '%0';
    }

    const pagePercent =
      plannedPagesCount > 0
        ? Number(((solvedPagesCount / plannedPagesCount) * 100).toFixed(1))
        : 0;

    // Simulation current date: 2026-09-03
    const todayStr = getLocalToday();
    const dueDate = task.dueDate || task.taskDate;

    let status: TaskStatus = 'PLANNED';
    let statusLabel = 'Planlandı';
    let statusColor = {
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-700',
      badgeBorder: 'border-slate-200',
      dotColor: 'bg-slate-400',
    };

    const isFullyCompleted = task.isCompleted || task.verificationStatus === 'VERIFIED';
    const isOverdue = !isFullyCompleted && dueDate < todayStr;

    const isLateCompletion = task.taskType === 'TEST_TARGET' ? task.status === 'LATE_COMPLETED' :
      isFullyCompleted &&
      (task.taskDate < todayStr ||
        records.some((r) => r.recordDate > task.taskDate) ||
        Boolean(task.originalTaskDate && task.completionDate && task.completionDate > task.originalTaskDate));

    if (isFullyCompleted) {
      if (isLateCompletion) {
        status = 'LATE_COMPLETED';
        statusLabel = 'Geç Tamamlandı';
        statusColor = {
          badgeBg: 'bg-amber-50',
          badgeText: 'text-amber-800',
          badgeBorder: 'border-amber-300',
          dotColor: 'bg-amber-500',
        };
      } else {
        status = 'COMPLETED';
        statusLabel = 'Tamamlandı';
        statusColor = {
          badgeBg: 'bg-emerald-50',
          badgeText: 'text-emerald-700',
          badgeBorder: 'border-emerald-200',
          dotColor: 'bg-emerald-500',
        };
      }
    } else if (isOverdue) {
      status = 'OVERDUE';
      statusLabel = 'Yapılmadı';
      statusColor = {
        badgeBg: 'bg-rose-50',
        badgeText: 'text-rose-700',
        badgeBorder: 'border-rose-300',
        dotColor: 'bg-rose-500',
      };
    } else if ((task.taskType === 'TEST_TARGET' && task.status === 'IN_PROGRESS') || actualQuestions > 0 || actualMinutes > 0 || solvedPagesCount > 0) {
      if (task.taskType === 'TEST_TARGET' || task.taskDate >= todayStr) {
        status = 'IN_PROGRESS';
        statusLabel = 'Devam Ediyor';
        statusColor = {
          badgeBg: 'bg-blue-50',
          badgeText: 'text-blue-700',
          badgeBorder: 'border-blue-200',
          dotColor: 'bg-blue-500',
        };
      } else {
        status = 'INCOMPLETE';
        statusLabel = 'Eksik';
        statusColor = {
          badgeBg: 'bg-amber-50',
          badgeText: 'text-amber-700',
          badgeBorder: 'border-amber-200',
          dotColor: 'bg-amber-500',
        };
      }
    } else {
      if (dueDate < todayStr) {
        status = 'OVERDUE';
        statusLabel = 'Yapılmadı';
        statusColor = {
          badgeBg: 'bg-rose-50',
          badgeText: 'text-rose-700',
          badgeBorder: 'border-rose-300',
          dotColor: 'bg-rose-500',
        };
      } else {
        status = 'PLANNED';
        statusLabel = 'Planlandı';
        statusColor = {
          badgeBg: 'bg-slate-100',
          badgeText: 'text-slate-700',
          badgeBorder: 'border-slate-200',
          dotColor: 'bg-slate-400',
        };
      }
    }

    // Verification Status and Unified Matrix Logic (FAZ 4 Standard)
    const verificationStatus: VerificationStatus = task.verificationStatus || 'PENDING';

    let matrixColor: 'WHITE' | 'GREEN' | 'RED' | 'YELLOW' | 'BLUE' | 'ORANGE' | 'GRAY' = 'GRAY';
    let matrixText = 'Planlandı';
    let matrixBadgeClass = 'bg-slate-100 text-slate-700 border border-slate-300';

    if (verificationStatus === 'REJECTED' && !task.isCompleted) {
      matrixColor = 'RED';
      matrixText = 'Yapılmadı';
      matrixBadgeClass = 'bg-rose-100 text-rose-800 border border-rose-300';
      statusLabel = 'Öğretmen Kontrolü: Yapılmadı';
      statusColor = {
        badgeBg: 'bg-rose-50',
        badgeText: 'text-rose-700',
        badgeBorder: 'border-rose-300',
        dotColor: 'bg-rose-500',
      };
    } else if (status === 'COMPLETED' || status === 'LATE_COMPLETED') {
      if (verificationStatus === 'VERIFIED') {
        matrixColor = 'GREEN';
        matrixText = 'Onaylandı';
        matrixBadgeClass = 'bg-emerald-100 text-emerald-800 border border-emerald-300';
        statusLabel = 'Onaylandı';
        statusColor = {
          badgeBg: 'bg-emerald-50',
          badgeText: 'text-emerald-700',
          badgeBorder: 'border-emerald-300',
          dotColor: 'bg-emerald-500',
        };
      } else {
        // PENDING: Öğrenci tamamladı ama öğretmen henüz onaylamadı. Kesinlikle YEŞİL DEĞİL, SARI!
        matrixColor = 'YELLOW';
        matrixText = 'Kontrol Bekliyor';
        matrixBadgeClass = 'bg-amber-100 text-amber-800 border border-amber-300';
        statusLabel = 'Kontrol Bekliyor';
        statusColor = {
          badgeBg: 'bg-amber-50',
          badgeText: 'text-amber-800',
          badgeBorder: 'border-amber-300',
          dotColor: 'bg-amber-500',
        };
      }
    } else if (status === 'OVERDUE') {
      matrixColor = 'RED';
      matrixText = 'Yapılmadı';
      matrixBadgeClass = 'bg-rose-100 text-rose-800 border border-rose-300';
      statusLabel = 'Yapılmadı';
      statusColor = {
        badgeBg: 'bg-rose-50',
        badgeText: 'text-rose-700',
        badgeBorder: 'border-rose-300',
        dotColor: 'bg-rose-500',
      };
    } else if (status === 'IN_PROGRESS') {
      matrixColor = 'BLUE';
      matrixText = 'Devam Ediyor';
      matrixBadgeClass = 'bg-blue-100 text-blue-800 border border-blue-300';
      statusLabel = 'Devam Ediyor';
      statusColor = {
        badgeBg: 'bg-blue-50',
        badgeText: 'text-blue-700',
        badgeBorder: 'border-blue-200',
        dotColor: 'bg-blue-500',
      };
    } else {
      matrixColor = 'GRAY';
      matrixText = status === 'INCOMPLETE' ? 'Eksik' : 'Planlandı';
      matrixBadgeClass = 'bg-slate-100 text-slate-700 border border-slate-300';
      statusLabel = status === 'INCOMPLETE' ? 'Eksik' : 'Planlandı';
      statusColor = {
        badgeBg: 'bg-slate-100',
        badgeText: 'text-slate-700',
        badgeBorder: 'border-slate-200',
        dotColor: 'bg-slate-400',
      };
    }

    const studentDeclarationText =
      records.length > 0
        ? `${actualQuestions} / ${targetQuestions || 0} Soru • ${actualMinutes} dk`
        : 'Çalışma kaydı girilmedi';

    const teacherVerificationText =
      verificationStatus === 'VERIFIED'
        ? `Onaylandı${task.verifiedAt ? ' (' + new Date(task.verifiedAt).toLocaleDateString('tr-TR') + ')' : ''}`
        : verificationStatus === 'REJECTED' && !task.isCompleted
          ? `Öğretmen Kontrolü: Yapılmadı${task.verificationNote ? ' — ' + task.verificationNote : ''}`
          : isOverdue
            ? 'Yapılmadı'
            : records.length > 0 || task.isCompleted
            ? 'Kontrol Bekliyor'
            : 'Doğrulama Beklemede';

    return {
      actualQuestions,
      actualMinutes,
      targetQuestions,
      targetMinutes,
      plannedPagesCount,
      solvedPagesCount,
      solvedPages,
      questionPercent,
      timePercent,
      pagePercent,
      displayQuestionPercent,
      isQuestionOverTarget,
      extraQuestions,
      questionDisplayText,
      questionExtraBadgeText,
      displayTimePercent,
      isTimeOverTarget,
      extraMinutes,
      timeDisplayText,
      timeExtraBadgeText,
      status,
      verificationStatus,
      statusLabel,
      statusColor,
      matrixColor,
      matrixText,
      matrixBadgeClass,
      studentDeclarationText,
      teacherVerificationText,
    };
  };

  const notifyTaskAssigned = (persistedTask: DailyTask): void => {
    const studentProfile = studentProfiles.find((student) => student.id === persistedTask.studentId);
    const studentUser = users.find((user) => user.id === studentProfile?.userId);
    if (!studentUser) return;

    const subject = subjects.find((item) => item.id === persistedTask.subjectId);
    const title = `Yeni Görev: ${subject?.name || 'Ödev'}`;
    const message = persistedTask.resourceId && persistedTask.startPage && persistedTask.endPage
      ? `${formatDateInputTR(persistedTask.taskDate || '')}: ${resources.find((book) => book.id === persistedTask.resourceId)?.title || 'Kitap'} • Sayfa ${persistedTask.startPage}–${persistedTask.endPage}.`
      : `${formatDateInputTR(persistedTask.taskDate || '')}: ${persistedTask.description || 'Yeni ödeviniz var.'}`;
    const optimisticNotification: Notification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: studentUser.id,
      title,
      message,
      type: 'NEW_TASK',
      isRead: false,
      createdAt: new Date().toISOString(),
      relatedTaskId: persistedTask.id,
    };
    setNotifications((previous) => [optimisticNotification, ...previous]);
    void callSupabaseWrite('notification-create', {
      userId: studentUser.id,
      title,
      message,
      type: 'NEW_TASK',
    }).then((result) => {
      const savedNotification = result as unknown as Notification;
      setNotifications((previous) => previous.map((notification) =>
        notification.id === optimisticNotification.id ? savedNotification : notification
      ));
    }).catch((error) => {
      setNotifications((previous) => previous.filter((notification) =>
        notification.id !== optimisticNotification.id
      ));
      reportDataStoreFailure(error, 'Öğrenci bildirimi oluşturulamadı.');
    });
  };

  const addDailyTask = async (
    taskData: Omit<DailyTask, 'id' | 'createdAt' | 'isCompleted'> & { autoExpandScope?: boolean }
  ): Promise<DailyTask> => {
    // Öğrencilerin görev oluşturma yetkisi bulunmamaktadır
    if (currentUser.role === 'STUDENT') {
      throw new Error('Öğrencilerin görev oluşturma yetkisi bulunmamaktadır. Görev atamaları yalnızca öğretmen veya yöneticiler tarafından yapılabilir.');
    }

    const val = validateTaskCreation(currentUser.id, taskData);
    if (!val.isValid) {
      throw new Error(val.error || 'Görev oluşturma kurallara uygun değil.');
    }

    const { autoExpandScope: _, ...taskPayload } = taskData;
    const newTask: DailyTask = {
      ...taskPayload,
      id: `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    setDailyTasks((prev) => [...prev, newTask]);
    const persistedTask = await persistScopedCreateAndReturn('dailyTasks', newTask, () => {
      setDailyTasks((prev) => prev.filter((task) => task.id !== newTask.id));
    });
    setDailyTasks((prev) => prev.map((task) => task.id === newTask.id ? persistedTask : task));

    notifyTaskAssigned(persistedTask);

    return persistedTask;
  };

  const createClassDailyTasks = async (
    input: ClassDailyTaskAssignmentInput,
  ): Promise<ClassDailyTaskAssignmentResult> => {
    if (currentUser.role === 'STUDENT') {
      throw new Error('Öğrencilerin görev oluşturma yetkisi bulunmamaktadır.');
    }
    if (!input.classId.trim() || !input.idempotencyKey.trim() || input.assignments.length < 1) {
      throw new Error('Sınıf ve geçerli ödev bilgileri gereklidir.');
    }

    if (IS_SUPABASE_PROVIDER) {
      if (!canWriteScopedCollections) {
        throw new Error('Supabase kapsamı henüz hazır değil; sınıf ödevleri kaydedilmedi.');
      }
      if (!dataStore.dailyTasks.createForClass) {
        throw new Error('Veri sağlayıcısı atomik sınıf ödev atamasını desteklemiyor.');
      }
      const result = await dataStore.dailyTasks.createForClass(input);
      const tasks = result.tasks.map((task) => ({
        ...task,
        classAssignmentId: input.idempotencyKey,
        classAssignmentClassId: input.classId,
      }));
      setDailyTasks((previous) => {
        const byId = new Map(previous.map((task) => [task.id, task]));
        tasks.forEach((task) => byId.set(task.id, task));
        return Array.from(byId.values());
      });
      markSupabaseSnapshotDirty();
      if (!result.replayed) tasks.forEach(notifyTaskAssigned);
      return {...result, tasks};
    }

    const activeClassStudents = studentProfiles.filter((student) => {
      if (student.classId !== input.classId) return false;
      const user = users.find((candidate) => candidate.id === student.userId);
      return user?.role === 'STUDENT' && user.isActive;
    });
    if (activeClassStudents.length === 0) {
      throw new Error('Seçilen sınıfta aktif öğrenci bulunamadı.');
    }
    if (currentUser.role === 'TEACHER'
      && activeClassStudents.some((student) => !canTeacherAccessStudent(currentUser.id, student.id))) {
      throw new Error('Sınıfın tüm öğrencilerine ödev atama yetkiniz bulunmuyor.');
    }

    const recipientStudentIds = new Set(selectActiveClassTaskRecipientIds(
      activeClassStudents.map((student) => student.id),
      input.studentIds,
    ));
    const recipientStudents = activeClassStudents.filter((student) => recipientStudentIds.has(student.id));

    const cached = localClassAssignmentCacheRef.current.get(input.idempotencyKey);
    if (cached) return {...cached, replayed: true};

    const createdAt = new Date().toISOString();
    const taskDrafts = input.assignments.flatMap((assignment) => recipientStudents.map((student) => ({
      ...assignment,
      studentId: student.id,
      id: `task-${crypto.randomUUID()}`,
      classAssignmentId: input.idempotencyKey,
      classAssignmentClassId: input.classId,
      isCompleted: false,
      createdAt,
    })));
    for (const task of taskDrafts) {
      const validation = validateTaskCreation(currentUser.id, task);
      if (!validation.isValid) throw new Error(validation.error || 'Sınıf ödevi doğrulanamadı.');
    }
    if (!dataStore.dailyTasks.batchCreate) {
      throw new Error('Yerel veri sağlayıcısı toplu ödev kaydını desteklemiyor.');
    }
    const tasks = await dataStore.dailyTasks.batchCreate(taskDrafts);
    const result: ClassDailyTaskAssignmentResult = {
      tasks,
      studentCount: recipientStudents.length,
      createdCount: tasks.length,
      replayed: false,
    };
    localClassAssignmentCacheRef.current.set(input.idempotencyKey, result);
    setDailyTasks((previous) => [...previous, ...tasks]);
    tasks.forEach(notifyTaskAssigned);
    return result;
  };

  const listClassTaskAssignments = async (): Promise<ClassTaskAssignment[]> => {
    if (IS_SUPABASE_PROVIDER) {
      if (!dataStore.dailyTasks.listClassAssignments) {
        throw new Error('Veri sağlayıcısı sınıf ödev atama geçmişini desteklemiyor.');
      }
      return dataStore.dailyTasks.listClassAssignments();
    }

    const groups = new Map<string, DailyTask[]>();
    for (const task of dailyTasks) {
      if (task.isDeleted || !task.classAssignmentId || !task.classAssignmentClassId) continue;
      const group = groups.get(task.classAssignmentId) ?? [];
      group.push(task);
      groups.set(task.classAssignmentId, group);
    }
    return Array.from(groups, ([assignmentId, tasks]) => {
      const parts = new Map<string, DailyTask[]>();
      for (const task of tasks) {
        const key = JSON.stringify([
          task.subjectId,
          task.resourceId,
          task.resourceTopicId,
          task.taskDate,
          task.dueDate,
          task.taskType,
          task.targetQuestionCount,
          task.targetDurationMinutes,
          task.startPage,
          task.endPage,
          task.description,
        ]);
        const part = parts.get(key) ?? [];
        part.push(task);
        parts.set(key, part);
      }
      return {
        assignmentId,
        classId: tasks[0].classAssignmentClassId!,
        taskIds: tasks.map((task) => task.id),
        studentCount: new Set(tasks.map((task) => task.studentId)).size,
        parts: Array.from(parts.values(), (partTasks) => ({
          taskIds: partTasks.map((task) => task.id),
          task: partTasks[0],
        })),
        createdAt: tasks.reduce((earliest, task) => task.createdAt < earliest ? task.createdAt : earliest, tasks[0].createdAt),
      };
    });
  };

  const updateClassDailyTasks = async (
    assignmentId: string,
    patches: ClassTaskAssignmentPatch[],
  ): Promise<DailyTask[]> => {
    const assignments = await listClassTaskAssignments();
    const assignment = assignments.find((item) => item.assignmentId === assignmentId);
    if (!assignment || patches.length === 0) throw new Error('Sınıf ödev ataması bulunamadı.');

    const allPatchIds = patches.flatMap((patch) => patch.taskIds);
    if (new Set(allPatchIds).size !== allPatchIds.length
      || allPatchIds.length !== assignment.taskIds.length
      || assignment.taskIds.some((id) => !allPatchIds.includes(id))) {
      throw new Error('Düzenleme, atamadaki tüm ödev kayıtlarını tam olarak kapsamalıdır.');
    }

    const assignmentTasks = assignment.taskIds.map((id) => dailyTasks.find((task) => task.id === id));
    if (assignmentTasks.some((task) => !task || task.isDeleted)) {
      throw new Error('Sınıf ödev ataması güncel değil; listeyi yenileyip tekrar deneyin.');
    }
    const currentTasks = assignmentTasks as DailyTask[];
    if (currentUser.role === 'STUDENT'
      || currentTasks.some((task) => !canModifyTask(currentUser.id, task))) {
      throw new Error('Bu sınıf ödev atamasını düzenleme yetkiniz bulunmamaktadır.');
    }
    if (currentUser.role === 'TEACHER') {
      const teacher = teacherProfiles.find((profile) => profile.userId === currentUser.id);
      if (!teacher || currentTasks.some((task) => task.teacherId !== teacher.id)) {
        throw new Error('Yalnızca kendi sınıf ödev atamalarınızı düzenleyebilirsiniz.');
      }
      const editLockReason = getClassTaskAssignmentEditLockReason(currentTasks);
      if (editLockReason) throw new Error(editLockReason);
    }

    if (IS_SUPABASE_PROVIDER) {
      if (!canWriteScopedCollections || !dataStore.dailyTasks.updateClassAssignment) {
        throw new Error('Supabase sınıf ödev düzenleme işlemini desteklemiyor veya kapsam henüz hazır değil.');
      }
      const updatedTasks = await dataStore.dailyTasks.updateClassAssignment(assignmentId, patches);
      if (updatedTasks.length !== assignment.taskIds.length) {
        throw new Error('Toplu ödev düzenleme sonucu kayıt sayısıyla eşleşmiyor.');
      }
      const updatedById = new Map(updatedTasks.map((task) => [task.id, task]));
      setDailyTasks((previous) => previous.map((task) => updatedById.get(task.id) ?? task));
      markSupabaseSnapshotDirty();
      return updatedTasks;
    }

    const patchById = new Map(patches.flatMap((patch) =>
      patch.taskIds.map((id) => [id, patch.updates] as const)
    ));
    const now = new Date().toISOString();
    const updatedTasks = currentTasks.map((task) => {
      const updates = patchById.get(task.id);
      if (!updates) throw new Error('Sınıf ödev atamasında eksik kayıt var.');
      const revisionCount = (task.revisionCount || 0) + 1;
      const revision: TaskRevision = {
        revisionNumber: revisionCount,
        editedBy: currentUser.id,
        editedByName: currentUser.fullName,
        editedAt: now,
        previousValue: {
          taskDate: task.taskDate,
          dueDate: task.dueDate,
          subjectId: task.subjectId,
          resourceId: task.resourceId,
          resourceTopicId: task.resourceTopicId,
          startPage: task.startPage,
          endPage: task.endPage,
          description: task.description,
        },
        newValue: updates,
        note: `Toplu sınıf ödevi revizyonu ${revisionCount}`,
      };
      return {
        ...task,
        ...updates,
        revisionCount,
        revisionHistory: [...(task.revisionHistory || []), revision],
      };
    });
    if (!dataStore.dailyTasks.batchUpdate) {
      throw new Error('Yerel veri sağlayıcısı atomik ödev güncellemesini desteklemiyor.');
    }
    await dataStore.dailyTasks.batchUpdate(updatedTasks.map((task) => ({
      id: task.id,
      updates: task,
    })));
    const updatedById = new Map(updatedTasks.map((task) => [task.id, task]));
    setDailyTasks((previous) => previous.map((task) => updatedById.get(task.id) ?? task));
    return updatedTasks;
  };

  const deleteClassDailyTasks = async (assignmentId: string): Promise<void> => {
    const assignment = (await listClassTaskAssignments())
      .find((item) => item.assignmentId === assignmentId);
    if (!assignment) throw new Error('Sınıf ödev ataması bulunamadı.');
    const assignmentTasks = assignment.taskIds.map((id) => dailyTasks.find((task) => task.id === id));
    if (assignmentTasks.some((task) => !task || task.isDeleted)) {
      throw new Error('Sınıf ödev ataması güncel değil; listeyi yenileyip tekrar deneyin.');
    }
    const currentTasks = assignmentTasks as DailyTask[];
    if (currentUser.role === 'STUDENT'
      || currentTasks.some((task) => !canModifyTask(currentUser.id, task))) {
      throw new Error('Bu sınıf ödev atamasını silme yetkiniz bulunmamaktadır.');
    }
    if (currentUser.role === 'TEACHER') {
      const teacher = teacherProfiles.find((profile) => profile.userId === currentUser.id);
      if (!teacher || currentTasks.some((task) => task.teacherId !== teacher.id)) {
        throw new Error('Yalnızca kendi sınıf ödev atamalarınızı silebilirsiniz.');
      }
    }
    if (currentTasks.some((task) => task.isCompleted
      || task.verificationStatus === 'VERIFIED'
      || (task.status && task.status !== 'PLANNED')
      || studyRecords.some((record) => record.dailyTaskId === task.id && record.isDeleted !== true))) {
      throw new Error('Tamamlanan, ilerleme kaydı bulunan veya planlanmamış ödev içeren atama silinemez.');
    }

    if (IS_SUPABASE_PROVIDER) {
      if (!canWriteScopedCollections || !dataStore.dailyTasks.deleteClassAssignment) {
        throw new Error('Supabase sınıf ödev silme işlemini desteklemiyor veya kapsam henüz hazır değil.');
      }
      const deletedIds = await dataStore.dailyTasks.deleteClassAssignment(assignmentId);
      if (deletedIds.length !== assignment.taskIds.length
        || assignment.taskIds.some((id) => !deletedIds.includes(id))) {
        throw new Error('Toplu ödev silme sonucu atama kayıtlarıyla eşleşmiyor.');
      }
      const deleted = new Set(deletedIds);
      setDailyTasks((previous) => previous.filter((task) => !deleted.has(task.id)));
      markSupabaseSnapshotDirty();
      return;
    }

    if (!dataStore.dailyTasks.batchUpdate) {
      throw new Error('Yerel veri sağlayıcısı atomik ödev silmeyi desteklemiyor.');
    }
    const deletedAt = new Date().toISOString();
    await dataStore.dailyTasks.batchUpdate(assignment.taskIds.map((id) => ({
      id,
      updates: {isDeleted: true, deletedAt},
    })));
    const deleted = new Set(assignment.taskIds);
    setDailyTasks((previous) => previous.filter((task) => !deleted.has(task.id)));
  };

  const getTaskPageLocks = async (
    studentIds: string[],
    resourceId: string,
    classId?: string,
  ): Promise<TaskPageAssignmentLock[]> => {
    if (!resourceId || (studentIds.length === 0 && !classId)) return [];
    if (IS_SUPABASE_PROVIDER) {
      if (!dataStore.dailyTasks.getAssignedPageLocks) {
        throw new Error('Veri sağlayıcısı atanmış sayfa geçmişini desteklemiyor.');
      }
      return dataStore.dailyTasks.getAssignedPageLocks(studentIds, resourceId, classId);
    }

    const targetStudentIds = classId
      ? studentProfiles.filter((student) => {
        const user = users.find((candidate) => candidate.id === student.userId);
        return student.classId === classId && user?.role === 'STUDENT' && user.isActive;
      }).map((student) => student.id)
      : studentIds;
    if (targetStudentIds.length === 0) return [];
    const studentIdSet = new Set(targetStudentIds);
    return dailyTasks.flatMap((task): TaskPageAssignmentLock[] => {
      if (task.isDeleted === true
        || !studentIdSet.has(task.studentId)
        || task.resourceId !== resourceId
        || typeof task.startPage !== 'number'
        || typeof task.endPage !== 'number') {
        return [];
      }
      return [{
        taskId: task.id,
        studentId: task.studentId,
        resourceId,
        startPage: task.startPage,
        endPage: task.endPage,
        taskDate: task.taskDate,
        isCompleted: task.isCompleted,
      }];
    });
  };

  const updateDailyTask = (
    taskId: string,
    updates: Partial<DailyTask> & { autoExpandScope?: boolean; revisionNote?: string }
  ) => {
    const task = dailyTasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Görev bulunamadı.');

    if (currentUser.role === 'STUDENT') {
      throw new Error('Öğrencilerin görev düzenleme yetkisi bulunmamaktadır.');
    }

    if (!canModifyTask(currentUser.id, task)) {
      throw new Error('Bu görevi düzenleme yetkiniz bulunmamaktadır.');
    }

    // Teacher cannot modify another teacher's task or unassigned resources/students
    if (currentUser.role === 'TEACHER') {
      const tp = teacherProfiles.find((t) => t.userId === currentUser.id);
      if (!tp || task.teacherId !== tp.id) {
        throw new Error('Yalnızca kendi sorumluluğunuzdaki görevleri revize edebilirsiniz.');
      }
      if (updates.studentId && !canTeacherAccessStudent(currentUser.id, updates.studentId)) {
        throw new Error('Sorumluluğunuzda olmayan bir öğrenciye görev revize edemezsiniz.');
      }
      const editLockReason = getTaskEditLockReason(task);
      if (editLockReason) throw new Error(editLockReason);
    }

    const merged = { ...task, ...updates };

    const val = validateTaskCreation(currentUser.id, { ...merged, excludeTaskId: taskId });
    if (!val.isValid) {
      throw new Error(val.error || 'Görev güncelleme kurallara uygun değil.');
    }

    const { autoExpandScope: _, revisionNote, ...cleanUpdates } = updates;

    // Track Task Revision & Versioning (Requirement 11 & 12)
    const revisionCount = (task.revisionCount || 0) + 1;
    const nowStr = new Date().toISOString();

    const previousSnapshot: Partial<DailyTask> = {
      targetQuestionCount: task.targetQuestionCount,
      targetDurationMinutes: task.targetDurationMinutes,
      startPage: task.startPage,
      endPage: task.endPage,
      taskDate: task.taskDate,
      dayOfWeek: task.dayOfWeek,
      subjectId: task.subjectId,
      resourceId: task.resourceId,
      description: task.description,
    };

    const newSnapshot: Partial<DailyTask> = {
      ...cleanUpdates,
    };

    const newRevision: TaskRevision = {
      revisionNumber: revisionCount,
      editedBy: currentUser.id,
      editedByName: currentUser.fullName,
      editedAt: nowStr,
      previousValue: previousSnapshot,
      newValue: newSnapshot,
      note: revisionNote || (cleanUpdates.description ? `Revizyon ${revisionCount}: ${cleanUpdates.description}` : `Revizyon ${revisionCount}: Görev hedefleri güncellendi`),
    };

    const updatedRevisionHistory = [...(task.revisionHistory || []), newRevision];

    const revisionPatch = {
      ...cleanUpdates,
      revisionCount,
      revisionHistory: updatedRevisionHistory,
    };

    // NOTE: StudyRecords are explicitly PRESERVED and untouched to protect student's past effort!
    setDailyTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, ...revisionPatch } : t))
    );

    // Bootstrap V3: revizyon Gorevler sekmesine yazılır (çalışma kayıtları korunur).
    persistScopedUpdate('dailyTasks', taskId, revisionPatch, () => {
      setDailyTasks((prev) => prev.map((t) => (t.id === taskId ? task : t)));
    });

    addAuditLog({
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: 'TASK_REVISED',
      targetType: 'DAILY_TASK',
      targetId: taskId,
      previousValue: previousSnapshot,
      newValue: newSnapshot,
      note: `Görev revize edildi (Revizyon ${revisionCount}). Öğrencinin geçmiş çalışma kayıtları korundu.${task.isCompleted || task.verificationStatus === 'VERIFIED'
        ? ' [DİKKAT: Daha önce tamamlanmış/doğrulanmış görev revize edildi]'
        : ''
        }`,
    });

    MigrationService.broadcastEvent('TASK_UPDATED', { taskId, action: 'REVISED', revisionCount });
  };

  const deleteDailyTask = (taskId: string): Promise<void> => {
    const task = dailyTasks.find((t) => t.id === taskId);
    if (!task) return Promise.resolve();

    if (!canModifyTask(currentUser.id, task)) {
      throw new Error('Bu görevi silme yetkiniz bulunmamaktadır.');
    }
    if (task.isCompleted || task.verificationStatus === 'VERIFIED' || (task.status && task.status !== 'PLANNED')) {
      throw new Error('Yalnızca yapılmamış ve planlanmış görevler silinebilir.');
    }
    if (studyRecords.some((record) => record.dailyTaskId === taskId && record.isDeleted !== true)) {
      throw new Error('Çalışma kaydı bulunan görev silinemez.');
    }

    setDailyTasks((prev) => prev.filter((t) => t.id !== taskId));

    // Bootstrap V3: Gorevler soft-delete destekler (isDeleted + deletedAt).
    // The returned promise resolves/rejects with the real backend outcome so
    // callers (e.g. TeacherTasksView) can await it and show accurate
    // success/failure feedback instead of relying on fire-and-forget writes.
    return persistScopedDelete('dailyTasks', taskId, () => {
      setDailyTasks((prev) => (prev.some((t) => t.id === taskId) ? prev : [...prev, task]));
    });
  };

  const copyDailyTask = (
    taskId: string,
    targetDate: string,
    targetDayOfWeek: 'Pazartesi' | 'Salı' | 'Çarşamba' | 'Perşembe' | 'Cuma' | 'Cumartesi' | 'Pazar',
    targetStudentId?: string
  ): DailyTask => {
    const original = dailyTasks.find((t) => t.id === taskId);
    if (!original) throw new Error('Kopyalanacak görev bulunamadı.');

    const finalStudentId = targetStudentId || original.studentId;

    const val = validateTaskCreation(currentUser.id, {
      studentId: finalStudentId,
      subjectId: original.subjectId,
      resourceId: original.resourceId,
      startPage: original.startPage,
      endPage: original.endPage,
      targetQuestionCount: original.targetQuestionCount,
      targetDurationMinutes: original.targetDurationMinutes,
      taskType: original.taskType,
      description: original.description,
      taskDate: targetDate,
    });

    if (!val.isValid) {
      throw new Error(val.error || 'Görev kopyalama doğrulanamadı.');
    }

    const newTask: DailyTask = {
      id: `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      weeklyPlanId: original.weeklyPlanId,
      studentId: finalStudentId,
      teacherId:
        currentUser.role === 'TEACHER'
          ? (teacherProfiles.find((t) => t.userId === currentUser.id)?.id || original.teacherId)
          : original.teacherId,
      subjectId: original.subjectId,
      resourceId: original.resourceId,
      resourceTopicId: original.resourceTopicId,
      taskDate: targetDate,
      dayOfWeek: targetDayOfWeek,
      taskType: original.taskType,
      targetQuestionCount: original.targetQuestionCount,
      targetDurationMinutes: original.targetDurationMinutes,
      startPage: original.startPage,
      endPage: original.endPage,
      description: original.description ? `${original.description} (Kopya)` : undefined,
      copiedFromTaskId: taskId,
      status: 'PLANNED',
      verificationStatus: 'PENDING',
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    setDailyTasks((prev) => [...prev, newTask]);

    // Bootstrap V3: kopyalanan görev Gorevler sekmesine yazılır.
    persistScopedCreate('dailyTasks', newTask, () => {
      setDailyTasks((prev) => prev.filter((task) => task.id !== newTask.id));
    });

    // Audit log
    const user = users.find((u) => u.id === currentUser.id);
    addAuditLog({
      actorId: currentUser.id,
      actorName: user?.fullName || 'Kullanıcı',
      actorRole: user?.role || 'TEACHER',
      action: 'TASK_COPIED',
      targetType: 'DAILY_TASK',
      targetId: newTask.id,
      previousValue: { originalTaskId: taskId },
      newValue: { newTaskId: newTask.id, targetDate, targetStudentId: finalStudentId },
      note: `Görev ${targetDate} tarihine kopyalandı.`,
    });

    return newTask;
  };

  const addBatchDailyTasks = (
    studentIds: string[],
    taskData: Omit<DailyTask, 'id' | 'createdAt' | 'isCompleted' | 'studentId'>
  ): { createdTasks: DailyTask[]; errors: string[] } => {
    const createdTasks: DailyTask[] = [];
    const errors: string[] = [];

    studentIds.forEach((studentId) => {
      const studentProfile = studentProfiles.find((s) => s.id === studentId);
      const studentUser = users.find((u) => u.id === studentProfile?.userId);
      const studentName = studentUser?.fullName || studentId;

      const val = validateTaskCreation(currentUser.id, {
        studentId,
        subjectId: taskData.subjectId,
        resourceId: taskData.resourceId,
        startPage: taskData.startPage,
        endPage: taskData.endPage,
        targetQuestionCount: taskData.targetQuestionCount,
        targetDurationMinutes: taskData.targetDurationMinutes,
        taskDate: taskData.taskDate,
      });

      if (!val.isValid) {
        errors.push(`${studentName}: ${val.error}`);
        return;
      }

      const newTask: DailyTask = {
        ...taskData,
        id: `task-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        studentId,
        isCompleted: false,
        createdAt: new Date().toISOString(),
      };

      createdTasks.push(newTask);
    });

    if (createdTasks.length > 0) {
      setDailyTasks((prev) => [...prev, ...createdTasks]);
      // Bootstrap V3: toplu görevler Gorevler sekmesine yazılır.
      createdTasks.forEach((createdTask) => {
        persistScopedCreate('dailyTasks', createdTask, () => {
          setDailyTasks((prev) => prev.filter((task) => task.id !== createdTask.id));
        });
      });
    }

    return { createdTasks, errors };
  };

  // Student Study Log saving with EXACT unique page progress calculation & range validation
  const saveStudyRecord = async (recordData: {
    dailyTaskId: string;
    actualQuestionCount: number;
    actualDurationMinutes: number;
    completedStartPage?: number;
    completedEndPage?: number;
    studentNotes?: string;
    completeTask?: boolean;
  }): Promise<StudyRecord> => {
    const task = dailyTasks.find((t) => t.id === recordData.dailyTaskId);
    if (!task) throw new Error('Görev bulunamadı');

    const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
    if (currentUser.role !== 'STUDENT' || currentStudent?.id !== task.studentId) {
      throw new Error('Yalnızca öğrenci kendi görevi için çalışma kaydı girebilir.');
    }
    if (task.verificationStatus === 'VERIFIED') {
      throw new Error('Bu görev öğretmen tarafından doğrulandı ve öğrenci kaydı kilitlendi.');
    }

    // ARALIK KONTROLÜ (Requirement 5):
    if (task.resourceId && recordData.completedStartPage !== undefined && recordData.completedEndPage !== undefined) {
      const pStart = Math.min(recordData.completedStartPage, recordData.completedEndPage);
      const pEnd = Math.max(recordData.completedStartPage, recordData.completedEndPage);

      if (pStart < 1) {
        throw new Error('Sayfa numarası 1 veya daha büyük olmalıdır.');
      }

      const studentResource = studentResources.find(
        (sr) => sr.studentId === task.studentId && sr.resourceId === task.resourceId
      );

      if (studentResource) {
        if (studentResource.assignedStartPage >= 1 && studentResource.assignedEndPage >= studentResource.assignedStartPage
          && (pStart < studentResource.assignedStartPage || pEnd > studentResource.assignedEndPage)) {
          throw new Error(
            `Girdiğiniz sayfa aralığı (${pStart}-${pEnd}), size atanan kaynak kapsamının (${studentResource.assignedStartPage}-${studentResource.assignedEndPage}) dışındadır!`
          );
        }
      }
    }

    // Duplicate realization prevention (Requirement 7)
    const isDuplicate = studyRecords.some(
      (r) =>
        r.dailyTaskId === recordData.dailyTaskId &&
        r.actualQuestionCount === recordData.actualQuestionCount &&
        r.actualDurationMinutes === recordData.actualDurationMinutes &&
        r.completedStartPage === recordData.completedStartPage &&
        r.completedEndPage === recordData.completedEndPage &&
        Math.abs(new Date(r.createdAt).getTime() - Date.now()) < 3000
    );
    if (isDuplicate) {
      throw new Error('Bu çalışma kaydı zaten kaydedildi (mükerrer kayıt engellendi).');
    }

    const newRecordId = createSupabaseStudyRecordId();
    const newRecord: StudyRecord = {
      id: newRecordId,
      dailyTaskId: recordData.dailyTaskId,
      studentId: task.studentId,
      subjectId: task.subjectId,
      resourceId: task.resourceId,
      recordDate: getLocalToday(),
      actualQuestionCount: recordData.actualQuestionCount,
      actualDurationMinutes: recordData.actualDurationMinutes,
      completedStartPage: recordData.completedStartPage,
      completedEndPage: recordData.completedEndPage,
      studentNotes: recordData.studentNotes,
      createdAt: new Date().toISOString(),
    };

    // Completed student work moves to the teacher's verification queue.
    let isTargetMet = isHomeworkCompleted(task, [...studyRecords, newRecord], recordData.completeTask === true);
    const completionDate = getLocalToday();
    const isLateCompletion = (task.dueDate || task.taskDate) < completionDate;
    const nextStatus: TaskStatus = isTargetMet
      ? isLateCompletion ? 'LATE_COMPLETED' : 'COMPLETED'
      : task.status === 'PLANNED'
        ? 'IN_PROGRESS'
        : task.status || 'IN_PROGRESS';

    const taskProgressPatch: Partial<DailyTask> = {
      isCompleted: isTargetMet,
      status: nextStatus,
      verificationStatus: isTargetMet ? 'PENDING' : undefined,
      completionDate: isTargetMet ? completionDate : task.completionDate,
    };

    const applyRecord = (record: StudyRecord) => {
      const updatedRecords = [...studyRecords.filter((item) => item.id !== record.id), record];
      setStudyRecords(updatedRecords);
      if (task.resourceId) syncCompletedPagesForStudent(studentResources, updatedRecords, task.studentId, task.resourceId);
    };
    const persistRecord = () => persistBeforeCompletedPagesSync(() => persistStudyRecordCreateAndReturn(newRecord), applyRecord);
    let persistedRecord: StudyRecord;
    if (useServerLegacySubmit) {
      const scopeAtStart = scopedBootstrapScopeRef.current;
      const body = JSON.stringify(recordData);
      if (legacyHomeworkRequest.current?.body !== body) legacyHomeworkRequest.current = {body, key: crypto.randomUUID()};
      scopedWritesInFlight.current++;
      try {
        const result = await testHomeworkRequest<{record: StudyRecord; task: DailyTask; newlyCompleted: boolean}>('legacy-submit', {
          ...recordData, requestKey: legacyHomeworkRequest.current.key,
        });
        if (scopedBootstrapScopeRef.current !== scopeAtStart) throw new Error('Oturum kapsamı değişti.');
        legacyHomeworkRequest.current = null;
        persistedRecord = result.record;
        isTargetMet = result.newlyCompleted;
        setDailyTasks((previous) => previous.map((item) => item.id === task.id ? result.task : item));
        applyRecord(persistedRecord);
        markSupabaseSnapshotDirty();
      } finally {
        scopedWritesInFlight.current--;
      }
    } else if (isTargetMet) {
      // Persist review state first so a record-write failure cannot hide a submitted task.
      persistedRecord = await persistCompletedTaskBeforeStudyRecord(
        () => persistDailyTaskUpdateAndReturn(recordData.dailyTaskId, taskProgressPatch),
        (persistedTask) => setDailyTasks((prev) => prev.map((t) => (t.id === task.id ? persistedTask : t))),
        persistRecord,
      );
    } else {
      persistedRecord = await persistRecord();
      const persistedTask = await persistDailyTaskUpdateAndReturn(recordData.dailyTaskId, taskProgressPatch);
      setDailyTasks((prev) => prev.map((t) => (t.id === task.id ? persistedTask : t)));
    }

    // Broadcast reactive event to all views and tabs (Requirement 8 - TEST 13)
    MigrationService.broadcastEvent('TASK_REALIZATION_CREATED', {
      record: persistedRecord,
      taskId: task.id,
      studentId: task.studentId,
    });

    // The saved record is ready; notifications must not keep the form waiting.
    void (async () => {
    const teacherProfile = teacherProfiles.find((tp) => tp.id === task.teacherId);
    if (teacherProfile) {
      const studentUser = users.find((u) => {
        const sp = studentProfiles.find((s) => s.id === task.studentId);
        return sp && sp.userId === u.id;
      });

      const title = isTargetMet ? 'Ödev Onayınızı Bekliyor' : 'Günlük Çalışma Kaydedildi';
      const message = recordData.completedStartPage && recordData.completedEndPage
        ? `${studentUser?.fullName || 'Öğrenci'}, Sayfa ${recordData.completedStartPage}–${recordData.completedEndPage} çalışmasını tamamladı.`
        : `${studentUser?.fullName || 'Öğrenci'}, çalışmasını tamamladı.`;
      const optimisticNotif: Notification = {
        id: `notif-${Date.now()}`,
        userId: teacherProfile.userId,
        title,
        message,
        type: 'STUDY_RECORD_ENTERED',
        isRead: false,
        createdAt: new Date().toISOString(),
        relatedTaskId: task.id,
        relatedStudentId: task.studentId,
      };
      setNotifications((prev) => [optimisticNotif, ...prev]);
      try {
        const result = await callSupabaseWrite('notification-create', {
          userId: teacherProfile.userId,
          title,
          message,
          type: 'STUDY_RECORD_ENTERED',
        });
        const persistedNotif = result as unknown as Notification;
        setNotifications((prev) => prev.map((n) => n.id === optimisticNotif.id ? persistedNotif : n));
      } catch (error) {
        setNotifications((prev) => prev.filter((n) => n.id !== optimisticNotif.id));
        reportDataStoreFailure(error, 'Öğretmen bildirimi oluşturulamadı.');
      }
    }

    })();

    return persistedRecord;
  };

  // Study record update (Requirement 11)
  const updateStudyRecord = async (recordId: string, updates: Partial<StudyRecord>): Promise<StudyRecord> => {
    const existing = studyRecords.find((r) => r.id === recordId);
    if (!existing) throw new Error('Çalışma kaydı bulunamadı');

    const lockedTask = dailyTasks.find((t) => t.id === existing.dailyTaskId);
    if (lockedTask?.verificationStatus === 'VERIFIED' && currentUser.role === 'STUDENT') {
      throw new Error('Öğretmen tarafından doğrulanan bir görevin öğrenci kaydı değiştirilemez.');
    }

    const updatedRecord: StudyRecord = { ...existing, ...updates };

    // Range validation
    if (
      updatedRecord.resourceId &&
      updatedRecord.completedStartPage !== undefined &&
      updatedRecord.completedEndPage !== undefined
    ) {
      const pStart = Math.min(updatedRecord.completedStartPage, updatedRecord.completedEndPage);
      const pEnd = Math.max(updatedRecord.completedStartPage, updatedRecord.completedEndPage);

      const studentResource = studentResources.find(
        (sr) => sr.studentId === updatedRecord.studentId && sr.resourceId === updatedRecord.resourceId
      );

      if (studentResource) {
        if (studentResource.assignedStartPage >= 1 && studentResource.assignedEndPage >= studentResource.assignedStartPage
          && (pStart < studentResource.assignedStartPage || pEnd > studentResource.assignedEndPage)) {
          throw new Error(
            `Girdiğiniz sayfa aralığı (${pStart}-${pEnd}), size atanan kaynak kapsamının (${studentResource.assignedStartPage}-${studentResource.assignedEndPage}) dışındadır!`
          );
        }
      }
    }

    const persistedRecord = await persistScopedUpdateAndReturn(
      'studyRecords',
      recordId,
      updates,
      updatedRecord,
      () => undefined,
    );
    const updatedRecords = studyRecords.map((r) => (r.id === recordId ? persistedRecord : r));
    setStudyRecords(updatedRecords);

    if (persistedRecord.resourceId) {
      syncCompletedPagesForStudent(
        studentResources,
        updatedRecords,
        persistedRecord.studentId,
        persistedRecord.resourceId
      );
    }

    const task = persistedRecord.dailyTaskId
      ? dailyTasks.find((t) => t.id === persistedRecord.dailyTaskId)
      : undefined;
    if (task) {
      const recordsForTask = updatedRecords.filter((r) => r.dailyTaskId === task.id);
      const totalQ = recordsForTask.reduce((s, r) => s + (r.actualQuestionCount || 0), 0);
      const targetQ = task.targetQuestionCount || 0;
      const isTargetMet = targetQ > 0 ? totalQ >= targetQ : true;
      if (currentUser.role === 'STUDENT') {
        const persistedTask = await persistDailyTaskUpdateAndReturn(task.id, {isCompleted: isTargetMet});
        setDailyTasks((prev) => prev.map((t) => (t.id === task.id ? persistedTask : t)));
      }
    }

    return persistedRecord;
  };

  // Study record deletion with auto-recalculation (Requirement 11)
  const deleteStudyRecord = async (recordId: string): Promise<void> => {
    const recordToDelete = studyRecords.find((r) => r.id === recordId);
    if (!recordToDelete) return;

    const lockedTask = dailyTasks.find((t) => t.id === recordToDelete.dailyTaskId);
    if (lockedTask?.verificationStatus === 'VERIFIED' && currentUser.role === 'STUDENT') {
      throw new Error('Öğretmen tarafından doğrulanan bir görevin öğrenci kaydı silinemez.');
    }

    const taskId = recordToDelete.dailyTaskId;
    const studentId = recordToDelete.studentId;
    const resourceId = recordToDelete.resourceId;

    const remainingRecords = studyRecords.filter((r) => r.id !== recordId);
    await persistScopedDelete('studyRecords', recordId, () => undefined, taskId);
    setStudyRecords(remainingRecords);

    // If task has no other study records, mark incomplete
    const otherRecords = taskId ? remainingRecords.filter((r) => r.dailyTaskId === taskId) : [];
    if (taskId && otherRecords.length === 0 && currentUser.role === 'STUDENT') {
      const persistedTask = await persistDailyTaskUpdateAndReturn(taskId, {isCompleted: false});
      setDailyTasks((prev) => prev.map((t) => (t.id === taskId ? persistedTask : t)));
    }

    if (resourceId) {
      syncCompletedPagesForStudent(studentResources, remainingRecords, studentId, resourceId);
    }
  };

  const login = async (email: string, password?: string, userId?: string, rememberMe = false) => {
    setLoginNotice(null);
    if (!password) {
      return { success: false, message: 'Parola zorunludur.' };
    }

    await logoutPending.current;
    resetSessionView();
    const generation = sessionGeneration.current.next();
    let authResponse: Response;
    try {
      authResponse = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, id: userId, rememberMe }),
      });
    } catch {
      return { success: false, message: 'Kimlik doğrulama servisine ulaşılamadı.' };
    }

    let authPayload: ApiPayload;
    try {
      authPayload = await readApiPayload(authResponse);
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'Kimlik doğrulama servisi geçerli yanıt vermedi.' };
    }
    if (!authResponse.ok || authPayload.success !== true) {
      return { success: false, message: authPayload.error || 'Geçersiz e-posta adresi veya parola.' };
    }

    if (!sessionGeneration.current.current(generation)) { publishSessionChange(); return {success: false, message: 'Oturum de\u011fi\u015fti. Tekrar giri\u015f yap\u0131n.'}; }
    const authenticatedUser = authPayload.user;
    if (!authenticatedUser) {
      return { success: false, message: 'Bu e-posta adresine kayıtlı kullanıcı bulunamadı.' };
    }
    if (!authenticatedUser.isActive) {
      return { success: false, message: 'Bu kullanıcı hesabı aktif değil.' };
    }
    acceptSession(authenticatedUser, authPayload.examResultsEnabled);
    publishSessionChange();
    return { success: true, mustChangePassword: authenticatedUser.mustChangePassword };
  };

  const changePassword = async (newPassword: string, currentPassword?: string): Promise<{ success: boolean; message?: string }> => {
    if (!currentUser) {
      return { success: false, message: 'Aktif kullanıcı oturumu bulunamadı.' };
    }
    if (!newPassword || newPassword.length < 5) {
      return { success: false, message: 'Yeni şifre en az 5 karakter olmalıdır.' };
    }

    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change-password',
          id: currentUser.id,
          email: currentUser.email,
          newPassword,
          currentPassword,
        }),
      });

      const payload = await readApiPayload(response);
      if (!response.ok || payload.success !== true || !payload.user) {
        return { success: false, message: payload.error || 'Şifre güncellenemedi.' };
      }

      const updatedUser = payload.user;
      setUsers((prev) => {
        return upsertAuthenticatedUser(prev, updatedUser);
      });
      setCurrentUserId(updatedUser.id);
      if (educationLevelPortalEnabled) setVerifiedUser(updatedUser);
      storeSessionUser(updatedUser);

      return { success: true, message: 'Şifreniz başarıyla güncellendi.' };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Şifre değiştirme servisine ulaşılamadı.',
      };
    }
  };

  const logout = async () => {
    if (logoutPending.current) {
      await logoutPending.current;
      return;
    }
    setLoginNotice(null);
    setDataStoreError(undefined);
    setIsLoggingOut(true);
    logoutPending.current = (async () => {
      try {
        const response = await fetch('/api/auth', {method: 'POST', credentials: 'same-origin',
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'logout'})});
        if (!response.ok) throw new Error('Logout failed');
        clearStoredSession();
        await preventSilentCredentialReuse();
        try {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${window.location.hash}`);
        } catch {
          // History replacement is a defense-in-depth cleanup only.
        }
        resetSessionView();
        publishSessionChange();
      } catch {
        setDataStoreError('Sunucu oturumu kapat\u0131lamad\u0131. L\u00fctfen \u00e7\u0131k\u0131\u015f\u0131 tekrar deneyin.');
      } finally {
        setIsLoggingOut(false);
        logoutPending.current = undefined;
      }
    })();
    await logoutPending.current;
  };

  const updateStudentProfile = async (studentId: string, updates: {
    classId?: string | null;
    studentNumber?: string;
    phone?: string | null;
    parentPhone?: string | null;
    notes?: string | null;
  }): Promise<void> => {
    const unsupportedFields = Object.keys(updates).filter((key) =>
      key !== 'classId'
      && key !== 'studentNumber'
      && key !== 'phone'
      && key !== 'parentPhone'
      && key !== 'notes');
    if (unsupportedFields.length > 0) {
      const error = new Error(`Desteklenmeyen öğrenci profil alanları: ${unsupportedFields.join(', ')}.`);
      setDataStoreError(error.message);
      throw error;
    }
    try {
      const result = await callSupabaseWrite('supabase-student-profile-update', {
        studentId,
        classId: updates.classId === undefined ? undefined : (updates.classId ?? null),
        studentNumber: updates.studentNumber,
        phone: updates.phone,
        parentPhone: updates.parentPhone,
        notes: updates.notes,
      });
      const persistedProfile = result.studentProfile as StudentProfile;
      setStudentProfiles((prev) => prev.map((student) => student.id === studentId
        ? {...student, ...persistedProfile}
        : student));
      if (Object.prototype.hasOwnProperty.call(result, 'phone')) {
        setUsers((prev) => prev.map((user) => user.id === persistedProfile.userId
          ? {...user, phone: typeof result.phone === 'string' ? result.phone : undefined}
          : user));
      }
    } catch (error: unknown) {
      setDataStoreError(error instanceof Error ? error.message : 'Öğrenci kaydı güncellenemedi.');
      throw error;
    }
  };

  const addClass = async (classData: {
    name: string;
    gradeLevel: number;
    academicYear: string;
    organizationId?: string;
  }): Promise<Class> => {
    try {
      const result = await callSupabaseWrite('supabase-class-create', {
        name: classData.name,
        gradeLevel: classData.gradeLevel,
        academicYear: classData.academicYear,
      });
      const persistedClass = result.class as Class;
      setClasses((prev) => [...prev, persistedClass]);
      markSupabaseSnapshotDirty();
      return persistedClass;
    } catch (error) {
      reportDataStoreFailure(error, 'Sınıf kaydı oluşturulamadı.');
      throw error;
    }
  };

  const addSubject = (subjectData: { name: string; code: string; colorHex: string }): Subject => {
    const newSubject: Subject = {
      id: `sub-${Date.now()}`,
      name: subjectData.name,
      code: subjectData.code.toUpperCase(),
      colorHex: subjectData.colorHex,
      isCustom: true,
    };
    setSubjects((prev) => [...prev, newSubject]);
    return newSubject;
  };

  const assignTeacherToClass = async (teacherId: string, classId: string, subjectId: string): Promise<TeacherClassRelation> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN' || currentUser.isActive === false) {
      throw new Error('Öğretmen-sınıf ilişkisini yalnızca kurum yöneticisi değiştirebilir.');
    }
    const organizationId = resolveWriteOrganizationId(currentUser.organizationId);
    const teacherProfile = teacherProfiles.find((profile) => profile.id === teacherId);
    if (!teacherProfile?.branchSubjectId) {
      throw new Error('Öğretmenin geçerli bir branş profili bulunamadı.');
    }
    if (teacherProfile.branchSubjectId !== subjectId) {
      throw new Error('Öğretmen yalnızca kendi profilindeki branşa atanabilir.');
    }
    const duplicate = teacherClassRelations.find((relation) =>
      relation.isActive !== false
      && relation.teacherId === teacherId
      && relation.classId === classId
      && relation.subjectId === subjectId
      && (resolveWriteOrganizationId(relation.organizationId) === organizationId)
    );
    if (duplicate) throw new Error('Bu öğretmen bu şubeye zaten atanmış.');
    const newRel: TeacherClassRelation = {
      id: `tcr-${Date.now()}`,
      teacherId,
      classId,
      subjectId,
      organizationId,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const persistedRelation = await supabaseDataStore.teacherClassRelations.create(newRel);
    teacherClassRelationsMutationRevision.current++;
    sharedCollectionsRef.current.teacherClassRelations = [
      ...sharedCollectionsRef.current.teacherClassRelations.filter((relation) => relation.id !== persistedRelation.id),
      persistedRelation,
    ];
    if (IS_SUPABASE_PROVIDER) markSupabaseSnapshotDirty();
    setTeacherClassRelations((prev) => [...prev.filter((relation) => relation.id !== persistedRelation.id), persistedRelation]);
    return persistedRelation;
  };

  const assignTeacherToStudent = async (teacherId: string, studentId: string): Promise<TeacherStudentRelation> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi bireysel öğrenci atayabilir.');
    }
    const organizationId = resolveWriteOrganizationId(currentUser.organizationId);
    const teacher = teacherProfiles.find((profile) => profile.id === teacherId);
    const teacherUser = teacher ? users.find((user) => user.id === teacher.userId) : undefined;
    const student = studentProfiles.find((profile) => profile.id === studentId);
    if (!teacher || !teacherUser || teacherUser.isActive === false) {
      throw new Error('Aktif öğretmen bulunamadı.');
    }
    if (!student || student.classId) {
      throw new Error('Yalnızca bireysel öğrenciler atanabilir.');
    }
    if (!organizationIdsMatch(teacher.organizationId ?? teacherUser.organizationId, organizationId)
      || !organizationIdsMatch(student.organizationId, organizationId)) {
      throw new Error('Öğretmen ve öğrenci aynı kurumda olmalıdır.');
    }
    const duplicate = teacherStudentRelations.find((relation) =>
      relation.teacherId === teacherId
      && relation.studentId === studentId
      && relation.relationType === 'PRIVATE_TUTOR'
      && relation.isActive !== false
      && organizationIdsMatch(relation.organizationId, organizationId)
    );
    if (duplicate) throw new Error('Bu bireysel öğrenci öğretmene zaten atanmış.');
    const relation: TeacherStudentRelation = {
      id: `tsr-${Date.now()}`,
      teacherId,
      studentId,
      organizationId,
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    };
    const persisted = IS_SUPABASE_PROVIDER
      ? await dataStore.teacherStudentRelations.create(relation)
      : relation;
    setTeacherStudentRelations((previous) => [
      ...previous.filter((item) => item.id !== persisted.id),
      persisted,
    ]);
    if (IS_SUPABASE_PROVIDER) markSupabaseSnapshotDirty();
    return persisted;
  };

  const unassignTeacherFromStudent = async (relationId: string): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') {
      throw new Error('Yalnızca kurum yöneticisi bireysel öğrenci atamasını kaldırabilir.');
    }
    const relation = teacherStudentRelations.find((item) => item.id === relationId);
    if (!relation || relation.relationType !== 'PRIVATE_TUTOR') {
      throw new Error('Bireysel öğrenci ataması bulunamadı.');
    }
    if (!organizationIdsMatch(relation.organizationId, resolveWriteOrganizationId(currentUser.organizationId))) {
      throw new Error('Atama farklı kuruma ait.');
    }
    const updated = {...relation, isActive: false};
    if (IS_SUPABASE_PROVIDER) {
      await dataStore.teacherStudentRelations.update(relationId, {isActive: false});
      markSupabaseSnapshotDirty();
    }
    setTeacherStudentRelations((previous) => previous.map((item) => item.id === relationId ? updated : item));
  };

  const removeTeacherFromClass = async (relationId: string): Promise<void> => {
    if (currentUser.role !== 'INSTITUTE_ADMIN' || currentUser.isActive === false) {
      throw new Error('Öğretmen-sınıf ilişkisini yalnızca kurum yöneticisi değiştirebilir.');
    }
    const relation = teacherClassRelations.find((item) => item.id === relationId);
    if (!relation) throw new Error('Öğretmen sınıf ataması bulunamadı.');

    await supabaseDataStore.teacherClassRelations.delete(relationId);
    teacherClassRelationsMutationRevision.current++;
    sharedCollectionsRef.current.teacherClassRelations =
      sharedCollectionsRef.current.teacherClassRelations.filter((item) => item.id !== relationId);
    if (IS_SUPABASE_PROVIDER) markSupabaseSnapshotDirty();

    setTeacherClassRelations((prev) => prev.filter((item) => item.id !== relationId));
  };

  // RBAC and Teacher Scope
  const getTeacherStudents = (teacherUserId: string): StudentProfile[] => {
    const user = users.find((u) => u.id === teacherUserId);
    if (!user) return [];
    if (user.role === 'INSTITUTE_ADMIN') {
      return studentProfiles;
    }

    const tp = teacherProfiles.find((t) => t.userId === teacherUserId);
    if (!tp) return [];

    // Classes this teacher teaches
    const organizationId = resolveWriteOrganizationId(user.organizationId ?? tp.organizationId);
    const taughtClassIds = teacherClassRelations
      .filter((tcr) =>
        tcr.teacherId === tp.id
        && tcr.isActive !== false
        && tcr.subjectId === tp.branchSubjectId
        && organizationIdsMatch(tcr.organizationId, organizationId)
        && classes.some((classItem) =>
          classItem.id === tcr.classId
          && classItem.isActive !== false
          && organizationIdsMatch(classItem.organizationId, organizationId)
        )
      )
      .map((tcr) => tcr.classId);

    // Students in those classes
    const classStudents = studentProfiles.filter(
      (sp) =>
        Boolean(sp.classId)
        && taughtClassIds.includes(sp.classId)
        && organizationIdsMatch(sp.organizationId, organizationId)
    );

    // Direct students (e.g. private tutor relations)
    const directStudentIds = teacherStudentRelations
      .filter((tsr) =>
        tsr.teacherId === tp.id
        && tsr.isActive !== false
        && organizationIdsMatch(tsr.organizationId, organizationId)
      )
      .map((tsr) => tsr.studentId);

    const directStudents = studentProfiles.filter((sp) =>
      directStudentIds.includes(sp.id)
      && organizationIdsMatch(sp.organizationId, organizationId)
    );

    // Combine distinct
    const seen = new Set<string>();
    const result: StudentProfile[] = [];
    for (const item of [...classStudents, ...directStudents]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        result.push(item);
      }
    }
    return result;
  };

  const getTeacherClasses = (teacherUserId: string): Class[] => {
    const user = users.find((u) => u.id === teacherUserId);
    if (!user) return [];
    if (user.role === 'INSTITUTE_ADMIN') {
      return classes;
    }

    const tp = teacherProfiles.find((t) => t.userId === teacherUserId);
    if (!tp) return [];

    const organizationId = resolveWriteOrganizationId(user.organizationId ?? tp.organizationId);
    const taughtClassIds = teacherClassRelations
      .filter((tcr) =>
        tcr.teacherId === tp.id
        && tcr.isActive !== false
        && tcr.subjectId === tp.branchSubjectId
        && organizationIdsMatch(tcr.organizationId, organizationId)
      )
      .map((tcr) => tcr.classId);

    return classes.filter((classItem) =>
      taughtClassIds.includes(classItem.id)
      && classItem.isActive !== false
      && organizationIdsMatch(classItem.organizationId, organizationId)
    );
  };

  const canTeacherAccessStudent = (teacherUserId: string, studentId: string): boolean => {
    const user = users.find((u) => u.id === teacherUserId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    if (user.role !== 'TEACHER') return false;

    const allowed = getTeacherStudents(teacherUserId);
    return allowed.some((s) => s.id === studentId);
  };

  const canTeacherModifyStudent = (teacherUserId: string, studentId: string): boolean => {
    return canTeacherAccessStudent(teacherUserId, studentId);
  };

  const canModifyTask = (userId: string, task: DailyTask): boolean => {
    const user = users.find((u) => u.id === userId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    if (user.role !== 'TEACHER') return false;

    const tp = teacherProfiles.find((t) => t.userId === userId);
    if (!tp) return false;

    return task.teacherId === tp.id;
  };

  const canModifyStudyRecord = (userId: string, record: StudyRecord): boolean => {
    const user = users.find((u) => u.id === userId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    if (user.role === 'STUDENT') {
      const sp = studentProfiles.find((s) => s.userId === userId);
      return sp?.id === record.studentId;
    }
    return false;
  };

  const canManageClass = (userId: string, classId: string): boolean => {
    const user = users.find((u) => u.id === userId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    return false;
  };

  const canManageOrganization = (userId: string, orgId?: string): boolean => {
    const user = users.find((u) => u.id === userId);
    if (!user) return false;
    if (user.role === 'INSTITUTE_ADMIN') return true;
    return false;
  };

  const addAuditLog = (log: Omit<AuditLog, 'id' | 'timestamp'>) => {
    const newLog: AuditLog = {
      ...log,
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    setAuditLogs((prev) => [newLog, ...prev]);
    persistScopedCreate('auditLogs', newLog, () => {
      setAuditLogs((prev) => prev.filter((existingLog) => existingLog.id !== newLog.id));
    }, (persisted) => {
      setAuditLogs((prev) => prev.map((existingLog) =>
        existingLog.id === newLog.id ? persisted as AuditLog : existingLog));
    });
  };

  const addTaskApprovalAuditLog = async (log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> => {
    const newLog: AuditLog = {
      ...log,
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    try {
      const persisted = await dataStore.auditLogs.create(newLog);
      setAuditLogs((previous) => [persisted, ...previous.filter((item) => item.id !== persisted.id)]);
      markSupabaseSnapshotDirty();
    } catch (error) {
      reportDataStoreFailure(error, 'Ödev onay işlemi kaydedildi ancak denetim kaydı oluşturulamadı.');
    }
  };

  const markNotificationAsRead = async (notificationId: string): Promise<void> => {
    const wasRead = notifications.find((notification) => notification.id === notificationId)?.isRead ?? false;
    setNotifications((prev) => prev.map((n) => n.id === notificationId ? {...n, isRead: true} : n));
    try {
      await callSupabaseWrite('notification-mark-read', {notificationId});
    } catch (error) {
      setNotifications((prev) => prev.map((notification) =>
        notification.id === notificationId ? {...notification, isRead: wasRead} : notification));
      reportDataStoreFailure(error, 'Bildirim okundu olarak işaretlenemedi.');
    }
  };

  const markNotificationsAsRead = async (notificationIds: string[]): Promise<void> => {
    for (const notificationId of new Set(notificationIds)) {
      await markNotificationAsRead(notificationId);
    }
  };

  const markAllNotificationsAsRead = async (): Promise<void> => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => n.userId === currentUser.id ? {...n, isRead: true} : n));
    try {
      await callSupabaseWrite('notification-mark-all-read', {});
    } catch (error) {
      setNotifications(previous);
      reportDataStoreFailure(error, 'Bildirimler okundu olarak işaretlenemedi.');
    }
  };

  const setDailyTaskApproval = async (
    taskId: string,
    teacherId: string,
    approved: boolean,
  ): Promise<{success: boolean; error?: string}> => {
    if (teacherId !== currentUser.id) {
      return {success: false, error: 'Yetkisiz işlem: Oturum açmış kullanıcı dışında işlem yapılamaz.'};
    }
    if (taskApprovalWritesInFlight.current.has(taskId)) {
      return {success: false, error: 'Bu ödev için bir işlem zaten devam ediyor.'};
    }
    taskApprovalWritesInFlight.current.add(taskId);
    try {
      const task = dailyTasks.find((item) => item.id === taskId);
      if (!task) return {success: false, error: 'Görev bulunamadı.'};
      const teacher = users.find((user) => user.id === teacherId);
      if (!teacher || (teacher.role !== 'TEACHER' && teacher.role !== 'INSTITUTE_ADMIN')) {
        return {success: false, error: 'Yetkisiz işlem: Bu işlem yalnızca öğretmenler veya yöneticiler tarafından yapılabilir.'};
      }
      if (!task.isCompleted) {
        return {success: false, error: 'Öğrenci tamamlamadan ödev onaylanamaz.'};
      }
      if (teacher.role === 'TEACHER'
        && (!canTeacherAccessStudent(teacherId, task.studentId) || !canTeacherAccessTask(teacherId, taskId))) {
        return {success: false, error: 'Yetkisiz işlem: Bu öğrencinin ödevini inceleme yetkiniz bulunmamaktadır.'};
      }

      const previousStatus = task.verificationStatus || 'PENDING';
      const nextStatus: VerificationStatus = approved ? 'VERIFIED' : 'PENDING';
      if (previousStatus === nextStatus) return {success: true};

      const timestamp = new Date().toISOString();
      let persistedTask: DailyTask;
      try {
        persistedTask = await persistDailyTaskUpdateAndReturn(
          taskId,
          {
            verificationStatus: nextStatus,
            verifiedBy: approved ? teacherId : undefined,
            verifiedAt: approved ? timestamp : undefined,
            verificationNote: undefined,
          },
        );
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Onay durumu kaydedilemedi.',
        };
      }
      setDailyTasks((previous) => previous.map((item) => item.id === taskId ? persistedTask : item));

      await addTaskApprovalAuditLog({
        actorId: teacherId,
        actorName: teacher.fullName,
        actorRole: teacher.role,
        action: approved ? 'TASK_VERIFIED' : 'TASK_APPROVAL_REVOKED',
        targetType: 'DAILY_TASK',
        targetId: taskId,
        previousValue: {verificationStatus: previousStatus},
        newValue: {verificationStatus: nextStatus},
        note: approved ? 'Öğretmen ödevi onayladı.' : 'Öğretmen ödev onayını geri aldı.',
      });

      MigrationService.broadcastEvent('TASK_UPDATED', {
        taskId,
        action: approved ? 'VERIFIED' : 'APPROVAL_REVOKED',
      });

      const studentUserId = studentProfiles.find((student) => student.id === task.studentId)?.userId;
      if (approved && studentUserId) {
        void callSupabaseWrite('notification-create', {
          userId: studentUserId,
          title: 'Ödevin Onaylandı',
          message: `${teacher.fullName}, ${resources.find((book) => book.id === task.resourceId)?.title || 'ödevini'} onayladı.${task.startPage && task.endPage ? ` Sayfa ${task.startPage}–${task.endPage}.` : ''}`,
          type: 'TASK_COMPLETED',
        }).then((result) => {
          setNotifications((previous) => [result as unknown as Notification, ...previous]);
        }).catch((error) => reportDataStoreFailure(error, 'Ödev onaylandı; öğrenci bildirimi gönderilemedi.'));
      }
      return {success: true};
    } finally {
      taskApprovalWritesInFlight.current.delete(taskId);
    }
  };

  const verifyDailyTask = (taskId: string, teacherId: string) =>
    setDailyTaskApproval(taskId, teacherId, true);

  const rejectDailyTask = (taskId: string, teacherId: string, _note?: string) =>
    setDailyTaskApproval(taskId, teacherId, false);

  const completeLateDailyTask = async (
    taskId: string,
    studentId: string,
    actualQuestions: number,
    actualMinutes: number,
    completedStartPage?: number,
    completedEndPage?: number,
    studentNotes?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const task = dailyTasks.find((t) => t.id === taskId);
    if (!task) return { success: false, error: 'Görev bulunamadı.' };

    const currentStudent = studentProfiles.find((sp) => sp.userId === currentUser.id);
    if (currentUser.role !== 'STUDENT' || currentStudent?.id !== studentId || task.studentId !== studentId) {
      return { success: false, error: 'Yetkisiz işlem: Başka bir öğrencinin görevini tamamlayamazsınız.' };
    }
    if (task.verificationStatus === 'VERIFIED') {
      return { success: false, error: 'Öğretmen tarafından doğrulanan görev öğrenci tarafında kilitlidir.' };
    }

    try {
      await saveStudyRecord({
        dailyTaskId: taskId,
        actualQuestionCount: actualQuestions,
        actualDurationMinutes: actualMinutes,
        completedStartPage,
        completedEndPage,
        studentNotes,
        completeTask: true,
      });
      return {success: true};
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Gecikmiş görev tamamlanamadı.',
      };
    }
  };

  // Progress calculator for a student on a specific resource (Requirement 4, 7, 8)
  const getResourceProgress = (studentId: string, resourceId: string) => {
    const sr = studentResources.find((item) => item.studentId === studentId && item.resourceId === resourceId);
    if (!sr) {
      return {
        completedCount: 0,
        totalCount: 0,
        remainingCount: 0,
        percentage: 0,
        completedPages: [],
        assignedStartPage: 1,
        assignedEndPage: 1,
        targetDate: undefined,
        dailyQuestionTarget: undefined,
        description: undefined,
      };
    }

    const hasPageScope = sr.assignedStartPage >= 1 && sr.assignedEndPage >= sr.assignedStartPage;
    const totalPagesAssigned = hasPageScope ? sr.assignedEndPage - sr.assignedStartPage + 1 : 0;

    // Filter completed pages for this student resource within the assigned range
    const pagesForResource = studentCompletedPages.filter(
      (p) =>
        p.studentResourceId === sr.id &&
        hasPageScope && p.pageNumber >= sr.assignedStartPage &&
        p.pageNumber <= sr.assignedEndPage
    );

    // Unique sorted list of completed page numbers
    const uniquePages = Array.from(new Set(pagesForResource.map((p) => p.pageNumber))).sort((a: number, b: number) => a - b);
    const completedCount = uniquePages.length;
    const remainingCount = Math.max(0, totalPagesAssigned - completedCount);
    // Exact 1 decimal place percentage e.g. 13 / 32 * 100 = 40.625 -> 40.6
    const percentage = Number(((completedCount / totalPagesAssigned) * 100).toFixed(1));

    return {
      completedCount,
      totalCount: totalPagesAssigned,
      remainingCount,
      percentage,
      completedPages: uniquePages,
      assignedStartPage: sr.assignedStartPage,
      assignedEndPage: sr.assignedEndPage,
      targetDate: sr.targetDate,
      dailyQuestionTarget: sr.dailyQuestionTarget,
      description: sr.description,
    };
  };

  const resetToInitialData = () => {
    dataStore.resetToInitial?.().catch(console.error);
    setUsers(initialUsers);
    setClasses(initialClasses);
    setStudentProfiles(initialStudentProfiles);
    setTeacherProfiles(initialTeacherProfiles);
    setTeacherClassRelations(initialTeacherClassRelations);
    setTeacherStudentRelations(initialTeacherStudentRelations);
    setResources(initialResources);
    setTeacherResources(initialTeacherResources);
    setResourceTopics(initialResourceTopics);
    setStudentResources(initialStudentResources);
    setStudentCompletedPages(initialStudentCompletedPages);
    setWeeklyPlans(initialWeeklyPlans);
    setDailyTasks(initialDailyTasks);
    setStudyRecords(initialStudyRecords);
    setNotifications(initialNotifications);
    setAuditLogs(initialAuditLogs);

    localStorage.removeItem(`${STORAGE_KEY}_users`);
    localStorage.removeItem(`${STORAGE_KEY}_classes`);
    localStorage.removeItem(`${STORAGE_KEY}_studentProfiles`);
    localStorage.removeItem(`${STORAGE_KEY}_tcr`);
    localStorage.removeItem(`${STORAGE_KEY}_tsr`);
    localStorage.removeItem(`${STORAGE_KEY}_resources`);
    localStorage.removeItem(`${STORAGE_KEY}_teacherResources`);
    localStorage.removeItem(`${STORAGE_KEY}_topics`);
    localStorage.removeItem(`${STORAGE_KEY}_studentResources`);
    localStorage.removeItem(`${STORAGE_KEY}_completedPages`);
    localStorage.removeItem(`${STORAGE_KEY}_weeklyPlans`);
    localStorage.removeItem(`${STORAGE_KEY}_dailyTasks`);
    localStorage.removeItem(`${STORAGE_KEY}_studyRecords`);
    localStorage.removeItem(`${STORAGE_KEY}_notifications`);
    localStorage.removeItem(`${STORAGE_KEY}_auditLogs`);
  };

  // Student overall performance calculator
  const getStudentSummary = (studentId: string) => {
    const allStudentTasks = dailyTasks.filter((task) => task.studentId === studentId);
    const tasks = allStudentTasks.filter(isTaskIncludedInMetrics);
    const excludedTaskIds = excludedMetricTaskIds(allStudentTasks);
    const records = studyRecords.filter((record) =>
      record.studentId === studentId && isStudyRecordIncludedInMetrics(record, excludedTaskIds),
    );

    const legacyQuestionData = legacyQuestionMetrics<DailyTask, StudyRecord>(tasks, records, allStudentTasks);
    const plannedQuestions = legacyQuestionData.tasks.reduce((sum, t) => sum + (t.targetQuestionCount || 0), 0);
    const actualQuestions = legacyQuestionData.records.reduce((sum, r) => sum + (r.actualQuestionCount || 0), 0);
    const questionSuccessRate = plannedQuestions > 0 ? Math.round((actualQuestions / plannedQuestions) * 100) : 0;
    const isQuestionOverTarget = plannedQuestions > 0 && actualQuestions > plannedQuestions;
    const extraQuestions = Math.max(0, actualQuestions - plannedQuestions);
    const displayQuestionSuccessRate = Math.min(100, questionSuccessRate);
    const questionDisplayText = isQuestionOverTarget
      ? '%100 Tamamlandı'
      : (plannedQuestions > 0 && actualQuestions === plannedQuestions ? '%100' : `%${questionSuccessRate}`);
    const questionExtraBadgeText = isQuestionOverTarget ? `+${extraQuestions} ekstra soru` : undefined;

    const plannedMinutes = tasks.reduce((sum, t) => sum + (t.targetDurationMinutes || 0), 0);
    const actualMinutes = records.reduce((sum, r) => sum + (r.actualDurationMinutes || 0), 0);
    const timeSuccessRate = plannedMinutes > 0 ? Math.round((actualMinutes / plannedMinutes) * 100) : 0;
    const isTimeOverTarget = plannedMinutes > 0 && actualMinutes > plannedMinutes;
    const extraMinutes = Math.max(0, actualMinutes - plannedMinutes);
    const displayTimeSuccessRate = Math.min(100, timeSuccessRate);
    const timeDisplayText = isTimeOverTarget
      ? '%100 Tamamlandı'
      : (plannedMinutes > 0 && actualMinutes === plannedMinutes ? '%100' : `%${timeSuccessRate}`);
    const timeExtraBadgeText = isTimeOverTarget ? `+${extraMinutes} dk ekstra çalışma` : undefined;

    const totalTasksCount = tasks.length;
    const completedTasksCount = tasks.filter((t) => t.verificationStatus === 'VERIFIED').length;
    const taskSuccessRate = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

    // Verification breakdowns (FAZ 4)
    const verifiedTasksCount = tasks.filter((t) => t.verificationStatus === 'VERIFIED').length;
    const rejectedTasksCount = tasks.filter((t) => t.verificationStatus === 'REJECTED').length;
    const pendingVerificationTasksCount = tasks.filter(
      (t) => t.isCompleted && (!t.verificationStatus || t.verificationStatus === 'PENDING')
    ).length;

    // Overdue check: taskDate in past and !isCompleted
    const todayStr = getLocalToday();
    const overdueTasksCount = tasks.filter((t) => !t.isCompleted
      && (t.taskType === 'TEST_TARGET' ? t.dueDate || t.taskDate : t.taskDate) < todayStr).length;

    return {
      plannedQuestions,
      actualQuestions,
      questionSuccessRate,
      displayQuestionSuccessRate,
      isQuestionOverTarget,
      extraQuestions,
      questionDisplayText,
      questionExtraBadgeText,
      plannedMinutes,
      actualMinutes,
      timeSuccessRate,
      displayTimeSuccessRate,
      isTimeOverTarget,
      extraMinutes,
      timeDisplayText,
      timeExtraBadgeText,
      completedTasksCount,
      totalTasksCount,
      taskSuccessRate,
      overdueTasksCount,
      verifiedTasksCount,
      rejectedTasksCount,
      pendingVerificationTasksCount,
    };
  };

  // FAZ 4: Multi-tenant and Migration helpers
  const runDataMigration = (): MigrationSummary => {
    const res = MigrationService.migrateLocalStorageToProduction();
    return res.summary;
  };

  const exportBackup = (): BackupData => {
    return MigrationService.createSafetyBackup();
  };

  const restoreBackup = (): boolean => {
    return MigrationService.restoreSafetyBackup();
  };

  const checkTenantAccess = (targetOrgId?: string): boolean => {
    const res = MigrationService.verifyMultiTenantIsolation(resolveWriteOrganizationId(currentUser.organizationId), targetOrgId);
    return res.isAllowed;
  };

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        isRestoringSession,
        isLoggingOut,
        educationPortal,
        legacyPortalOpen,
        examResultsEnabled,
        loginNotice,
        hasSessionPreview: !educationLevelPortalEnabled
          && !!readLocalBootstrapScopeKey() && !!readStoredSupabaseSnapshot(readLocalBootstrapScopeKey()),
        currentUser,
        login,
        changePassword,
        logout,
        switchUser,
        users,
        organizations,
        classes,
        subjects,
        teacherProfiles,
        archivedTeachers,
        studentProfiles,
        teacherClassRelations,
        teacherStudentRelations,
        resources,
        teacherResources,
        resourceTopics,
        studentResources,
        classResourceAssignments,
        classResourceAssignmentsStatus: IS_SUPABASE_PROVIDER ? scopedBootstrapState : 'READY',
        studentCompletedPages,
        weeklyPlans,
        dailyTasks,
        studyRecords,
        notifications,
        auditLogs,
        addStudent,
        addTeacher,
        archiveTeacher,
        refreshArchivedTeachers,
        reactivateTeacher,
        updateStudentProfile,
        addResource,
        updateResource,
        getResourceDeletionPreview,
        deleteResource,
        archiveResource,
        dataManagementPreview,
        dataManagementExecute,
        assignResourceToTeacher,
        unassignResourceFromTeacher,
        canTeacherAccessResource,
        getTeacherAssignedResources,
        canTeacherAccessTask,
        getTeacherVisibleTasks,
        isTaskActiveOnDate,
        isTaskOverdue,
        getTeacherDashboardMetrics,
        addResourceTopic,
        updateResourceTopic,
        deleteResourceTopic,
        assignResourceToClass,
        getClassResourceAssignments,
        removeClassResourceAssignment,
        assignResourceToStudent,
        assignResourceToMultipleStudents,
        updateStudentResource,
        removeStudentResource,
        addDailyTask,
        createClassDailyTasks,
        listClassTaskAssignments,
        updateClassDailyTasks,
        deleteClassDailyTasks,
        getTaskPageLocks,
        updateDailyTask,
        deleteDailyTask,
        copyDailyTask,
        addBatchDailyTasks,
        saveStudyRecord,
        updateStudyRecord,
        deleteStudyRecord,
        setDailyTaskApproval,
        verifyDailyTask,
        rejectDailyTask,
        completeLateDailyTask,
        addAuditLog,
        markNotificationAsRead,
        markNotificationsAsRead,
        markAllNotificationsAsRead,
        addClass,
        addSubject,
        assignTeacherToClass,
        assignTeacherToStudent,
        unassignTeacherFromStudent,
        removeTeacherFromClass,
        canTeacherAccessStudent,
        canTeacherModifyStudent,
        canTeacherAssignSubject,
        getTeacherAllowedSubjects,
        validateTaskCreation,
        canModifyTask,
        canModifyStudyRecord,
        canManageClass,
        canManageOrganization,
        getTeacherStudents,
        getTeacherClasses,
        getTaskRealization,
        getResourceProgress,
        getStudentSummary,
        syncStatus,
        dataStoreError,
        runDataMigration,
        exportBackup,
        restoreBackup,
        checkTenantAccess,
        dataStore,
        resetToInitialData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
