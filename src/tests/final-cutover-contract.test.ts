import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), 'utf8');

describe('Final Supabase cutover: authorization and scope contracts', () => {
  it('has no generic retired transport transport or runtime Sheets configuration', () => {
    const api = read('api/data.ts');
    const executable = api.replace(/\/\/[^\n]*/g, '');
    expect(executable).not.toMatch(/fetch\(|createActorAssertion|GOOGLE_SHEETS_API_TOKEN|GOOGLE_SHEETS_API_URL/);
    expect(api).not.toContain('script.google.com');
    expect(api).toContain("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");
    const diagnostic = api.slice(
      api.indexOf("if (specialAction === 'authCredentialMigrationDiagnostic')"),
      api.indexOf("if (specialAction === 'actorDiagnostic')"),
    );
    expect(diagnostic).not.toContain('process.env.NODE_ENV');
    expect(diagnostic).not.toContain('runAuthCredentialMigrationPreflight');
    expect(diagnostic).toContain('return res.status(410)');
  });

  it('retires direct teacher archive execution before legacy setup while retaining the normal Supabase flow', () => {
    const api = read('api/data.ts');
    const start = api.indexOf("if (body.action === 'data-management-execute' && operation === 'TEACHER_ARCHIVE')");
    const end = api.indexOf('if (isDataManagementRequest && !DATA_MANAGEMENT_OPERATIONS.has(operation))', start);
    expect(start).toBeGreaterThan(api.indexOf('await requireCompletedPasswordChange(req, res)'));
    expect(end).toBeGreaterThan(start);
    expect(api.slice(start, end)).toContain('return res.status(410)');
    expect(api.slice(start, end)).not.toMatch(/archiveTeacher\(|fetch\(|createActorAssertion/);
    expect(api.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'")).toBeGreaterThan(end);

    const app = read('src/context/AppContext.tsx');
    const execute = app.indexOf("if (operation === 'TEACHER_ARCHIVE')");
    const legacy = app.indexOf('const result = await dataStore.dataManagementExecute', execute);
    expect(execute).toBeGreaterThan(-1);
    expect(legacy).toBeGreaterThan(execute);
    expect(app.slice(execute, legacy)).toContain("await archiveTeacher(teacherId ?? '')");
    expect(app.slice(execute, legacy)).toContain('return {');
    expect(app).toContain("await callSupabaseWrite('supabase-teacher-archive', { teacherId })");
  });

  it('uses the authoritative task table for teacher preview and all task persistence paths', () => {
    const tasks = read('api/_lib/supabaseDailyTasksRepository.ts');
    const studyRecords = read('api/_lib/supabaseStudyRecordsRepository.ts');
    const teachers = read('api/_lib/supabaseTeachersRepository.ts');
    const preview = teachers.slice(
      teachers.indexOf('export async function previewTeacherArchive'),
      teachers.indexOf('export async function archiveTeacher'),
    );
    const taskTables = [...tasks.matchAll(/\.from\('(tasks|daily_tasks)'\)/g)].map((match) => match[1]);
    expect(taskTables).toEqual(['tasks', 'tasks', 'tasks', 'tasks', 'tasks', 'tasks', 'tasks']);
    expect(studyRecords).toContain(".from('tasks')");
    expect(studyRecords).not.toContain(".from('daily_tasks')");
    expect(preview).toContain(`countForTeacher('${taskTables[0]}')`);
    expect(preview).not.toContain("'daily_tasks'");
  });

  it('returns teacher archive preview through Supabase before legacy proxy setup', () => {
    const api = read('api/data.ts');
    const start = api.indexOf("if (body.action === 'data-management-preview' && operation === 'TEACHER_ARCHIVE')");
    const end = api.indexOf("if (isDataManagementRequest && operation === 'STUDENT_RESOURCE_ASSIGNMENTS')", start);
    const block = api.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(api.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'")).toBeGreaterThan(end);
    expect(block).toContain('await previewTeacherArchive(actorId, managementData.teacherId)');
    expect(block).toContain('return res.status(502)');
    expect(block).not.toMatch(/fetch\(|createActorAssertion|GOOGLE_SHEETS_API_TOKEN/);

    const repository = read('api/_lib/supabaseTeachersRepository.ts');
    const preview = repository.slice(
      repository.indexOf('export async function previewTeacherArchive'),
      repository.indexOf('export async function archiveTeacher'),
    );
    expect(preview).toContain('await requireSupabaseAdminActor(sessionUserId)');
    expect(preview).not.toMatch(/\.(update|insert|delete|upsert)\(/);
    expect(preview).not.toContain("'completed_pages'");
  });
  it('persists the DB-backed academic year and gates class creation behind the admin actor', () => {
    const src = read('api/_lib/supabaseClassesRepository.ts');
    const start = src.indexOf('export async function createSupabaseClass');
    const end = src.indexOf('export async function readShadowClasses', start);
    const fn = src.slice(start, end);

    expect(fn).toContain('await requireSupabaseAdminActor(sessionUserId)');
    expect(fn).toContain('organization_id: actor.organizationId');
    expect(fn).not.toMatch(/organization_id:\s*input\./);
    expect(fn).toContain('academic_year: academicYear');
    expect(fn).toContain("eq('academic_year', academicYear)");
    expect(fn).toContain('academicYear: data.academic_year');
  });

  it('rejects unsupported student profile fields instead of treating local state as persistence', () => {
    const src = read('api/_lib/supabaseStudentsRepository.ts');
    const start = src.indexOf('export async function updateSupabaseStudentProfile');
    expect(start).toBeGreaterThan(-1);
    const fn = src.slice(start, start + 2000);

    expect(fn).toContain('await requireSupabaseAdminActor(sessionUserId)');
    expect(fn).toMatch(/organization_id/);

    const appContext = read('src/context/AppContext.tsx');
    const updateStart = appContext.indexOf('const updateStudentProfile');
    const updateEnd = appContext.indexOf('const addClass', updateStart);
    const update = appContext.slice(updateStart, updateEnd);
    expect(update).toContain('Desteklenmeyen öğrenci profil alanları');
    expect(update).toContain("key !== 'phone'");
    expect(update).toContain("key !== 'parentPhone'");
    expect(update).toContain("key !== 'notes'");
    expect(update).not.toContain('{...student, ...updates, ...persistedProfile}');
  });

  it('scopes every notification repository function to the authenticated actor', () => {
    const src = read('api/_lib/supabaseNotificationsRepository.ts');

    expect(src).toContain("import {requireSupabaseActor} from './supabaseActor.js'");
    const functionNames = [
      'listSupabaseNotifications',
      'createSupabaseNotification',
      'markSupabaseNotificationRead',
      'markAllSupabaseNotificationsRead',
    ];
    for (const name of functionNames) {
      const start = src.indexOf(`export async function ${name}`);
      expect(start, `${name} should be defined`).toBeGreaterThan(-1);
      const nextExportIdx = src.indexOf('\nexport ', start + 1);
      const fn = src.slice(start, nextExportIdx === -1 ? undefined : nextExportIdx);
      expect(fn, `${name} must authenticate the caller`).toContain('requireSupabaseActor(');
    }

    // Recipient notifications must never leak across organizations.
    expect(src).toMatch(/eq\('organization_id',\s*actor\.organizationId\)/);
  });

  it('routes new mutations through the correct authorization tier in api/data.ts', () => {
    const src = read('api/data.ts');

    expect(src).toContain("'supabase-class-create'");
    expect(src).toContain("'supabase-student-profile-update'");
    const writeActionsStart = src.indexOf('SUPABASE_WRITE_ACTIONS');
    const writeActionsBlock = src.slice(writeActionsStart, writeActionsStart + 1500);
    expect(writeActionsBlock).toContain("'supabase-class-create'");
    expect(writeActionsBlock).toContain("'supabase-student-profile-update'");
    expect(writeActionsBlock).toContain("'supabase-resource-archive'");
    expect(writeActionsBlock).toContain("'supabase-teacher-update'");

    // Notifications are created/read by any authenticated role (teacher <-> student),
    // so they must NOT be folded into the ADMIN-only SUPABASE_WRITE_ACTIONS block.
    expect(writeActionsBlock).not.toContain("'notification-create'");
    const notificationBlockStart = src.indexOf("specialAction.startsWith('notification-')");
    expect(notificationBlockStart).toBeGreaterThan(-1);
  });

  it('runs resource archive as a Supabase-only early return and applies the canonical server result', () => {
    const api = read('api/data.ts');
    const archiveStart = api.indexOf("if (specialAction === 'supabase-resource-archive')");
    const nextBranchStart = api.indexOf("if (specialAction === 'supabase-resource-topic-create')", archiveStart);
    const archiveBlock = api.slice(archiveStart, nextBranchStart);
    const tokenStart = api.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");

    expect(archiveStart).toBeGreaterThan(-1);
    expect(nextBranchStart).toBeGreaterThan(archiveStart);
    expect(tokenStart).toBeGreaterThan(nextBranchStart);
    expect(archiveBlock).toContain('await archiveResource(actorId, data.resourceId)');
    expect(archiveBlock).toContain('return res.status(200)');
    expect(archiveBlock).not.toContain('createActorAssertion');
    expect(archiveBlock).not.toContain('fetch(');
    expect(archiveBlock).not.toContain('GOOGLE_SHEETS_API_TOKEN');

    const appContext = read('src/context/AppContext.tsx');
    const contextStart = appContext.indexOf('const archiveResource = async');
    const contextEnd = appContext.indexOf('const dataManagementPreview', contextStart);
    const contextBlock = appContext.slice(contextStart, contextEnd);
    expect(contextBlock).toContain("callSupabaseWrite('supabase-resource-archive', {resourceId})");
    expect(contextBlock).toContain('result.resource as Resource');
    expect(contextBlock).toContain('setResources(');
    expect(contextBlock).toContain("action: 'RESOURCE_ARCHIVED'");
    expect(contextBlock).not.toContain('dataStore.resources.archive');
    expect(contextBlock).not.toContain('markSupabaseSnapshotDirty');
  });

  it('runs teacher list/get as a Supabase-only early return without a Sheets fallback', () => {
    const api = read('api/data.ts');
    const teacherReadStart = api.indexOf(
      "if (body.entity === 'Ogretmenler' && (body.action === 'list' || body.action === 'get'))",
    );
    const nextBranchStart = api.indexOf(
      "if (body.entity === 'OgretmenSinifIliskileri' && (body.action === 'list' || body.action === 'get'))",
      teacherReadStart,
    );
    const teacherReadBlock = api.slice(teacherReadStart, nextBranchStart);
    const tokenStart = api.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");

    expect(teacherReadStart).toBeGreaterThan(-1);
    expect(nextBranchStart).toBeGreaterThan(teacherReadStart);
    expect(tokenStart).toBeGreaterThan(nextBranchStart);
    expect(teacherReadBlock).toContain('await requireSupabaseActor(actorId)');
    expect(teacherReadBlock).toContain('await readTeacherProfiles(actor');
    expect(teacherReadBlock).toContain("error: 'Teachers read failed.'");
    expect(teacherReadBlock).not.toContain('fallback');
    expect(teacherReadBlock).not.toContain('createActorAssertion');
    expect(teacherReadBlock).not.toContain('fetch(');
    expect(teacherReadBlock).not.toContain('GOOGLE_SHEETS_API_TOKEN');
  });

  it('routes all teacher writes through Supabase before the legacy retired transport block', () => {
    const api = read('api/data.ts');
    const teacherReadStart = api.indexOf("if (body.entity === 'Ogretmenler'");
    const teacherWriteStart = api.indexOf("if (body.entity === 'Ogretmenler'", teacherReadStart + 1);
    const nextBranchStart = api.indexOf(
      "if (body.entity === 'OgretmenSinifIliskileri'",
      teacherWriteStart,
    );
    const teacherWriteBlock = api.slice(teacherWriteStart, nextBranchStart);
    const tokenStart = api.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");

    expect(teacherWriteStart).toBeGreaterThan(-1);
    expect(nextBranchStart).toBeGreaterThan(teacherWriteStart);
    expect(tokenStart).toBeGreaterThan(nextBranchStart);
    expect(teacherWriteBlock).toContain('await requireSupabaseAdminActor(actorId)');
    expect(teacherWriteBlock).toContain('await createTeacher(actorId');
    expect(teacherWriteBlock).toContain('await updateTeacher(actorId');
    expect(teacherWriteBlock).toContain('await archiveTeacher(actorId');
    expect(teacherWriteBlock).not.toContain('createActorAssertion');
    expect(teacherWriteBlock).not.toContain('fetch(');
    expect(teacherWriteBlock).not.toContain('GOOGLE_SHEETS_API_TOKEN');
    expect(teacherWriteBlock).not.toContain('fallback');

    const appContext = read('src/context/AppContext.tsx');
    expect(appContext).toContain("callSupabaseWrite('supabase-teacher-create'");
    expect(appContext).toContain("callSupabaseWrite('supabase-teacher-archive'");
    expect(appContext).not.toContain('dataStore.teacherProfiles.create');
    expect(appContext).not.toContain('dataStore.teacherProfiles.delete');
  });

  it('propagates notification read failures without overwriting cached notifications with an empty list', () => {
    const src = read('api/data.ts');
    const scopedStart = src.indexOf("if (specialAction === 'scopedSnapshot')");
    expect(scopedStart).toBeGreaterThan(-1);
    const scopedBlock = src.slice(scopedStart, scopedStart + 4000);

    expect(scopedBlock).toContain('Promise.allSettled(collections.map(([, read]) => read()))');
    expect(scopedBlock).toContain("['notifications', () => listSupabaseNotifications(actorId)]");
    expect(scopedBlock).toContain('if (failedCollections.length)');
    expect(scopedBlock).toContain('failedCollections');
    expect(scopedBlock).toContain('return res.status(502).json({success:false, schemaErrors, error:');
    expect(src).not.toContain('listSupabaseNotifications(actorId).catch(() => [])');
    expect(src).toContain('SCOPED_SNAPSHOT_READ_FAILED');
  });

  it('runs scopedSnapshot as a fully Supabase-only early return with zero retired transport dependency', () => {
    const src = read('api/data.ts');
    const scopedStart = src.indexOf("if (specialAction === 'scopedSnapshot')");
    expect(scopedStart).toBeGreaterThan(-1);
    // The scopedSnapshot branch must return before falling through to the
    // shared legacy block that configures retired transport fetch/token/assertion.
    const nextBranchStart = src.indexOf(
      "if (typeof specialAction === 'string' && SUPABASE_TEACHER_READ_ACTIONS.has(specialAction))",
      scopedStart,
    );
    expect(nextBranchStart).toBeGreaterThan(scopedStart);
    const scopedBlock = src.slice(scopedStart, nextBranchStart);
    // Strip `//` comments first: this is a text-contract test for executable
    // code, not for explanatory prose that may legitimately name the things
    // it says must not be used.
    const scopedCode = scopedBlock
      .split(/\r?\n/)
      .map((line) => line.replace(/\/\/.*$/, ''))
      .join('\n');

    expect(scopedCode).not.toContain('GOOGLE_SHEETS_API_TOKEN');
    expect(scopedCode).not.toContain('GOOGLE_SHEETS_API_URL');
    expect(scopedCode).not.toContain('createActorAssertion');
    expect(scopedCode).not.toContain('fetch(');
    expect(scopedCode).not.toMatch(/\bawait fetch\b/);
    expect(scopedBlock).toContain('listSupabaseWeeklyPlans(actorId)');
    expect(scopedBlock).toContain('weeklyPlans: scopedWeeklyPlans ?? []');
    expect(scopedBlock).toContain('listSupabaseAuditLogs(actorId)');
    expect(scopedBlock).toContain('auditLogs: scopedAuditLogs ?? []');
    expect(scopedBlock).toContain('listSupabaseDailyTasks(actorId)');
    expect(scopedBlock).toContain('listSupabaseStudyRecords(actorId)');
    expect(scopedBlock).toContain('listSupabaseCompletedPages(actorId)');
    expect(scopedBlock).toContain('listSupabaseNotifications(actorId)');
  });

  it('routes every HaftalikPlanlar operation through Supabase before retired transport setup', () => {
    const src = read('api/data.ts');
    const weeklyStart = src.indexOf("if (body.entity === 'HaftalikPlanlar')");
    const snapshotStart = src.indexOf("if (specialAction === 'snapshot')", weeklyStart);
    const tokenStart = src.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");
    expect(weeklyStart).toBeGreaterThan(-1);
    expect(snapshotStart).toBeGreaterThan(weeklyStart);
    expect(tokenStart).toBeGreaterThan(snapshotStart);

    const weeklyBlock = src.slice(weeklyStart, snapshotStart);
    expect(weeklyBlock).toContain('listSupabaseWeeklyPlans(actorId)');
    expect(weeklyBlock).toContain('getSupabaseWeeklyPlan(actorId, body.id)');
    expect(weeklyBlock).toContain('createSupabaseWeeklyPlan(actorId, body.data)');
    expect(weeklyBlock).toContain('updateSupabaseWeeklyPlan(actorId, body.id, body.data)');
    expect(weeklyBlock).toContain('deleteSupabaseWeeklyPlan(actorId, body.id)');
    expect(weeklyBlock).not.toContain('GOOGLE_SHEETS_API_TOKEN');
    expect(weeklyBlock).not.toContain('createActorAssertion');
    expect(weeklyBlock).not.toContain('fetch(');
  });

  it('prevents duplicate classes within the same organization and academic year', () => {
    const src = read('api/_lib/supabaseClassesRepository.ts');
    expect(src).toContain('canonicalClassName');
    expect(src).toContain('A class with this name already exists for the academic year.');
    expect(src).toContain("eq('organization_id', actor.organizationId)");
    expect(src).toContain("eq('academic_year', academicYear)");
  });

  it('uses Supabase classes for snapshots and preserves class writes in the cache-first path', () => {
    const repository = read('api/_lib/supabaseClassesRepository.ts');
    const readStart = repository.indexOf('export async function listSupabaseClasses');
    const readEnd = repository.indexOf('export async function createSupabaseClass', readStart);
    const classesRead = repository.slice(readStart, readEnd);
    expect(classesRead).toContain('await requireSupabaseActor(sessionUserId)');
    expect(classesRead).toContain("eq('organization_id', actor.organizationId)");
    expect(classesRead).toContain('academic_year');

    const sheetsApi = readFileSync(resolve(process.cwd(), 'api/data.ts'), 'utf8');
    expect(sheetsApi).toContain('async function readSupabaseInitialSnapshot');
    expect(sheetsApi).toContain('listSupabaseClasses(actorId)');
    expect(sheetsApi).toContain("if (specialAction === 'snapshot')");
    expect(sheetsApi).toContain('classes,');

    const appContext = read('src/context/AppContext.tsx');
    const addClassStart = appContext.indexOf('const addClass');
    const addClassEnd = appContext.indexOf('const addSubject', addClassStart);
    const addClass = appContext.slice(addClassStart, addClassEnd);
    expect(addClass).toContain('markSupabaseSnapshotDirty();');
  });

  it('never forwards a Sheets-origin weeklyPlanId when creating tasks from the weekly planner', () => {
    const src = read('src/components/teacher/WeeklyPlanner.tsx');
    expect(src).not.toMatch(/weeklyPlanId:\s*weeklyPlans\.find/);
  });

  it('routes audit reads and appends through Supabase before retired transport setup', () => {
    const appContext = read('src/context/AppContext.tsx');
    const start = appContext.indexOf('const addAuditLog');
    const end = appContext.indexOf('\n  };', start);
    const fn = appContext.slice(start, end);
    expect(fn).toContain("persistScopedCreate('auditLogs'");
    expect(fn).toContain('setAuditLogs((prev) => [newLog, ...prev])');
    expect(fn).toContain('persisted as AuditLog');

    const studentDetail = read('src/components/teacher/StudentDetail.tsx');
    expect(studentDetail).toContain('AuditLogModal');
    expect(studentDetail).toContain("activeTab === 'audit'");

    const sheetsApi = read('api/data.ts');
    const auditStart = sheetsApi.indexOf("if (body.entity === 'IslemKayitlari')");
    const weeklyStart = sheetsApi.indexOf("if (body.entity === 'HaftalikPlanlar')", auditStart);
    const tokenStart = sheetsApi.indexOf("error: 'Eski veri erişim işlemi artık desteklenmiyor.'");
    expect(auditStart).toBeGreaterThan(-1);
    expect(weeklyStart).toBeGreaterThan(auditStart);
    expect(tokenStart).toBeGreaterThan(weeklyStart);
    const auditBlock = sheetsApi.slice(auditStart, weeklyStart);
    expect(auditBlock).toContain('listSupabaseAuditLogs(actorId)');
    expect(auditBlock).toContain('getSupabaseAuditLog(actorId, body.id)');
    expect(auditBlock).toContain('appendSupabaseAuditLog(actorId, body.data)');
    expect(auditBlock).toContain('Audit logs are append-only.');
    expect(auditBlock).not.toContain('GOOGLE_SHEETS_API_TOKEN');
    expect(auditBlock).not.toContain('createActorAssertion');
    expect(auditBlock).not.toContain('fetch(');
    expect(sheetsApi).not.toContain("(data as Record<string, unknown>).auditLogs = [];");

    const repository = read('api/_lib/supabaseAuditLogsRepository.ts');
    expect(repository).not.toContain('export async function updateSupabaseAuditLog');
    expect(repository).not.toContain('export async function deleteSupabaseAuditLog');
    expect(repository).toContain("eq('organization_id', actor.organizationId)");
    expect(repository).toContain("query = query.eq('user_id', actor.id)");

    const studentCompletionStart = appContext.indexOf('const completeLateDailyTask');
    const studentCompletionEnd = appContext.indexOf(
      '// Progress calculator for a student',
      studentCompletionStart,
    );
    const studentCompletion = appContext.slice(studentCompletionStart, studentCompletionEnd);
    expect(studentCompletion).not.toContain('addAuditLog(');
  });

  it('exposes notification read methods used by NotificationsModal', () => {
    const appContext = read('src/context/AppContext.tsx');
    expect(appContext).toContain('markNotificationAsRead');
    expect(appContext).toContain('markAllNotificationsAsRead');

    const modal = read('src/components/common/NotificationsModal.tsx');
    expect(modal).toContain('markNotificationsAsRead');
    expect(modal).toContain('void markNotificationsAsRead(');
  });
});
