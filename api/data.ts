import {runAdminLifecyclePreview} from './_lib/adminLifecyclePreview.js';
import {runStudentSchoolPreview,StudentSchoolError} from './_lib/studentSchoolPreview.js';
import {isAdminSchoolAction,runAdminSchoolPreview,AdminSchoolError} from './_lib/adminSchoolPreview.js';
import {isSchoolNotificationAction,runSchoolNotificationPreview,SchoolNotificationError} from './_lib/schoolNotificationPreview.js';
import {isSchoolExamAction,runSchoolExamPreview,SchoolExamPreviewError} from './_lib/teacherExamPreview.js';
import {isLearningPreviewAction,runTeacherLearningPreview,TeacherLearningPreviewError} from './_lib/teacherLearningPreview.js';
import {runTeacherResourcePreview,TeacherResourcePreviewError} from './_lib/teacherResourcePreview.js';
import {isHomeworkPreviewAction,runTeacherHomeworkPreview,TeacherHomeworkPreviewError} from './_lib/teacherHomeworkPreview.js';
import {isTeacherPortalPreviewEnabled, readTeacherPortalPreview} from './_lib/teacherPortalPreview.js';
import {isSchoolLevel} from '../src/utils/teacherSchoolPortal.js';
import {isTeacherSchoolAccessPreviewEnabled, readEffectiveTeacherSchoolAccess} from './_lib/teacherSchoolAccess.js';
import {limitCatalogue} from '../src/utils/limitCataloguePreview.js';
import {readLimitCataloguePreview} from './_lib/limitCataloguePreview.js';
import {handleTestHomework} from './_lib/limitLiveHomework.js';
import {withSupabaseActorRequest} from './_lib/supabaseActor.js';
import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {resolveAssessmentScope, stageAssessmentsEnabled} from './_lib/assessmentAccess.js';
import {assessmentRequest, withAssessmentRequest} from './_lib/assessmentRequest.js';
import {getSupabaseServerClient} from './_lib/supabase.js';
import {sessionEducationLevel} from './_lib/session.js';
import {resolveEducationLevelSelection} from '../src/utils/educationLevel.js';
import {isEducationLevelSelectionEnabled, listEducationLevelAccess} from './_lib/educationLevelAccess.js';
import {legacyHomeworkSubmitEnabled, testHomeworkEnabled} from './_lib/testHomeworkFeature.js';
import {listResourceTests, saveResourceTest} from './_lib/supabaseResourceTestsRepository.js';
import {attachTestHomeworkDetails, editTestHomework, homeworkInt, homeworkObject, homeworkRpc, homeworkText, submitLegacyHomework, TestHomeworkError, writeTestHomework} from './_lib/supabaseTestHomeworkRepository.js';
import {mapTask as mapHomeworkTask} from './_lib/supabaseDailyTasksRepository.js';
import {mapRow as mapHomeworkStudyRecord} from './_lib/supabaseStudyRecordsRepository.js';
import {runLegacyTestConversion} from './_lib/supabaseLegacyTaskTestConversion.js';
import type {DailyTask, StudyRecord} from '../src/types.js';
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
import {readResources, readResourceStates} from './_lib/supabaseResourcesRepository.js';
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
import {
  executeStudentAccountManagement,
  previewStudentAccountManagement,
  StudentAccountManagementError,
  type StudentAccountOperation,
} from './_lib/supabaseStudentAccountManagement.js';
import {
  executeTeacherPasswordReset,
  previewTeacherPasswordReset,
  TeacherPasswordResetError,
} from './_lib/supabaseTeacherPasswordReset.js';
import {diagnoseTeacherSchema} from './_lib/teacherSchemaDiagnostic.js';
import {
  createSupabaseClassDailyTasks,
  createSupabaseDailyTask,
  deleteSupabaseClassTaskAssignment,
  getSupabaseDailyTask,
  listSupabaseClassTaskAssignments,
  listSupabaseDailyTasks,
  listSupabaseTaskPageLocks,
  softDeleteSupabaseDailyTask,
  SupabaseDailyTaskError,
  type SupabaseClassTaskAssignmentUpdateInput,
  updateSupabaseClassTaskAssignment,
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
import {listSupabaseClassTaskExemptions} from './_lib/supabaseClassMembershipRepository.js';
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
export type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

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
  'STUDENT_DEACTIVATE',
  'STUDENT_PASSWORD_RESET',
  'TEACHER_PASSWORD_RESET',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER',
  'INSTITUTIONAL_RELATIONS_ALL',
  'INSTITUTIONAL_RELATION_BY_ID',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS',
  'TEACHER_ARCHIVE',
]);
const DATA_MANAGEMENT_CONFIRMATIONS: Record<string, string> = {
  STUDENT_RESOURCE_ASSIGNMENTS: 'KAYNAK ATAMALARINI TEMİZLE',
  STUDENT_DEACTIVATE: 'ÖĞRENCİYİ PASİFE AL',
  STUDENT_PASSWORD_RESET: 'ŞİFREYİ 12345 YAP',
  TEACHER_PASSWORD_RESET: 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP',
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

const TASK_PAGE_LOCK_STAGE_LABELS: Record<string, string> = {
  actor: 'oturum doğrulaması',
  client: 'Supabase bağlantısının hazırlanması',
  resource: 'kaynak erişimi',
  class: 'sınıf erişimi',
  roster: 'aktif sınıf öğrencileri',
  teacher_authorization: 'öğretmen yetkisi',
  assignment_authorization: 'kaynak atama yetkisi',
  student_authorization: 'öğrenci yetkisi',
  student_lookup: 'öğrenci kaydı',
  task_lookup: 'sorgusu',
  request_validation: 'istek doğrulaması',
};

const TASK_PAGE_LOCK_SAFE_ERRORS: Record<number, string> = {
  400: 'Ödev geçmişi isteği geçersiz.',
  403: 'Ödev geçmişi için yetkiniz yok.',
  404: 'Ödev geçmişi için etkin kaynak veya öğrenci bulunamadı.',
  409: 'Ödev geçmişi kontrolü güncel değil. Yeniden deneyin.',
  502: 'Ödev geçmişi doğrulanamadı. Daha sonra tekrar deneyin.',
};

export function getTaskPageLockFailureDetails(error: unknown, stage: string | undefined) {
  const safeStage = stage && Object.hasOwn(TASK_PAGE_LOCK_STAGE_LABELS, stage)
    ? stage
    : 'request_validation';
  const category = error instanceof SupabaseActorAuthenticationError
    ? 'authentication'
    : error instanceof SupabaseDailyTaskError
      ? 'request_rejected'
      : 'unexpected';
  const status = error instanceof SupabaseActorAuthenticationError
    ? 403
    : error instanceof SupabaseDailyTaskError
      ? error.status
      : 502;
  const message = error instanceof SupabaseActorAuthenticationError
    ? 'Etkin bir hesapla oturum açmanız gerekiyor.'
    : error instanceof SupabaseDailyTaskError
      ? TASK_PAGE_LOCK_SAFE_ERRORS[error.status]
      : `Ödev geçmişi ${TASK_PAGE_LOCK_STAGE_LABELS[safeStage]} aşamasında doğrulanamadı. Lütfen daha sonra tekrar deneyin.`;

  return {
    log: {stage: safeStage, category},
    response: {
      status,
      success: false,
      message,
      code: 'TASK_PAGE_LOCK_LOOKUP_FAILED',
    },
  };
}

function isTaskCreationMaintenanceEnabled(): boolean {
  return process.env.TASK_CREATION_MAINTENANCE?.trim().toLowerCase() === 'true';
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

export default function handler(req: VercelRequest, res: VercelResponse) {
  return withSupabaseActorRequest(() => handleDataRequest(req, res));
}
async function handleDataRequest(req: VercelRequest, res: VercelResponse) {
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
  res.setHeader('Cache-Control', 'no-store');
  if (specialAction === 'student-school-levels') {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false});
    try {
      const actor = await requireSupabaseActor(actorId);
      if (actor.role !== 'STUDENT') return res.status(403).json({success:false});
      const levels = await listEducationLevelAccess(actor);
      return res.status(200).json({success:true, data:levels});
    } catch {
      return res.status(503).json({success:false});
    }
  }
  if (specialAction === 'student-school-portal' || specialAction === 'student-school-write') {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe öğrenci paneli bu ortamda etkin değil.'});
    const level=isSchoolLevel(body.educationLevel)?body.educationLevel:null;
    if ((body.educationLevel!=null&&!level)||(specialAction==='student-school-write'&&!level)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try{return res.status(200).json({success:true,data:await runStudentSchoolPreview(actorId,level,specialAction,body.data)});}
    catch(error){const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof StudentSchoolError?error.status:502;return res.status(code).json({success:false,error:'Öğrenci işlemi doğrulanamadı.'});}
  }
  if (specialAction === 'teacher-school-access-preview') {
    if (!isTeacherSchoolAccessPreviewEnabled() && !isTeacherPortalPreviewEnabled()) {
      return res.status(404).json({success: false, error: 'Kademe önizlemesi bu ortamda etkin değil.'});
    }
    try {
      return res.status(200).json({success: true, data: await readEffectiveTeacherSchoolAccess(actorId)});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Öğretmen kademe yetkisi doğrulanamadı.'});
    }
  }
  if (specialAction === 'teacher-school-portal-preview') {
    if (!isTeacherPortalPreviewEnabled()) {
      return res.status(404).json({success:false,error:'Kademe paneli bu ortamda etkin değil.'});
    }
    const requestedLevel = isSchoolLevel(body.educationLevel) ? body.educationLevel : null;
    if (body.educationLevel != null && requestedLevel === null) {
      return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    }
    try {
      return res.status(200).json({success:true,data:await readTeacherPortalPreview(actorId,requestedLevel)});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success:false,error:'Kademe paneli doğrulanamadı.'});
    }
  }
  if (isHomeworkPreviewAction(specialAction)) {
    if (!isTeacherPortalPreviewEnabled()) {
      return res.status(404).json({success:false,error:'Kademe ödev paneli bu ortamda etkin değil.'});
    }
    if (!isSchoolLevel(body.educationLevel)) {
      return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    }
    try {
      return res.status(200).json({success:true,data:await runTeacherHomeworkPreview(actorId,body.educationLevel,specialAction,body.data)});
    } catch (error) {
      const code=error instanceof SupabaseActorAuthenticationError ? 403 : error instanceof TeacherHomeworkPreviewError ? error.status : 502;
      return res.status(code).json({success:false,error:code===409?'Ödev durumu değişti. Yenileyip tekrar deneyin.':code===400?'Ödev bilgileri geçersiz.':'Ödev işlemi doğrulanamadı.'});
    }
  }
  if (specialAction === 'teacher-school-resource-preview') {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe kaynak paneli bu ortamda etkin değil.'});
    if (!isSchoolLevel(body.educationLevel)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try {
      return res.status(200).json({success:true,data:await runTeacherResourcePreview(actorId,body.educationLevel,body.data)});
    } catch (error) {
      const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof TeacherResourcePreviewError?error.status:502;
      return res.status(code).json({success:false,error:'Kaynak erişimi doğrulanamadı.'});
    }
  }
  if (isLearningPreviewAction(specialAction)) {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe paneli bu ortamda etkin değil.'});
    if (!isSchoolLevel(body.educationLevel)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try {
      return res.status(200).json({success:true,data:await runTeacherLearningPreview(actorId,body.educationLevel,specialAction,body.data)});
    } catch (error) {
      const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof TeacherLearningPreviewError?error.status:502;
      return res.status(code).json({success:false,error:'Haftalık plan veya rapor doğrulanamadı.'});
    }
  }
  if (isSchoolExamAction(specialAction)) {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe sınav paneli bu ortamda etkin değil.'});
    if (!isSchoolLevel(body.educationLevel)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try {
      return res.status(200).json({success:true,data:await runSchoolExamPreview(actorId,body.educationLevel,specialAction,body.data)});
    } catch (error) {
      const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof SchoolExamPreviewError?error.status:502;
      return res.status(code).json({success:false,error:code===409?'Bu sınav kaydı zaten var veya değişti.':'Sınav işlemi doğrulanamadı.'});
    }
  }
  if (isSchoolNotificationAction(specialAction)) {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe bildirimleri bu ortamda etkin değil.'});
    if (!isSchoolLevel(body.educationLevel)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try {
      return res.status(200).json({success:true,data:await runSchoolNotificationPreview(actorId,body.educationLevel,specialAction,body.data)});
    } catch (error) {
      const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof SchoolNotificationError?error.status:502;
      return res.status(code).json({success:false,error:code===409?'Alıcı listesi veya istek değişti.':'Bildirim işlemi doğrulanamadı.'});
    }
  }
  if (specialAction==='admin-lifecycle-directory'||specialAction==='admin-lifecycle-mutate') {
    if(!isTeacherPortalPreviewEnabled())return res.status(404).json({success:false,error:'Kademe yönetimi bu ortamda etkin değil.'});
    if(!isSchoolLevel(body.educationLevel))return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try{return res.status(200).json({success:true,data:await runAdminLifecyclePreview(actorId,body.educationLevel,specialAction,body.data)});}
    catch(error){const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof AdminSchoolError?error.status:502;return res.status(code).json({success:false,error:code===409?'Kayıt değişti veya aktif kayıtlar nedeniyle işlem engellendi.':'Hesap veya arşiv işlemi doğrulanamadı.'});}
  }
  if (isAdminSchoolAction(specialAction)) {
    if (!isTeacherPortalPreviewEnabled()) return res.status(404).json({success:false,error:'Kademe yönetimi bu ortamda etkin değil.'});
    const level=isSchoolLevel(body.educationLevel)?body.educationLevel:null;
    if ((specialAction==='admin-school-management-access' && body.educationLevel!=null) || (specialAction!=='admin-school-management-access'&&!level)) return res.status(400).json({success:false,error:'Geçersiz kademe.'});
    try {return res.status(200).json({success:true,data:await runAdminSchoolPreview(actorId,level,specialAction,body.data)});}
    catch(error){
      const code=error instanceof SupabaseActorAuthenticationError?403:error instanceof AdminSchoolError?error.status:502;
      return res.status(code).json({success:false,error:code===409?'Kayıt değişti veya geçmiş nedeniyle kilitli.':'Kademe yönetimi doğrulanamadı.'});
    }
  }
  // An opted-in staging teacher must never fall back to legacy unscoped data.
  // Other roles and all non-preview environments retain their existing API.
  if (isTeacherPortalPreviewEnabled()) {
    try {
      const previewActor=await requireSupabaseActor(actorId);
      if (previewActor.role === 'TEACHER' || previewActor.role === 'STUDENT') {
        return res.status(403).json({success:false,error:'Bu işlem kademe önizlemesinde henüz desteklenmiyor.'});
      }
      // These legacy profile/relationship writes do not carry the verified school scope.
      if (previewActor.role==='ADMIN' && typeof specialAction==='string' &&
        (TEACHER_CLASS_RELATION_ACTIONS.has(specialAction) ||
          (TEACHER_STUDENT_RELATION_ACTIONS.has(specialAction) && specialAction!=='teacher-student-relation-list') ||
          (CLASS_RESOURCE_ASSIGNMENT_ACTIONS.has(specialAction)&&specialAction!=='class-resource-assignment-list') || STUDENT_RESOURCE_ASSIGNMENT_ACTIONS.has(specialAction) ||
          (SUPABASE_WRITE_ACTIONS.has(specialAction)&&(specialAction.startsWith('supabase-resource-')||specialAction.startsWith('supabase-teacher-')||specialAction==='supabase-class-create'||specialAction==='supabase-student-profile-update')) ||
          ((body.entity==='Ogretmenler'||body.entity==='OgretmenSinifIliskileri'||body.entity==='OgretmenOgrenciIliskileri'||body.entity==='Siniflar'||body.entity==='Ogrenciler'||body.entity==='Kaynaklar'||body.entity==='KaynakKonulari'||body.entity==='OgretmenKaynakAtamalari'||body.entity==='OgrenciKaynakAtamalari')&&['create','update','delete'].includes(specialAction)) ||
          (['data-management-preview','data-management-execute'].includes(specialAction)&&body.data&&typeof body.data==='object'&&
            ['STUDENT_RESOURCE_ASSIGNMENTS','STUDENT_DEACTIVATE','STUDENT_PASSWORD_RESET','TEACHER_ARCHIVE','TEACHER_PASSWORD_RESET','INSTITUTIONAL_RELATIONS_BY_TEACHER','INSTITUTIONAL_RELATIONS_ALL','INSTITUTIONAL_RELATION_BY_ID','INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS'].includes(String((body.data as Record<string,unknown>).operation))))) {
        return res.status(403).json({success:false,error:'Kademe yönetimi ekranını kullanın.'});
      }
    } catch {
      return res.status(403).json({success:false,error:'Oturum doğrulanamadı.'});
    }
  }
  if (!isEducationLevelSelectionEnabled() && typeof specialAction === 'string' && specialAction.startsWith('test-homework-')) {
    if (specialAction === 'test-homework-create' && isTaskCreationMaintenanceEnabled()) {
      return res.status(503).json({success: false, code: 'TASK_CREATION_MAINTENANCE', error: 'Ödev oluşturma geçici olarak durduruldu.'});
    }
    return handleTestHomework(res, actorId, specialAction, body.data);
  }
  if (!isEducationLevelSelectionEnabled() && specialAction === limitCatalogue.action) {
    try {
      const tests = await readLimitCataloguePreview(actorId);
      if (!tests) return res.status(404).json({success: false, error: 'Test kataloğu bu oturumda açık değil.'});
      return res.status(200).json({success: true, data: tests});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Test kataloğu okunamadı.'});
    }
  }
  if (stageAssessmentsEnabled() && !(typeof specialAction === 'string' && specialAction.startsWith('education-level-'))) {
    const scope = await resolveAssessmentScope(req, res, actorId);
    if (!scope) return;
    return withAssessmentRequest(scope, () => handleAuthorizedDataRequest(req, res, body, actorId, specialAction));
  }
  return handleAuthorizedDataRequest(req, res, body, actorId, specialAction);
}

async function handleAuthorizedDataRequest(
  req: VercelRequest, res: VercelResponse, body: Record<string, unknown>, actorId: string, specialAction: unknown,
) {
  const directoryAction = specialAction === 'education-level-directory'
    || specialAction === 'education-level-directory-save' || specialAction === 'education-level-directory-archive';
  const directoryEnabled = process.env.EDUCATION_LEVEL_DIRECTORY_ENABLED === 'true';
  if (specialAction === 'education-level-catalog' || specialAction === 'education-level-class-create' || directoryAction) {
    if (process.env.EDUCATION_LEVEL_CATALOG_ENABLED !== 'true' || !isEducationLevelSelectionEnabled()) {
      return res.status(404).json({success: false, error: 'Kademe kataloğu bu ortamda kapalı.'});
    }
    if (directoryAction && !directoryEnabled) {
      return res.status(404).json({success: false, error: 'Kademe kayıt yönetimi bu ortamda kapalı.'});
    }
    try {
      const actor = await requireSupabaseActor(actorId);
      if ((specialAction === 'education-level-class-create' || directoryAction) && actor.role !== 'ADMIN') {
        return res.status(403).json({success: false, error: 'Bu işlemi kurum yöneticisi yapabilir.'});
      }
      const levels = await listEducationLevelAccess(actor);
      if (!levels.length) {
        return res.status(403).json({success: false, error: 'Bu hesap için kademe erişimi tanımlı değil.'});
      }
      const {activeLevel} = resolveEducationLevelSelection(levels, sessionEducationLevel(req));
      if (!activeLevel) {
        return res.status(409).json({success: false, code: 'EDUCATION_LEVEL_REQUIRED', error: 'Önce kademe seçin.'});
      }
      if ((directoryAction || body.expectedLevel !== undefined) && body.expectedLevel !== activeLevel) {
        return res.status(409).json({success: false, error: 'Kademe değişti. Paneli yenileyip tekrar deneyin.'});
      }
      const rpcScope = {p_org: actor.organizationId, p_actor: actor.id, p_level: activeLevel};
      if (directoryAction) {
        const supabase = getSupabaseServerClient();
        if (specialAction === 'education-level-directory') {
          const {data, error} = await supabase.rpc('education_read_directory', rpcScope);
          if (error?.code === '42501') {
            return res.status(403).json({success: false, error: 'Bu kademenin kayıtlarını yönetemezsiniz.'});
          }
          if (error || !data) throw new Error('Scoped directory read failed.');
          return res.status(200).json({success: true, data});
        }
        const {entity, id, data: input} = body;
        const archive = specialAction === 'education-level-directory-archive';
        if ((entity !== 'classes' && entity !== 'students' && entity !== 'subjects' && entity !== 'resources')
          || (id != null && (typeof id !== 'string' || id.length < 1 || id.length > 256))
          || (archive ? id == null : !input || typeof input !== 'object' || Array.isArray(input))) {
          return res.status(400).json({success: false, error: 'Kayıt bilgilerini kontrol edin.'});
        }
        const {data, error} = await supabase.rpc('education_write_directory', {
          ...rpcScope, p_entity: entity, p_operation: archive ? 'archive' : 'save', p_id: id ?? null,
          p_data: archive ? {} : input,
        });
        if (error?.code === 'P0002') return res.status(404).json({success: false, error: 'Kayıt bu kademede bulunamadı.'});
        if (error?.code === '42501') return res.status(403).json({success: false, error: 'Bu kademenin kayıtlarını yönetemezsiniz.'});
        if (error?.code === '23505') return res.status(409).json({success: false, error: 'Bu kademede aynı ad, kod veya numara kullanılıyor.'});
        if (error?.code === '23503') {
          return res.status(409).json({success: false, error: archive
            ? 'Arşivlemeden önce bu kayda bağlı aktif öğrenci veya kaynakları düzenleyin.'
            : 'Bağlı hesap, sınıf veya ders bu kademede bulunamadı.'});
        }
        if (error?.code === '22023' || error?.code === '23514' || error?.code === '22P02' || error?.code === '22003') {
          return res.status(400).json({success: false, error: 'Kayıt alanlarını ve sınıf seviyesini kontrol edin.'});
        }
        if (error || !data) throw new Error('Scoped directory write failed.');
        return res.status(id == null ? 201 : 200).json({success: true, data});
      }
      if (specialAction === 'education-level-class-create') {
        if (activeLevel === 'HIGH_SCHOOL' && !directoryEnabled) {
          return res.status(403).json({success: false, error: 'Lise kataloğunda sınıf oluşturma şu anda kapalı.'});
        }
        const input = body.data as Record<string, unknown> | null | undefined;
        if (!input || typeof input.name !== 'string' || typeof input.gradeLevel !== 'number'
          || typeof input.academicYear !== 'string') {
          return res.status(400).json({success: false, error: 'Sınıf adı, sınıf seviyesi ve eğitim yılı zorunludur.'});
        }
        const {data: created, error} = await getSupabaseServerClient().rpc('education_create_catalog_class', {
          ...rpcScope, p_name: input.name, p_grade: input.gradeLevel, p_year: input.academicYear,
        });
        if (error?.code === '23505') {
          return res.status(409).json({success: false, error: 'Bu eğitim yılında aynı adlı bir sınıf var.'});
        }
        if (error?.code === '22023' || error?.code === '23514') {
          return res.status(400).json({success: false, error: 'Sınıf bilgilerini ve seçili kademeyi kontrol edin.'});
        }
        if (error?.code === '42501') {
          return res.status(403).json({success: false, error: 'Bu kademede sınıf açma yetkiniz yok.'});
        }
        if (error || !created) throw new Error('Scoped class creation failed.');
        return res.status(201).json({success: true, data: {educationLevel: activeLevel, class: created}});
      }
      const {data: catalog, error} = await getSupabaseServerClient().rpc('education_read_catalog', rpcScope);
      if (error?.code === '42501') {
        return res.status(403).json({success: false, error: 'Bu kademeye erişim yetkiniz yok.'});
      }
      if (error || !catalog) throw new Error('Scoped catalog read failed.');
      return res.status(200).json({success: true, data: catalog});
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için aktif bir hesap gerekir.'});
      }
      return res.status(503).json({success: false, error: 'Kademe kataloğu doğrulanamadı.'});
    }
  }
  const assessment = assessmentRequest();
  const homeworkAction = typeof specialAction === 'string' && specialAction.startsWith('test-homework-');
  if (assessment?.level === 'HIGH_SCHOOL' && !homeworkAction) {
    return res.status(403).json({success: false, error: 'Bu işlem ortaokul panelinde kullanılabilir.'});
  }
  if (!assessment && !await requireMiddleSchoolPortalAccess(req, res, actorId)) return;
  if (typeof specialAction === 'string' && specialAction.startsWith('test-homework-')) {
    if (specialAction === 'test-homework-create' && isTaskCreationMaintenanceEnabled()) return res.status(503).json({success:false, error:'Ödev oluşturma geçici olarak durduruldu.'});
    const enabled = testHomeworkEnabled();
    if (specialAction === 'test-homework-status') return res.status(200).json({success: true,
      data: {enabled, legacySubmit: assessment?.level !== 'HIGH_SCHOOL' && legacyHomeworkSubmitEnabled()}});
    if (!enabled) return res.status(404).json({success: false, error: 'Test ödevleri bu ortamda kapalı.'});
    try {
      const actor = await requireSupabaseActor(actorId);
      const input = homeworkObject(body.data);
      if (assessment && body.expectedLevel !== undefined && body.expectedLevel !== assessment.level) {
        return res.status(409).json({success: false, error: 'Kademe değişti. Paneli yenileyin.'});
      }
      if (assessment?.level === 'HIGH_SCHOOL' && (specialAction === 'test-homework-legacy-submit'
        || specialAction.startsWith('test-homework-conversion-'))) {
        return res.status(403).json({success: false, error: 'Eski ödev işlemleri ortaokul panelinde kullanılabilir.'});
      }
      switch (specialAction) {
        case 'test-homework-workspace': {
          if (!assessment) return res.status(404).json({success: false, error: 'Ödev paneli bu ortamda kapalı.'});
          const workspace = homeworkObject(await homeworkRpc('homework-workspace', {}));
          if (!Array.isArray(workspace.tasks)) throw new TestHomeworkError('Ödev listesi okunamadı.', 502);
          const tasks = workspace.tasks.map(task => mapHomeworkTask(task, actor.organizationId));
          return res.status(200).json({success: true, data: {
            ...workspace, tasks: await attachTestHomeworkDetails(actor.organizationId, tasks),
          }});
        }
        case 'test-homework-topic-create': {
          if (!assessment) return res.status(404).json({success: false, error: 'Konu düzenleme bu ortamda kapalı.'});
          if (actor.role !== 'ADMIN') throw new TestHomeworkError('Konuyu kurum yöneticisi ekleyebilir.', 403);
          const data = await homeworkRpc('homework-topic-create', {
            resourceId: homeworkText(input.resourceId), name: homeworkText(input.name, 120),
            startPage: homeworkInt(input.startPage, 1, 100000), endPage: homeworkInt(input.endPage, 1, 100000),
          });
          return res.status(201).json({success: true, data});
        }
        case 'test-homework-class-setup': {
          if (assessment?.level !== 'HIGH_SCHOOL' || actor.role !== 'ADMIN') {
            throw new TestHomeworkError('Bu işlemi lise kurum yöneticisi yapabilir.', 403);
          }
          const data = await homeworkRpc('homework-class-setup', {
            classId: homeworkText(input.classId), teacherUserId: homeworkText(input.teacherUserId),
            resourceId: homeworkText(input.resourceId),
          });
          return res.status(201).json({success: true, data});
        }
        case 'test-homework-approval': {
          if (!assessment) return res.status(404).json({success: false, error: 'Ödev paneli bu ortamda kapalı.'});
          if (actor.role === 'STUDENT' || typeof input.approved !== 'boolean') {
            throw new TestHomeworkError('Bu onay işlemi kullanılamıyor.', 403);
          }
          const row = await homeworkRpc('test_homework_approval', {
            task_id: homeworkText(input.taskId), approved: input.approved,
            expected: input.approved ? 'PENDING' : 'VERIFIED',
          });
          return res.status(200).json({success: true, data: mapHomeworkTask(row, actor.organizationId)});
        }
        case 'test-homework-catalog':
          return res.status(200).json({success: true, data: await listResourceTests(actor, homeworkText(input.resourceId))});
        case 'test-homework-closed-topics': {
          if (actor.role === 'STUDENT') throw new TestHomeworkError('Konu durumuna erişim yetkiniz yok.', 403);
          if (!assessment) return res.status(200).json({success: true, data: []});
          const data = await homeworkRpc('homework-closed-topics', {
            classId: homeworkText(input.classId), resourceId: homeworkText(input.resourceId),
          });
          return res.status(200).json({success: true, data});
        }
        case 'test-homework-catalog-save':
          return res.status(200).json({success: true, data: await saveResourceTest(actor, input)});
        case 'test-homework-edit':
          return res.status(200).json({success: true, data: await editTestHomework(actor, input)});
        case 'test-homework-legacy-submit': {
          if (!legacyHomeworkSubmitEnabled()) throw new TestHomeworkError('Sunucu teslimi bu ortamda kapalı.', 404);
          const result = await submitLegacyHomework(actor, input);
          return res.status(200).json({success: true, data: {
            ...result, task: mapHomeworkTask(result.task, actor.organizationId), record: mapHomeworkStudyRecord(result.record),
          }});
        }
        case 'test-homework-create':
        case 'test-homework-submit':
          return res.status(200).json({success: true, data: await writeTestHomework(actor,
            specialAction === 'test-homework-create' ? 'create' : 'submit', input)});
        case 'test-homework-conversion-preview':
        case 'test-homework-conversion-apply':
        case 'test-homework-conversion-revert':
          return res.status(200).json({success: true, data: await runLegacyTestConversion(actor,
            specialAction.slice('test-homework-conversion-'.length), input)});
        default:
          return res.status(404).json({success: false, error: 'Test ödevi işlemi bulunamadı.'});
      }
    } catch (error) {
      const status = error instanceof TestHomeworkError ? error.status
        : error instanceof SupabaseActorAuthenticationError ? 403 : 502;
      return res.status(status).json({success: false, error: error instanceof TestHomeworkError
        ? error.message : 'Test ödevi işlemi tamamlanamadı.'});
    }
  }
  if (specialAction === 'resource-state-read') {
    const data = body.data as {resourceIds?: unknown} | undefined;
    if (!Array.isArray(data?.resourceIds) || data.resourceIds.length < 1 || data.resourceIds.length > 50
      || data.resourceIds.some((id) => typeof id !== 'string' || !id.trim())) {
      return res.status(400).json({success: false, error: '1–50 kaynak kimliği gerekir.'});
    }
    try {
      return res.status(200).json({success: true, data: await readResourceStates(actorId, data.resourceIds as string[])});
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Kaynak durumu okunamadı.'});
    }
  }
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
    const performWeeklyPlanAction = async () => {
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
    };
    try {
      // The legacy portal is middle-school only. Preview can contain both
      // teacher profiles even when its assessment feature is disabled.
      if (!assessment && process.env.VERCEL_ENV === 'preview') {
        const actor = await requireSupabaseActor(actorId);
        const levels = await listEducationLevelAccess(actor);
        if (!levels.includes('MIDDLE_SCHOOL')) {
          return res.status(403).json({success: false, error: 'Bu işlem ortaokul panelinde kullanılabilir.'});
        }
        return await withAssessmentRequest({actor, level: 'MIDDLE_SCHOOL'}, performWeeklyPlanAction);
      }
      return await performWeeklyPlanAction();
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
    // The snapshot reads exclusively from authorized Supabase repositories.
    const requestedScope = body.scope as {userId?: string} | undefined;
    if (requestedScope && requestedScope.userId !== actorId) {
      return res.status(409).json({success: false, error: 'Session scope changed.'});
    }
    let scopedSnapshotActor: Awaited<ReturnType<typeof requireSupabaseActor>>;
    try {
      scopedSnapshotActor = await requireSupabaseActor(actorId);
    } catch (error) {
      return res.status(error instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: 'Teacher-student relations read failed.'});
    }

    // Independent authorized reads must not wait for unrelated collections.
    // Settle every read so failures never become silent empty lists.
    const relationReads = Promise.allSettled([
      listAuthorizedTeacherClassRelations(actorId),
      getAuthorizedTeacherStudentScope(scopedSnapshotActor),
      listClassResourceAssignments(actorId),
      listTeacherResourceAssignments(actorId),
    ]);
    const collections = [
      ['weeklyPlans', () => listSupabaseWeeklyPlans(actorId)],
      ['auditLogs', () => listSupabaseAuditLogs(actorId)],
      ['dailyTasks', () => listSupabaseDailyTasks(actorId)],
      ['classTaskExemptions', () => listSupabaseClassTaskExemptions(actorId)],
      ['studyRecords', () => listSupabaseStudyRecords(actorId)],
      ['studentCompletedPages', () => listSupabaseCompletedPages(actorId)],
      ['notifications', () => listSupabaseNotifications(actorId)],
    ] as const;
    const [relationResults, results] = await Promise.all([
      relationReads,
      Promise.allSettled(collections.map(([, read]) => read())),
    ]);
    const relationFailureIndex = relationResults.findIndex((result) => result.status === 'rejected');
    if (relationFailureIndex !== -1) {
      const failure = relationResults[relationFailureIndex] as PromiseRejectedResult;
      return res.status(failure.reason instanceof SupabaseActorAuthenticationError ? 403 : 502)
        .json({success: false, error: relationFailureIndex === 0
          ? 'Teacher class relations read failed.' : 'Teacher-student relations read failed.'});
    }
    const authorizedTeacherClassRelations = (relationResults[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof listAuthorizedTeacherClassRelations>>>).value;
    const teacherStudentRelations = (relationResults[1] as PromiseFulfilledResult<Awaited<ReturnType<typeof getAuthorizedTeacherStudentScope>>>).value.relations;
    const authorizedClassResourceAssignments = (relationResults[2] as PromiseFulfilledResult<Awaited<ReturnType<typeof listClassResourceAssignments>>>).value;
    const authorizedTeacherResourceAssignments = (relationResults[3] as PromiseFulfilledResult<Awaited<ReturnType<typeof listTeacherResourceAssignments>>>).value;
    const failedCollections = results.flatMap((result, index) => result.status === 'rejected' ? [collections[index][0]] : []);
    if (failedCollections.length) {
      console.error('SCOPED_SNAPSHOT_READ_FAILED', {failedCollections});
      const schemaErrors = results.flatMap((result, index) => {
        if (result.status !== 'rejected') return [];
        if (collections[index][0] === 'weeklyPlans' && result.reason?.message?.startsWith('Weekly plan columns: ')) return [{collection:'weeklyPlans', code:'COLUMN_MAPPING', message:result.reason.message.slice(0,500)}];
        const cause = result.reason?.cause;
        return cause && ['42703','42P01','PGRST204','PGRST205'].includes(cause.code) ? [{collection:collections[index][0], code:cause.code, message:String(cause.message).slice(0,300)}] : [];
      });
      return res.status(502).json({success:false, schemaErrors, error:`Rol bazlı özet verisi okunamadı: ${failedCollections.join(', ')}.`, failedCollections});
    }
    const [scopedWeeklyPlans, scopedAuditLogs, scopedTasks, scopedTaskExemptions, scopedStudyRecords, scopedCompletedPages, scopedNotifications] = results.map((result) => result.status === 'fulfilled' ? result.value : []);
    const taskSubjects = new Map((scopedTasks as DailyTask[]).map((task) => [task.id, task]));
    const studyRecordsWithSubject = (scopedStudyRecords as StudyRecord[]).map((record) => {
      const task = record.dailyTaskId ? taskSubjects.get(record.dailyTaskId) : undefined;
      return !record.subjectId && task && task.studentId === record.studentId && task.resourceId === record.resourceId
        ? {...record, subjectId: task.subjectId} : record;
    });
    return res.status(200).json({
      success: true,
      data: {
        scope: {
          userId: actorId,
          role: normalizeSupabaseRole(scopedSnapshotActor.role)?.userRole,
          organizationId: scopedSnapshotActor.organizationId.trim().toLowerCase() === 'org-1' ? 'kurum-1' : scopedSnapshotActor.organizationId.trim().toLowerCase(),
        },
        teacherStudentRelations: (teacherStudentRelations ?? []).filter((relation) => relation.isActive),
        teacherClassRelations: authorizedTeacherClassRelations ?? [],
        classResourceAssignments: authorizedClassResourceAssignments ?? [],
        teacherResources: authorizedTeacherResourceAssignments ?? [],
        dailyTasks: scopedTasks ?? [],
        classTaskExemptions: scopedTaskExemptions ?? [],
        studyRecords: studyRecordsWithSubject,
        studentCompletedPages: scopedCompletedPages ?? [],
        completedPagesSource: 'SUPABASE',
        notifications: scopedNotifications ?? [],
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
    if (
      isTaskCreationMaintenanceEnabled()
      && (specialAction === 'task-create' || specialAction === 'task-create-class-batch')
    ) {
      return res.status(503).json({
        success: false,
        error: 'Yeni ödev oluşturma işlemleri geçici bakım nedeniyle kapalı.',
        code: 'TASK_CREATION_MAINTENANCE',
      });
    }
    const taskPageLockStartedAt = performance.now();
    let taskPageLockFailureStage: string | undefined;
    try {
      if (specialAction === 'task-class-assignment-list') {
        return res.status(200).json({
          success: true,
          data: await listSupabaseClassTaskAssignments(actorId),
        });
      }
      if (specialAction === 'task-class-assignment-update') {
        return res.status(200).json({
          success: true,
          data: await updateSupabaseClassTaskAssignment(
            actorId,
            body as unknown as SupabaseClassTaskAssignmentUpdateInput,
          ),
        });
      }
      if (specialAction === 'task-class-assignment-delete') {
        return res.status(200).json({
          success: true,
          data: await deleteSupabaseClassTaskAssignment(actorId, body.assignmentId as string),
        });
      }
      if (specialAction === 'task-list') {
        return res.status(200).json({success: true, data: await listSupabaseDailyTasks(actorId)});
      }
      if (specialAction === 'task-page-lock-list') {
        const data = await listSupabaseTaskPageLocks(actorId, {
          studentIds: body.studentIds,
          classId: body.classId,
          resourceId: body.resourceId,
        }, (stage, outcome) => {
          if (outcome === 'error') taskPageLockFailureStage = stage;
        });
        console.info('TASK_PAGE_LOCK_REQUEST_TIMING', {
          durationMs: Math.round(performance.now() - taskPageLockStartedAt),
          outcome: 'success',
        });
        return res.status(200).json({
          success: true,
          data,
        });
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
      if (specialAction === 'task-create-class-batch') {
        const result = await createSupabaseClassDailyTasks(actorId, {
          ...(body.data && typeof body.data === 'object' && !Array.isArray(body.data)
            ? body.data as Record<string, unknown>
            : {}),
          classId: body.classId,
          teacherId: body.teacherId,
          idempotencyKey: body.idempotencyKey,
        });
        return res.status(200).json({success: true, data: result});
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
      if (specialAction === 'task-page-lock-list') {
        const details = getTaskPageLockFailureDetails(error, taskPageLockFailureStage);
        console.info('TASK_PAGE_LOCK_REQUEST_TIMING', {
          durationMs: Math.round(performance.now() - taskPageLockStartedAt),
          outcome: 'error',
        });
        console.error('TASK_PAGE_LOCK_LOOKUP_FAILED', details.log);
        const {status, message, ...response} = details.response;
        return res.status(status).json({...response, error: message});
      }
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
      error: 'Supabase task access is retired; use the Supabase task API.',
    });
  }
  if (body.entity === 'CalismaKayitlari') {
    return res.status(410).json({
      success: false,
      error: 'Supabase study record access is retired; use the Supabase study record API.',
    });
  }
  if (body.entity === 'TamamlananSayfalar') {
    return res.status(410).json({
      success: false,
      error: 'Supabase completed page access is retired; use the Supabase completed page API.',
    });
  }
  if (body.entity === 'Bildirimler') {
    return res.status(410).json({
      success: false,
      error: 'Supabase notification access is retired; use the Supabase notification API.',
    });
  }
  if (body.entity === 'UygulamaAyarlari') {
    return res.status(410).json({
      success: false,
      error: 'Legacy app settings access has been retired; no runtime caller remains for this path.',
    });
  }
  if (specialAction === 'authCredentialMigrationDiagnostic') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(410).json({success: false, error: 'Credential migration diagnostic has been retired.'});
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
    if (
      ((assignment.assignedStartPage !== undefined || assignment.assignedEndPage !== undefined)
        && !((assignment.assignedStartPage === null && assignment.assignedEndPage === null)
          || (typeof assignment.assignedStartPage === 'number' && Number.isInteger(assignment.assignedStartPage)
            && typeof assignment.assignedEndPage === 'number' && Number.isInteger(assignment.assignedEndPage))))
      ||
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
          assignedStartPage: typeof assignment.assignedStartPage === 'number' ? assignment.assignedStartPage : undefined,
          assignedEndPage: typeof assignment.assignedEndPage === 'number' ? assignment.assignedEndPage : undefined,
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
            || typeof data.startPage !== 'number'
            || typeof data.endPage !== 'number'
          ) {
            return res.status(400).json({success: false, error: 'subjectId, title, publisher, totalPages, startPage ve endPage zorunludur.'});
          }
          const resource = await createResource(actorId, {
            subjectId: data.subjectId,
            title: data.title,
            publisher: data.publisher,
            totalPages: data.totalPages,
            startPage: data.startPage,
            endPage: data.endPage,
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
            startPage: typeof data.startPage === 'number' ? data.startPage : undefined,
            endPage: typeof data.endPage === 'number' ? data.endPage : undefined,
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
          if (data.studentNumber !== undefined && typeof data.studentNumber !== 'string') {
            return res.status(400).json({success: false, error: 'Okul numarası geçersiz.'});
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
      : operation === 'STUDENT_DEACTIVATE' || operation === 'STUDENT_PASSWORD_RESET'
        ? 'Ogrenciler'
      : operation === 'TEACHER_ARCHIVE' || operation === 'TEACHER_PASSWORD_RESET'
        ? 'Ogretmenler' : 'OgretmenOgrenciIliskileri';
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
  if (isDataManagementRequest
    && (operation === 'STUDENT_DEACTIVATE' || operation === 'STUDENT_PASSWORD_RESET')) {
    res.setHeader('Cache-Control', 'no-store');
    const studentId = typeof managementData.studentId === 'string' ? managementData.studentId : '';
    try {
      if (body.action === 'data-management-preview') {
        return res.status(200).json({
          success: true,
          data: await previewStudentAccountManagement(
            actorId,
            operation as StudentAccountOperation,
            studentId,
          ),
        });
      }
      return res.status(200).json({
        success: true,
        data: await executeStudentAccountManagement(
          actorId,
          operation as StudentAccountOperation,
          studentId,
          String(managementData.confirmation || ''),
          String(managementData.planToken || ''),
        ),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      if (error instanceof StudentAccountManagementError) {
        const messages: Record<number, string> = {
          400: 'Öğrenci hesap işlemi isteği geçersiz.',
          404: 'Öğrenci hesabı kurumunuzda bulunamadı.',
          409: error.message.includes('stale')
            ? 'Önizleme güncel değil; yeniden önizleme alın.'
            : 'Öğrenci hesabı bu işlem için uygun değil.',
          502: 'Öğrenci hesap işlemi Supabase üzerinde tamamlanamadı.',
        };
        return res.status(error.statusCode).json({
          success: false,
          error: messages[error.statusCode],
        });
      }
      console.error('SUPABASE_STUDENT_ACCOUNT_MANAGEMENT_FAILED');
      return res.status(502).json({
        success: false,
        error: 'Öğrenci hesap işlemi Supabase üzerinde tamamlanamadı.',
      });
    }
  }
  if (isDataManagementRequest && operation === 'TEACHER_PASSWORD_RESET') {
    res.setHeader('Cache-Control', 'no-store');
    const teacherId = typeof managementData.teacherId === 'string' ? managementData.teacherId : '';
    try {
      if (body.action === 'data-management-preview') {
        return res.status(200).json({
          success: true,
          data: await previewTeacherPasswordReset(actorId, teacherId),
        });
      }
      return res.status(200).json({
        success: true,
        data: await executeTeacherPasswordReset(
          actorId,
          teacherId,
          String(managementData.confirmation || ''),
          String(managementData.planToken || ''),
        ),
      });
    } catch (error) {
      if (error instanceof SupabaseActorAuthenticationError) {
        return res.status(403).json({success: false, error: 'Bu işlem için ADMIN yetkisi gerekir.'});
      }
      if (error instanceof TeacherPasswordResetError) {
        const messages: Record<number, string> = {
          400: 'Öğretmen şifre sıfırlama isteği geçersiz.',
          404: 'Öğretmen hesabı kurumunuzda bulunamadı.',
          409: error.message.includes('stale')
            ? 'Önizleme güncel değil; yeniden önizleme alın.'
            : 'Öğretmen hesabı bu işlem için uygun değil.',
          502: 'Öğretmen şifresi Supabase üzerinde sıfırlanamadı.',
        };
        return res.status(error.statusCode).json({success: false, error: messages[error.statusCode]});
      }
      console.error('SUPABASE_TEACHER_PASSWORD_RESET_FAILED');
      return res.status(502).json({success: false, error: 'Öğretmen şifresi Supabase üzerinde sıfırlanamadı.'});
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
          || typeof assignment.resourceId !== 'string' || !assignment.resourceId.trim()) {
          return res.status(400).json({success: false, error: 'studentId ve resourceId zorunludur.'});
        }
        const result = await createStudentResourceBatch(actorId, {
          resourceId: assignment.resourceId,
          studentIds: [assignment.studentId],
          assignment: {
            assignedStartPage: typeof assignment.assignedStartPage === 'number' ? assignment.assignedStartPage : undefined,
            assignedEndPage: typeof assignment.assignedEndPage === 'number' ? assignment.assignedEndPage : undefined,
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

  return res.status(410).json({
    success: false,
    error: 'Eski veri erişim işlemi artık desteklenmiyor.',
  });
}
