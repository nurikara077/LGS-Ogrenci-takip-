import {expect, test} from '@playwright/test';

test('admin sends the selected student and teacher IDs when confirming password resets', async ({page}) => {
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
  const executeRequests: Array<Record<string, unknown>> = [];

  await page.addInitScript(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.route('**/api/auth', async (route) => {
    await route.fulfill({json: {success: true, user: admin}});
  });
  await page.route('**/api/data', async (route) => {
    const body = route.request().postDataJSON() as {
      action?: string; scope?: unknown; data?: {operation?: string; studentId?: string; teacherId?: string};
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
    if (body.action === 'data-management-preview') {
      const isStudent = body.data?.operation === 'STUDENT_PASSWORD_RESET';
      await route.fulfill({json: {success: true, data: {
        operation: body.data?.operation,
        organizationId: admin.organizationId,
        ...(isStudent ? {studentId: body.data?.studentId} : {teacherId: body.data?.teacherId}),
        targetCount: 1, protectedPrivateTutorCount: 0, planToken: 'preview-token',
        ...(isStudent ? {studentAccountEffects: {
          userId: student.id, fullName: student.fullName, email: student.email,
          currentStatus: 'ACTIVE', action: 'RESET_PASSWORD', requiresPasswordChange: true,
        }} : {teacherAccountEffects: {
          userId: teacher.id, fullName: teacher.fullName, email: teacher.email,
          requiresPasswordChange: true,
        }}),
      }}});
      return;
    }
    if (body.action === 'data-management-execute') {
      executeRequests.push(body as Record<string, unknown>);
      await route.fulfill({json: {success: true, data: {
        operation: body.data?.operation, organizationId: admin.organizationId,
        targetCount: 1, cleanedCount: 1, residualCount: 0, planToken: 'preview-token',
      }}});
      return;
    }
    await route.fulfill({json: {success: true, data: []}});
  });

  await page.goto('/');
  await page.getByRole('button', {name: /^Veri Yönetimi/}).click();
  await page.getByRole('button', {name: 'Öğrenciler', exact: true}).click();
  await page.getByLabel('Öğrenci seçin').selectOption('student-profile-reset-test');
  await page.getByRole('button', {name: 'Şifreyi 12345 yap', exact: true}).click();
  await page.getByPlaceholder('ŞİFREYİ 12345 YAP').fill('ŞİFREYİ 12345 YAP');
  await page.getByRole('button', {name: 'Onayla ve uygula'}).click();
  await expect.poll(() => executeRequests.length).toBe(1);
  expect(executeRequests[0]).toMatchObject({
    entity: 'Ogrenciler', data: {
      operation: 'STUDENT_PASSWORD_RESET', studentId: 'student-profile-reset-test',
      confirmation: 'ŞİFREYİ 12345 YAP', planToken: 'preview-token',
    },
  });

  await page.getByRole('button', {name: 'Öğretmenler', exact: true}).click();
  await page.getByLabel('Öğretmen seçin').selectOption('teacher-profile-reset-test');
  await page.getByRole('button', {name: 'Şifreyi 12345 yap', exact: true}).click();
  await page.getByPlaceholder('ÖĞRETMEN ŞİFRESİNİ 12345 YAP').fill('ÖĞRETMEN ŞİFRESİNİ 12345 YAP');
  await page.getByRole('button', {name: 'Onayla ve uygula'}).click();
  await expect.poll(() => executeRequests.length).toBe(2);
  expect(executeRequests[1]).toMatchObject({
    entity: 'Ogretmenler', data: {
      operation: 'TEACHER_PASSWORD_RESET', teacherId: 'teacher-profile-reset-test',
      confirmation: 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', planToken: 'preview-token',
    },
  });
});
