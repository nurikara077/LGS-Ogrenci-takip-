/**
 * LocalStorage Domain-Specific Repositories
 * 
 * Concrete implementations of domain repository interfaces using LocalStorageBaseRepository.
 * Strictly maintains relational foreign keys, unmutated IDs, and exact business logic contracts.
 */

import {
  Organization,
  User,
  TeacherProfile,
  StudentProfile,
  TeacherStudentRelation,
  TeacherClassRelation,
  Class,
  Subject,
  Resource,
  ResourceDeletionPreview,
  ResourceDeletionResult,
  ResourceTopic,
  TeacherResource,
  StudentResource,
  StudentResourceBatchResult,
  StudentCompletedPage,
  WeeklyPlan,
  DailyTask,
  StudyRecord,
  Notification,
  AuditLog,
} from '../../types';
import {
  IOrganizationRepository,
  IUserRepository,
  ITeacherProfileRepository,
  IStudentProfileRepository,
  ITeacherStudentRelationRepository,
  ITeacherClassRelationRepository,
  IClassRepository,
  ISubjectRepository,
  IResourceRepository,
  IResourceTopicRepository,
  ITeacherResourceRepository,
  IStudentResourceRepository,
  IStudentCompletedPageRepository,
  IWeeklyPlanRepository,
  IDailyTaskRepository,
  IStudyRecordRepository,
  INotificationRepository,
  IAuditLogRepository,
  IAppSettingsRepository,
  AppSettingItem,
} from '../interfaces/IRepository';
import { LocalStorageBaseRepository } from './LocalStorageBaseRepository';
import { initialUsers, PROTECTED_ADMIN_USER_IDS } from '../../data/productionSeed';

/**
 * 1. Organization Repository
 */
export class LocalStorageOrganizationRepository
  extends LocalStorageBaseRepository<Organization>
  implements IOrganizationRepository
{
  public async getDefaultOrganization(): Promise<Organization | null> {
    const items = await this.getAll();
    return items.length > 0 ? items[0] : null;
  }
}

/**
 * 2. User Repository
 */
export class LocalStorageUserRepository
  extends LocalStorageBaseRepository<User>
  implements IUserRepository
{
  public override async delete(userId: string): Promise<boolean> {
    if (PROTECTED_ADMIN_USER_IDS.has(String(userId))) {
      throw new Error('Ana kurum yöneticisi hesabı silinemez.');
    }
    return super.delete(userId);
  }

  public override async resetToInitial(): Promise<void> {
    const existingUsers = await this.getAll();
    const protectedUsers = existingUsers.filter((user) => PROTECTED_ADMIN_USER_IDS.has(user.id));
    const seededUsers = [...initialUsers];
    for (const protectedUser of protectedUsers) {
      if (!seededUsers.some((user) => user.id === protectedUser.id)) {
        seededUsers.push(protectedUser);
      }
    }
    this.rawSave(seededUsers);
  }

  public async findByUsername(username: string): Promise<User | null> {
    if (!username) return null;
    const items = await this.getAll();
    const clean = username.trim().toLowerCase();
    return (
      items.find(
        (u) =>
          u.username?.trim().toLowerCase() === clean ||
          u.email.trim().toLowerCase() === clean
      ) || null
    );
  }

  public async findByEmail(email: string): Promise<User | null> {
    if (!email) return null;
    const items = await this.getAll();
    const clean = email.trim().toLowerCase();
    return items.find((u) => u.email.trim().toLowerCase() === clean) || null;
  }

  public async setActiveStatus(userId: string, isActive: boolean): Promise<boolean> {
    const user = await this.getById(userId);
    if (!user) return false;
    await this.update(userId, {
      isActive,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }
}

/**
 * 3. TeacherProfile Repository
 */
export class LocalStorageTeacherProfileRepository
  extends LocalStorageBaseRepository<TeacherProfile>
  implements ITeacherProfileRepository
{
  public async getByUserId(userId: string): Promise<TeacherProfile | null> {
    const items = await this.getAll();
    return items.find((tp) => tp.userId === userId) || null;
  }

  public async getByBranch(branch: string): Promise<TeacherProfile[]> {
    const items = await this.getAll();
    return items.filter((tp) => tp.branch === branch);
  }
}

/**
 * 4. StudentProfile Repository
 */
export class LocalStorageStudentProfileRepository
  extends LocalStorageBaseRepository<StudentProfile>
  implements IStudentProfileRepository
{
  public async getByUserId(userId: string): Promise<StudentProfile | null> {
    const items = await this.getAll();
    return items.find((sp) => sp.userId === userId) || null;
  }

  public async getByClassId(classId: string): Promise<StudentProfile[]> {
    const items = await this.getAll();
    return items.filter((sp) => sp.classId === classId);
  }
}

/**
 * 5. TeacherStudentRelation Repository
 */
export class LocalStorageTeacherStudentRelationRepository
  extends LocalStorageBaseRepository<TeacherStudentRelation>
  implements ITeacherStudentRelationRepository
{
  public async getRelationsForTeacher(teacherId: string): Promise<TeacherStudentRelation[]> {
    const items = await this.getAll();
    return items.filter((r) => r.teacherId === teacherId && r.isActive !== false);
  }

  public async getRelationsForStudent(studentId: string): Promise<TeacherStudentRelation[]> {
    const items = await this.getAll();
    return items.filter((r) => r.studentId === studentId && r.isActive !== false);
  }

  public async isTeacherLinkedToStudent(teacherId: string, studentId: string): Promise<boolean> {
    const items = await this.getAll();
    return items.some(
      (r) => r.teacherId === teacherId && r.studentId === studentId && r.isActive !== false
    );
  }
}

/**
 * 6. TeacherClassRelation Repository
 */
export class LocalStorageTeacherClassRelationRepository
  extends LocalStorageBaseRepository<TeacherClassRelation>
  implements ITeacherClassRelationRepository
{
  public async getAllFresh(): Promise<TeacherClassRelation[]> {
    return this.getAll();
  }

  public async getByTeacherId(teacherId: string): Promise<TeacherClassRelation[]> {
    const items = await this.getAll();
    return items.filter((r) => r.teacherId === teacherId);
  }

  public async getByClassId(classId: string): Promise<TeacherClassRelation[]> {
    const items = await this.getAll();
    return items.filter((r) => r.classId === classId);
  }
}

/**
 * 7. Class Repository
 */
export class LocalStorageClassRepository
  extends LocalStorageBaseRepository<Class>
  implements IClassRepository
{
  public async getByGradeLevel(gradeLevel: number): Promise<Class[]> {
    const items = await this.getAll();
    return items.filter((c) => c.gradeLevel === gradeLevel);
  }
}

/**
 * 8. Subject Repository
 */
export class LocalStorageSubjectRepository
  extends LocalStorageBaseRepository<Subject>
  implements ISubjectRepository
{
  public async getByCode(code: string): Promise<Subject | null> {
    if (!code) return null;
    const items = await this.getAll();
    const clean = code.trim().toUpperCase();
    return items.find((s) => s.code?.trim().toUpperCase() === clean) || null;
  }
}

/**
 * 9. Resource Repository
 */
export class LocalStorageResourceRepository
  extends LocalStorageBaseRepository<Resource>
  implements IResourceRepository
{
  public async getBySubjectId(subjectId: string): Promise<Resource[]> {
    const items = await this.getAll();
    return items.filter((r) => r.subjectId === subjectId && !r.isDeleted);
  }

  public async getActiveResources(): Promise<Resource[]> {
    const items = await this.getAll();
    return items.filter((r) => !r.isDeleted && r.status !== 'ARCHIVED');
  }

  public async archive(resourceId: string): Promise<Resource> {
    return this.update(resourceId, {
      status: 'ARCHIVED',
      updatedAt: new Date().toISOString(),
    });
  }

  public async getDeletionPreview(resourceId: string, _actorUserId: string): Promise<ResourceDeletionPreview> {
    const resource = await this.getById(resourceId);
    if (!resource) throw new Error('Kaynak bulunamadı.');
    return {
      resourceId,
      resourceTitle: resource.title,
      topicCount: 0,
      teacherAssignmentCount: 0,
      studentAssignmentCount: 0,
      taskCount: 0,
      completedPageCount: 0,
      studyRecordCount: 0,
      action: 'DELETE',
    };
  }

  public async deleteSafely(resourceId: string, actorUserId: string): Promise<ResourceDeletionResult> {
    const preview = await this.getDeletionPreview(resourceId, actorUserId);
    await this.delete(resourceId);
    return { ...preview, deleted: true, archived: false };
  }
}

/**
 * 10. ResourceTopic Repository
 */
export class LocalStorageResourceTopicRepository
  extends LocalStorageBaseRepository<ResourceTopic>
  implements IResourceTopicRepository
{
  public async getByResourceId(resourceId: string): Promise<ResourceTopic[]> {
    const items = await this.getAll();
    return items
      .filter((t) => t.resourceId === resourceId)
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  }
}

/**
 * 11. TeacherResource Repository
 */
export class LocalStorageTeacherResourceRepository
  extends LocalStorageBaseRepository<TeacherResource>
  implements ITeacherResourceRepository
{
  public async getByTeacherId(teacherId: string): Promise<TeacherResource[]> {
    const items = await this.getAll();
    return items.filter((tr) => tr.teacherId === teacherId && tr.isActive !== false);
  }

  public async isResourceAssignedToTeacher(teacherId: string, resourceId: string): Promise<boolean> {
    const items = await this.getAll();
    return items.some(
      (tr) => tr.teacherId === teacherId && tr.resourceId === resourceId && tr.isActive !== false
    );
  }
}

/**
 * 12. StudentResource Repository
 */
export class LocalStorageStudentResourceRepository
  extends LocalStorageBaseRepository<StudentResource>
  implements IStudentResourceRepository
{
  public async getByStudentId(studentId: string): Promise<StudentResource[]> {
    const items = await this.getAll();
    return items.filter((sr) => sr.studentId === studentId);
  }

  public async getByStudentAndResource(studentId: string, resourceId: string): Promise<StudentResource | null> {
    const items = await this.getAll();
    return (
      items.find((sr) => sr.studentId === studentId && sr.resourceId === resourceId) || null
    );
  }

  public async createBatch(
    resourceId: string,
    studentIds: string[],
    data: Omit<StudentResource, 'id' | 'studentId' | 'resourceId'>,
    _actorUserId: string,
  ): Promise<StudentResourceBatchResult> {
    const createdAssignments: StudentResource[] = [];
    const skippedStudentIds: string[] = [];
    const skippedAssignments: StudentResource[] = [];
    const uniqueStudentIds = Array.from(new Set(studentIds));
    for (const studentId of uniqueStudentIds) {
      const existing = await this.getByStudentAndResource(studentId, resourceId);
      if (existing?.status === 'ACTIVE') {
        skippedStudentIds.push(studentId);
        skippedAssignments.push(existing);
        continue;
      }
      const assignment = await this.create({
        ...data,
        id: `sr-${Date.now()}-${studentId}`,
        studentId,
        resourceId,
      });
      createdAssignments.push(assignment);
    }
    return {
      createdStudentIds: createdAssignments.map((assignment) => assignment.studentId),
      skippedStudentIds,
      createdCount: createdAssignments.length,
      skippedCount: skippedStudentIds.length,
      createdAssignments,
      skippedAssignments,
    };
  }
}

/**
 * 13. StudentCompletedPage Repository
 */
export class LocalStorageStudentCompletedPageRepository
  extends LocalStorageBaseRepository<StudentCompletedPage>
  implements IStudentCompletedPageRepository
{
  public async getByStudentResourceId(studentResourceId: string): Promise<StudentCompletedPage[]> {
    const items = await this.getAll();
    return items.filter((cp) => cp.studentResourceId === studentResourceId);
  }

  public async getByStudentId(studentId: string): Promise<StudentCompletedPage[]> {
    const items = await this.getAll();
    return items.filter((cp) => cp.studentId === studentId);
  }

  public async getCompletedPageNumbers(studentResourceId: string): Promise<number[]> {
    const records = await this.getByStudentResourceId(studentResourceId);
    const set = new Set<number>();
    records.forEach((r) => {
      if (typeof r.pageNumber === 'number' && r.pageNumber > 0) {
        set.add(r.pageNumber);
      }
    });
    return Array.from(set).sort((a, b) => a - b);
  }

  public async addUniquePages(
    studentResourceId: string,
    studentId: string,
    pages: number[],
    studyRecordId?: string
  ): Promise<StudentCompletedPage[]> {
    const existing = await this.rawLoad();
    const existingSet = new Set(
      existing
        .filter((cp) => cp.studentResourceId === studentResourceId)
        .map((cp) => cp.pageNumber)
    );

    const now = new Date().toISOString();
    const newItems: StudentCompletedPage[] = [];

    for (const p of pages) {
      if (!existingSet.has(p)) {
        const item: StudentCompletedPage = {
          id: `scp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          studentResourceId,
          studentId,
          pageNumber: p,
          studyRecordId,
          completedAt: now,
        };
        newItems.push(item);
        existingSet.add(p);
      }
    }

    if (newItems.length > 0) {
      const merged = [...existing, ...newItems];
      this.rawSave(merged);
    }

    return newItems;
  }
}

/**
 * 14. WeeklyPlan Repository
 */
export class LocalStorageWeeklyPlanRepository
  extends LocalStorageBaseRepository<WeeklyPlan>
  implements IWeeklyPlanRepository
{
  public async getByStudentAndDate(studentId: string, dateIso: string): Promise<WeeklyPlan | null> {
    const items = await this.getAll();
    const targetDate = dateIso.substring(0, 10);
    return (
      items.find((wp) => {
        if (wp.studentId !== studentId) return false;
        const start = wp.weekStartDate.substring(0, 10);
        const end = wp.weekEndDate.substring(0, 10);
        return targetDate >= start && targetDate <= end;
      }) || null
    );
  }
}

/**
 * 15. DailyTask Repository
 */
export class LocalStorageDailyTaskRepository
  extends LocalStorageBaseRepository<DailyTask>
  implements IDailyTaskRepository
{
  public async getByStudentId(studentId: string): Promise<DailyTask[]> {
    const items = await this.getAll();
    return items.filter((t) => t.studentId === studentId && !t.isDeleted);
  }

  public async getByTeacherId(teacherId: string): Promise<DailyTask[]> {
    const items = await this.getAll();
    return items.filter((t) => t.teacherId === teacherId && !t.isDeleted);
  }

  public async getByWeeklyPlanId(weeklyPlanId: string): Promise<DailyTask[]> {
    const items = await this.getAll();
    return items.filter((t) => t.weeklyPlanId === weeklyPlanId && !t.isDeleted);
  }

  // Archive the outgoing decision in the same local write as the new state.
  public override async update(id: string, updates: Partial<DailyTask>): Promise<DailyTask> {
    if (!Object.hasOwn(updates, 'verificationStatus')) return super.update(id, updates);
    const previous = this.rawLoad().find(task => task.id === id);
    if (!previous || (previous.verificationStatus !== 'VERIFIED' && previous.verificationStatus !== 'REJECTED')
      || previous.verificationStatus === updates.verificationStatus) return super.update(id, updates);
    const reset = !updates.verificationStatus || updates.verificationStatus === 'PENDING';
    return super.update(id, {
      ...updates,
      ...(reset ? {verifiedAt: undefined, verifiedBy: undefined, verificationNote: undefined} : {}),
      decisionHistory: [...(previous.decisionHistory ?? []), {
        status: previous.verificationStatus, by: previous.verifiedBy,
        at: previous.verifiedAt, note: previous.verificationNote,
      }],
    });
  }

  public async verifyTask(taskId: string, verifiedByUserId: string, note?: string): Promise<DailyTask> {
    return this.update(taskId, {
      verificationStatus: 'VERIFIED',
      verifiedBy: verifiedByUserId,
      verifiedAt: new Date().toISOString(),
      verificationNote: note,
    });
  }

  public async rejectTask(taskId: string, rejectedByUserId: string, note?: string): Promise<DailyTask> {
    return this.update(taskId, {
      verificationStatus: 'REJECTED',
      verifiedBy: rejectedByUserId,
      verifiedAt: new Date().toISOString(),
      verificationNote: note,
    });
  }
}

/**
 * 16. StudyRecord Repository
 */
export class LocalStorageStudyRecordRepository
  extends LocalStorageBaseRepository<StudyRecord>
  implements IStudyRecordRepository
{
  public async getByDailyTaskId(dailyTaskId: string): Promise<StudyRecord | null> {
    const items = await this.getAll();
    return items.find((r) => r.dailyTaskId === dailyTaskId && !r.isDeleted) || null;
  }

  public async getByStudentId(studentId: string): Promise<StudyRecord[]> {
    const items = await this.getAll();
    return items.filter((r) => r.studentId === studentId && !r.isDeleted);
  }
}

/**
 * 17. Notification Repository
 */
export class LocalStorageNotificationRepository
  extends LocalStorageBaseRepository<Notification>
  implements INotificationRepository
{
  public async getByUserId(userId: string): Promise<Notification[]> {
    const items = await this.getAll();
    return items
      .filter((n) => n.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async markAsRead(notificationId: string): Promise<boolean> {
    const item = await this.getById(notificationId);
    if (!item) return false;
    await this.update(notificationId, { isRead: true });
    return true;
  }

  public async markAllAsRead(userId: string): Promise<boolean> {
    const items = this.rawLoad();
    let updated = false;
    const modified = items.map((n) => {
      if (n.userId === userId && !n.isRead) {
        updated = true;
        return { ...n, isRead: true };
      }
      return n;
    });
    if (updated) {
      this.rawSave(modified);
    }
    return updated;
  }
}

/**
 * 18. AuditLog Repository
 */
export class LocalStorageAuditLogRepository
  extends LocalStorageBaseRepository<AuditLog>
  implements IAuditLogRepository
{
  public async getRecentLogs(limit: number = 100): Promise<AuditLog[]> {
    const items = await this.getAll();
    return items
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  public async logAction(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog> {
    const now = new Date().toISOString();
    const id = `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const fullLog: AuditLog = {
      ...log,
      id,
      timestamp: now,
    };
    const items = this.rawLoad();
    items.unshift(fullLog);
    this.rawSave(items);
    return fullLog;
  }
}

/**
 * 19. AppSettings Repository
 */
export class LocalStorageAppSettingsRepository
  extends LocalStorageBaseRepository<AppSettingItem, string>
  implements IAppSettingsRepository
{
  constructor(storageKey: string, seedData: AppSettingItem[] = []) {
    super(storageKey, seedData, 'key');
  }

  public async getValue(key: string, defaultValue: string = ''): Promise<string> {
    const item = await this.getById(key);
    return item?.value ?? defaultValue;
  }

  public async setValue(key: string, value: string, description?: string): Promise<boolean> {
    const items = this.rawLoad();
    const existingIndex = items.findIndex((i) => i.key === key);
    const now = new Date().toISOString();

    if (existingIndex !== -1) {
      items[existingIndex] = {
        ...items[existingIndex],
        value,
        description: description ?? items[existingIndex].description,
        updatedAt: now,
      };
    } else {
      items.push({
        key,
        value,
        description,
        updatedAt: now,
      });
    }

    this.rawSave(items);
    return true;
  }
}
