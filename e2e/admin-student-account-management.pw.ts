import {expect, test} from '@playwright/test';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';

const admin = {
  id: 'admin-student-account-test',
  email: 'admin@example.test',
  fullName: 'Test Yönetici',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'org-student-account-test',
  createdAt: '2026-01-01T00:00:00.000Z',
  isActive: true,
};

for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
  test(`eski veri yönetimi iki hesap türünde de şifre sıfırlamayı kademe yönetimine yönlendirir (${viewport.width})`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(({prefix, currentAdmin}) => {
      const studentUser = {
        id: 'student-user-account-test',
        email: 'ogrenci@example.test',
        fullName: 'Ayşe Öğrenci',
        role: 'STUDENT',
        organizationId: currentAdmin.organizationId,
        createdAt: '2026-01-02T00:00:00.000Z',
        isActive: true,
      };
      const teacherUser = {
        id: 'teacher-user-account-test', email: 'ogretmen@example.test',
        fullName: 'Can Öğretmen', role: 'TEACHER',
        organizationId: currentAdmin.organizationId,
        createdAt: '2026-01-02T00:00:00.000Z', isActive: true,
      };
      const values = {
        organizations: [{
          id: currentAdmin.organizationId,
          name: 'Test Kurumu',
          code: 'TEST',
          createdAt: '2026-01-01T00:00:00.000Z',
        }],
        users: [currentAdmin, studentUser, teacherUser],
        classes: [{
          id: 'class-account-test',
          organizationId: currentAdmin.organizationId,
          name: '8-A',
          gradeLevel: 8,
          academicYear: '2026-2027',
          isActive: true,
        }],
        studentProfiles: [{
          id: 'student-profile-account-test',
          userId: studentUser.id,
          classId: 'class-account-test',
          studentNumber: '123',
          organizationId: currentAdmin.organizationId,
        }],
        teacherProfiles: [{
          id: 'teacher-profile-account-test', userId: teacherUser.id,
          branchSubjectId: 'subject-account-test', organizationId: currentAdmin.organizationId,
        }],
        tcr: [],
        tsr: [],
      };
      localStorage.clear();
      sessionStorage.clear();
      for (const [suffix, value] of Object.entries(values)) {
        localStorage.setItem(`${prefix}_${suffix}`, JSON.stringify(value));
      }
    }, {prefix: STORAGE_PREFIX, currentAdmin: admin});

    await page.route('**/api/auth', async (route) => {
      await route.fulfill({json: {success: true, user: admin}});
    });
    await page.route('**/api/data', async (route) => {
      await route.fulfill({json: {success: true, data: []}});
    });

    const checkResetClosed = async () => {
      await expect(page.getByText('Şifre sıfırlamak için kademe yönetimini kullanın.', {exact: true})).toBeVisible();
      await expect(page.getByRole('button', {name: /şifre|parola/i})).toHaveCount(0);
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
    };
    await page.goto('/');
    await page.getByRole('button', {name: /^Veri Yönetimi/}).click();
    await expect(page.getByRole('heading', {name: 'Veri Yönetimi', exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Öğrenciler', exact: true}).click();
    await page.getByLabel('Öğrenci seçin').selectOption('student-profile-account-test');

    await expect(page.getByRole('heading', {name: 'Ayşe Öğrenci', exact: true})).toBeVisible();
    await expect(page.getByText('ogrenci@example.test', {exact: true})).toBeVisible();
    await checkResetClosed();
    await expect(page.getByRole('button', {name: 'Öğrenciyi pasife al', exact: true})).toBeEnabled();
    await page.getByRole('button', {name: 'Öğretmenler', exact: true}).click();
    await page.getByLabel('Öğretmen seçin').selectOption('teacher-profile-account-test');
    await expect(page.getByRole('heading', {name: 'Can Öğretmen', exact: true})).toBeVisible();
    await checkResetClosed();
  });
}
