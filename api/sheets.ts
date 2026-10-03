import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {createActorAssertion} from './_lib/actorAssertion.js';
import {
  createClassResourceAssignment,
  deactivateClassResourceAssignment,
  listClassResourceAssignments,
} from './_lib/classResourceAssignments.js';
import {
  createTeacherClassRelation,
  deleteTeacherClassRelation,
  listAuthorizedTeacherClassRelations,
} from './_lib/teacherClassRelations.js';
import {
  createTeacherStudentRelation,
  deactivateTeacherStudentRelation,
  executeTeacherStudentRelationCleanup,
  getAuthorizedTeacherStudentScope,
  listAuthorizedTeacherStudentRelations,
  previewTeacherStudentRelationCleanup,
  updateTeacherStudentRelation,
} from './_lib/supabaseTeacherStudentRelations.js';
import {
  diagnoseSupabaseActor,
  requireSupabaseActor,
  requireSupabaseAdminActor,
  SupabaseActorAuthenticationError,
} from './_lib/supabaseActor.js';
import {readResources} from './_lib/supabaseResourcesRepository.js';
import {archiveResource, createResource, softDeleteResource, updateResource} from './_lib/supabaseResourcesRepository.js';
import {readResourceTopics} from './_lib/supabaseResourceTopicsRepository.js';
import {readSubjects} from './_lib/supabaseSubjectsRepository.js';
import {createResourceTopic, deleteResourceTopic, updateResourceTopic} from './_lib/supabaseResourceTopicsRepository.js';
import {
  archiveTeacher,
  createTeacher,
  listArchivedTeachers,
  previewTeacherArchive,
  reactivateTeacher,
  readTeacherDirectory,
  readTeacherProfiles,
  updateTeacher,
} from './_lib/supabaseTeachersRepository.js';
import {
  assignTeacherResource,
  deactivateTeacherResourceAssignment,
  getTeacherResourceAssignment,
  listTeacherResourceAssignments,
} from './_lib/supabaseTeacherResourceAssignments.js';
import {
  createStudentResourceBatch,
  deleteStudentResourceAssignment,
  executeStudentResourceAssignmentCleanup,
  listAuthorizedStudentResourceAssignments,
  previewStudentResourceAssignmentCleanup,
  updateStudentResourceAssignment,
} from './_lib/studentResourceAssignments.js';
import {hashPbkdf2Password} from './_lib/authCrypto.js';
import {diagnoseTeacherSchema} from './_lib/teacherSchemaDiagnostic.js';
import {runAuthCredentialMigrationPreflight} from './_lib/authCredentialMigrationPreflight.js';
import {
  createSupabaseDailyTask,
  getSupabaseDailyTask,
  listSupabaseDailyTasks,
  softDeleteSupabaseDailyTask,
  SupabaseDailyTaskError,
  updateSupabaseDailyTask,
} from './_lib/supabaseDailyTasksRepository.js';
import {
  createSupabaseStudyRecord,
  getSupabaseStudyRecord,
  listSupabaseStudyRecords,
  softDeleteSupabaseStudyRecord,
  SupabaseStudyRecordError,
  updateSupabaseStudyRecord,
} from './_lib/supabaseStudyRecordsRepository.js';
import {
  listSupabaseCompletedPages,
  recomputeSupabaseCompletedPages,
} from './_lib/supabaseCompletedPagesRepository.js';
import {
  createSupabaseNotification,
  listSupabaseNotifications,
  markAllSupabaseNotificationsRead,
  markSupabaseNotificationRead,
  SupabaseNotificationError,
} from './_lib/supabaseNotificationsRepository.js';
import {
  createSupabaseWeeklyPlan,
  deleteSupabaseWeeklyPlan,
  getSupabaseWeeklyPlan,
  listSupabaseWeeklyPlans,
  SupabaseWeeklyPlanError,
  updateSupabaseWeeklyPlan,
} from './_lib/supabaseWeeklyPlansRepository.js';
import {
  appendSupabaseAuditLog,
  getSupabaseAuditLog,
  listSupabaseAuditLogs,
  SupabaseAuditLogError,
} from './_lib/supabaseAuditLogsRepository.js';
import {createSupabaseClass, ClassCreationError, listSupabaseClasses} from './_lib/supabaseClassesRepository.js';
import {listSupabaseOrganizations} from './_lib/supabaseOrganizationsRepository.js';
import {updateSupabaseStudentProfile, StudentCreationRequestError} from './_lib/supabaseStudentsRepository.js';
import {readSnapshotDirectory} from './_lib/supabaseDirectoryRepository.js';
import {normalizeSupabaseRole} from './_lib/supabaseRole.js';

type VercelRequest = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> };
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOm2HJzz8qXPW8XeM9zJDubo3qgzyw0vW0gSW-Y9WIktn99GkclK3Ko9eWXjfu_v18/exec';
const SHEETS_REQUEST_TIMEOUT_MS = 15_000;
const ALLOWED_ENTITIES = new Set([
  'Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Ogretmenler', 'Siniflar', 'Dersler',
  'OgretmenSinifIliskileri', 'Kaynaklar', 'KaynakKonulari',
  'OgretmenKaynakAtamalari', 'OgrenciKaynakAtamalari', 'TamamlananSayfalar',
  'HaftalikPlanlar', 'Gorevler', 'CalismaKayitlari', 'Bildirimler', 'IslemKayitlari',
  'UygulamaAyarlari',
]);
const PROTECTED_ADMIN_USER_IDS = new Set(['admin-nuri-kara', 'user-admin-kurum']);
const DATA_MANAGEMENT_OPERATIONS = new Set([
  'STUDENT_RESOURCE_ASSIGNMENTS',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER',
  'INSTITUTIONAL_RELATIONS_ALL',
  'INSTITUTIONAL_RELATION_BY_ID',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS',
  'TEACHER_ARCHIVE',
]);
const DATA_MANAGEMENT_CONFIRMATIONS: Record<string, string> = {
  STUDENT_RESOURCE_ASSIGNMENTS: 'KAYNAK ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_BY_TEACHER: 'ÖĞRENCİ ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_ALL: 'TÜM KURUMSAL ATAMALARI TEMİZLE',
  INSTITUTIONAL_RELATION_BY_ID: 'TEK KURUMSAL ATAMAYI KALDIR',
  INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: 'SEÇİLİ KURUMSAL ATAMALARI KALDIR',
  TEACHER_ARCHIVE: 'ÖĞRETMENİ ARŞİVLE',
};
const CLASS_RESOURCE_ASSIGNMENT_ACTIONS = new Set([
  'class-resource-assignment-list',
  'class-resource-assignment-create',
  'class-resource-assignment-deactivate',
]);
const STUDENT_RESOURCE_ASSIGNMENT_ACTIONS = new Set(['student-resource-batch-create']);
const TEACHER_CLASS_RELATION_ACTIONS = new Set([
  'teacher-class-relation-create',
  'teacher-class-relation-delete',
]);
const TEACHER_STUDENT_RELATION_ACTIONS = new Set([
  'teacher-student-relation-list',
  'teacher-student-relation-create',
  'teacher-student-relation-update',
  'teacher-student-relation-deactivate',
  'teacher-student-relation-delete',
]);
const SUPABASE_WRITE_ACTIONS = new Set([
  'supabase-teacher-create',
  'supabase-teacher-archive',
  'supabase-teacher-reactivate',
  'supabase-teacher-update',
  'supabase-resource-create',
  'supabase-resource-archive',
  'supabase-resource-delete',
  'supabase-resource-update',
  'supabase-resource-topic-create',
  'supabase-resource-topic-update',
  'supabase-resource-topic-delete',
  'supabase-class-create',
  'supabase-student-profile-update',
]);
const SUPABASE_TEACHER_READ_ACTIONS = new Set(['supabase-teacher-archived-list']);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Google Sheets servisine bağlanılamadı.';
}
function upstreamErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const record = payload as Record<string, unknown>;
  for (const key of ['error', 'message', 'details']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = upstreamErrorMessage(value);
      if (nested) return nested;
    }
  }
  return undefined;
}

function omitPasswordHash(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitPasswordHash);
  if (!value || typeof value !== 'object') return value;
  const sensitiveKeys = new Set([
    'password', 'passwordHash', 'password_hash', 'passwordSalt', 'password_salt',
    'auth_credentials', 'authCredentials', 'credential', 'credentials',
    'accessToken', 'refreshToken', 'apiToken', 'token', 'tokens',
    'secret', 'sessionSecret', 'resetSecret', 'resetToken',
  ]);
  const safeRecord = Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !sensitiveKeys.has(key))
  );
  return Object.fromEntries(
    Object.entries(safeRecord).map(([key, nestedValue]) => [key, omitPasswordHash(nestedValue)])
  );
}

function classResourceAssignmentErrorResponse(error: unknown, res: VercelResponse) {
  if (error instanceof SupabaseActorAuthenticationError) {
    return res.status(403).json({success: false, error: 'Bu işlem için yetkili aktif bir hesap gerekir.'});
  }

  const message = error instanceof Error ? error.message : '';
  if (message.startsWith('An active assignment already exists')) {
    return res.status(409).json({success: false, error: 'Bu sınıf ve kaynak için aktif atama zaten mevcut.'});
  }
  if (
    message.includes('was not found in the ADMIN')
    || message.startsWith('Active class resource assignment was not found')
  ) {
    return res.status(404).json({success: false, error: 'Sınıf kaynak ataması veya hedef kayıt bulunamadı.'});
  }
  if (
    message === 'classId is required.'
    || message === 'resourceId is required.'
    || message === 'assignmentId is required.'
    || message.startsWith('Inactive classes')
    || message.startsWith('Inactive or deleted resources')
  ) {
    return res.status(400).json({success: false, error: 'Geçersiz veya etkin olmayan kaynak atama hedefi.'});
  }
  return res.status(500).json({success: false, error: 'Sınıf kaynak atama işlemi tamamlanamadı.'});
}

function teacherClassRelationErrorResponse(error: unknown, res: VercelResponse) {
  if (error instanceof SupabaseActorAuthenticationError) {
    return res.status(403).json({success: false, error: 'Bu işlem için aktif bir ADMIN hesabı gerekir.'});
  }
  const message = error instanceof Error ? error.message : '';
  if (message.startsWith('Teacher is already assigned')) {
    return res.status(409).json({success: false, error: 'Bu öğretmen bu sınıfa zaten atanmış.'});
  }
  if (message.includes('was not found in the ADMIN')) {
    return res.status(404).json({success: false, error: 'Öğretmen-sınıf ilişkisi veya hedef kayıt bulunamadı.'});
  }
  if (
    message === 'teacherId is required.'
    || message === 'classId is required.'
    || message === 'subjectId is required.'
    || message === 'relationId is required.'
    || message.startsWith('Inactive classes')
    || message.startsWith('Teacher can only be assigned')
  ) {
    return res.status(400).json({success: false, error: 'Geçersiz öğretmen-sınıf atama hedefi.'});
  }
  return res.status(500).json({success: false, error: 'Öğretmen-sınıf ilişkisi işlemi tamamlanamadı.'});
}

async function readSupabaseInitialSnapshot(actorId: string) {
  const actor = await requireSupabaseActor(actorId);
  const [
    teacherDirectory,
    directory,
    teacherClassRelations,
    studentResources,
    classes,
    organizations,
    subjects,
    resources,
    resourceTopics,
  ] = await Promise.all([
    readTeacherDirectory(actor),
    readSnapshotDirectory(actor),
    listAuthorizedTeacherClassRelations(actorId),
    listAuthorizedStudentResourceAssignments(actorId),
    listSupabaseClasses(actorId),
    listSupabaseOrganizations(actorId),
    readSubjects(actorId),
    readResources(actorId),
    readResourceTopics(actorId),
  ]);
  const organization = actor.organizationId.trim().toLowerCase();
  return {
    scope: {
      userId: actorId,
      role: normalizeSupabaseRole(actor.role)?.userRole,
      organizationId: organization === 'org-1' ? 'kurum-1' : organization,
    },
    organizations,
    users: [...directory.users, ...teacherDirectory.users],
    studentProfiles: directory.studentProfiles,
    teacherProfiles: teacherDirectory.teacherProfiles,
    teacherClassRelations: teacherClassRelations ?? [],
    classes,
    subjects,
    resources,
    resourceTopics,
    studentResources,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Yalnızca POST istekleri desteklenir.' });
  }

  let body: Record<string, unknown>;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as Record<string, unknown>;
  } catch {
    return res.status(400).json({ success: false, error: 'İstek gövdesi geçerli JSON değil.' });
  }
  const specialAction = body && typeof body === 'object' && !Array.isArray(body)
    ? body.action
    : undefined;
  const actorId = await requireCompletedPasswordChange(req, res);
  if (!actorId) return;
  if (body.entity === 'IslemKayitlari') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (specialAction === 'list') {
        return res.status(200).json({success: true, data: await listSupabaseAuditLogs(actorId)});
      }
      if (specialAction === 'get') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Audit log id is required.'});
        }
        return res.status(200).json({success: true, data: await getSupabaseAuditLog(actorId, body.id)});
      }
      if (specialAction === 'create') {
        return res.status(200).json({success: true, data: await appendSupabaseAuditLog(actorId, body.data)});
      }
      return res.status(405).json({success: false, error: 'Audit logs are append-only.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      if (error instanceof SupabaseAuditLogError) {
        return res.status(error.status).json({success: false, error: error.message});
      }
      console.error('SUPABASE_AUDIT_LOG_REQUEST_FAILED');
      return res.status(502).json({success: false, error: 'Supabase audit log operation failed.'});
    }
  }
  if (body.entity === 'HaftalikPlanlar') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (specialAction === 'list') {
        return res.status(200).json({success: true, data: await listSupabaseWeeklyPlans(actorId)});
      }
      if (specialAction === 'get') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Weekly plan id is required.'});
        }
        return res.status(200).json({success: true, data: await getSupabaseWeeklyPlan(actorId, body.id)});
      }
      if (specialAction === 'create') {
        return res.status(200).json({success: true, data: await createSupabaseWeeklyPlan(actorId, body.data)});
      }
      if (specialAction === 'update') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Weekly plan id is required.'});
        }
        return res.status(200).json({
          success: true,
          data: await updateSupabaseWeeklyPlan(actorId, body.id, body.data),
        });
      }
      if (specialAction === 'delete') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Weekly plan id is required.'});
        }
        return res.status(200).json({
          success: true,
          data: await deleteSupabaseWeeklyPlan(actorId, body.id),
        });
      }
      return res.status(400).json({success: false, error: 'Unsupported weekly plan action.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      if (error instanceof SupabaseWeeklyPlanError) {
        return res.status(error.status).json({success: false, error: error.message});
      }
      console.error('SUPABASE_WEEKLY_PLAN_REQUEST_FAILED');
      return res.status(502).json({success: false, error: 'Supabase weekly plan operation failed.'});
    }
  }
  if (specialAction === 'snapshot') {
    try {
      return res.status(200).json({success: true, data: await readSupabaseInitialSnapshot(actorId)});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
    }
  }
  if (specialAction === 'scopedSnapshot') {
    // scopedSnapshot is fully Supabase-only: this branch returns before any
    // Google Sheets / Apps Script token, actor-assertion, or fetch setup
    // code runs. It must never read GOOGLE_SHEETS_API_TOKEN /
    // GOOGLE_SHEETS_API_URL, call createActorAssertion, call fetch(), or
    // parse or merge an Apps Script response.
    const requestedScope = body.scope as {userId?: string} | undefined;
    if (requestedScope && requestedScope.userId !== actorId) {
      return res.status(409).json({success: false, error: 'Session scope changed.'});
    }
    let authorizedTeacherClassRelations: Awaited<ReturnType<typeof listAuthorizedTeacherClassRelations>>;
    try {
      authorizedTeacherClassRelations = await listAuthorizedTeacherClassRelations(actorId);
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teacher class relations read failed.'});
    }

    let teacherStudentRelations: Awaited<ReturnType<typeof listAuthorizedTeacherStudentRelations>>;
    let authorizedClassResourceAssignments: Awaited<ReturnType<typeof listClassResourceAssignments>>;
    let authorizedTeacherResourceAssignments: Awaited<ReturnType<typeof listTeacherResourceAssignments>>;
    try {
      const actor = await requireSupabaseActor(actorId);
      const teacherStudentScope = await getAuthorizedTeacherStudentScope(actor);
      teacherStudentRelations = teacherStudentScope.relations;
      authorizedClassResourceAssignments = await listClassResourceAssignments(actorId);
      authorizedTeacherResourceAssignments = await listTeacherResourceAssignments(actorId);
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teacher-student relations read failed.'});
    }

    let scopedWeeklyPlans: Awaited<ReturnType<typeof listSupabaseWeeklyPlans>>;
    let scopedAuditLogs: Awaited<ReturnType<typeof listSupabaseAuditLogs>>;
    let scopedTasks: Awaited<ReturnType<typeof listSupabaseDailyTasks>>;
    let scopedStudyRecords: Awaited<ReturnType<typeof listSupabaseStudyRecords>>;
    let scopedCompletedPages: Awaited<ReturnType<typeof listSupabaseCompletedPages>>;
    let scopedNotificationResult: {notifications?: Awaited<ReturnType<typeof listSupabaseNotifications>>; failed?: boolean};
    try {
      [
        scopedWeeklyPlans,
        scopedAuditLogs,
        scopedTasks,
        scopedStudyRecords,
        scopedCompletedPages,
        scopedNotificationResult,
      ] = await Promise.all([
        listSupabaseWeeklyPlans(actorId),
        listSupabaseAuditLogs(actorId),
        listSupabaseDailyTasks(actorId),
        listSupabaseStudyRecords(actorId),
        listSupabaseCompletedPages(actorId),
        listSupabaseNotifications(actorId)
          .then((notifications) => ({notifications}))
          .catch(() => ({notifications: undefined, failed: true})),
      ]);
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Rol bazlı özet verisi okunamadı.'});
    }
    if (scopedNotificationResult.failed) {
      console.error('SCOPED_SNAPSHOT_READ_FAILED');
      return res.status(502).json({success: false, error: 'Rol bazlı özet verisi okunamadı.'});
    }

    return res.status(200).json({
      success: true,
      data: {
        teacherStudentRelations: (teacherStudentRelations ?? []).filter((relation) => relation.isActive),
        teacherClassRelations: authorizedTeacherClassRelations ?? [],
        classResourceAssignments: authorizedClassResourceAssignments ?? [],
        teacherResources: authorizedTeacherResourceAssignments ?? [],
        dailyTasks: scopedTasks ?? [],
        studyRecords: scopedStudyRecords ?? [],
        studentCompletedPages: scopedCompletedPages ?? [],
        completedPagesSource: 'SUPABASE',
        notifications: scopedNotificationResult.notifications ?? [],
        appSettings: [],
        weeklyPlans: scopedWeeklyPlans ?? [],
        auditLogs: scopedAuditLogs ?? [],
      },
    });
  }
  if (typeof specialAction === 'string' && SUPABASE_TEACHER_READ_ACTIONS.has(specialAction)) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.status(200).json({
        success: true,
        data: await listArchivedTeachers(actorId),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için aktif bir ADMIN hesabı gerekir.'});
      }
      console.error('SUPABASE_ARCHIVED_TEACHERS_READ_FAILED', error);
      return res.status(502).json({success: false, error: 'Arşivlenen öğretmenler okunamadı.'});
    }
  }
  if (typeof specialAction === 'string' && specialAction.startsWith('task-')) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (specialAction === 'task-list') {
        return res.status(200).json({success: true, data: await listSupabaseDailyTasks(actorId)});
      }
      if (specialAction === 'task-get') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Task id is required.'});
        }
        return res.status(200).json({success: true, data: await getSupabaseDailyTask(actorId, body.id)});
      }
      if (specialAction === 'task-create') {
        return res.status(200).json({success: true, data: await createSupabaseDailyTask(actorId, body.data)});
      }
      if (specialAction === 'task-update') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Task id is required.'});
        }
        return res.status(200).json({
          success: true,
          data: await updateSupabaseDailyTask(actorId, body.id, body.data),
        });
      }
      if (specialAction === 'task-delete') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Task id is required.'});
        }
        await softDeleteSupabaseDailyTask(actorId, body.id);
        return res.status(200).json({success: true, data: {id: body.id, deleted: true}});
      }
      return res.status(400).json({success: false, error: 'Unsupported task action.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      if (error instanceof SupabaseDailyTaskError) {
        return res.status(error.status).json({success: false, error: error.message});
      }
      console.error('SUPABASE_DAILY_TASK_REQUEST_FAILED');
      return res.status(502).json({success: false, error: 'Supabase task operation failed.'});
    }
  }
  if (typeof specialAction === 'string' && specialAction.startsWith('study-record-')) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (specialAction === 'study-record-list') {
        return res.status(200).json({success: true, data: await listSupabaseStudyRecords(actorId)});
      }
      if (specialAction === 'study-record-get') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Study record id is required.'});
        }
        return res.status(200).json({success: true, data: await getSupabaseStudyRecord(actorId, body.id)});
      }
      if (specialAction === 'study-record-create') {
        const record = await createSupabaseStudyRecord(actorId, body.data);
        if (record.resourceId) {
          await recomputeSupabaseCompletedPages(actorId, record.studentId, record.resourceId);
        }
        return res.status(200).json({success: true, data: record});
      }
      if (specialAction === 'study-record-update') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Study record id is required.'});
        }
        const record = await updateSupabaseStudyRecord(actorId, body.id, body.data);
        if (record.resourceId) {
          await recomputeSupabaseCompletedPages(actorId, record.studentId, record.resourceId);
        }
        return res.status(200).json({success: true, data: record});
      }
      if (specialAction === 'study-record-delete') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'Study record id is required.'});
        }
        const record = await getSupabaseStudyRecord(actorId, body.id);
        await softDeleteSupabaseStudyRecord(actorId, body.id);
        if (record.resourceId) {
          await recomputeSupabaseCompletedPages(actorId, record.studentId, record.resourceId);
        }
        return res.status(200).json({success: true, data: {id: body.id, deleted: true}});
      }
      return res.status(400).json({success: false, error: 'Unsupported study record action.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      if (error instanceof SupabaseStudyRecordError) {
        return res.status(error.status).json({success: false, error: error.message});
      }
      console.error('SUPABASE_STUDY_RECORD_REQUEST_FAILED');
      return res.status(502).json({success: false, error: 'Supabase study record operation failed.'});
    }
  }
  if (specialAction === 'completed-page-list') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.status(200).json({
        success: true,
        data: await listSupabaseCompletedPages(actorId),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      console.error('SUPABASE_COMPLETED_PAGE_READ_FAILED');
      return res.status(502).json({success: false, error: 'Supabase completed pages read failed.'});
    }
  }
  if (typeof specialAction === 'string' && specialAction.startsWith('notification-')) {
    res.setHeader('Cache-Control', 'no-store');
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    try {
      if (specialAction === 'notification-list') {
        return res.status(200).json({success: true, data: await listSupabaseNotifications(actorId)});
      }
      if (specialAction === 'notification-create') {
        if (typeof data.userId !== 'string' || typeof data.title !== 'string' || typeof data.type !== 'string') {
          return res.status(400).json({success: false, error: 'userId, title ve type zorunludur.'});
        }
        const notification = await createSupabaseNotification(actorId, {
          userId: data.userId,
          title: data.title,
          message: typeof data.message === 'string' ? data.message : undefined,
          type: data.type,
        });
        return res.status(200).json({success: true, data: notification});
      }
      if (specialAction === 'notification-mark-read') {
        if (typeof data.notificationId !== 'string' || !data.notificationId.trim()) {
          return res.status(400).json({success: false, error: 'notificationId zorunludur.'});
        }
        const notification = await markSupabaseNotificationRead(actorId, data.notificationId);
        return res.status(200).json({success: true, data: notification});
      }
      if (specialAction === 'notification-mark-all-read') {
        const updatedCount = await markAllSupabaseNotificationsRead(actorId);
        return res.status(200).json({success: true, data: {updatedCount}});
      }
      return res.status(400).json({success: false, error: 'Unsupported notification action.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'An active authenticated account is required.'});
      }
      if (error instanceof SupabaseNotificationError) {
        return res.status(error.status).json({success: false, error: error.message});
      }
      console.error('SUPABASE_NOTIFICATION_REQUEST_FAILED');
      return res.status(502).json({success: false, error: 'Supabase notification operation failed.'});
    }
  }
  if (body.entity === 'Gorevler') {
    return res.status(410).json({
      success: false,
      error: 'Google Sheets task access is retired; use the Supabase task API.',
    });
  }
  if (body.entity === 'CalismaKayitlari') {
    return res.status(410).json({
      success: false,
      error: 'Google Sheets study record access is retired; use the Supabase study record API.',
    });
  }
  if (body.entity === 'TamamlananSayfalar') {
    return res.status(410).json({
      success: false,
      error: 'Google Sheets completed page access is retired; use the Supabase completed page API.',
    });
  }
  if (body.entity === 'Bildirimler') {
    return res.status(410).json({
      success: false,
      error: 'Google Sheets notification access is retired; use the Supabase notification API.',
    });
  }
  if (body.entity === 'UygulamaAyarlari') {
    return res.status(410).json({
      success: false,
      error: 'App settings Sheets access has been retired; no runtime caller remains for this path.',
    });
  }
  if (specialAction === 'authCredentialMigrationDiagnostic') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await requireSupabaseAdminActor(actorId);
      return res.status(200).json(await runAuthCredentialMigrationPreflight());
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu tanılama için ADMIN yetkisi gerekir.'});
      }
      return res.status(503).json({success: false, error: 'Credential preflight çalıştırılamadı.'});
    }
  }
  if (specialAction === 'actorDiagnostic') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.status(200).json(await diagnoseSupabaseActor(actorId));
    } catch {
      return res.status(503).json({success: false, error: 'Actor tanılaması yapılamadı.'});
    }
  }
  if (specialAction === 'teacherSchemaDiagnostic') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.status(200).json({
        success: true,
        diagnostic: await diagnoseTeacherSchema(actorId),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu tanılama için ADMIN yetkisi gerekir.'});
      }
      return res.status(503).json({success: false, error: 'Öğretmen şema tanılaması yapılamadı.'});
    }
  }
  if (typeof specialAction === 'string' && TEACHER_CLASS_RELATION_ACTIONS.has(specialAction)) {
    res.setHeader('Cache-Control', 'no-store');

    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    try {
      if (specialAction === 'teacher-class-relation-create') {
        if (
          typeof data.teacherId !== 'string'
          || !data.teacherId.trim()
          || typeof data.classId !== 'string'
          || !data.classId.trim()
          || typeof data.subjectId !== 'string'
          || !data.subjectId.trim()
        ) {
          return res.status(400).json({success: false, error: 'teacherId, classId ve subjectId zorunludur.'});
        }
        const relation = await createTeacherClassRelation(actorId, {
          teacherId: data.teacherId,
          classId: data.classId,
          subjectId: data.subjectId,
        });
        return res.status(200).json({success: true, data: relation});
      }

      if (typeof data.relationId !== 'string' || !data.relationId.trim()) {
        return res.status(400).json({success: false, error: 'relationId zorunludur.'});
      }
      const relation = await deleteTeacherClassRelation(actorId, data.relationId);
      return res.status(200).json({success: true, data: relation});
    } catch (error) {
      return teacherClassRelationErrorResponse(error, res);
    }
  }
  if (typeof specialAction === 'string' && TEACHER_STUDENT_RELATION_ACTIONS.has(specialAction)) {
    res.setHeader('Cache-Control', 'no-store');
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    try {
      if (specialAction === 'teacher-student-relation-list') {
        return res.status(200).json({
          success: true,
          data: await listAuthorizedTeacherStudentRelations(actorId),
        });
      }
      if (specialAction === 'teacher-student-relation-create') {
        if (typeof data.teacherId !== 'string' || typeof data.studentId !== 'string'
          || (data.relationType !== 'PRIVATE_TUTOR' && data.relationType !== 'INSTITUTIONAL')) {
          return res.status(400).json({success: false, error: 'teacherId, studentId ve geçerli relationType zorunludur.'});
        }
        const relation = await createTeacherStudentRelation(actorId, {
          teacherId: data.teacherId,
          studentId: data.studentId,
          relationType: data.relationType,
        });
        return res.status(200).json({success: true, data: relation});
      }
      if (typeof data.relationId !== 'string' || !data.relationId.trim()) {
        return res.status(400).json({success: false, error: 'relationId zorunludur.'});
      }
      if (specialAction === 'teacher-student-relation-deactivate'
        || specialAction === 'teacher-student-relation-delete') {
        return res.status(200).json({
          success: true,
          data: await deactivateTeacherStudentRelation(actorId, data.relationId),
        });
      }
      const updates: {isActive?: boolean; relationType?: 'PRIVATE_TUTOR' | 'INSTITUTIONAL'} = {};
      if (data.isActive !== undefined) {
        if (typeof data.isActive !== 'boolean') {
          return res.status(400).json({success: false, error: 'isActive boolean olmalıdır.'});
        }
        updates.isActive = data.isActive;
      }
      if (data.relationType !== undefined) {
        if (data.relationType !== 'PRIVATE_TUTOR' && data.relationType !== 'INSTITUTIONAL') {
          return res.status(400).json({success: false, error: 'relationType geçersiz.'});
        }
        updates.relationType = data.relationType;
      }
      return res.status(200).json({
        success: true,
        data: await updateTeacherStudentRelation(actorId, data.relationId, updates),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes('already exists')) {
        return res.status(409).json({success: false, error: 'Bu öğretmen-öğrenci ilişkisi zaten mevcut.'});
      }
      if (message.includes('was not found')) {
        return res.status(404).json({success: false, error: 'Öğretmen-öğrenci ilişkisi veya hedef kayıt bulunamadı.'});
      }
      return res.status(502).json({success: false, error: 'Supabase öğretmen-öğrenci ilişkisi işlemi tamamlanamadı.'});
    }
  }
  if (typeof specialAction === 'string' && STUDENT_RESOURCE_ASSIGNMENT_ACTIONS.has(specialAction)) {
    res.setHeader('Cache-Control', 'no-store');

    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    if (
      typeof data.resourceId !== 'string'
      || !data.resourceId.trim()
      || !Array.isArray(data.studentIds)
      || !data.studentIds.every((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      || !data.assignment
      || typeof data.assignment !== 'object'
      || Array.isArray(data.assignment)
    ) {
      return res.status(400).json({success: false, error: 'resourceId, studentIds ve assignment zorunludur.'});
    }

    const assignment = data.assignment as Record<string, unknown>;
    if (typeof assignment.assignedStartPage !== 'number' || typeof assignment.assignedEndPage !== 'number') {
      return res.status(400).json({success: false, error: 'Atanan başlangıç ve bitiş sayfaları zorunludur.'});
    }
    if (
      (assignment.targetDate !== undefined && assignment.targetDate !== null && typeof assignment.targetDate !== 'string')
      || (assignment.dailyQuestionTarget !== undefined
        && assignment.dailyQuestionTarget !== null
        && typeof assignment.dailyQuestionTarget !== 'number')
      || (assignment.description !== undefined && assignment.description !== null && typeof assignment.description !== 'string')
    ) {
      return res.status(400).json({success: false, error: 'Geçersiz kişisel atama bilgisi.'});
    }
    try {
      const result = await createStudentResourceBatch(actorId, {
        resourceId: data.resourceId,
        studentIds: data.studentIds,
        assignment: {
          assignedStartPage: assignment.assignedStartPage,
          assignedEndPage: assignment.assignedEndPage,
          targetDate: typeof assignment.targetDate === 'string' ? assignment.targetDate : undefined,
          dailyQuestionTarget: typeof assignment.dailyQuestionTarget === 'number'
            ? assignment.dailyQuestionTarget
            : undefined,
          description: typeof assignment.description === 'string' ? assignment.description : undefined,
        },
      });
      await Promise.all(result.createdAssignments.map((assignment) =>
        recomputeSupabaseCompletedPages(actorId, assignment.studentId, assignment.resourceId)));
      return res.status(200).json({success: true, data: result});
    } catch (error) {
      if (
        error instanceof SupabaseActorAuthenticationError
        || (error instanceof Error && error.message === 'ADMIN role required.')
      ) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes("was not found in the ADMIN's organization")) {
        return res.status(404).json({success: false, error: 'Öğrenci veya kaynak kurumda bulunamadı.'});
      }
      if (message.includes('is required') || message.includes('must be') || message.includes('valid assigned')) {
        return res.status(400).json({success: false, error: 'Geçersiz öğrenci kaynak atama bilgisi.'});
      }
      return res.status(502).json({success: false, error: 'Öğrenci kaynak atama işlemi tamamlanamadı.'});
    }
  }
  if (
    body.entity === 'OgretmenKaynakAtamalari'
    && ['list', 'get', 'create', 'update', 'delete'].includes(String(body.action))
  ) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (body.action === 'list') {
        return res.status(200).json({
          success: true,
          data: await listTeacherResourceAssignments(actorId),
        });
      }
      if (body.action === 'get') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'assignmentId is required.'});
        }
        return res.status(200).json({
          success: true,
          data: await getTeacherResourceAssignment(actorId, body.id),
        });
      }
      if (body.action === 'create') {
        const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
          ? body.data as Record<string, unknown>
          : {};
        if (
          typeof data.teacherId !== 'string'
          || !data.teacherId.trim()
          || typeof data.resourceId !== 'string'
          || !data.resourceId.trim()
        ) {
          return res.status(400).json({success: false, error: 'teacherId and resourceId are required.'});
        }
        return res.status(200).json({
          success: true,
          data: await assignTeacherResource(actorId, {
            teacherId: data.teacherId,
            resourceId: data.resourceId,
          }),
        });
      }
      if (body.action === 'update') {
        const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
          ? body.data as Record<string, unknown>
          : {};
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'assignmentId is required.'});
        }
        if (
          data.isActive !== false
          || Object.keys(data).some((key) => key !== 'isActive' && key !== 'updatedAt')
          || (data.updatedAt !== undefined && typeof data.updatedAt !== 'string')
        ) {
          return res.status(400).json({success: false, error: 'Only assignment deactivation is supported.'});
        }
        return res.status(200).json({
          success: true,
          data: await deactivateTeacherResourceAssignment(actorId, body.id),
        });
      }
      return res.status(405).json({
        success: false,
        error: 'Physical deletion of teacher resource assignments is not supported.',
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için yetkili aktif bir hesap gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes('was not found')) {
        return res.status(404).json({success: false, error: 'Öğretmen kaynak ataması veya hedef kayıt bulunamadı.'});
      }
      if (
        message.includes('is required')
        || message.includes('cannot receive')
        || message.includes('cannot be assigned')
        || message.includes('only be assigned')
      ) {
        return res.status(400).json({success: false, error: 'Geçersiz öğretmen kaynak atama bilgisi.'});
      }
      return res.status(502).json({success: false, error: 'Supabase öğretmen kaynak ataması işlemi tamamlanamadı.'});
    }
  }
  if (
    typeof specialAction === 'string'
    && (CLASS_RESOURCE_ASSIGNMENT_ACTIONS.has(specialAction) || SUPABASE_WRITE_ACTIONS.has(specialAction))
  ) {
    if (typeof specialAction === 'string' && SUPABASE_WRITE_ACTIONS.has(specialAction)) {
      res.setHeader('Cache-Control', 'no-store');
      const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? body.data as Record<string, unknown> : {};
      try {
        const adminActor = await requireSupabaseAdminActor(actorId);
        if (specialAction === 'supabase-teacher-reactivate') {
          if (typeof data.teacherId !== 'string' || !data.teacherId.trim()) {
            return res.status(400).json({success: false, error: 'teacherId zorunludur.'});
          }
          const restored = await reactivateTeacher(actorId, data.teacherId);
          return res.status(200).json({success: true, data: restored});
        }
        if (specialAction === 'supabase-teacher-create') {
          if (
            typeof data.email !== 'string'
            || typeof data.fullName !== 'string'
            || typeof data.initialPassword !== 'string'
          ) {
            return res.status(400).json({success: false, error: 'email, fullName ve initialPassword zorunludur.'});
          }
          const teacher = await createTeacher(actorId, {
            email: data.email,
            fullName: data.fullName,
            passwordHash: hashPbkdf2Password(data.initialPassword),
            branchSubjectId: typeof data.branchSubjectId === 'string' ? data.branchSubjectId : undefined,
          });
          return res.status(200).json({
            success: true,
            data: {
              teacher,
              user: {
                id: teacher.userId,
                email: data.email,
                fullName: data.fullName,
                role: 'TEACHER',
                organizationId: adminActor.organizationId,
                isActive: true,
                mustChangePassword: true,
              },
            },
          });
        }
        if (specialAction === 'supabase-teacher-archive') {
          if (typeof data.teacherId !== 'string' || !data.teacherId.trim()) {
            return res.status(400).json({success: false, error: 'teacherId zorunludur.'});
          }
          await archiveTeacher(actorId, data.teacherId);
          return res.status(200).json({success: true, data: {teacherId: data.teacherId, archived: true}});
        }
        if (specialAction === 'supabase-teacher-update') {
          if (typeof data.teacherId !== 'string' || !data.teacherId.trim()) {
            return res.status(400).json({success: false, error: 'teacherId zorunludur.'});
          }
          const branchSubjectId = data.branchSubjectId;
          if (branchSubjectId !== null && typeof branchSubjectId !== 'string') {
            return res.status(400).json({success: false, error: 'branchSubjectId geçersiz.'});
          }
          const normalizedBranchSubjectId = branchSubjectId === null ? null : String(branchSubjectId);
          const teacher = await updateTeacher(actorId, data.teacherId, {
            branchSubjectId: normalizedBranchSubjectId,
          });
          return res.status(200).json({success: true, data: {teacher}});
        }
        if (specialAction === 'supabase-resource-create') {
          if (
            typeof data.subjectId !== 'string'
            || typeof data.title !== 'string'
            || typeof data.publisher !== 'string'
            || typeof data.totalPages !== 'number'
          ) {
            return res.status(400).json({success: false, error: 'subjectId, title, publisher ve totalPages zorunludur.'});
          }
          const resource = await createResource(actorId, {
            subjectId: data.subjectId,
            title: data.title,
            publisher: data.publisher,
            totalPages: data.totalPages,
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
          });
          const topics = Array.isArray(data.topics) ? data.topics : [];
          const createdTopics = [];
          for (const topic of topics) {
            if (!topic || typeof topic !== 'object' || Array.isArray(topic)) {
              return res.status(400).json({success: false, error: 'Geçersiz resource topic.'});
            }
            const row = topic as Record<string, unknown>;
            if (
              typeof row.title !== 'string'
              || typeof row.startPage !== 'number'
              || typeof row.endPage !== 'number'
              || typeof row.orderIndex !== 'number'
            ) {
              return res.status(400).json({success: false, error: 'Geçersiz resource topic.'});
            }
            createdTopics.push(await createResourceTopic(actorId, {
              resourceId: resource.id,
              title: row.title,
              startPage: row.startPage,
              endPage: row.endPage,
              orderIndex: row.orderIndex,
            }));
          }
          return res.status(200).json({success: true, data: {resource, topics: createdTopics}});
        }
        if (specialAction === 'supabase-resource-update') {
          if (typeof data.resourceId !== 'string' || !data.resourceId.trim()) {
            return res.status(400).json({success: false, error: 'resourceId zorunludur.'});
          }
          const resource = await updateResource(actorId, data.resourceId, {
            subjectId: typeof data.subjectId === 'string' ? data.subjectId : undefined,
            title: typeof data.title === 'string' ? data.title : undefined,
            publisher: typeof data.publisher === 'string' ? data.publisher : undefined,
            totalPages: typeof data.totalPages === 'number' ? data.totalPages : undefined,
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
          });
          return res.status(200).json({success: true, data: {resource}});
        }
        if (specialAction === 'supabase-resource-archive') {
          if (typeof data.resourceId !== 'string' || !data.resourceId.trim()) {
            return res.status(400).json({success: false, error: 'resourceId zorunludur.'});
          }
          const resource = await archiveResource(actorId, data.resourceId);
          return res.status(200).json({success: true, data: {resource}});
        }
        if (specialAction === 'supabase-resource-topic-create') {
          if (typeof data.resourceId !== 'string' || typeof data.title !== 'string'
            || typeof data.startPage !== 'number' || typeof data.endPage !== 'number') {
            return res.status(400).json({success: false, error: 'resourceId, title, startPage ve endPage zorunludur.'});
          }
          const topic = await createResourceTopic(actorId, {
            resourceId: data.resourceId,
            title: data.title,
            startPage: data.startPage,
            endPage: data.endPage,
            orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 1,
          });
          return res.status(200).json({success: true, data: {topic}});
        }
        if (specialAction === 'supabase-resource-topic-update') {
          if (typeof data.topicId !== 'string' || !data.topicId.trim()) {
            return res.status(400).json({success: false, error: 'topicId zorunludur.'});
          }
          const topic = await updateResourceTopic(actorId, data.topicId, {
            title: typeof data.title === 'string' ? data.title : undefined,
            startPage: typeof data.startPage === 'number' ? data.startPage : undefined,
            endPage: typeof data.endPage === 'number' ? data.endPage : undefined,
          });
          return res.status(200).json({success: true, data: {topic}});
        }
        if (specialAction === 'supabase-resource-topic-delete') {
          if (typeof data.topicId !== 'string' || !data.topicId.trim()) {
            return res.status(400).json({success: false, error: 'topicId zorunludur.'});
          }
          await deleteResourceTopic(actorId, data.topicId);
          return res.status(200).json({success: true, data: {topicId: data.topicId, deleted: true}});
        }
        if (specialAction === 'supabase-class-create') {
          if (typeof data.name !== 'string' || typeof data.gradeLevel !== 'number') {
            return res.status(400).json({success: false, error: 'name ve gradeLevel zorunludur.'});
          }
          const createdClass = await createSupabaseClass(actorId, {
            name: data.name,
            gradeLevel: data.gradeLevel,
            academicYear: typeof data.academicYear === 'string' ? data.academicYear : '',
          });
          return res.status(200).json({success: true, data: {class: createdClass}});
        }
        if (specialAction === 'supabase-student-profile-update') {
          if (typeof data.studentId !== 'string' || !data.studentId.trim()) {
            return res.status(400).json({success: false, error: 'studentId zorunludur.'});
          }
          const unsupportedFields = Object.keys(data).filter((key) =>
            key !== 'studentId'
            && key !== 'classId'
            && key !== 'studentNumber'
            && key !== 'phone'
            && key !== 'parentPhone'
            && key !== 'notes');
          if (unsupportedFields.length > 0) {
            return res.status(400).json({
              success: false,
              error: `Desteklenmeyen öğrenci profil alanları: ${unsupportedFields.join(', ')}.`,
            });
          }
          for (const key of ['phone', 'parentPhone', 'notes'] as const) {
            if (data[key] !== undefined && data[key] !== null && typeof data[key] !== 'string') {
              return res.status(400).json({success: false, error: `${key} geçersiz.`});
            }
          }
          const updated = await updateSupabaseStudentProfile(actorId, data.studentId, {
            classId: data.classId === null ? null : typeof data.classId === 'string' ? data.classId : undefined,
            studentNumber: typeof data.studentNumber === 'string' ? data.studentNumber : undefined,
            phone: data.phone === null ? null : typeof data.phone === 'string' ? data.phone : undefined,
            parentPhone: data.parentPhone === null
              ? null
              : typeof data.parentPhone === 'string' ? data.parentPhone : undefined,
            notes: data.notes === null ? null : typeof data.notes === 'string' ? data.notes : undefined,
          });
          return res.status(200).json({success: true, data: updated});
        }
        if (typeof data.resourceId !== 'string' || !data.resourceId.trim()) {
          return res.status(400).json({success: false, error: 'resourceId zorunludur.'});
        }
        await softDeleteResource(actorId, data.resourceId);
        return res.status(200).json({success: true, data: {resourceId: data.resourceId, deleted: true, archived: true}});
      } catch (error) {
        if (
          error instanceof SupabaseActorAuthenticationError
          || (error instanceof Error && error.message === 'ADMIN role required.')
        ) {
          return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
        }
        if (error instanceof ClassCreationError || error instanceof StudentCreationRequestError) {
          return res.status(error.statusCode).json({success: false, error: error.message});
        }
        const message = error instanceof Error ? error.message : '';
        if (message.includes('Resource was not found')) {
          return res.status(404).json({success: false, error: 'Kaynak bulunamadı.'});
        }
        if (message === 'Deleted resources cannot be archived.') {
          return res.status(409).json({success: false, error: 'Silinmiş kaynak arşivlenemez.'});
        }
        return res.status(502).json({success: false, error: 'Supabase write işlemi tamamlanamadı.'});
      }
    }
    res.setHeader('Cache-Control', 'no-store');

    try {
      if (specialAction === 'class-resource-assignment-list') {
        const assignments = await listClassResourceAssignments(actorId);
        return res.status(200).json({success: true, data: assignments});
      }

      const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? body.data as Record<string, unknown>
        : {};
      if (specialAction === 'class-resource-assignment-create') {
        if (
          typeof data.classId !== 'string'
          || !data.classId.trim()
          || typeof data.resourceId !== 'string'
          || !data.resourceId.trim()
        ) {
          return res.status(400).json({success: false, error: 'classId ve resourceId zorunludur.'});
        }
        const assignment = await createClassResourceAssignment(actorId, {
          classId: data.classId,
          resourceId: data.resourceId,
        });
        return res.status(200).json({success: true, data: assignment});
      }

      if (typeof data.assignmentId !== 'string' || !data.assignmentId.trim()) {
        return res.status(400).json({success: false, error: 'assignmentId zorunludur.'});
      }
      const assignment = await deactivateClassResourceAssignment(actorId, data.assignmentId);
      return res.status(200).json({success: true, data: assignment});
    } catch (error) {
      return classResourceAssignmentErrorResponse(error, res);
    }
  }

  const isSnapshotRequest =
    body?.action === 'snapshot' || body?.action === 'scopedSnapshot';
  const isDataManagementRequest =
    body?.action === 'data-management-preview' || body?.action === 'data-management-execute';
  const operation = body?.data && typeof body.data === 'object' && !Array.isArray(body.data)
    ? String((body.data as Record<string, unknown>).operation || '')
    : '';
  const managementData = body?.data && typeof body.data === 'object' && !Array.isArray(body.data)
    ? body.data as Record<string, unknown>
    : {};
  if (body.action === 'data-management-execute' && operation === 'TEACHER_ARCHIVE') {
    return res.status(410).json({
      success: false,
      error: 'Eski öğretmen arşiv yürütme işlemi artık desteklenmiyor.',
    });
  }
  if (isDataManagementRequest && !DATA_MANAGEMENT_OPERATIONS.has(operation)) {
    return res.status(400).json({ success: false, error: 'Geçersiz veri yönetimi işlemi.' });
  }
  if (isDataManagementRequest) {
    const expectedEntity = operation === 'STUDENT_RESOURCE_ASSIGNMENTS'
      ? 'OgrenciKaynakAtamalari'
      : operation === 'TEACHER_ARCHIVE' ? 'Ogretmenler' : 'OgretmenOgrenciIliskileri';
    if (body.entity !== expectedEntity) {
      return res.status(400).json({ success: false, error: 'Veri yönetimi entity eşleşmiyor.' });
    }
  }
  if (body?.action === 'data-management-execute'
    && String(managementData.confirmation || '') !== DATA_MANAGEMENT_CONFIRMATIONS[operation]) {
    return res.status(400).json({ success: false, error: 'Onay metni hatalı.' });
  }
  if (body.action === 'data-management-preview' && operation === 'TEACHER_ARCHIVE') {
    res.setHeader('Cache-Control', 'no-store');
    if (typeof managementData.teacherId !== 'string' || !managementData.teacherId.trim()) {
      return res.status(400).json({success: false, error: 'teacherId zorunludur.'});
    }
    try {
      return res.status(200).json({
        success: true,
        data: await previewTeacherArchive(actorId, managementData.teacherId),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes("was not found in the ADMIN's organization")) {
        return res.status(404).json({success: false, error: 'Öğretmen bulunamadı.'});
      }
      if (message.includes('Only active teachers')) {
        return res.status(400).json({success: false, error: 'Yalnızca aktif öğretmenler arşivlenebilir.'});
      }
      console.error('SUPABASE_TEACHER_ARCHIVE_PREVIEW_FAILED');
      return res.status(502).json({success: false, error: 'Supabase öğretmen arşiv önizlemesi alınamadı.'});
    }
  }
  if (isDataManagementRequest && operation === 'STUDENT_RESOURCE_ASSIGNMENTS') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (body.action === 'data-management-preview') {
        return res.status(200).json({
          success: true,
          data: await previewStudentResourceAssignmentCleanup(actorId),
        });
      }
      return res.status(200).json({
        success: true,
        data: await executeStudentResourceAssignmentCleanup(
          actorId,
          String(managementData.confirmation || ''),
          String(managementData.planToken || ''),
        ),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes('stale')) {
        return res.status(409).json({success: false, error: 'Önizleme güncel değil; yeniden önizleme alın.'});
      }
      if (message.includes('Confirmation')) {
        return res.status(400).json({success: false, error: 'Onay metni hatalı.'});
      }
      return res.status(502).json({success: false, error: 'Supabase kaynak ataması temizleme işlemi tamamlanamadı.'});
    }
  }
  if (operation.startsWith('INSTITUTIONAL_RELATION')) {
    res.setHeader('Cache-Control', 'no-store');
    if (managementData.studentIds !== undefined
      && (!Array.isArray(managementData.studentIds)
        || !managementData.studentIds.every((id): id is string => typeof id === 'string'))) {
      return res.status(400).json({success: false, error: 'studentIds geçersiz.'});
    }
    const options = {
      teacherId: typeof managementData.teacherId === 'string' ? managementData.teacherId : undefined,
      relationId: typeof managementData.relationId === 'string' ? managementData.relationId : undefined,
      studentIds: managementData.studentIds as string[] | undefined,
    };
    const relationOperation = operation as
      | 'INSTITUTIONAL_RELATIONS_BY_TEACHER'
      | 'INSTITUTIONAL_RELATIONS_ALL'
      | 'INSTITUTIONAL_RELATION_BY_ID'
      | 'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS';
    try {
      if (body.action === 'data-management-preview') {
        return res.status(200).json({
          success: true,
          data: await previewTeacherStudentRelationCleanup(actorId, relationOperation, options),
        });
      }
      return res.status(200).json({
        success: true,
        data: await executeTeacherStudentRelationCleanup(
          actorId,
          relationOperation,
          String(managementData.confirmation || ''),
          String(managementData.planToken || ''),
          options,
        ),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes('stale')) {
        return res.status(409).json({success: false, error: 'Önizleme güncel değil; yeniden önizleme alın.'});
      }
      if (message.includes('not found')) {
        return res.status(404).json({success: false, error: 'İlişki veya öğretmen bulunamadı.'});
      }
      if (message.includes('required') || message.includes('invalid')) {
        return res.status(400).json({success: false, error: 'İlişki temizleme isteği geçersiz.'});
      }
      return res.status(502).json({success: false, error: 'Supabase ilişki temizleme işlemi tamamlanamadı.'});
    }
  }
  if (!body || typeof body !== 'object' || (!isSnapshotRequest && !isDataManagementRequest && (typeof body.entity !== 'string' || !ALLOWED_ENTITIES.has(body.entity as typeof ALLOWED_ENTITIES extends Set<infer T> ? T : never)))) {
    return res.status(400).json({ success: false, error: 'Geçersiz veya desteklenmeyen entity.' });
  }

  if (body.entity === 'Kullanicilar' && body.action === 'delete' && PROTECTED_ADMIN_USER_IDS.has(String(body.id))) {
    return res.status(403).json({ success: false, error: 'Ana kurum yöneticisi hesabı silinemez.' });
  }

  const requestedScope = body.scope as {userId?: string} | undefined;
  if (requestedScope && requestedScope.userId !== actorId) return res.status(409).json({success: false, error: 'Session scope changed.'});
  res.setHeader('Cache-Control', 'no-store');

  if (body.entity === 'Kaynaklar' && (body.action === 'list' || body.action === 'get')) {
    if (body.action === 'get' && (typeof body.id !== 'string' || !body.id.trim())) {
      return res.status(400).json({success: false, error: 'resourceId is required.'});
    }
    try {
      const resources = await readResources(actorId, body.action === 'get' ? body.id as string : undefined);
      return res.status(200).json({success: true, data: body.action === 'get' ? resources[0] ?? null : resources});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Resources read failed.'});
    }
  }

  if (body.entity === 'KaynakKonulari' && (body.action === 'list' || body.action === 'get')) {
    if (body.action === 'get' && (typeof body.id !== 'string' || !body.id.trim())) {
      return res.status(400).json({success: false, error: 'resourceTopicId is required.'});
    }
    try {
      const topics = await readResourceTopics(actorId, body.action === 'get' ? body.id as string : undefined);
      return res.status(200).json({success: true, data: body.action === 'get' ? topics[0] ?? null : topics});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Resource topics read failed.'});
    }
  }

  if (body.entity === 'Ogretmenler' && (body.action === 'list' || body.action === 'get')) {
    if (body.action === 'get' && (typeof body.id !== 'string' || !body.id.trim())) {
      return res.status(400).json({success: false, error: 'teacherId is required.'});
    }
    let actor;
    try {
      actor = await requireSupabaseActor(actorId);
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teachers read failed.'});
    }
    try {
      const teachers = await readTeacherProfiles(actor, body.action === 'get' ? body.id as string : undefined);
      return res.status(200).json({
        success: true,
        data: body.action === 'get' ? teachers[0] ?? null : teachers,
      });
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teachers read failed.'});
    }
  }

  if (body.entity === 'Ogretmenler'
    && (body.action === 'create' || body.action === 'update' || body.action === 'delete')) {
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    try {
      const adminActor = await requireSupabaseAdminActor(actorId);
      if (body.action === 'create') {
        if (
          typeof data.email !== 'string'
          || typeof data.fullName !== 'string'
          || typeof data.initialPassword !== 'string'
        ) {
          return res.status(400).json({
            success: false,
            error: 'email, fullName ve initialPassword zorunludur.',
          });
        }
        const teacher = await createTeacher(actorId, {
          email: data.email,
          fullName: data.fullName,
          passwordHash: hashPbkdf2Password(data.initialPassword),
          branchSubjectId: typeof data.branchSubjectId === 'string' ? data.branchSubjectId : undefined,
        });
        return res.status(200).json({
          success: true,
          data: {
            teacher,
            user: {
              id: teacher.userId,
              email: data.email,
              fullName: data.fullName,
              role: 'TEACHER',
              organizationId: adminActor.organizationId,
              isActive: true,
              mustChangePassword: true,
            },
          },
        });
      }
      if (typeof body.id !== 'string' || !body.id.trim()) {
        return res.status(400).json({success: false, error: 'teacherId zorunludur.'});
      }
      if (body.action === 'update') {
        const branchSubjectId = data.branchSubjectId;
        if (branchSubjectId !== null && typeof branchSubjectId !== 'string') {
          return res.status(400).json({success: false, error: 'branchSubjectId geçersiz.'});
        }
        const normalizedBranchSubjectId = branchSubjectId === null ? null : String(branchSubjectId);
        const teacher = await updateTeacher(actorId, body.id, {
          branchSubjectId: normalizedBranchSubjectId,
        });
        return res.status(200).json({success: true, data: teacher});
      }
      await archiveTeacher(actorId, body.id);
      return res.status(200).json({success: true, data: {teacherId: body.id, archived: true}});
    } catch (error) {
      if (
        error instanceof SupabaseActorAuthenticationError
        || (error instanceof Error && error.message === 'ADMIN role required.')
      ) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes("was not found in the ADMIN's organization")) {
        return res.status(404).json({success: false, error: 'Öğretmen bulunamadı.'});
      }
      if (message.includes('required') || message.includes('Only active') || message.includes('Subject was not found')) {
        return res.status(400).json({success: false, error: 'Geçersiz öğretmen bilgisi.'});
      }
      return res.status(502).json({success: false, error: 'Supabase öğretmen işlemi tamamlanamadı.'});
    }
  }

  if (body.entity === 'OgretmenSinifIliskileri' && (body.action === 'list' || body.action === 'get')) {
    if (body.action === 'get' && (typeof body.id !== 'string' || !body.id.trim())) {
      return res.status(400).json({success: false, error: 'relationId is required.'});
    }
    try {
      const relations = await listAuthorizedTeacherClassRelations(actorId) ?? [];
      return res.status(200).json({
        success: true,
        data: body.action === 'get' ? relations.find((relation) => relation.id === body.id) ?? null : relations,
      });
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teacher class relations read failed.'});
    }
  }

  if (body.entity === 'OgretmenSinifIliskileri'
    && (body.action === 'create' || body.action === 'update' || body.action === 'delete')) {
    return res.status(400).json({
      success: false,
      error: 'Öğretmen-sınıf ilişkileri için Supabase relation işlemi kullanılmalıdır.',
    });
  }

  if (body.entity === 'OgrenciKaynakAtamalari') {
    res.setHeader('Cache-Control', 'no-store');
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data as Record<string, unknown>
      : {};
    try {
      if (body.action === 'list' || body.action === 'get') {
        if (body.action === 'get' && (typeof body.id !== 'string' || !body.id.trim())) {
          return res.status(400).json({success: false, error: 'assignmentId is required.'});
        }
        const assignments = await listAuthorizedStudentResourceAssignments(actorId);
        return res.status(200).json({
          success: true,
          data: body.action === 'get'
            ? assignments.find((assignment) => assignment.id === body.id) ?? null
            : assignments,
        });
      }
      if (body.action === 'create') {
        const assignment = data;
        if (typeof assignment.studentId !== 'string' || !assignment.studentId.trim()
          || typeof assignment.resourceId !== 'string' || !assignment.resourceId.trim()
          || typeof assignment.assignedStartPage !== 'number'
          || typeof assignment.assignedEndPage !== 'number') {
          return res.status(400).json({success: false, error: 'studentId, resourceId ve geçerli sayfa aralığı zorunludur.'});
        }
        const result = await createStudentResourceBatch(actorId, {
          resourceId: assignment.resourceId,
          studentIds: [assignment.studentId],
          assignment: {
            assignedStartPage: assignment.assignedStartPage,
            assignedEndPage: assignment.assignedEndPage,
            ...((typeof assignment.teacherId === 'string' && assignment.teacherId.trim())
              ? {teacherId: assignment.teacherId}
              : typeof assignment.assignedByTeacherId === 'string' && assignment.assignedByTeacherId.trim()
                ? {teacherId: assignment.assignedByTeacherId}
                : {}),
            targetDate: typeof assignment.targetDate === 'string' ? assignment.targetDate : undefined,
            dailyQuestionTarget: typeof assignment.dailyQuestionTarget === 'number'
              ? assignment.dailyQuestionTarget
              : undefined,
            description: typeof assignment.description === 'string' ? assignment.description : undefined,
          },
        });
        const created = result.createdAssignments[0] ?? result.skippedAssignments[0];
        if (!created) throw new Error('Student resource assignment create failed.');
        if (result.createdAssignments.length > 0) {
          await recomputeSupabaseCompletedPages(actorId, created.studentId, created.resourceId);
        }
        return res.status(200).json({success: true, data: created});
      }
      if (body.action === 'update') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'assignmentId is required.'});
        }
        const allowed = [
          'assignedStartPage', 'assignedEndPage', 'targetDate', 'dailyQuestionTarget', 'description', 'status',
        ] as const;
        if (Object.keys(data).some((key) => !allowed.includes(key as typeof allowed[number]))) {
          return res.status(400).json({success: false, error: 'Atama kimliği ve hedefi değiştirilemez.'});
        }
        const updates: {
          assignedStartPage?: number;
          assignedEndPage?: number;
          targetDate?: string | null;
          dailyQuestionTarget?: number | null;
          description?: string | null;
          status?: 'ACTIVE' | 'COMPLETED' | 'PAUSED';
        } = {};
        if (data.assignedStartPage !== undefined) {
          if (typeof data.assignedStartPage !== 'number') {
            return res.status(400).json({success: false, error: 'assignedStartPage geçersiz.'});
          }
          updates.assignedStartPage = data.assignedStartPage;
        }
        if (data.assignedEndPage !== undefined) {
          if (typeof data.assignedEndPage !== 'number') {
            return res.status(400).json({success: false, error: 'assignedEndPage geçersiz.'});
          }
          updates.assignedEndPage = data.assignedEndPage;
        }
        if (data.targetDate !== undefined) {
          if (data.targetDate !== null && typeof data.targetDate !== 'string') {
            return res.status(400).json({success: false, error: 'targetDate geçersiz.'});
          }
          updates.targetDate = data.targetDate as string | null;
        }
        if (data.dailyQuestionTarget !== undefined) {
          if (data.dailyQuestionTarget !== null && typeof data.dailyQuestionTarget !== 'number') {
            return res.status(400).json({success: false, error: 'dailyQuestionTarget geçersiz.'});
          }
          updates.dailyQuestionTarget = data.dailyQuestionTarget as number | null;
        }
        if (data.description !== undefined) {
          if (data.description !== null && typeof data.description !== 'string') {
            return res.status(400).json({success: false, error: 'description geçersiz.'});
          }
          updates.description = data.description as string | null;
        }
        if (data.status !== undefined) {
          if (data.status !== 'ACTIVE' && data.status !== 'COMPLETED' && data.status !== 'PAUSED') {
            return res.status(400).json({success: false, error: 'status geçersiz.'});
          }
          updates.status = data.status;
        }
        const assignment = await updateStudentResourceAssignment(actorId, body.id, updates);
        await recomputeSupabaseCompletedPages(actorId, assignment.studentId, assignment.resourceId);
        return res.status(200).json({success: true, data: assignment});
      }
      if (body.action === 'delete') {
        if (typeof body.id !== 'string' || !body.id.trim()) {
          return res.status(400).json({success: false, error: 'assignmentId is required.'});
        }
        await deleteStudentResourceAssignment(actorId, body.id);
        return res.status(200).json({success: true, data: {id: body.id, deleted: true}});
      }
      return res.status(400).json({success: false, error: 'Unsupported student resource assignment action.'});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      const message = error instanceof Error ? error.message : '';
      if (message.includes('was not found')) {
        return res.status(404).json({success: false, error: 'Öğrenci kaynak ataması veya hedef kayıt bulunamadı.'});
      }
      if (message.includes('required') || message.includes('valid') || message.includes('must be')
        || message.includes('cannot be changed')) {
        return res.status(400).json({success: false, error: 'Geçersiz öğrenci kaynak atama bilgisi.'});
      }
      return res.status(502).json({success: false, error: 'Supabase öğrenci kaynak ataması işlemi tamamlanamadı.'});
    }
  }

  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) {
    return res.status(500).json({ success: false, error: 'GOOGLE_SHEETS_API_TOKEN Vercel ortamında tanımlı değil.' });
  }
  let actorAssertion: string;
  try {
    actorAssertion = createActorAssertion(actorId);
  } catch (error) {
    return res.status(503).json({
      success: false,
      error: error instanceof Error ? error.message : 'Actor assertion yapılandırması eksik.',
    });
  }

  let taskAuthorization: {
    teacherClassRelations?: Awaited<ReturnType<typeof listAuthorizedTeacherClassRelations>>;
    classResourceAssignments?: Awaited<ReturnType<typeof listClassResourceAssignments>>;
    teacherStudentRelations?: Awaited<ReturnType<typeof listAuthorizedTeacherStudentRelations>>;
    studentResourceAssignments?: Awaited<ReturnType<typeof listAuthorizedStudentResourceAssignments>>;
    supabaseTasks?: Array<Record<string, unknown>>;
    teacherProfile?: {
      id: string;
      organizationId: string;
      userId: string;
      branchSubjectId: string;
    };
  } | undefined;
  let authorizedTeacherClassRelations:
    Awaited<ReturnType<typeof listAuthorizedTeacherClassRelations>> | undefined;
  let authorizedStudentResourceAssignments:
    Awaited<ReturnType<typeof listAuthorizedStudentResourceAssignments>> | undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SHEETS_REQUEST_TIMEOUT_MS);
  try {
    let teacherStudentRelations: Awaited<ReturnType<typeof listAuthorizedTeacherStudentRelations>> | undefined;
    const studentScopedActions = new Set(['list', 'get', 'create', 'update', 'delete']);
    const teacherClassScopeEntities = new Set([
      'Ogrenciler',
      'OgrenciKaynakAtamalari',
      'HaftalikPlanlar',
      'Gorevler',
    ]);
    const needsTeacherClassRelations =
      typeof body.entity === 'string'
      && teacherClassScopeEntities.has(body.entity)
      && studentScopedActions.has(String(body.action));
    if (needsTeacherClassRelations) {
      try {
        authorizedTeacherClassRelations = await listAuthorizedTeacherClassRelations(actorId);
      } catch (error) {
        return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
          .json({success: false, error: 'Teacher class relations read failed.'});
      }
      taskAuthorization = {
        teacherClassRelations: authorizedTeacherClassRelations ?? [],
      };
    }

    if (body.action === 'create' && body.entity === 'Gorevler') {
      try {
        authorizedStudentResourceAssignments = await listAuthorizedStudentResourceAssignments(actorId);
      } catch (error) {
        return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
          .json({success: false, error: 'Student resource assignments read failed.'});
      }
    }

    if (body.entity === 'Gorevler' && studentScopedActions.has(String(body.action))) {
      try {
        const actor = await requireSupabaseActor(actorId);
        if (actor.role === 'TEACHER') {
          const teacherStudentScope = await getAuthorizedTeacherStudentScope(actor);
          teacherStudentRelations = teacherStudentScope.relations;
          taskAuthorization = {
            ...taskAuthorization,
            teacherStudentRelations,
            teacherProfile: teacherStudentScope.teacherProfile,
          };
        }
      } catch (error) {
        return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
          .json({success: false, error: 'Teacher-student relations read failed.'});
      }
    }
    if (body.action === 'create' && body.entity === 'Gorevler') {
      // Replace all caller input with current server-authorized relation data.
      const teacherRelations = authorizedTeacherClassRelations;
      if (teacherRelations) {
        taskAuthorization = {
          ...taskAuthorization,
          teacherClassRelations: teacherRelations,
          classResourceAssignments: await listClassResourceAssignments(actorId),
          teacherStudentRelations: teacherStudentRelations ?? [],
          studentResourceAssignments: authorizedStudentResourceAssignments ?? [],
          teacherProfile: taskAuthorization?.teacherProfile,
        };
      }
    }
    const upstream = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: body.action,
        entity: body.entity,
        id: body.id,
        data: body.data,
        scope: body.scope,
        taskAuthorization,
        authenticatedUserId: actorId,
        actorAssertion,
        token,
      }),
      signal: controller.signal,
    });
    const contentType = upstream.headers?.get('content-type') || '';
    const text = await upstream.text();
    if (contentType && !contentType.toLowerCase().includes('json')) {
      return res.status(502).json({
        success: false,
        error: `Apps Script JSON yerine ${contentType} döndürdü (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    if (!text.trim()) {
      return res.status(502).json({
        success: false,
        error: `Apps Script boş yanıt döndürdü (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return res.status(502).json({ success: false, error: 'Apps Script geçerli JSON döndürmedi.' });
    }
    const upstreamFailed = !upstream.ok || (payload && typeof payload === 'object' && 'success' in payload && payload.success === false);
    if (upstreamFailed) {
      return res.status(upstream.ok ? 502 : upstream.status).json({
        success: false,
        error: upstreamErrorMessage(payload) || `Google Sheets isteği başarısız oldu (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    const safePayload = omitPasswordHash(payload);
    return res.status(200).json(safePayload);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return res.status(504).json({ success: false, error: 'Google Sheets isteği zaman aşımına uğradı.' });
    }
    return res.status(502).json({ success: false, error: errorMessage(error) });
  } finally {
    clearTimeout(timeout);
  }
}
