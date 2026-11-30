import {expect, test} from '@playwright/test';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';
const admin = {
  id: 'exam-metadata-admin',
  email: 'admin@example.test',
  fullName: 'Test Yönetici',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'org-exam-metadata',
  createdAt: '2026-01-01T00:00:00.000Z',
  isActive: true,
};

test('exam metadata editing is separated from exam entry and preserves import details', async ({page}) => {
  const examImports = [
    {
      importId: 'exam-old',
      title: 'Eski Deneme',
      examDate: '2026-10-15',
      uploadedAt: '2026-10-15T10:00:00.000Z',
      registeredStudentCount: 2,
    },
    {
      importId: 'exam-new',
      title: 'Yeni Deneme',
      examDate: '2026-11-25',
      uploadedAt: '2026-11-26T10:00:00.000Z',
      registeredStudentCount: 5,
    },
  ];

  await page.addInitScript(({prefix, organizationId, adminUser}) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(`${prefix}_organizations`, JSON.stringify([{
      id: organizationId,
      name: 'Deneme Metadata E2E Kurumu',
      code: 'META',
      createdAt: adminUser.createdAt,
    }]));
    localStorage.setItem(`${prefix}_users`, JSON.stringify([adminUser]));
    localStorage.setItem(`${prefix}_classes`, JSON.stringify([]));
    localStorage.setItem(`${prefix}_studentProfiles`, JSON.stringify([]));
    localStorage.setItem(`${prefix}_teacherProfiles`, JSON.stringify([]));
    localStorage.setItem(`${prefix}_tcr`, JSON.stringify([]));
    localStorage.setItem(`${prefix}_tsr`, JSON.stringify([]));
  }, {prefix: STORAGE_PREFIX, organizationId: admin.organizationId, adminUser: admin});

  await page.route('**/api/auth', async (route) => {
    await route.fulfill({json: {success: true, user: admin, examResultsEnabled: true}});
  });
  await page.route('**/api/data', async (route) => {
    await route.fulfill({json: {success: true, data: []}});
  });

  let updatePayload: Record<string, unknown> | undefined;
  await page.route('**/api/exam-results*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.searchParams.get('action') === 'status') {
      await route.fulfill({json: {success: true, data: {enabled: true}}});
      return;
    }
    if (request.method() === 'GET' && url.searchParams.get('action') === 'review') {
      await route.fulfill({json: {success: true, data: []}});
      return;
    }
    if (request.method() === 'GET' && url.searchParams.get('action') === 'imports') {
      await route.fulfill({json: {success: true, data: examImports}});
      return;
    }
    if (request.method() === 'POST') {
      updatePayload = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill({json: {success: true, data: {
        importId: updatePayload.importId,
        title: updatePayload.title,
        examDate: updatePayload.examDate,
      }}});
      return;
    }
    await route.fulfill({status: 400, json: {success: false, error: 'Unexpected E2E request.'}});
  });

  await page.goto('/');
  await page.getByRole('button', {name: /Deneme Sonuçları/}).click();
  await expect(page.getByRole('heading', {name: 'Deneme Sonuçları', exact: true})).toBeVisible();
  await expect(page.getByRole('tab', {name: 'Deneme Sonucu Gir'})).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)')).toBeVisible();
  await expect(page.getByText('Eski Deneme', {exact: true})).toHaveCount(0);

  await page.getByRole('tab', {name: 'Deneme Sonuçlarını Düzenle'}).click();
  await expect(page.getByRole('tab', {name: 'Deneme Sonuçlarını Düzenle'})).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#exam-results-enter-panel')).toHaveCount(0);
  const rows = page.getByRole('list', {name: 'Sınav tarihine göre sıralanmış denemeler'}).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Yeni Deneme');
  await expect(rows.nth(0)).toContainText('5 öğrenci');
  await expect(rows.nth(0)).toContainText('26.11.2026');
  await expect(rows.nth(1)).toContainText('Eski Deneme');
  await expect(page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)')).toHaveCount(0);

  await rows.nth(0).getByRole('button', {name: 'Düzenle'}).click();
  await expect(rows.nth(0).locator('input')).toHaveCount(2);
  await expect(rows.nth(0).locator('input').nth(0)).toHaveJSProperty('type', 'text');
  await expect(rows.nth(0).locator('input').nth(1)).toHaveAttribute('type', 'date');
  await rows.nth(0).getByLabel('Yeni Deneme deneme adı').fill('Düzenlenmiş Yeni Deneme');
  await rows.nth(0).getByLabel('Yeni Deneme sınav tarihi').fill('2026-11-27');
  await rows.nth(0).getByRole('button', {name: 'Kaydet'}).click();
  await expect(page.getByRole('status')).toContainText('Deneme adı ve tarihi güncellendi');
  expect(updatePayload).toMatchObject({
    action: 'update-metadata',
    importId: 'exam-new',
    title: 'Düzenlenmiş Yeni Deneme',
    examDate: '2026-11-27',
  });
  await expect(rows.nth(0)).toContainText('Düzenlenmiş Yeni Deneme');
  await expect(rows.nth(0)).toContainText('5 öğrenci');
  await expect(rows.nth(0)).toContainText('26.11.2026');

  await page.getByRole('tab', {name: 'Deneme Sonucu Gir'}).click();
  await expect(page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)')).toBeVisible();
});
