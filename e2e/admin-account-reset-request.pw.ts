import {expect, test} from '@playwright/test';

test('kademe yönetimi doğru hesabı sıfırlar ve geçici şifreyi yalnızca ilk yanıtta gösterir', async ({page}) => {
  test.skip(process.env.VITE_DATA_STORE_PROVIDER !== 'SUPABASE', 'Requires the Supabase-provider build.');
  const admin = {
    id: 'admin-reset-test', email: 'admin@example.test', fullName: 'Test Yönetici',
    role: 'INSTITUTE_ADMIN', organizationId: 'org-reset-test',
    createdAt: '2026-01-01T00:00:00.000Z', isActive: true,
  };
  const student = {
    id: 'student-user-reset-test', email: 'student@example.test', fullName: 'Ayşe Öğrenci',
    role: 'STUDENT', organizationId: admin.organizationId,
    createdAt: '2026-01-01T00:00:00.000Z', isActive: true,
  };
  const teacher = {
    id: 'teacher-user-reset-test', email: 'teacher@example.test', fullName: 'Can Öğretmen',
    role: 'TEACHER', organizationId: admin.organizationId,
    createdAt: '2026-01-01T00:00:00.000Z', isActive: true,
  };
  const snapshot = {
    organizations: [{id: admin.organizationId, name: 'Test Kurumu', code: 'TEST', createdAt: admin.createdAt}],
    users: [admin, student, teacher],
    studentProfiles: [{
      id: 'student-profile-reset-test', userId: student.id, classId: 'class-reset-test',
      studentNumber: '123', organizationId: admin.organizationId,
    }],
    teacherProfiles: [{
      id: 'teacher-profile-reset-test', userId: teacher.id,
      branchSubjectId: 'subject-reset-test', organizationId: admin.organizationId,
    }],
    teacherClassRelations: [],
    classes: [{
      id: 'class-reset-test', organizationId: admin.organizationId,
      name: '8-A', gradeLevel: 8, academicYear: '2026-2027', isActive: true,
    }],
    subjects: [], resources: [], resourceTopics: [], studentResources: [],
  };
  const allowedLevels = ['MIDDLE_SCHOOL', 'HIGH_SCHOOL'];
  const targets = [
    {kind: 'STUDENTS', tab: /^Öğrenciler/, panel: /^Hesap, nakil/, operation: 'RESET_STUDENT_PASSWORD',
      id: snapshot.studentProfiles[0].id, user: student, version: 'a'.repeat(64)},
    {kind: 'TEACHERS', tab: /^Öğretmenler/, panel: /^Hesap güvenliği/, operation: 'RESET_TEACHER_PASSWORD',
      id: teacher.id, user: teacher, version: 'b'.repeat(64)},
  ];
  type ResetRequest = {action: string; educationLevel: string; data: {
    entityId: string; expectedVersion: string; requestId: string; operation: string;
  }};
  const requests: ResetRequest[] = [];
  const legacyCalls: string[] = [];
  const issued = new Set<string>();
  const sample = 'SyntheticOnly'.padEnd(24, 'X');
  let loseResponse = false;

  await page.addInitScript(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.route('**/api/auth', async (route) => {
    await route.fulfill({json: {success: true, user: admin, adminSchoolPortalPreview: true}});
  });
  await page.route('**/api/data', async (route) => {
    const body = route.request().postDataJSON() as {
      action: string; scope?: unknown; educationLevel?: string; data?: {kind?: string};
    };
    if (body.action === 'snapshot') {
      await route.fulfill({json: {success: true, data: {...snapshot, scope: body.scope}}});
      return;
    }
    if (body.action === 'scopedSnapshot') {
      await route.fulfill({json: {success: true, data: {
        scope: body.scope, teacherStudentRelations: [], teacherClassRelations: [],
        classResourceAssignments: [], teacherResources: [], studentCompletedPages: [],
        completedPagesSource: 'SUPABASE', weeklyPlans: [], dailyTasks: [],
        studyRecords: [], notifications: [], auditLogs: [], appSettings: [],
      }}});
      return;
    }
    const ok = (data: unknown) => route.fulfill({json: {success: true, data}});
    const {action, educationLevel} = body;
    const kind = body.data?.kind;
    if (action === 'admin-school-management-access') return ok({allowedLevels});
    if (action === 'admin-school-directory') {
      return ok({allowedLevels, educationLevel, kind, teachers: [], teacherCount: 0,
        students: [], studentCount: 0, classes: [], classCount: 0, subjects: [], subjectCount: 0,
        resources: [], resourceCount: 0});
    }
    if (action === 'admin-lifecycle-directory') {
      const target = targets.find(item => item.kind === kind);
      if (!target) return route.abort();
      const entry = {id: target.id, name: target.user.fullName, info: target.user.email,
        active: true, accountActive: true, version: target.version, classId: null,
        studentNumber: null, operations: [target.operation]};
      return ok({allowedLevels, educationLevel, kind, entryCount: 2, destinationCount: 0, destinations: [],
        entries: [{...entry, id: 'other', name: 'Başka kayıt', info: 'other@example.test'}, entry]});
    }
    if (action === 'admin-lifecycle-mutate') {
      const request: ResetRequest = route.request().postDataJSON();
      requests.push(request);
      const {requestId, entityId, operation} = request.data;
      const replayed = issued.has(requestId);
      issued.add(requestId);
      // Simulate a committed reset whose first response never reached the browser.
      if (loseResponse && !replayed) return route.abort();
      return ok({educationLevel, requestId, entityId, operation, newStudentId: null, replayed,
        ...(!replayed ? {temporaryPassword: sample} : {})});
    }
    if (action === 'data-management-preview' || action === 'data-management-execute') legacyCalls.push(action);
    return ok([]);
  });

  const dialog = page.getByRole('dialog', {name: 'Geçici şifre oluşturuldu'});
  const assertCleared = async () => {
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(sample);
    expect(await page.evaluate(value => [localStorage, sessionStorage].some(
      storage => JSON.stringify(storage).includes(value)), sample)).toBe(false);
  };

  for (const target of targets) {
    await page.goto('/');
    await page.getByRole('button', {name: target.tab}).click();
    for (const lost of [false, true]) {
      loseResponse = lost;
      const start = requests.length;
      await page.getByRole('button', {name: target.panel}).click();
      await page.getByRole('button', {name: new RegExp(target.user.fullName)}).click();
      await page.getByRole('combobox', {name: /^İşlem/}).selectOption(target.operation);
      await expect(page.getByText(/Onayınızdan sonra sunucu geçici şifre oluşturacak/)).toBeVisible();
      await expect(page.locator('input[autocomplete="new-password"]')).toHaveCount(0);
      await page.getByRole('button', {name: 'İşlemi kontrol et'}).click();
      await assertCleared();
      expect(requests).toHaveLength(start);
      const confirm = page.getByRole('button', {name: 'Onayla ve kaydet'});
      await confirm.click();
      if (lost) {
        await expect(page.getByText(/Sonuç doğrulanamadı/)).toBeVisible();
        await assertCleared();
        await confirm.click();
        await expect(page.getByText(/Şifre tekrar gösterilemez/)).toBeVisible();
        expect(requests[start + 1]).toEqual(requests[start]);
      } else {
        await expect(dialog).toContainText(target.user.fullName);
        await expect(dialog.locator('code')).toHaveText(sample);
        await dialog.getByRole('button', {name: 'Şifreyi gizle ve kapat'}).click();
        await expect(page.getByText(/İlk girişte şifre değişikliği zorunludur/)).toBeVisible();
      }
      await assertCleared();
      expect(requests).toHaveLength(start + (lost ? 2 : 1));
      // Exact keys also rule out a password or password hash supplied by the client.
      expect(requests[start]).toEqual({
        action: 'admin-lifecycle-mutate', educationLevel: 'MIDDLE_SCHOOL',
        data: {entityId: target.id, operation: target.operation, expectedVersion: target.version,
          requestId: expect.stringMatching(/^[0-9a-f-]{36}$/i)},
      });
    }
  }
  expect(issued.size).toBe(4);
  expect(legacyCalls).toEqual([]);
});
