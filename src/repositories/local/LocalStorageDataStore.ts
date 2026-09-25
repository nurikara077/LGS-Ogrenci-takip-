/**
 * LocalStorage DataStore (Unit of Work / Repository Registry)
 * 
 * Central data registry coordinating all 19 entity repositories under a single unified interface.
 * Uses the production LocalStorage namespace and a minimal admin-only seed.
 */

import { IDataStore } from '../interfaces/IRepository';
import { ClassResourceAssignment } from '../../types';
import { LocalStorageBaseRepository } from './LocalStorageBaseRepository';
import {
  LocalStorageOrganizationRepository,
  LocalStorageUserRepository,
  LocalStorageTeacherProfileRepository,
  LocalStorageStudentProfileRepository,
  LocalStorageTeacherStudentRelationRepository,
  LocalStorageTeacherClassRelationRepository,
  LocalStorageClassRepository,
  LocalStorageSubjectRepository,
  LocalStorageResourceRepository,
  LocalStorageResourceTopicRepository,
  LocalStorageTeacherResourceRepository,
  LocalStorageStudentResourceRepository,
  LocalStorageStudentCompletedPageRepository,
  LocalStorageWeeklyPlanRepository,
  LocalStorageDailyTaskRepository,
  LocalStorageStudyRecordRepository,
  LocalStorageNotificationRepository,
  LocalStorageAuditLogRepository,
  LocalStorageAppSettingsRepository,
} from './LocalStorageDomainRepositories';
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
} from '../../data/productionSeed';

export const APP_STORAGE_KEY_PREFIX = 'ogrenci_takip_state_v3';

export class LocalStorageDataStore implements IDataStore {
  public organizations: LocalStorageOrganizationRepository;
  public users: LocalStorageUserRepository;
  public teacherProfiles: LocalStorageTeacherProfileRepository;
  public studentProfiles: LocalStorageStudentProfileRepository;
  public teacherStudentRelations: LocalStorageTeacherStudentRelationRepository;
  public teacherClassRelations: LocalStorageTeacherClassRelationRepository;
  public classes: LocalStorageClassRepository;
  public subjects: LocalStorageSubjectRepository;
  public resources: LocalStorageResourceRepository;
  public resourceTopics: LocalStorageResourceTopicRepository;
  public teacherResources: LocalStorageTeacherResourceRepository;
  public studentResources: LocalStorageStudentResourceRepository;
  public classResourceAssignments: LocalStorageBaseRepository<ClassResourceAssignment>;
  public studentCompletedPages: LocalStorageStudentCompletedPageRepository;
  public weeklyPlans: LocalStorageWeeklyPlanRepository;
  public dailyTasks: LocalStorageDailyTaskRepository;
  public studyRecords: LocalStorageStudyRecordRepository;
  public notifications: LocalStorageNotificationRepository;
  public auditLogs: LocalStorageAuditLogRepository;
  public appSettings: LocalStorageAppSettingsRepository;

  private isInitialized = false;

  constructor(prefix: string = APP_STORAGE_KEY_PREFIX) {
    this.classResourceAssignments = new LocalStorageBaseRepository<ClassResourceAssignment>(
      `${prefix}_classResourceAssignments`,
      []
    );
    this.organizations = new LocalStorageOrganizationRepository(
      `${prefix}_organizations`,
      initialOrganizations
    );
    this.users = new LocalStorageUserRepository(
      `${prefix}_users`,
      initialUsers
    );
    this.teacherProfiles = new LocalStorageTeacherProfileRepository(
      `${prefix}_teacherProfiles`,
      initialTeacherProfiles
    );
    this.studentProfiles = new LocalStorageStudentProfileRepository(
      `${prefix}_studentProfiles`,
      initialStudentProfiles
    );
    this.teacherClassRelations = new LocalStorageTeacherClassRelationRepository(
      `${prefix}_tcr`,
      initialTeacherClassRelations
    );
    this.teacherStudentRelations = new LocalStorageTeacherStudentRelationRepository(
      `${prefix}_tsr`,
      initialTeacherStudentRelations
    );
    this.classes = new LocalStorageClassRepository(
      `${prefix}_classes`,
      initialClasses
    );
    this.subjects = new LocalStorageSubjectRepository(
      `${prefix}_subjects`,
      initialSubjects
    );
    this.resources = new LocalStorageResourceRepository(
      `${prefix}_resources`,
      initialResources
    );
    this.resourceTopics = new LocalStorageResourceTopicRepository(
      `${prefix}_topics`,
      initialResourceTopics
    );
    this.teacherResources = new LocalStorageTeacherResourceRepository(
      `${prefix}_teacherResources`,
      initialTeacherResources
    );
    this.studentResources = new LocalStorageStudentResourceRepository(
      `${prefix}_studentResources`,
      initialStudentResources
    );
    this.studentCompletedPages = new LocalStorageStudentCompletedPageRepository(
      `${prefix}_completedPages`,
      initialStudentCompletedPages
    );
    this.weeklyPlans = new LocalStorageWeeklyPlanRepository(
      `${prefix}_weeklyPlans`,
      initialWeeklyPlans
    );
    this.dailyTasks = new LocalStorageDailyTaskRepository(
      `${prefix}_dailyTasks`,
      initialDailyTasks
    );
    this.studyRecords = new LocalStorageStudyRecordRepository(
      `${prefix}_studyRecords`,
      initialStudyRecords
    );
    this.notifications = new LocalStorageNotificationRepository(
      `${prefix}_notifications`,
      initialNotifications
    );
    this.auditLogs = new LocalStorageAuditLogRepository(
      `${prefix}_auditLogs`,
      initialAuditLogs
    );
    this.appSettings = new LocalStorageAppSettingsRepository(
      `${prefix}_settings`,
      [
        {
          key: 'academic_year',
          value: '2026-2027',
          description: 'Varsayılan Akademik Yıl',
          updatedAt: '2026-01-01T00:00:00Z',
        },
        {
          key: 'data_store_provider',
          value: 'LOCAL_STORAGE',
          description: 'Aktif Veri Kaynağı (LOCAL_STORAGE / GOOGLE_SHEETS)',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ]
    );

    this.isInitialized = true;
  }

  public async isReady(): Promise<boolean> {
    return this.isInitialized;
  }

  public async sync(): Promise<{ success: boolean; syncedAt: string }> {
    return {
      success: true,
      syncedAt: new Date().toISOString(),
    };
  }

  public async resetToInitial(): Promise<boolean> {
    await Promise.all([
      this.organizations.resetToInitial(),
      this.users.resetToInitial(),
      this.teacherProfiles.resetToInitial(),
      this.studentProfiles.resetToInitial(),
      this.teacherClassRelations.resetToInitial(),
      this.teacherStudentRelations.resetToInitial(),
      this.classes.resetToInitial(),
      this.subjects.resetToInitial(),
      this.resources.resetToInitial(),
      this.resourceTopics.resetToInitial(),
      this.teacherResources.resetToInitial(),
      this.studentResources.resetToInitial(),
      this.classResourceAssignments.resetToInitial(),
      this.studentCompletedPages.resetToInitial(),
      this.weeklyPlans.resetToInitial(),
      this.dailyTasks.resetToInitial(),
      this.studyRecords.resetToInitial(),
      this.notifications.resetToInitial(),
      this.auditLogs.resetToInitial(),
      this.appSettings.resetToInitial(),
    ]);
    return true;
  }

  /**
   * Generates a snapshot of all repositories for backup/export
   */
  public async exportSnapshot(): Promise<Record<string, unknown>> {
    return {
      organizations: await this.organizations.getAll(),
      users: await this.users.getAll(),
      teacherProfiles: await this.teacherProfiles.getAll(),
      studentProfiles: await this.studentProfiles.getAll(),
      teacherClassRelations: await this.teacherClassRelations.getAll(),
      teacherStudentRelations: await this.teacherStudentRelations.getAll(),
      classes: await this.classes.getAll(),
      subjects: await this.subjects.getAll(),
      resources: await this.resources.getAll(),
      resourceTopics: await this.resourceTopics.getAll(),
      teacherResources: await this.teacherResources.getAll(),
      studentResources: await this.studentResources.getAll(),
      classResourceAssignments: await this.classResourceAssignments.getAll(),
      studentCompletedPages: await this.studentCompletedPages.getAll(),
      weeklyPlans: await this.weeklyPlans.getAll(),
      dailyTasks: await this.dailyTasks.getAll(),
      studyRecords: await this.studyRecords.getAll(),
      notifications: await this.notifications.getAll(),
      auditLogs: await this.auditLogs.getAll(),
      appSettings: await this.appSettings.getAll(),
      exportedAt: new Date().toISOString(),
    };
  }
}

/**
 * Singleton instance of the LocalStorageDataStore
 */
export const localDataStore = new LocalStorageDataStore();
