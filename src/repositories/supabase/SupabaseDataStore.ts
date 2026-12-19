import {assertSnapshotScope, sessionScopeKey} from '../../utils/sessionScope';
import {
  AuditLog,
  Class,
  ClassResourceAssignment,
  ClassTaskExemption,
  ClassTaskAssignment,
  ClassTaskAssignmentPatch,
  ClassTaskAssignmentPart,
  DailyTask,
  Notification,
  Organization,
  Resource,
  ResourceDeletionPreview,
  ResourceDeletionResult,
  ResourceTopic,
  StudentCompletedPage,
  TaskPageAssignmentLock,
  StudentResource,
  StudentResourceBatchResult,
  StudentProfile,
  StudyRecord,
  Subject,
  TaskRevision,
  TeacherProfile,
  TeacherClassRelation,
  TeacherResource,
  TeacherStudentRelation,
  User,
  WeeklyPlan,
} from '../../types';
import {
  AppSettingItem,
  ClassDailyTaskAssignmentInput,
  ClassDailyTaskAssignmentResult,
  DataStoreScope,
  IAppSettingsRepository,
  IAuditLogRepository,
  IClassRepository,
  IClassResourceAssignmentRepository,
  IDailyTaskRepository,
  IDataStore,
  INotificationRepository,
  IOrganizationRepository,
  IRepository,
  IResourceRepository,
  IResourceTopicRepository,
  IScopedSnapshotProvider,
  IStudentCompletedPageRepository,
  IStudentResourceRepository,
  IStudentProfileRepository,
  IStudyRecordRepository,
  ISubjectRepository,
  ITeacherClassRelationRepository,
  ITeacherProfileRepository,
  ITeacherResourceRepository,
  ITeacherStudentRelationRepository,
  IUserRepository,
  IWeeklyPlanRepository,
  ScopedBootstrapData,
} from '../interfaces/IRepository';
import { LocalStorageDataStore } from '../local/LocalStorageDataStore';
import { PROTECTED_ADMIN_USER_IDS } from '../../data/productionSeed';
import { normalizeOrganizationId } from '../../utils/organizationUtils';
import type { DataManagementOperation, DataManagementPreview, DataManagementResult } from '../../types';

export const SUPABASE_ENTITIES = [
  'Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Ogretmenler', 'Siniflar', 'Dersler',
  'OgretmenSinifIliskileri', 'Kaynaklar', 'KaynakKonulari',
  'OgretmenKaynakAtamalari', 'OgrenciKaynakAtamalari', 'TamamlananSayfalar',
  'HaftalikPlanlar', 'Gorevler', 'CalismaKayitlari', 'Bildirimler', 'IslemKayitlari',
  'UygulamaAyarlari',
] as const;

const REQUEST_TIMEOUT_MS = 30_000;
export const SUPABASE_READ_CACHE_TTL_MS = 30_000;
type SupabaseEntity = typeof SUPABASE_ENTITIES[number];
type RemoteItem = Record<string, unknown>;

export type SupabaseInitialSnapshot = {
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

type ApiRequest = {
  action: 'list' | 'get' | 'create' | 'update' | 'delete' | 'student-resource-batch-create' | 'resource-delete-preview' | 'resource-delete' | 'data-management-preview' | 'data-management-execute' | 'snapshot' | 'scopedSnapshot' | 'class-resource-assignment-list' | 'class-resource-assignment-create' | 'class-resource-assignment-deactivate' | 'teacher-class-relation-create' | 'teacher-class-relation-delete' | 'teacher-student-relation-list' | 'teacher-student-relation-create' | 'teacher-student-relation-update' | 'teacher-student-relation-deactivate' | 'teacher-student-relation-delete' | 'task-list' | 'task-get' | 'task-create' | 'task-create-class-batch' | 'task-class-assignment-list' | 'task-class-assignment-update' | 'task-class-assignment-delete' | 'task-page-lock-list' | 'task-update' | 'task-delete' | 'study-record-list' | 'study-record-get' | 'study-record-create' | 'study-record-update' | 'study-record-delete' | 'completed-page-list';
  entity?: SupabaseEntity | 'OgretmenOgrenciIliskileri';
  id?: string;
  taskId?: string;
  classId?: string;
  teacherId?: string;
  idempotencyKey?: string;
  assignmentId?: string;
  patches?: Array<{taskIds: string[]; updates: RemoteItem}>;
  studentIds?: string[];
  resourceId?: string;
  data?: RemoteItem;
  scope?: DataStoreScope;
};

/**
 * Role-scoped Bootstrap V3: the heavy, role-owned collections loaded with a
 * single request instead of one `list` call per sheet.
 */
export const SUPABASE_SCOPED_SNAPSHOT_ENTITIES = {
  teacherResources: 'OgretmenKaynakAtamalari',
  weeklyPlans: 'HaftalikPlanlar',
  dailyTasks: 'Gorevler',
  studyRecords: 'CalismaKayitlari',
  notifications: 'Bildirimler',
  auditLogs: 'IslemKayitlari',
  appSettings: 'UygulamaAyarlari',
} as const;

export type SupabaseScopedSnapshot = ScopedBootstrapData;

export function buildScopedSnapshotKey(scope: DataStoreScope): string {
  return sessionScopeKey(scope);
}

function mapOrganization(row: RemoteItem): Organization {
  return {
    id: String(row.id ?? row.ID ?? ''),
    name: String(row.name ?? row.ad ?? row.kurumAdi ?? ''),
    code: String(row.code ?? row.kod ?? ''),
    logoUrl: row.logoUrl == null ? undefined : String(row.logoUrl),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapStudent(row: RemoteItem): StudentProfile {
  return {
    id: String(row.id ?? row.ID ?? ''),
    userId: String(row.userId ?? row.kullaniciId ?? ''),
    classId: row.classId == null && row.sinifId == null ? undefined : String(row.classId ?? row.sinifId),
    studentNumber: row.studentNumber == null && row.ogrenciNo == null ? undefined : String(row.studentNumber ?? row.ogrenciNo),
    parentPhone: row.parentPhone == null && row.veliTelefonu == null ? undefined : String(row.parentPhone ?? row.veliTelefonu),
    notes: row.notes == null && row.notlar == null ? undefined : String(row.notes ?? row.notlar),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId)),
  };
}

function mapTeacher(row: RemoteItem): TeacherProfile {
  return {
    id: String(row.id ?? row.ID ?? ''),
    userId: String(row.userId ?? row.kullaniciId ?? ''),
    branchSubjectId: String(row.branchSubjectId ?? row.bransDersId ?? ''),
    branch: row.branch == null && row.brans == null ? undefined : String(row.branch ?? row.brans),
    isIndependent: parseBoolean(row.isIndependent ?? row.bagimsizMi),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId)),
  };
}

function mapTeacherClassRelation(row: RemoteItem): TeacherClassRelation {
  return {
    id: String(row.id ?? row.ID ?? ''),
    teacherId: String(row.teacherId ?? row.ogretmenId ?? ''),
    classId: String(row.classId ?? row.sinifId ?? ''),
    subjectId: String(row.subjectId ?? row.dersId ?? ''),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId)),
    isActive: row.isActive == null ? true : parseBoolean(row.isActive),
    createdAt: row.createdAt == null ? undefined : String(row.createdAt),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
  };
}

function mapClass(row: RemoteItem): Class {
  return {
    id: String(row.id ?? row.ID ?? ''),
    organizationId: normalizeOrganizationId(String(row.organizationId ?? row.kurumId ?? row.institution_id ?? '')) ?? '',
    name: String(row.name ?? row.ad ?? row.sinifAdi ?? ''),
    gradeLevel: Number(row.gradeLevel ?? row.sinifSeviyesi ?? row.grade_level ?? 0),
    academicYear: String(row.academicYear ?? row.akademikYil ?? row.academic_year ?? ''),
    isActive: row.isActive == null && row.is_active == null
      ? undefined
      : parseBoolean(row.isActive ?? row.is_active),
  };
}

function mapSubject(row: RemoteItem): Subject {
  return {
    id: String(row.id ?? row.ID ?? ''),
    name: String(row.name ?? row.ad ?? row.dersAdi ?? ''),
    code: String(row.code ?? row.kod ?? row.dersKodu ?? ''),
    colorHex: String(row.colorHex ?? row.renkKodu ?? row.color_hex ?? '#2563EB'),
    isCustom: row.isCustom == null && row.ozelMi == null && row.is_custom == null
      ? undefined
      : parseBoolean(row.isCustom ?? row.ozelMi ?? row.is_custom),
  };
}

function mapResource(row: RemoteItem): Resource {
  return {
    id: String(row.id ?? row.ID ?? ''),
    createdByTeacherId: row.createdByTeacherId == null ? undefined : String(row.createdByTeacherId),
    createdBy: row.createdBy == null ? undefined : String(row.createdBy),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null
      ? undefined
      : String(row.organizationId ?? row.kurumId)),
    institutionId: normalizeOrganizationId(row.institutionId == null && row.kurumId == null
      ? undefined
      : String(row.institutionId ?? row.kurumId)),
    subjectId: String(row.subjectId ?? row.dersId ?? ''),
    title: String(row.title ?? row.baslik ?? row.ad ?? ''),
    publisher: String(row.publisher ?? row.yayinci ?? ''),
    gradeLevel: Number(row.gradeLevel ?? row.sinifSeviyesi ?? 8),
    totalPages: Number(row.totalPages ?? row.toplamSayfa ?? 0),
    startPage: Number(row.startPage ?? row.baslangicSayfasi ?? 0),
    endPage: Number(row.endPage ?? row.bitisSayfasi ?? 0),
    description: row.description == null && row.aciklama == null
      ? undefined
      : String(row.description ?? row.aciklama),
    isArchived: row.isArchived == null ? false : parseBoolean(row.isArchived),
    status: String(row.status ?? row.durum ?? 'ACTIVE') === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
    isDeleted: row.isDeleted == null ? undefined : parseBoolean(row.isDeleted),
    deletedAt: row.deletedAt == null ? undefined : String(row.deletedAt),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
  };
}

function mapResourceTopic(row: RemoteItem): ResourceTopic {
  return {
    id: String(row.id ?? row.ID ?? ''),
    resourceId: String(row.resourceId ?? row.kaynakId ?? ''),
    title: String(row.title ?? row.baslik ?? row.ad ?? ''),
    startPage: Number(row.startPage ?? row.baslangicSayfasi ?? 0),
    endPage: Number(row.endPage ?? row.bitisSayfasi ?? 0),
    orderIndex: Number(row.orderIndex ?? row.sira ?? 0),
  };
}

function mapStudentResource(row: RemoteItem): StudentResource {
  const teacherId = row.teacherId ?? row.teacher_id ?? row.assignedByTeacherId ?? row.atananOgretmenId;
  const assignedStartPage = row.assignedStartPage !== undefined ? row.assignedStartPage
    : row.assigned_start_page !== undefined ? row.assigned_start_page : row.atananBaslangicSayfasi;
  const assignedEndPage = row.assignedEndPage !== undefined ? row.assignedEndPage
    : row.assigned_end_page !== undefined ? row.assigned_end_page : row.atananBitisSayfasi;
  return {
    id: String(row.id ?? row.ID ?? ''),
    studentId: String(row.studentId ?? row.student_id ?? row.ogrenciId ?? ''),
    resourceId: String(row.resourceId ?? row.resource_id ?? row.kaynakId ?? ''),
    assignedByTeacherId: teacherId == null ? undefined : String(teacherId),
    organizationId: row.organizationId == null && row.organization_id == null
      ? undefined
      : String(row.organizationId ?? row.organization_id),
    teacherId: teacherId == null ? null : String(teacherId),
    assignedBy: row.assignedBy == null && row.assigned_by == null
      ? null
      : String(row.assignedBy ?? row.assigned_by),
    isActive: row.isActive == null && row.is_active == null
      ? undefined
      : parseBoolean(row.isActive ?? row.is_active),
    createdAt: row.createdAt == null && row.created_at == null
      ? undefined
      : String(row.createdAt ?? row.created_at),
    updatedAt: row.updatedAt == null && row.updated_at == null
      ? undefined
      : String(row.updatedAt ?? row.updated_at),
    assignedStartPage: assignedStartPage == null ? 0 : Number(assignedStartPage),
    assignedEndPage: assignedEndPage == null ? 0 : Number(assignedEndPage),
    targetDate: row.targetDate == null && row.target_date == null && row.hedefTarih == null
      ? undefined
      : String(row.targetDate ?? row.target_date ?? row.hedefTarih),
    dailyQuestionTarget: row.dailyQuestionTarget == null && row.daily_question_target == null && row.gunlukSoruHedefi == null
      ? undefined
      : Number(row.dailyQuestionTarget ?? row.daily_question_target ?? row.gunlukSoruHedefi),
    description: row.description == null && row.aciklama == null ? undefined : String(row.description ?? row.aciklama),
    status: String(row.status ?? row.durum ?? 'ACTIVE') as StudentResource['status'],
    assignedAt: String(row.assignedAt ?? row.assigned_at ?? row.atanmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapUser(row: RemoteItem): User {
  return {
    id: String(row.id ?? row.ID ?? ''),
    email: String(row.email ?? row.eposta ?? ''),
    fullName: String(row.fullName ?? row.adSoyad ?? row.name ?? ''),
    role: String(row.role ?? row.rol ?? 'STUDENT') as User['role'],
    username: row.username == null ? undefined : String(row.username),
    mustChangePassword: row.mustChangePassword == null ? undefined : parseBoolean(row.mustChangePassword),
    phone: row.phone == null ? undefined : String(row.phone),
    avatarUrl: row.avatarUrl == null ? undefined : String(row.avatarUrl),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null ? undefined : String(row.organizationId ?? row.kurumId)),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
    updatedAt: row.updatedAt == null ? undefined : String(row.updatedAt),
    isActive: row.isActive == null ? true : parseBoolean(row.isActive),
  };
}

function parseBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return String(value).trim().toLowerCase() === 'true' || String(value).trim() === '1';
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function optionalText(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return String(value);
}

function parseRevisionHistory(value: unknown): TaskRevision[] | undefined {
  if (Array.isArray(value)) return value as TaskRevision[];
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed as TaskRevision[] : undefined;
  } catch {
    return undefined;
  }
}

function parseJsonValue(value: unknown): unknown {
  if (typeof value !== 'string' || value.trim() === '') return value === '' ? undefined : value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

function mapTeacherStudentRelation(row: RemoteItem): TeacherStudentRelation {
  return {
    id: String(row.id ?? row.ID ?? ''),
    teacherId: String(row.teacherId ?? row.ogretmenId ?? ''),
    studentId: String(row.studentId ?? row.ogrenciId ?? ''),
    organizationId: normalizeOrganizationId(row.organizationId == null && row.kurumId == null
      ? undefined
      : String(row.organizationId ?? row.kurumId)),
    relationType: String(row.relationType ?? row.iliskiTuru ?? 'INSTITUTIONAL') === 'PRIVATE_TUTOR'
      ? 'PRIVATE_TUTOR'
      : 'INSTITUTIONAL',
    isActive: row.isActive == null ? true : parseBoolean(row.isActive),
  };
}

function mapTeacherResource(row: RemoteItem): TeacherResource {
  const organizationId = normalizeOrganizationId(
    row.organizationId == null && row.organization_id == null && row.institutionId == null && row.kurumId == null
      ? undefined
      : String(row.organizationId ?? row.organization_id ?? row.institutionId ?? row.kurumId),
  );
  const assignedBy = row.assignedBy ?? row.assigned_by ?? row.atananId;
  return {
    id: String(row.id ?? row.ID ?? ''),
    institutionId: organizationId ?? 'kurum-1',
    organizationId,
    teacherId: String(row.teacherId ?? row.teacher_id ?? row.ogretmenId ?? ''),
    resourceId: String(row.resourceId ?? row.resource_id ?? row.kaynakId ?? ''),
    assignedBy: assignedBy == null ? null : String(assignedBy),
    assignedAt: String(row.assignedAt ?? row.assigned_at ?? row.atanmaTarihi ?? new Date(0).toISOString()),
    isActive: row.isActive == null && row.is_active == null ? true : parseBoolean(row.isActive ?? row.is_active),
    createdAt: optionalText(row.createdAt ?? row.created_at),
    updatedAt: optionalText(row.updatedAt ?? row.updated_at),
  };
}

function mapCompletedPage(row: RemoteItem): StudentCompletedPage {
  return {
    id: String(row.id ?? row.ID ?? ''),
    studentResourceId: String(row.assignment_id ?? row.studentResourceId ?? row.ogrenciKaynakId ?? ''),
    studentId: String(row.student_id ?? row.studentId ?? row.ogrenciId ?? ''),
    pageNumber: Number(row.page_number ?? row.pageNumber ?? row.sayfaNumarasi ?? 0),
    completedAt: String(row.completed_at ?? row.completedAt ?? row.tamamlanmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapWeeklyPlan(row: RemoteItem): WeeklyPlan {
  return {
    id: String(row.id ?? row.ID ?? ''),
    studentId: String(row.studentId ?? row.ogrenciId ?? ''),
    weekStartDate: String(row.weekStartDate ?? row.haftaBaslangic ?? ''),
    weekEndDate: String(row.weekEndDate ?? row.haftaBitis ?? ''),
    title: optionalText(row.title),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapClassTaskExemption(row: RemoteItem): ClassTaskExemption {
  if (typeof row.id !== 'string'
    || typeof row.studentId !== 'string'
    || typeof row.classId !== 'string'
    || typeof row.classAssignmentBatchId !== 'string'
    || typeof row.subjectId !== 'string'
    || typeof row.assignedAt !== 'string'
    || typeof row.joinedAt !== 'string'
    || typeof row.taskDate !== 'string'
    || typeof row.taskType !== 'string'
    || row.status !== 'PRE_JOIN_EXEMPT') {
    throw new Error('Supabase scoped snapshot returned an invalid class task exemption.');
  }
  return {
    id: row.id,
    studentId: row.studentId,
    classId: row.classId,
    classAssignmentBatchId: row.classAssignmentBatchId,
    subjectId: row.subjectId,
    ...(typeof row.resourceId === 'string' ? {resourceId: row.resourceId} : {}),
    ...(typeof row.resourceTopicId === 'string' ? {resourceTopicId: row.resourceTopicId} : {}),
    assignedAt: row.assignedAt,
    joinedAt: row.joinedAt,
    taskDate: row.taskDate,
    ...(typeof row.dueDate === 'string' ? {dueDate: row.dueDate} : {}),
    taskType: row.taskType,
    ...(typeof row.title === 'string' ? {title: row.title} : {}),
    ...(typeof row.startPage === 'number' ? {startPage: row.startPage} : {}),
    ...(typeof row.endPage === 'number' ? {endPage: row.endPage} : {}),
    status: 'PRE_JOIN_EXEMPT',
  };
}

function mapDailyTask(row: RemoteItem): DailyTask {
  const taskDate = String(row.taskDate ?? row.gorevTarihi ?? '');
  const weekdayNames: DailyTask['dayOfWeek'][] = [
    'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi',
  ];
  const taskDateValue = new Date(`${taskDate}T00:00:00.000Z`);
  return {
    ...(Array.isArray(row.tests) ? {tests: row.tests as DailyTask['tests']} : {}),
    testConversionId: optionalText(row.testConversionId),
    id: String(row.id ?? row.ID ?? ''),
    classAssignmentId: optionalText(row.classAssignmentId),
    classAssignmentClassId: optionalText(row.classAssignmentClassId),
    weeklyPlanId: optionalText(row.weeklyPlanId ?? row.haftalikPlanId),
    studentId: String(row.studentId ?? row.ogrenciId ?? ''),
    teacherId: optionalText(row.teacherId ?? row.ogretmenId),
    subjectId: String(row.subjectId ?? row.dersId ?? ''),
    resourceId: optionalText(row.resourceId),
    resourceTopicId: optionalText(row.resourceTopicId),
    taskDate,
    startDate: taskDate,
    dueDate: optionalText(row.dueDate),
    dayOfWeek: Number.isNaN(taskDateValue.getTime())
      ? undefined
      : weekdayNames[taskDateValue.getUTCDay()],
    taskType: String(row.taskType ?? row.gorevTuru ?? 'QUESTION_TARGET') as DailyTask['taskType'],
    targetQuestionCount: optionalNumber(row.targetQuestionCount),
    targetDurationMinutes: optionalNumber(row.targetDurationMinutes),
    startPage: optionalNumber(row.startPage),
    endPage: optionalNumber(row.endPage),
    description: optionalText(row.description),
    status: optionalText(row.status) as DailyTask['status'],
    verificationStatus: optionalText(row.verificationStatus) as DailyTask['verificationStatus'],
    verifiedBy: optionalText(row.verifiedBy),
    verifiedAt: optionalText(row.verifiedAt),
    verificationNote: optionalText(row.verificationNote),
    originalTaskDate: optionalText(row.originalTaskDate),
    completionDate: optionalText(row.completionDate),
    copiedFromTaskId: optionalText(row.copiedFromTaskId),
    assignmentKind: row.assignmentKind === 'CLASS' || row.assignmentKind === 'INDIVIDUAL' || row.assignmentKind === 'MAKEUP'
      ? row.assignmentKind
      : undefined,
    classAssignmentBatchId: optionalText(row.classAssignmentBatchId),
    ...(row.isPreJoinExempt === true ? {isPreJoinExempt: true} : {}),
    revisionCount: optionalNumber(row.revisionCount),
    revisionHistory: parseRevisionHistory(row.revisionHistory),
    isCompleted: row.isCompleted == null ? false : parseBoolean(row.isCompleted),
    isDeleted: row.isDeleted == null ? undefined : parseBoolean(row.isDeleted),
    deletedAt: optionalText(row.deletedAt),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
  };
}

function mapStudyRecord(row: RemoteItem): StudyRecord {
  return {
    id: String(row.id ?? row.ID ?? ''),
    dailyTaskId: optionalText(row.dailyTaskId ?? row.taskId ?? row.gorevId),
    studentId: String(row.studentId ?? row.ogrenciId ?? ''),
    subjectId: optionalText(row.subjectId ?? row.dersId),
    resourceId: optionalText(row.resourceId),
    recordDate: String(row.recordDate ?? row.studiedOn ?? row.calismaTarihi ?? ''),
    actualQuestionCount: Number(row.actualQuestionCount ?? row.cozulenSoru ?? 0),
    actualDurationMinutes: Number(row.actualDurationMinutes ?? row.durationMinutes ?? row.calismaSuresi ?? 0),
    completedStartPage: optionalNumber(row.completedStartPage ?? row.startPage),
    completedEndPage: optionalNumber(row.completedEndPage ?? row.endPage),
    studentNotes: optionalText(row.studentNotes ?? row.notes),
    isDeleted: row.isDeleted == null ? undefined : parseBoolean(row.isDeleted),
    deletedAt: optionalText(row.deletedAt),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
  };
}

const NOTIFICATION_TYPES: Notification['type'][] = [
  'NEW_TASK', 'TASK_COMPLETED', 'TASK_OVERDUE', 'STUDY_RECORD_ENTERED', 'ANNOUNCEMENT',
];

function mapNotification(row: RemoteItem): Notification {
  const rawType = String(row.type ?? row.tur ?? 'ANNOUNCEMENT');
  return {
    id: String(row.id ?? row.ID ?? ''),
    userId: String(row.userId ?? row.kullaniciId ?? ''),
    title: String(row.title ?? row.baslik ?? ''),
    message: String(row.message ?? row.mesaj ?? ''),
    type: NOTIFICATION_TYPES.includes(rawType as Notification['type'])
      ? rawType as Notification['type']
      : 'ANNOUNCEMENT',
    isRead: row.isRead == null ? false : parseBoolean(row.isRead),
    createdAt: String(row.createdAt ?? row.olusturulmaTarihi ?? new Date(0).toISOString()),
    relatedTaskId: optionalText(row.relatedTaskId),
    relatedStudentId: optionalText(row.relatedStudentId),
  };
}

function mapAuditLog(row: RemoteItem): AuditLog {
  const previousValue = row.previousValue ?? row.previousValueJson;
  const newValue = row.newValue ?? row.newValueJson;
  return {
    id: String(row.id ?? row.ID ?? ''),
    actorId: String(row.actorId ?? row.kullaniciId ?? ''),
    actorName: String(row.actorName ?? ''),
    actorRole: String(row.actorRole ?? ''),
    action: String(row.action ?? ''),
    targetType: String(row.targetType ?? ''),
    targetId: String(row.targetId ?? ''),
    timestamp: String(row.timestamp ?? row.islemZamani ?? new Date(0).toISOString()),
    previousValue: parseJsonValue(previousValue),
    newValue: parseJsonValue(newValue),
    note: optionalText(row.note),
  };
}

function mapAppSetting(row: RemoteItem): AppSettingItem {
  return {
    key: String(row.key ?? row.ID ?? ''),
    value: String(row.value ?? ''),
    description: optionalText(row.description),
    updatedAt: String(row.updatedAt ?? row.guncellenmeTarihi ?? new Date(0).toISOString()),
  };
}

function toRemoteData(item: object): RemoteItem {
  return { ...item } as RemoteItem;
}

class SupabaseRepository<T extends object> implements IRepository<T> {
  private cachedRows?: { expiresAt: number; rows: T[] };
  private inFlightRows?: Promise<T[]>;
  private readCacheRevision = 0;
  protected onMutationSuccess: () => void = () => undefined;

  constructor(
    private readonly entity: SupabaseEntity,
    private readonly map: (row: RemoteItem) => T,
    private readonly allowedActions: ApiRequest['action'][] = ['list', 'get', 'create', 'update', 'delete'],
  ) { }

  private ensureSupported(action: ApiRequest['action']): void {
    if (!this.allowedActions.includes(action)) {
      throw new Error(`${this.entity} için ${action} işlemi henüz desteklenmiyor.`);
    }
  }

  async getAll(filter?: (item: T) => boolean): Promise<T[]> {
    this.ensureSupported('list');
    const rows = await this.getRows();
    return filter ? rows.filter(filter) : rows;
  }

  protected async getAllFresh(filter?: (item: T) => boolean): Promise<T[]> {
    this.ensureSupported('list');
    const rows = await this.getRows(true);
    return filter ? rows.filter(filter) : rows;
  }

  private async getRows(forceRefresh = false): Promise<T[]> {
    if (!forceRefresh && this.cachedRows && this.cachedRows.expiresAt > Date.now()) {
      return [...this.cachedRows.rows];
    }
    if (this.inFlightRows && !forceRefresh) return this.inFlightRows.then((rows) => [...rows]);

    const readCacheRevision = this.readCacheRevision;
    const requestPromise = request({ action: 'list', entity: this.entity })
      .then((response) => extractRows(response).map(this.map));
    this.inFlightRows = requestPromise;
    try {
      const rows = await requestPromise;
      if (this.inFlightRows === requestPromise && readCacheRevision === this.readCacheRevision) {
        this.cachedRows = {
          rows: [...rows],
          expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS,
        };
      }
      return [...rows];
    } finally {
      if (this.inFlightRows === requestPromise) this.inFlightRows = undefined;
    }
  }

  protected invalidateReadCache(): void {
    this.readCacheRevision++;
    this.cachedRows = undefined;
    this.inFlightRows = undefined;
  }

  setMutationSuccessHandler(handler: () => void): void {
    this.onMutationSuccess = handler;
  }

  async getById(id: string): Promise<T | null> {
    this.ensureSupported('get');
    const response = await request({ action: 'get', entity: this.entity, id });
    const row = extractOne(response);
    return row ? this.map(row) : null;
  }

  async create(item: Omit<T, 'id'> & { id?: string }): Promise<T> {
    this.ensureSupported('create');
    const response = await request({ action: 'create', entity: this.entity, data: toRemoteData(item) });
    const row = extractOne(response);
    if (!row) throw new Error('Supabase yeni kayıt döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return this.map(row);
  }

  async update(id: string, updates: Partial<T>): Promise<T> {
    this.ensureSupported('update');
    const response = await request({ action: 'update', entity: this.entity, id, data: toRemoteData(updates) });
    const row = extractOne(response);
    if (!row) throw new Error('Supabase güncellenen kaydı döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return this.map(row);
  }

  async delete(id: string): Promise<boolean> {
    if (PROTECTED_ADMIN_USER_IDS.has(String(id))) {
      throw new Error('Ana kurum yöneticisi hesabı silinemez.');
    }
    this.ensureSupported('delete');
    await request({ action: 'delete', entity: this.entity, id });
    this.invalidateReadCache();
    this.onMutationSuccess();
    return true;
  }
}

class SupabaseOrganizationRepository extends SupabaseRepository<Organization> implements IOrganizationRepository {
  constructor() {
    super('Kurumlar', mapOrganization, ['list']);
  }

  async getDefaultOrganization(): Promise<Organization | null> {
    const organizations = await this.getAll();
    return organizations[0] ?? null;
  }
}

class SupabaseUserRepository extends SupabaseRepository<User> implements IUserRepository {
  constructor() {
    super('Kullanicilar', mapUser, ['list', 'get', 'create', 'update', 'delete']);
  }

  async findByUsername(username: string): Promise<User | null> {
    return (await this.getAll((user) => user.username === username))[0] ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return (await this.getAll((user) => user.email.toLowerCase() === normalizedEmail))[0] ?? null;
  }

  async setActiveStatus(userId: string, isActive: boolean): Promise<boolean> {
    await this.update(userId, { isActive, updatedAt: new Date().toISOString() });
    return true;
  }
}

class SupabaseStudentRepository extends SupabaseRepository<StudentProfile> implements IStudentProfileRepository {
  constructor() {
    super('Ogrenciler', mapStudent, ['list', 'get', 'create', 'update']);
  }

  async getByUserId(userId: string): Promise<StudentProfile | null> {
    return (await this.getAll((student) => student.userId === userId))[0] ?? null;
  }

  async getByClassId(classId: string): Promise<StudentProfile[]> {
    return this.getAll((student) => student.classId === classId);
  }
}

class SupabaseTeacherRepository extends SupabaseRepository<TeacherProfile> implements ITeacherProfileRepository {
  private readonly pendingUserIds = new Set<string>();

  constructor() {
    super('Ogretmenler', mapTeacher, ['list', 'get', 'create', 'update', 'delete']);
  }

  async getByUserId(userId: string): Promise<TeacherProfile | null> {
    return (await this.getAll((teacher) => teacher.userId === userId))[0] ?? null;
  }

  override async create(item: Omit<TeacherProfile, 'id'> & { id?: string }): Promise<TeacherProfile> {
    if (!item.userId) throw new Error('Öğretmen profili için kullanıcı kimliği zorunludur.');
    if (item.organizationId !== 'kurum-1') throw new Error('Öğretmen profili yalnızca kurum-1 organizasyonunda oluşturulabilir.');
    if (this.pendingUserIds.has(item.userId)) throw new Error('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
    this.pendingUserIds.add(item.userId);
    try {
      const existing = await this.getAllFresh((teacher) => teacher.userId === item.userId);
      if (existing[0]) throw new Error('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
      return await super.create(item);
    } finally {
      this.pendingUserIds.delete(item.userId);
    }
  }

  async getByBranch(branch: string): Promise<TeacherProfile[]> {
    return this.getAll((teacher) => teacher.branch === branch);
  }
}

export function teacherClassRelationKey(item: Pick<TeacherClassRelation, 'teacherId' | 'classId' | 'subjectId' | 'organizationId'>): string {
  return [item.organizationId || 'kurum-1', item.teacherId, item.classId, item.subjectId].join('|');
}

class SupabaseTeacherClassRelationRepository extends SupabaseRepository<TeacherClassRelation> implements ITeacherClassRelationRepository {
  private readonly pendingKeys = new Set<string>();

  constructor() {
    super('OgretmenSinifIliskileri', mapTeacherClassRelation, ['list', 'get', 'create', 'delete']);
  }

  async getAllFresh(): Promise<TeacherClassRelation[]> {
    return super.getAllFresh();
  }

  private key(item: Pick<TeacherClassRelation, 'teacherId' | 'classId' | 'subjectId' | 'organizationId'>): string {
    return teacherClassRelationKey(item);
  }

  override async create(item: Omit<TeacherClassRelation, 'id'> & { id?: string }): Promise<TeacherClassRelation> {
    const key = this.key(item);
    if (this.pendingKeys.has(key)) throw new Error('Bu öğretmen bu şubeye zaten atanmış.');
    this.pendingKeys.add(key);
    try {
      const response = await request({
        action: 'teacher-class-relation-create',
        data: {
          teacherId: item.teacherId,
          classId: item.classId,
          subjectId: item.subjectId,
        },
      });
      const row = extractOne(response);
      if (!row) throw new Error('Supabase yeni öğretmen-sınıf ilişkisi döndürmedi.');
      this.invalidateReadCache();
      this.onMutationSuccess();
      return mapTeacherClassRelation(row);
    } finally {
      this.pendingKeys.delete(key);
    }
  }

  override async delete(id: string): Promise<boolean> {
    const response = await request({
      action: 'teacher-class-relation-delete',
      data: {relationId: id},
    });
    const row = extractOne(response);
    if (!row) throw new Error('Supabase silinen öğretmen-sınıf ilişkisini döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return true;
  }

  async getByTeacherId(teacherId: string): Promise<TeacherClassRelation[]> {
    return this.getAll((relation) => relation.teacherId === teacherId && relation.isActive !== false);
  }

  async getByClassId(classId: string): Promise<TeacherClassRelation[]> {
    return this.getAll((relation) => relation.classId === classId && relation.isActive !== false);
  }
}

class SupabaseClassRepository extends SupabaseRepository<Class> implements IClassRepository {
  constructor() {
    super('Siniflar', mapClass, ['list', 'get', 'create']);
  }

  async getByGradeLevel(gradeLevel: number): Promise<Class[]> {
    return this.getAll((classItem) => classItem.gradeLevel === gradeLevel);
  }
}

class SupabaseSubjectRepository extends SupabaseRepository<Subject> implements ISubjectRepository {
  constructor() {
    super('Dersler', mapSubject, ['list', 'get']);
  }

  async getByCode(code: string): Promise<Subject | null> {
    const normalizedCode = code.trim().toUpperCase();
    return (await this.getAll((subject) => subject.code.trim().toUpperCase() === normalizedCode))[0] ?? null;
  }
}

class SupabaseResourceRepository extends SupabaseRepository<Resource> implements IResourceRepository {
  constructor() {
    super('Kaynaklar', mapResource, ['list', 'get', 'create', 'update']);
  }

  async getBySubjectId(subjectId: string): Promise<Resource[]> {
    return this.getAll((resource) => resource.subjectId === subjectId && !resource.isDeleted);
  }

  async getActiveResources(): Promise<Resource[]> {
    return this.getAll((resource) => !resource.isDeleted && !resource.isArchived && resource.status !== 'ARCHIVED');
  }

  async archive(resourceId: string): Promise<Resource> {
    return this.update(resourceId, {
      isArchived: true,
      status: 'ARCHIVED',
      updatedAt: new Date().toISOString(),
    });
  }

  async getDeletionPreview(resourceId: string, actorUserId: string): Promise<ResourceDeletionPreview> {
    const response = await request({
      action: 'resource-delete-preview',
      entity: 'Kaynaklar',
      id: resourceId,
      data: { actorUserId },
    });
    return extractOne(response) as unknown as ResourceDeletionPreview;
  }

  async deleteSafely(resourceId: string, actorUserId: string): Promise<ResourceDeletionResult> {
    const response = await request({
      action: 'resource-delete',
      entity: 'Kaynaklar',
      id: resourceId,
      data: { actorUserId },
    });
    const result = extractOne(response);
    if (!result) throw new Error('Kaynak silme sonucu döndürülmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return result as unknown as ResourceDeletionResult;
  }
}

class SupabaseResourceTopicRepository extends SupabaseRepository<ResourceTopic> implements IResourceTopicRepository {
  constructor() {
    super('KaynakKonulari', mapResourceTopic, ['list', 'get', 'create', 'update', 'delete']);
  }

  async getByResourceId(resourceId: string): Promise<ResourceTopic[]> {
    return (await this.getAll((topic) => topic.resourceId === resourceId))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }
}

class SupabaseStudentResourceRepository extends SupabaseRepository<StudentResource> implements IStudentResourceRepository {
  private readonly pendingAssignmentKeys = new Set<string>();

  constructor() {
    super('OgrenciKaynakAtamalari', mapStudentResource, ['list', 'get', 'create', 'update', 'delete']);
  }

  override async create(item: Omit<StudentResource, 'id'> & { id?: string }): Promise<StudentResource> {
    const key = `${item.studentId}|${item.resourceId}`;
    if (this.pendingAssignmentKeys.has(key)) {
      throw new Error('Bu kaynak öğrenciye zaten atanıyor.');
    }
    this.pendingAssignmentKeys.add(key);
    try {
      const result = await this.createBatch(
        item.resourceId,
        [item.studentId],
        item,
        '',
      );
      const assignment = result.createdAssignments[0] ?? result.skippedAssignments[0];
      if (!assignment && result.skippedStudentIds.includes(item.studentId)) throw new Error('Bu öğrenciye kitap sınıfı üzerinden zaten atanmış. Yeniden atama yapılamaz.');
      if (!assignment) throw new Error('Öğrenci kaynak ataması oluşturulamadı.');
      return assignment;
    } finally {
      this.pendingAssignmentKeys.delete(key);
    }
  }

  async getByStudentId(studentId: string): Promise<StudentResource[]> {
    return this.getAll((studentResource) => studentResource.studentId === studentId);
  }

  async getByStudentAndResource(studentId: string, resourceId: string): Promise<StudentResource | null> {
    return (await this.getAllFresh((studentResource) => studentResource.studentId === studentId && studentResource.resourceId === resourceId))[0] ?? null;
  }

  async createBatch(
    resourceId: string,
    studentIds: string[],
    data: Omit<StudentResource, 'id' | 'studentId' | 'resourceId'>,
    _actorUserId: string,
  ): Promise<StudentResourceBatchResult> {
    const response = await request({
      action: 'student-resource-batch-create',
      data: {
        resourceId,
        studentIds,
        assignment: {
          ...(data.assignedStartPage > 0 ? {assignedStartPage: data.assignedStartPage} : {}),
          ...(data.assignedEndPage > 0 ? {assignedEndPage: data.assignedEndPage} : {}),
          ...((data.teacherId ?? data.assignedByTeacherId)
            ? {teacherId: data.teacherId ?? data.assignedByTeacherId}
            : {}),
          targetDate: data.targetDate,
          dailyQuestionTarget: data.dailyQuestionTarget,
          description: data.description,
        },
      },
    });
    const result = extractOne(response) as unknown as StudentResourceBatchResult;
    this.invalidateReadCache();
    this.onMutationSuccess();
    return result;
  }
}

/**
 * Role-scoped Bootstrap V3 repositories (OgretmenOgrenciIliskileri →
 * UygulamaAyarlari). These previously fell back to LocalStorage, which is why
 * the app served demo seed rows instead of the Supabase records.
 */
class SupabaseTeacherStudentRelationRepository implements ITeacherStudentRelationRepository {
  private cachedRows?: {expiresAt: number; rows: TeacherStudentRelation[]};
  private onMutationSuccess: () => void = () => undefined;

  setMutationSuccessHandler(handler: () => void): void {
    this.onMutationSuccess = handler;
  }

  private invalidateReadCache(): void {
    this.cachedRows = undefined;
  }

  async getAll(filter?: (item: TeacherStudentRelation) => boolean): Promise<TeacherStudentRelation[]> {
    let rows = this.cachedRows?.expiresAt && this.cachedRows.expiresAt > Date.now()
      ? [...this.cachedRows.rows]
      : undefined;
    if (!rows) {
      const response = await request({action: 'teacher-student-relation-list'});
      if (!response || typeof response !== 'object'
        || !Array.isArray((response as {data?: unknown}).data)
        || !(response as {data: unknown[]}).data.every(isRemoteItem)) {
        throw new Error('Supabase öğretmen-öğrenci ilişkisi listesi geçersiz.');
      }
      rows = (response as {data: RemoteItem[]}).data.map(mapTeacherStudentRelation);
      this.cachedRows = {rows: [...rows], expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS};
    }
    return filter ? rows.filter(filter) : rows;
  }

  async getById(id: string): Promise<TeacherStudentRelation | null> {
    return (await this.getAll((relation) => relation.id === id))[0] ?? null;
  }

  async create(item: Omit<TeacherStudentRelation, 'id'> & {id?: string}): Promise<TeacherStudentRelation> {
    const response = await request({
      action: 'teacher-student-relation-create',
      data: {
        teacherId: item.teacherId,
        studentId: item.studentId,
        relationType: item.relationType,
      },
    });
    const row = extractOne(response);
    if (!row) throw new Error('Supabase yeni öğretmen-öğrenci ilişkisi döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return mapTeacherStudentRelation(row);
  }

  async update(id: string, updates: Partial<TeacherStudentRelation>): Promise<TeacherStudentRelation> {
    const response = await request({
      action: 'teacher-student-relation-update',
      data: {
        relationId: id,
        ...(updates.isActive === undefined ? {} : {isActive: updates.isActive}),
        ...(updates.relationType === undefined ? {} : {relationType: updates.relationType}),
      },
    });
    const row = extractOne(response);
    if (!row) throw new Error('Supabase güncellenen öğretmen-öğrenci ilişkisini döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return mapTeacherStudentRelation(row);
  }

  async delete(id: string): Promise<boolean> {
    const response = await request({
      action: 'teacher-student-relation-delete',
      data: {relationId: id},
    });
    if (!extractOne(response)) throw new Error('Supabase pasifleştirilen öğretmen-öğrenci ilişkisini döndürmedi.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return true;
  }

  async getRelationsForTeacher(teacherId: string): Promise<TeacherStudentRelation[]> {
    return this.getAll((relation) => relation.teacherId === teacherId && relation.isActive !== false);
  }

  async getRelationsForStudent(studentId: string): Promise<TeacherStudentRelation[]> {
    return this.getAll((relation) => relation.studentId === studentId && relation.isActive !== false);
  }

  async isTeacherLinkedToStudent(teacherId: string, studentId: string): Promise<boolean> {
    return (await this.getAll((relation) =>
      relation.teacherId === teacherId && relation.studentId === studentId && relation.isActive !== false
    )).length > 0;
  }
}

class SupabaseTeacherResourceRepository
  extends SupabaseRepository<TeacherResource>
  implements ITeacherResourceRepository {
  constructor() {
    super('OgretmenKaynakAtamalari', mapTeacherResource, ['list', 'get', 'create', 'update']);
  }

  async getByTeacherId(teacherId: string): Promise<TeacherResource[]> {
    return this.getAll((assignment) => assignment.teacherId === teacherId && assignment.isActive !== false);
  }

  async isResourceAssignedToTeacher(teacherId: string, resourceId: string): Promise<boolean> {
    const matches = await this.getAll((assignment) =>
      assignment.teacherId === teacherId && assignment.resourceId === resourceId && assignment.isActive !== false
    );
    return matches.length > 0;
  }
}

class SupabaseStudentCompletedPageRepository
  extends SupabaseRepository<StudentCompletedPage>
  implements IStudentCompletedPageRepository {
  constructor() {
    super('TamamlananSayfalar', mapCompletedPage, []);
  }

  override async getAll(filter?: (page: StudentCompletedPage) => boolean): Promise<StudentCompletedPage[]> {
    const pages = extractRows(await request({action: 'completed-page-list'})).map(mapCompletedPage);
    return filter ? pages.filter(filter) : pages;
  }

  override async getById(id: string): Promise<StudentCompletedPage | null> {
    return (await this.getAll()).find((page) => page.id === id) ?? null;
  }

  async getByStudentResourceId(studentResourceId: string): Promise<StudentCompletedPage[]> {
    return this.getAll((page) => page.studentResourceId === studentResourceId);
  }

  async getByStudentId(studentId: string): Promise<StudentCompletedPage[]> {
    return this.getAll((page) => page.studentId === studentId);
  }

  async getCompletedPageNumbers(studentResourceId: string): Promise<number[]> {
    const pages = await this.getByStudentResourceId(studentResourceId);
    const uniquePages = new Set<number>();
    pages.forEach((page) => {
      if (typeof page.pageNumber === 'number' && page.pageNumber > 0) uniquePages.add(page.pageNumber);
    });
    return Array.from(uniquePages).sort((a, b) => a - b);
  }

  async addUniquePages(
    _studentResourceId: string,
    _studentId: string,
    _pages: number[],
    _studyRecordId?: string,
  ): Promise<StudentCompletedPage[]> {
    throw new Error('Completed pages are derived from Supabase study records and cannot be added directly.');
  }
}

class SupabaseWeeklyPlanRepository
  extends SupabaseRepository<WeeklyPlan>
  implements IWeeklyPlanRepository {
  constructor() {
    super('HaftalikPlanlar', mapWeeklyPlan, ['list', 'get', 'create', 'update']);
  }

  override async getAll(filter?: (plan: WeeklyPlan) => boolean): Promise<WeeklyPlan[]> {
    return this.getAllFresh(filter);
  }

  async getByStudentAndDate(studentId: string, dateIso: string): Promise<WeeklyPlan | null> {
    const targetDate = dateIso.substring(0, 10);
    return (await this.getAll((plan) => {
      if (plan.studentId !== studentId) return false;
      return targetDate >= plan.weekStartDate.substring(0, 10) && targetDate <= plan.weekEndDate.substring(0, 10);
    }))[0] ?? null;
  }
}

const DAILY_TASK_WRITE_FIELDS = [
  'id',
  'studentId',
  'teacherId',
  'subjectId',
  'weeklyPlanId',
  'resourceId',
  'resourceTopicId',
  'taskDate',
  'dueDate',
  'taskType',
  'targetQuestionCount',
  'targetDurationMinutes',
  'startPage',
  'endPage',
  'description',
  'status',
  'isCompleted',
  'completionDate',
  'verificationStatus',
  'verificationNote',
  'assignmentKind',
  'originalTaskDate',
  'verifiedBy',
  'verifiedAt',
] as const;

function dailyTaskWriteData(item: Partial<DailyTask>): RemoteItem {
  return Object.fromEntries(
    DAILY_TASK_WRITE_FIELDS
      .filter((field) => Object.hasOwn(item, field))
      .map((field) => [field, item[field]]),
  ) as RemoteItem;
}

class SupabaseDailyTaskRepository
  extends SupabaseRepository<DailyTask>
  implements IDailyTaskRepository {
  constructor() {
    super('Gorevler', mapDailyTask, []);
  }

  override async getAll(filter?: (item: DailyTask) => boolean): Promise<DailyTask[]> {
    const rows = extractRows(await request({action: 'task-list'})).map(mapDailyTask);
    this.invalidateReadCache();
    return filter ? rows.filter(filter) : rows;
  }

  override async getById(id: string): Promise<DailyTask | null> {
    const row = extractOne(await request({action: 'task-get', id}));
    this.invalidateReadCache();
    return row ? mapDailyTask(row) : null;
  }

  override async create(item: Omit<DailyTask, 'id'> & {id?: string}): Promise<DailyTask> {
    const row = extractOne(await request({action: 'task-create', data: dailyTaskWriteData(item)}));
    if (!row) throw new Error('Supabase task create returned no row.');
    this.onMutationSuccess();
    return mapDailyTask(row);
  }

  async createForClass(input: ClassDailyTaskAssignmentInput): Promise<ClassDailyTaskAssignmentResult> {
    const response = await request({
      action: 'task-create-class-batch',
      classId: input.classId,
      teacherId: input.assignments[0]?.teacherId,
      idempotencyKey: input.idempotencyKey,
      data: {
        assignments: input.assignments.map((assignment) => dailyTaskWriteData(assignment)),
        ...(input.studentIds ? {studentIds: input.studentIds} : {}),
      },
    });
    const result = extractOne(response);
    if (!result || !Array.isArray(result.tasks)
      || typeof result.studentCount !== 'number' || !Number.isInteger(result.studentCount)
      || typeof result.createdCount !== 'number' || !Number.isInteger(result.createdCount)
      || typeof result.replayed !== 'boolean') {
      throw new Error('Toplu ödev yanıtı geçerli sonuç bilgisi içermiyor.');
    }
    const tasks = result.tasks.filter(isRemoteItem).map(mapDailyTask);
    if (tasks.length !== result.createdCount || result.studentCount < 1) {
      throw new Error('Toplu ödev yanıtındaki başarı sayısı kayıtlarla eşleşmiyor.');
    }
    this.onMutationSuccess();
    return {
      tasks,
      studentCount: result.studentCount,
      createdCount: result.createdCount,
      replayed: result.replayed,
    };
  }

  async listClassAssignments(): Promise<ClassTaskAssignment[]> {
    const response = await request({action: 'task-class-assignment-list'});
    return extractRows(response).map((row) => {
      if (typeof row.assignmentId !== 'string'
        || !row.assignmentId
        || typeof row.classId !== 'string'
        || !row.classId
        || !Array.isArray(row.taskIds)
        || row.taskIds.length === 0
        || row.taskIds.some((id) => typeof id !== 'string' || !id)
        || typeof row.studentCount !== 'number'
        || !Number.isInteger(row.studentCount)
        || row.studentCount < 1
        || !Array.isArray(row.parts)
        || row.parts.length === 0) {
        throw new Error('Sınıf ödev atama listesi geçersiz yanıt döndürdü.');
      }
      const taskIds = row.taskIds as string[];
      if (new Set(taskIds).size !== taskIds.length) {
        throw new Error('Sınıf ödev atama listesi yinelenen kayıt döndürdü.');
      }
      const parts: ClassTaskAssignmentPart[] = row.parts.map((value) => {
        if (!isRemoteItem(value)
          || !Array.isArray(value.taskIds)
          || value.taskIds.length === 0
          || value.taskIds.some((id) => typeof id !== 'string' || !id)
          || !isRemoteItem(value.task)) {
          throw new Error('Sınıf ödev atama bölümü geçersiz yanıt döndürdü.');
        }
        return {
          taskIds: value.taskIds as string[],
          task: mapDailyTask(value.task),
        };
      });
      const partTaskIds = parts.flatMap((part) => part.taskIds);
      if (partTaskIds.length !== taskIds.length
        || new Set(partTaskIds).size !== partTaskIds.length
        || taskIds.some((id) => !partTaskIds.includes(id))) {
        throw new Error('Sınıf ödev atama bölümleri kayıt kümesiyle eşleşmiyor.');
      }
      return {
        assignmentId: row.assignmentId,
        classId: row.classId,
        taskIds,
        studentCount: row.studentCount,
        parts,
        createdAt: typeof row.createdAt === 'string' ? row.createdAt : undefined,
      };
    });
  }

  async updateClassAssignment(
    assignmentId: string,
    patches: ClassTaskAssignmentPatch[],
  ): Promise<DailyTask[]> {
    const response = await request({
      action: 'task-class-assignment-update',
      assignmentId,
      patches: patches.map((patch) => ({
        taskIds: patch.taskIds,
        updates: dailyTaskWriteData(patch.updates),
      })),
    });
    const updatedTasks = extractRows(response).map(mapDailyTask);
    if (updatedTasks.length === 0) {
      throw new Error('Toplu ödev düzenleme yanıtı güncellenen kayıtları içermiyor.');
    }
    this.onMutationSuccess();
    return updatedTasks;
  }

  async deleteClassAssignment(assignmentId: string): Promise<string[]> {
    const response = await request({
      action: 'task-class-assignment-delete',
      assignmentId,
    });
    const result = extractOne(response);
    if (!result || !Array.isArray(result.deletedTaskIds)
      || result.deletedTaskIds.some((id) => typeof id !== 'string' || !id)) {
      throw new Error('Toplu ödev silme yanıtı etkilenen kayıtları içermiyor.');
    }
    const taskIds = result.deletedTaskIds as string[];
    if (taskIds.length === 0 || new Set(taskIds).size !== taskIds.length) {
      throw new Error('Toplu ödev silme yanıtındaki kayıt listesi geçersiz.');
    }
    this.onMutationSuccess();
    return taskIds;
  }

  async getAssignedPageLocks(
    studentIds: string[],
    resourceId: string,
    classId?: string,
  ): Promise<TaskPageAssignmentLock[]> {
    const response = await request({
      action: 'task-page-lock-list',
      studentIds,
      resourceId,
      classId,
    });
    if (!isRemoteItem(response)
      || response.success !== true
      || !Array.isArray(response.data)) {
      throw new Error('Atanmış sayfa kilidi yanıtı geçersiz.');
    }
    return response.data.map((value) => {
      if (!isRemoteItem(value)) {
        throw new Error('Atanmış sayfa kilidi yanıtı geçersiz.');
      }
      const row = value;
      if (typeof row.taskId !== 'string'
        || !row.taskId
        || typeof row.studentId !== 'string'
        || !row.studentId
        || row.resourceId !== resourceId
        || typeof row.startPage !== 'number'
        || !Number.isInteger(row.startPage)
        || typeof row.endPage !== 'number'
        || !Number.isInteger(row.endPage)
        || row.endPage < row.startPage
        || typeof row.taskDate !== 'string'
        || !row.taskDate
        || typeof row.isCompleted !== 'boolean') {
        throw new Error('Atanmış sayfa kilidi yanıtı geçersiz.');
      }
      return {
        taskId: row.taskId,
        studentId: row.studentId,
        resourceId,
        startPage: row.startPage,
        endPage: row.endPage,
        taskDate: row.taskDate,
        isCompleted: row.isCompleted,
      };
    });
  }

  override async update(id: string, updates: Partial<DailyTask>): Promise<DailyTask> {
    const row = extractOne(await request({action: 'task-update', id, data: dailyTaskWriteData(updates)}));
    if (!row) throw new Error('Supabase task update returned no row.');
    this.onMutationSuccess();
    return mapDailyTask(row);
  }

  override async delete(id: string): Promise<boolean> {
    await request({action: 'task-delete', id});
    this.onMutationSuccess();
    return true;
  }

  async getByStudentId(studentId: string): Promise<DailyTask[]> {
    return this.getAll((task) => task.studentId === studentId && !task.isDeleted);
  }

  async getByTeacherId(teacherId: string): Promise<DailyTask[]> {
    return this.getAll((task) => task.teacherId === teacherId && !task.isDeleted);
  }

  async getByWeeklyPlanId(weeklyPlanId: string): Promise<DailyTask[]> {
    return this.getAll((task) => task.weeklyPlanId === weeklyPlanId && !task.isDeleted);
  }

  async verifyTask(taskId: string, verifiedByUserId: string, note?: string): Promise<DailyTask> {
    return this.update(taskId, {
      verificationStatus: 'VERIFIED',
      verifiedBy: verifiedByUserId,
      verifiedAt: new Date().toISOString(),
      verificationNote: note ?? '',
    });
  }

  async rejectTask(taskId: string, rejectedByUserId: string, note?: string): Promise<DailyTask> {
    return this.update(taskId, {
      verificationStatus: 'REJECTED',
      verifiedBy: rejectedByUserId,
      verifiedAt: new Date().toISOString(),
      verificationNote: note ?? '',
    });
  }
}

class SupabaseStudyRecordRepository
  extends SupabaseRepository<StudyRecord>
  implements IStudyRecordRepository {
  constructor() {
    super('CalismaKayitlari', mapStudyRecord, []);
  }

  override async getAll(filter?: (item: StudyRecord) => boolean): Promise<StudyRecord[]> {
    const records = extractRows(await request({action: 'study-record-list'})).map(mapStudyRecord);
    return filter ? records.filter(filter) : records;
  }

  override async getById(id: string): Promise<StudyRecord | null> {
    const row = extractOne(await request({action: 'study-record-get', id}));
    return row ? mapStudyRecord(row) : null;
  }

  override async create(item: Omit<StudyRecord, 'id'> & {id?: string}): Promise<StudyRecord> {
    const row = extractOne(await request({action: 'study-record-create', data: toRemoteData(item)}));
    if (!row) throw new Error('Supabase returned no created study record.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return mapStudyRecord(row);
  }

  override async update(id: string, updates: Partial<StudyRecord>): Promise<StudyRecord> {
    const row = extractOne(await request({
      action: 'study-record-update',
      id,
      data: toRemoteData(updates),
    }));
    if (!row) throw new Error('Supabase returned no updated study record.');
    this.invalidateReadCache();
    this.onMutationSuccess();
    return mapStudyRecord(row);
  }

  async getByDailyTaskId(dailyTaskId: string): Promise<StudyRecord | null> {
    return (await this.getAll((record) => record.dailyTaskId === dailyTaskId && !record.isDeleted))[0] ?? null;
  }

  async getByStudentId(studentId: string): Promise<StudyRecord[]> {
    return this.getAll((record) => record.studentId === studentId && !record.isDeleted);
  }

  override async delete(id: string): Promise<boolean> {
    await request({action: 'study-record-delete', id});
    this.invalidateReadCache();
    this.onMutationSuccess();
    return true;
  }
}

class SupabaseNotificationRepository
  extends SupabaseRepository<Notification>
  implements INotificationRepository {
  constructor() {
    super('Bildirimler', mapNotification, ['list', 'get', 'create', 'update']);
  }

  async getByUserId(userId: string): Promise<Notification[]> {
    return (await this.getAll((notification) => notification.userId === userId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async markAsRead(notificationId: string): Promise<boolean> {
    await this.update(notificationId, { isRead: true });
    return true;
  }

  async markAllAsRead(userId: string): Promise<boolean> {
    const unread = await this.getAllFresh((notification) => notification.userId === userId && !notification.isRead);
    if (unread.length === 0) return false;
    for (const notification of unread) {
      await this.update(notification.id, { isRead: true });
    }
    return true;
  }
}

class SupabaseAuditLogRepository
  extends SupabaseRepository<AuditLog>
  implements IAuditLogRepository {
  constructor() {
    // IslemKayitlari is an immutable audit trail: only appends are allowed.
    super('IslemKayitlari', mapAuditLog, ['list', 'get', 'create']);
  }

  async getRecentLogs(limit = 100): Promise<AuditLog[]> {
    return (await this.getAll())
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  async logAction(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog> {
    return this.create({
      ...log,
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * UygulamaAyarlari is keyed by `key` instead of `id`, so it talks to the Apps
 * Script API directly instead of reusing the id-based base repository.
 */
class SupabaseAppSettingsRepository implements IAppSettingsRepository {
  private cachedItems?: { expiresAt: number; items: AppSettingItem[] };
  private inFlightItems?: Promise<AppSettingItem[]>;
  private onMutationSuccess: () => void = () => undefined;

  async getAll(filter?: (item: AppSettingItem) => boolean): Promise<AppSettingItem[]> {
    const items = await this.getItems();
    return filter ? items.filter(filter) : items;
  }

  private async getItems(forceRefresh = false): Promise<AppSettingItem[]> {
    if (!forceRefresh && this.cachedItems && this.cachedItems.expiresAt > Date.now()) {
      return [...this.cachedItems.items];
    }
    if (this.inFlightItems) return this.inFlightItems.then((items) => [...items]);

    const requestPromise = request({ action: 'list', entity: 'UygulamaAyarlari' })
      .then((response) => extractRows(response).map(mapAppSetting));
    this.inFlightItems = requestPromise;
    try {
      const items = await requestPromise;
      this.cachedItems = { items: [...items], expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS };
      return [...items];
    } finally {
      if (this.inFlightItems === requestPromise) this.inFlightItems = undefined;
    }
  }

  async getById(key: string): Promise<AppSettingItem | null> {
    return (await this.getAll((item) => item.key === key))[0] ?? null;
  }

  async create(item: AppSettingItem & { id?: string }): Promise<AppSettingItem> {
    const row = extractOne(await request({
      action: 'create',
      entity: 'UygulamaAyarlari',
      data: toRemoteData({
        key: item.key,
        value: item.value,
        description: item.description,
        updatedAt: item.updatedAt,
      }),
    }));
    if (!row) throw new Error('Supabase yeni ayar kaydı döndürmedi.');
    this.cachedItems = undefined;
    this.onMutationSuccess();
    return mapAppSetting(row);
  }

  async update(key: string, updates: Partial<AppSettingItem>): Promise<AppSettingItem> {
    const row = extractOne(await request({
      action: 'update',
      entity: 'UygulamaAyarlari',
      id: key,
      data: toRemoteData({ ...updates, key }),
    }));
    if (!row) throw new Error('Supabase güncellenen ayar kaydını döndürmedi.');
    this.cachedItems = undefined;
    this.onMutationSuccess();
    return mapAppSetting(row);
  }

  async delete(_key: string): Promise<boolean> {
    throw new Error('UygulamaAyarlari için fiziksel silme kapalı. Bu model soft-delete desteklemiyor.');
  }

  async getValue(key: string, defaultValue = ''): Promise<string> {
    const item = await this.getById(key);
    return item?.value ?? defaultValue;
  }

  async setValue(key: string, value: string, description?: string): Promise<boolean> {
    const existing = await this.getById(key);
    const updatedAt = new Date().toISOString();
    if (existing) {
      await this.update(key, { value, description: description ?? existing.description, updatedAt });
      return true;
    }
    await this.create({ key, value, description, updatedAt });
    return true;
  }

  setMutationSuccessHandler(handler: () => void): void {
    this.onMutationSuccess = handler;
  }
}

export function extractRows(response: unknown): RemoteItem[] {
  if (Array.isArray(response)) return response.filter(isRemoteItem);
  if (!response || typeof response !== 'object') return [];

  // retired transport deployments may wrap list results as data, rows, values or
  // result. Accept the supported wrappers instead of silently treating a
  // successful response as an empty collection.
  const record = response as Record<string, unknown>;
  for (const key of ['data', 'rows', 'items', 'values', 'records', 'result']) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate.filter(isRemoteItem);
    if (candidate && typeof candidate === 'object') {
      const nestedRows = extractRows(candidate);
      if (nestedRows.length > 0) return nestedRows;
    }
  }
  return [];
}

function isRemoteItem(value: unknown): value is RemoteItem {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extractOne(response: unknown): RemoteItem | null {
  if (response && typeof response === 'object' && (response as { data?: unknown }).data && !Array.isArray((response as { data: unknown }).data)) {
    return (response as { data: RemoteItem }).data;
  }
  return response && typeof response === 'object' && !Array.isArray(response) ? response as RemoteItem : null;
}

function extractInitialSnapshot(response: unknown): SupabaseInitialSnapshot {
  const container = response && typeof response === 'object' && !Array.isArray(response)
    ? (response as { data?: unknown }).data
    : undefined;
  if (!container || typeof container !== 'object' || Array.isArray(container)) {
    throw new Error('Veri snapshot geçerli veri döndürmedi.');
  }
  const data = container as Record<string, unknown>;
  const collection = (key: string): RemoteItem[] => {
    const rows = data[key];
    if (!Array.isArray(rows)) throw new Error(`Veri snapshot ${key} listesini döndürmedi.`);
    return rows.filter(isRemoteItem);
  };
  return {
    organizations: collection('organizations').map(mapOrganization),
    users: collection('users').map(mapUser),
    studentProfiles: collection('studentProfiles').map(mapStudent),
    teacherProfiles: collection('teacherProfiles').map(mapTeacher),
    teacherClassRelations: collection('teacherClassRelations').map(mapTeacherClassRelation),
    classes: collection('classes').map(mapClass),
    subjects: collection('subjects').map(mapSubject),
    resources: collection('resources').map(mapResource),
    resourceTopics: collection('resourceTopics').map(mapResourceTopic),
    studentResources: Array.isArray(data.studentResources)
      ? data.studentResources.filter(isRemoteItem).map(mapStudentResource)
      : undefined,
  };
}

async function request(payload: ApiRequest): Promise<unknown> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch('/api/data', {
      cache: 'no-store',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      const contentType = response.headers.get('content-type') || 'content-type belirtilmedi';
      throw new Error(`Veri servisi geçerli JSON döndürmedi (HTTP ${response.status}; ${contentType}).`);
    }
    if (!response.ok || !parsed || typeof parsed !== 'object' || (parsed as { success?: unknown }).success === false) {
      const message = parsed && typeof parsed === 'object' && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : 'Veri isteği başarısız oldu.';
      throw new Error(message);
    }
    return parsed;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Veri isteği zaman aşımına uğradı.');
    }
    if (error instanceof TypeError) {
      throw new Error('Veri servisine ulaşılamadı.');
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function isClassResourceAssignment(value: unknown): value is ClassResourceAssignment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const assignment = value as Record<string, unknown>;
  return typeof assignment.id === 'string'
    && typeof assignment.organizationId === 'string'
    && typeof assignment.classId === 'string'
    && typeof assignment.resourceId === 'string'
    && (assignment.assignedBy === null || typeof assignment.assignedBy === 'string')
    && typeof assignment.isActive === 'boolean'
    && typeof assignment.assignedAt === 'string'
    && typeof assignment.createdAt === 'string'
    && typeof assignment.updatedAt === 'string';
}

class SupabaseClassResourceAssignmentRepository implements IClassResourceAssignmentRepository {
  private cachedRows?: {expiresAt: number; rows: ClassResourceAssignment[]};
  private inFlightRows?: Promise<ClassResourceAssignment[]>;
  private onMutationSuccess: () => void = () => undefined;

  setMutationSuccessHandler(handler: () => void): void {
    this.onMutationSuccess = handler;
  }

  async getAll(filter?: (item: ClassResourceAssignment) => boolean): Promise<ClassResourceAssignment[]> {
    if (this.cachedRows && this.cachedRows.expiresAt > Date.now()) {
      const rows = [...this.cachedRows.rows];
      return filter ? rows.filter(filter) : rows;
    }
    if (this.inFlightRows) {
      const rows = await this.inFlightRows;
      return filter ? rows.filter(filter) : [...rows];
    }

    const requestPromise = request({action: 'class-resource-assignment-list'})
      .then((response) => {
        const rows = extractRows(response);
        return rows.map((row) => {
          if (!isClassResourceAssignment(row)) throw new Error('Class resource assignment API returned an invalid record.');
          return row;
        });
      });
    this.inFlightRows = requestPromise;
    try {
      const rows = await requestPromise;
      this.cachedRows = {
        rows: [...rows],
        expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS,
      };
      return filter ? rows.filter(filter) : [...rows];
    } finally {
      if (this.inFlightRows === requestPromise) this.inFlightRows = undefined;
    }
  }

  async getById(id: string): Promise<ClassResourceAssignment | null> {
    return (await this.getAll()).find((assignment) => assignment.id === id) ?? null;
  }

  async create(
    item: Omit<ClassResourceAssignment, 'id'> & {id?: string},
  ): Promise<ClassResourceAssignment> {
    const response = await request({
      action: 'class-resource-assignment-create',
      data: {
        classId: item.classId,
        resourceId: item.resourceId,
      },
    });
    const row = extractOne(response);
    if (!isClassResourceAssignment(row)) {
      throw new Error('Class resource assignment API did not return a valid created record.');
    }
    this.invalidateReadCache();
    this.onMutationSuccess();
    return row;
  }

  async update(id: string, updates: Partial<ClassResourceAssignment>): Promise<ClassResourceAssignment> {
    const updateFields = Object.keys(updates);
    if (updates.isActive !== false || updateFields.some((field) => field !== 'isActive')) {
      throw new Error('Only class resource assignment deactivation is supported.');
    }
    const response = await request({
      action: 'class-resource-assignment-deactivate',
      data: {assignmentId: id},
    });
    const row = extractOne(response);
    if (!isClassResourceAssignment(row)) {
      throw new Error('Class resource assignment API did not return a valid deactivated record.');
    }
    this.invalidateReadCache();
    this.onMutationSuccess();
    return row;
  }

  async delete(_id: string): Promise<boolean> {
    throw new Error('Physical deletion of class resource assignments is not supported.');
  }

  private invalidateReadCache(): void {
    this.cachedRows = undefined;
  }
}

export class SupabaseDataStore implements IDataStore, IScopedSnapshotProvider {
  public classResourceAssignments: IClassResourceAssignmentRepository;
  public organizations: IOrganizationRepository;
  public users: IUserRepository;
  public studentProfiles: IStudentProfileRepository;
  public teacherProfiles: ITeacherProfileRepository;
  public teacherClassRelations: ITeacherClassRelationRepository;
  public classes: IClassRepository;
  public subjects: ISubjectRepository;
  public resources: IResourceRepository;
  public resourceTopics: IResourceTopicRepository;
  public studentResources: IStudentResourceRepository;
  public teacherStudentRelations: ITeacherStudentRelationRepository;
  public teacherResources: ITeacherResourceRepository;
  public studentCompletedPages: IStudentCompletedPageRepository;
  public weeklyPlans: IWeeklyPlanRepository;
  public dailyTasks: IDailyTaskRepository;
  public studyRecords: IStudyRecordRepository;
  public notifications: INotificationRepository;
  public auditLogs: IAuditLogRepository;
  public appSettings: IAppSettingsRepository;

  async dataManagementPreview(
    operation: DataManagementOperation,
    options: { teacherId?: string; studentId?: string; relationId?: string; studentIds?: string[] } = {},
  ): Promise<DataManagementPreview> {
    const response = await request({
      action: 'data-management-preview',
      entity: operation === 'STUDENT_RESOURCE_ASSIGNMENTS'
        ? 'OgrenciKaynakAtamalari'
        : operation === 'STUDENT_DEACTIVATE' || operation === 'STUDENT_PASSWORD_RESET'
          ? 'Ogrenciler'
        : operation === 'TEACHER_ARCHIVE' || operation === 'TEACHER_PASSWORD_RESET'
          ? 'Ogretmenler'
          : 'OgretmenOgrenciIliskileri',
      data: { operation, ...options },
    });
    return extractOne(response) as unknown as DataManagementPreview;
  }

  async dataManagementExecute(
    operation: DataManagementOperation,
    confirmation: string,
    planToken: string,
    options: { teacherId?: string; studentId?: string; relationId?: string; studentIds?: string[] } = {},
  ): Promise<DataManagementResult> {
    const response = await request({
      action: 'data-management-execute',
      entity: operation === 'STUDENT_RESOURCE_ASSIGNMENTS'
        ? 'OgrenciKaynakAtamalari'
        : operation === 'STUDENT_DEACTIVATE' || operation === 'STUDENT_PASSWORD_RESET'
          ? 'Ogrenciler'
        : operation === 'TEACHER_ARCHIVE' || operation === 'TEACHER_PASSWORD_RESET'
          ? 'Ogretmenler'
          : 'OgretmenOgrenciIliskileri',
      data: { operation, ...options, confirmation, planToken },
    });
    return extractOne(response) as unknown as DataManagementResult;
  }
  private readonly fallback: LocalStorageDataStore;
  private initialSnapshotCache?: { scopeKey: string; expiresAt: number; snapshot: SupabaseInitialSnapshot };
  private initialSnapshotInFlight?: { scopeKey: string; promise: Promise<SupabaseInitialSnapshot> };
  private sessionRevision = 0;
  private teacherClassMutationRevision = 0;
  resetSessionCaches(): void {
    this.sessionRevision++;
    this.invalidateSnapshotCaches();
    this.initialSnapshotInFlight = undefined;
    this.scopedSnapshotInFlight = undefined;
  }
  private scopedSnapshotCache?: { scopeKey: string; expiresAt: number; snapshot: SupabaseScopedSnapshot };
  private scopedSnapshotInFlight?: {
    scopeKey: string;
    revision: number;
    promise: Promise<SupabaseScopedSnapshot>;
  };
  private scopedSnapshotRevision = 0;

  constructor(fallback: LocalStorageDataStore) {
    this.fallback = fallback;
    this.classResourceAssignments = new SupabaseClassResourceAssignmentRepository();
    this.organizations = new SupabaseOrganizationRepository();
    this.users = new SupabaseUserRepository();
    this.studentProfiles = new SupabaseStudentRepository();
    this.teacherProfiles = new SupabaseTeacherRepository();
    this.teacherClassRelations = new SupabaseTeacherClassRelationRepository();
    this.classes = new SupabaseClassRepository();
    this.subjects = new SupabaseSubjectRepository();
    this.resources = new SupabaseResourceRepository();
    this.resourceTopics = new SupabaseResourceTopicRepository();
    this.studentResources = new SupabaseStudentResourceRepository();
    this.teacherStudentRelations = new SupabaseTeacherStudentRelationRepository();
    this.teacherResources = new SupabaseTeacherResourceRepository();
    this.studentCompletedPages = new SupabaseStudentCompletedPageRepository();
    this.weeklyPlans = new SupabaseWeeklyPlanRepository();
    this.dailyTasks = new SupabaseDailyTaskRepository();
    this.studyRecords = new SupabaseStudyRecordRepository();
    this.notifications = new SupabaseNotificationRepository();
    this.auditLogs = new SupabaseAuditLogRepository();
    this.appSettings = new SupabaseAppSettingsRepository();
    const repositories = [
      this.organizations,
      this.users,
      this.studentProfiles,
      this.teacherProfiles,
      this.teacherClassRelations,
      this.classes,
      this.subjects,
      this.resources,
      this.resourceTopics,
      this.studentResources,
      this.teacherStudentRelations,
      this.teacherResources,
      this.classResourceAssignments,
      this.studentCompletedPages,
      this.weeklyPlans,
      this.dailyTasks,
      this.studyRecords,
      this.notifications,
      this.auditLogs,
    ];
    repositories.forEach((repository) => {
      (repository as unknown as SupabaseRepository<object>).setMutationSuccessHandler(() => this.invalidateSnapshotCaches());
    });
    this.appSettings.setMutationSuccessHandler(() => this.invalidateSnapshotCaches());
    (this.teacherClassRelations as SupabaseTeacherClassRelationRepository).setMutationSuccessHandler(() => {
      this.teacherClassMutationRevision++;
      this.invalidateSnapshotCaches();
      this.initialSnapshotInFlight = undefined;
      this.scopedSnapshotInFlight = undefined;
    });
  }

  async getScopedSnapshot(
    scope: DataStoreScope,
    options: {forceRefresh?: boolean} = {},
  ): Promise<SupabaseScopedSnapshot> {
    const scopeKey = buildScopedSnapshotKey(scope);
    const snapshotRevision = this.scopedSnapshotRevision;
    if (!options.forceRefresh && this.scopedSnapshotCache
      && this.scopedSnapshotCache.scopeKey === scopeKey
      && this.scopedSnapshotCache.expiresAt > Date.now()) {
      return cloneScopedSnapshot(this.scopedSnapshotCache.snapshot);
    }
    if (this.scopedSnapshotInFlight?.scopeKey === scopeKey
      && this.scopedSnapshotInFlight.revision === snapshotRevision) {
      return this.scopedSnapshotInFlight.promise.then(cloneScopedSnapshot);
    }

    const revision = this.sessionRevision;
    const teacherClassRevision = this.teacherClassMutationRevision;
    const snapshotRequest = request({ action: 'scopedSnapshot', scope }).then((response) => {
      if (revision !== this.sessionRevision) throw new Error('Session changed.');
      assertSnapshotScope(response, scope);
      return extractScopedSnapshot(response);
    });
    this.scopedSnapshotInFlight = {scopeKey, revision: snapshotRevision, promise: snapshotRequest};
    try {
      const snapshot = await snapshotRequest;
      if (revision !== this.sessionRevision) throw new Error('Session changed.');
      if (snapshotRevision !== this.scopedSnapshotRevision) {
        return this.getScopedSnapshot(scope);
      }
      if (teacherClassRevision === this.teacherClassMutationRevision) this.scopedSnapshotCache = {
        scopeKey,
        snapshot: cloneScopedSnapshot(snapshot),
        expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS,
      };
      return cloneScopedSnapshot(snapshot);
    } finally {
      if (this.scopedSnapshotInFlight?.promise === snapshotRequest) this.scopedSnapshotInFlight = undefined;
    }
  }

  private invalidateSnapshotCaches(): void {
    this.initialSnapshotCache = undefined;
    this.scopedSnapshotCache = undefined;
    this.scopedSnapshotRevision++;
  }
  async getInitialSnapshot(scope?: DataStoreScope): Promise<SupabaseInitialSnapshot> {
    const scopeKey = sessionScopeKey(scope);
    if (this.initialSnapshotCache?.scopeKey === scopeKey && this.initialSnapshotCache.expiresAt > Date.now()) {
      return cloneInitialSnapshot(this.initialSnapshotCache.snapshot);
    }
    if (this.initialSnapshotInFlight?.scopeKey === scopeKey) {
      return this.initialSnapshotInFlight.promise.then(cloneInitialSnapshot);
    }
    const revision = this.sessionRevision;
    const teacherClassRevision = this.teacherClassMutationRevision;
    const promise = request({ action: 'snapshot', scope }).then((response) => {
      if (revision !== this.sessionRevision) throw new Error('Session changed.');
      if (scope) assertSnapshotScope(response, scope);
      return extractInitialSnapshot(response);
    });
    this.initialSnapshotInFlight = {scopeKey, promise};
    try {
      const snapshot = await promise;
      if (teacherClassRevision === this.teacherClassMutationRevision) {
        this.initialSnapshotCache = {scopeKey, snapshot: cloneInitialSnapshot(snapshot), expiresAt: Date.now() + SUPABASE_READ_CACHE_TTL_MS};
      }
      return cloneInitialSnapshot(snapshot);
    } finally {
      if (this.initialSnapshotInFlight?.promise === promise) this.initialSnapshotInFlight = undefined;
    }
  }

  async isReady(): Promise<boolean> { return true; }
  async sync(): Promise<{ success: boolean; syncedAt: string }> {
    return { success: true, syncedAt: new Date().toISOString() };
  }
  async resetToInitial(): Promise<boolean> { return this.fallback.resetToInitial(); }
}

function cloneInitialSnapshot(snapshot: SupabaseInitialSnapshot): SupabaseInitialSnapshot {
  return {
    organizations: [...snapshot.organizations],
    users: [...snapshot.users],
    studentProfiles: [...snapshot.studentProfiles],
    teacherProfiles: [...snapshot.teacherProfiles],
    teacherClassRelations: [...snapshot.teacherClassRelations],
    classes: [...snapshot.classes],
    subjects: [...snapshot.subjects],
    resources: [...snapshot.resources],
    resourceTopics: [...snapshot.resourceTopics],
    studentResources: snapshot.studentResources ? [...snapshot.studentResources] : undefined,
  };
}

/**
 * Reads the role-scoped Bootstrap V3 payload. A partially filled payload (for
 * example the audit log for a student) is accepted and defaulted to an empty
 * collection, while a missing container is rejected so the caller can keep the
 * last known good cache instead of wiping role data.
 */
function extractScopedSnapshot(response: unknown): SupabaseScopedSnapshot {
  const container = response && typeof response === 'object' && !Array.isArray(response)
    ? (response as { data?: unknown }).data
    : undefined;
  if (!container || typeof container !== 'object' || Array.isArray(container)) {
    throw new Error('Supabase rol bazlı özeti geçerli veri döndürmedi.');
  }
  const data = container as Record<string, unknown>;
  const rows = (key: string): RemoteItem[] => Array.isArray(data[key])
    ? (data[key] as unknown[]).filter(isRemoteItem)
    : [];
  const rawClassResourceAssignments = data.classResourceAssignments;
  if (rawClassResourceAssignments !== undefined && !Array.isArray(rawClassResourceAssignments)) {
    throw new Error('Supabase scoped snapshot returned an invalid class resource assignment list.');
  }
  const rawTeacherClassRelations = data.teacherClassRelations;
  if (rawTeacherClassRelations !== undefined && !Array.isArray(rawTeacherClassRelations)) {
    throw new Error('Supabase scoped snapshot returned an invalid teacher class relation list.');
  }
  const classResourceAssignments: ClassResourceAssignment[] = [];
  for (const row of (rawClassResourceAssignments ?? []) as unknown[]) {
    if (!isClassResourceAssignment(row)) {
      throw new Error('Supabase scoped snapshot returned an invalid class resource assignment.');
    }
    classResourceAssignments.push(row);
  }
  const teacherClassRelations: TeacherClassRelation[] = [];
  for (const row of (rawTeacherClassRelations ?? []) as unknown[]) {
    if (!isRemoteItem(row)
      || typeof row.id !== 'string'
      || typeof row.teacherId !== 'string'
      || typeof row.classId !== 'string'
      || typeof row.subjectId !== 'string') {
      throw new Error('Supabase scoped snapshot returned an invalid teacher class relation.');
    }
    teacherClassRelations.push(mapTeacherClassRelation(row));
  }
  return {
    ...(data.completedPagesSource === 'SUPABASE' ? {completedPagesSource: 'SUPABASE' as const} : {}),
    teacherStudentRelations: rows('teacherStudentRelations').map(mapTeacherStudentRelation),
    classResourceAssignments,
    ...(rawTeacherClassRelations !== undefined ? {teacherClassRelations} : {}),
    teacherResources: rows('teacherResources').map(mapTeacherResource),
    studentCompletedPages: rows('studentCompletedPages').map(mapCompletedPage),
    weeklyPlans: rows('weeklyPlans').map(mapWeeklyPlan),
    dailyTasks: rows('dailyTasks').map(mapDailyTask),
    classTaskExemptions: rows('classTaskExemptions').map(mapClassTaskExemption),
    studyRecords: rows('studyRecords').map(mapStudyRecord),
    notifications: rows('notifications').map(mapNotification),
    auditLogs: rows('auditLogs').map(mapAuditLog),
    appSettings: rows('appSettings').map(mapAppSetting),
  };
}

function cloneScopedSnapshot(snapshot: SupabaseScopedSnapshot): SupabaseScopedSnapshot {
  return {
    ...(snapshot.completedPagesSource === 'SUPABASE' ? {completedPagesSource: 'SUPABASE' as const} : {}),
    classResourceAssignments: [...(snapshot.classResourceAssignments ?? [])],
    ...(snapshot.teacherClassRelations !== undefined
      ? {teacherClassRelations: [...snapshot.teacherClassRelations]}
      : {}),
    teacherStudentRelations: [...snapshot.teacherStudentRelations],
    teacherResources: [...snapshot.teacherResources],
    studentCompletedPages: [...snapshot.studentCompletedPages],
    weeklyPlans: [...snapshot.weeklyPlans],
    dailyTasks: [...snapshot.dailyTasks],
    classTaskExemptions: [...(snapshot.classTaskExemptions ?? [])],
    studyRecords: [...snapshot.studyRecords],
    notifications: [...snapshot.notifications],
    auditLogs: [...snapshot.auditLogs],
    appSettings: [...snapshot.appSettings],
  };
}
