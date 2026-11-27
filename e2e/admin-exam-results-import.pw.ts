import {expect, test} from '@playwright/test';
import ExcelJS from 'exceljs';
import {resolve} from 'node:path';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';
const admin = {
  id: 'exam-import-admin',
  email: 'admin@example.test',
  fullName: 'Test Yönetici',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'org-exam-import',
  createdAt: '2026-01-01T00:00:00.000Z',
  isActive: true,
};
const student = {
  id: 'exam-import-student-user',
  email: 'student@example.test',
  fullName: 'Eşleşme Test Öğrencisi',
  role: 'STUDENT',
  organizationId: admin.organizationId,
  createdAt: '2026-01-02T00:00:00.000Z',
  isActive: true,
};

async function workbookWithExamMetadata(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');
  worksheet.getCell('A1').value = 'Sınav Adı';
  worksheet.getCell('B1').value = 'Otomatik Metadata E2E Denemesi';
  worksheet.getCell('A2').value = 'Sınav Tarihi';
  worksheet.getCell('B2').value = '25.11.2026';
  const headers = ['Sınıf', 'Öğrenci No', 'Ad Soyad'];
  const subjectNames = [
    'Türkçe',
    'Sosyal Bilgiler',
    'Din Kültürü ve Ahlak Bilgisi',
    'İngilizce',
    'Matematik',
    'Fen Bilimleri',
  ];
  subjectNames.forEach((name) => headers.push(`${name} Doğru`, `${name} Yanlış`));
  headers.forEach((header, index) => {
    worksheet.getCell(3, index + 1).value = header;
  });
  const values: Array<string | number> = ['8-A', 'SYN-AUTO-001', 'Sentetik Otomatik Öğrenci'];
  subjectNames.forEach((_, index) => values.push(10 + index, index));
  values.forEach((value, index) => {
    worksheet.getCell(4, index + 1).value = value;
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('real Okulistik workbook previews, handles unmatched students, bulk-saves, and shows results in the student profile', async ({page}) => {
  const values = {
    organizations: [{
      id: admin.organizationId,
      name: 'Excel İçe Aktarma Test Kurumu',
      code: 'IMPORT',
      createdAt: admin.createdAt,
    }],
    users: [admin, student],
    classes: [{
      id: 'exam-import-class',
      organizationId: admin.organizationId,
      name: '8-A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
    }],
    studentProfiles: [{
      id: 'exam-import-student-profile',
      userId: student.id,
      classId: 'exam-import-class',
      studentNumber: 'test-number',
      organizationId: admin.organizationId,
    }],
    teacherProfiles: [],
    tcr: [],
    tsr: [],
  };

  await page.addInitScript(({prefix, entries}) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [suffix, value] of Object.entries(entries)) {
      localStorage.setItem(`${prefix}_${suffix}`, JSON.stringify(value));
    }
  }, {prefix: STORAGE_PREFIX, entries: values});
  await page.route('**/api/auth', async (route) => {
    await route.fulfill({json: {success: true, user: admin, examResultsEnabled: true}});
  });
  await page.route('**/api/data', async (route) => {
    await route.fulfill({json: {success: true, data: []}});
  });

  let previewRows: Array<Record<string, unknown>> = [];
  let previewCalls = 0;
  let processCalls = 0;
  const savedExamTitle = 'Yerel Okulistik E2E Denemesi';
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
    if (request.method() === 'GET') {
      await route.fulfill({json: {success: true, data: [{
        id: 'local-e2e-result',
        importId: 'local-e2e-import',
        title: savedExamTitle,
        examDate: '2026-11-25',
        subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 17, incorrect: 3, questionCount: 20}],
        createdAt: '2026-11-25T10:00:00.000Z',
      }]}});
      return;
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as {
        action?: string;
        rows?: Array<Record<string, unknown>>;
      };
      if (body.action === 'preview-excel' && Array.isArray(body.rows)) {
        previewCalls += 1;
        previewRows = body.rows.map((row, index) => ({
          ...row,
          ...(index === 0 ? {
            matchedStudentId: 'exam-import-student-profile',
            matchedStudentName: student.fullName,
          } : {}),
        }));
        await route.fulfill({json: {success: true, data: {
          previewToken: 'local-e2e-preview-token',
          rows: previewRows,
          matchedCount: 1,
          pendingCount: previewRows.length - 1,
          excludedCount: 0,
          subjectQuestionCounts: {},
        }}});
        return;
      }
      if (body.action === 'revalidate-excel' && Array.isArray(body.rows)) {
        previewRows = body.rows;
        const includedRows = previewRows.filter((row) => row.excluded !== true);
        const matchedCount = includedRows.filter((row) => Boolean(row.matchedStudentId)).length;
        await route.fulfill({json: {success: true, data: {
          previewToken: 'local-e2e-revalidated-token',
          rows: previewRows,
          matchedCount,
          pendingCount: includedRows.length - matchedCount,
          excludedCount: previewRows.length - includedRows.length,
          subjectQuestionCounts: {},
        }}});
        return;
      }
      if (body.action === 'process-excel') {
        processCalls += 1;
        await route.fulfill({status: 201, json: {success: true, data: {
          importId: 'local-e2e-import',
          matchedCount: previewRows.filter((row) => Boolean(row.matchedStudentId) && row.excluded !== true).length,
          pendingCount: previewRows.filter((row) => !row.matchedStudentId && row.excluded !== true).length,
        }}});
        return;
      }
    }
    await route.fulfill({status: 400, json: {success: false, error: 'Unexpected local E2E request.'}});
  });

  await page.goto('/');
  await page.getByRole('button', {name: /Deneme Sonuçları/}).click();
  await expect(page.getByRole('heading', {name: 'Deneme Sonuçları', exact: true})).toBeVisible();
  await page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)')
    .setInputFiles(resolve('tests/fixtures/Tarhan360_Anonim_Test.xlsx'));

  await expect(page.getByRole('button', {name: 'Sütun eşleştirmesini düzenle'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Excel sütun eşleştirme (önizleme öncesi)'})).toHaveCount(0);
  await expect(page.getByText(/Gerekli Excel sütunları otomatik eşleştirildi/)).toBeVisible();
  await expect(page.getByText(/yalnızca şu alanları doldurun: deneme adı ve sınav tarihi/)).toBeVisible();

  await page.getByLabel('Deneme adı').fill(savedExamTitle);
  await page.getByLabel('Sınav tarihi').fill('2026-11-25');
  await page.getByRole('button', {name: 'Excel’i önizle'}).click();

  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  expect(previewRows).toHaveLength(18);
  await expect(page.getByText('Otomatik eşleşen öğrenciler (1)')).toBeVisible();
  await expect(page.getByText(`Manuel eşleştirme gereken öğrenciler (${previewRows.length - 1})`)).toBeVisible();

  await page.getByLabel(/öğrenci eşleştirmesi/).nth(1).selectOption('exam-import-student-profile');
  await page.getByPlaceholder('Düzeltme nedeni').first().fill('Yerel uçtan uca test manuel eşleştirmesi.');
  await page.getByRole('button', {name: 'Düzeltmeleri doğrula'}).click();
  await expect(page.getByText('Düzeltmeler sunucuda doğrulandı')).toBeVisible();

  await page.getByRole('button', {name: 'Sonuçları toplu kaydet ve eşleşmeyenleri incelemeye al'}).click();
  await expect(page.getByText(/öğrencinin sonucu kaydedildi/)).toBeVisible();
  expect(processCalls).toBe(1);

  const studentPage = await page.context().newPage();
  await studentPage.addInitScript(({prefix, entries}) => {
    localStorage.clear();
    for (const [suffix, value] of Object.entries(entries)) {
      localStorage.setItem(`${prefix}_${suffix}`, JSON.stringify(value));
    }
  }, {prefix: STORAGE_PREFIX, entries: values});
  await studentPage.route('**/api/auth', async (route) => {
    await route.fulfill({json: {success: true, user: student, examResultsEnabled: true}});
  });
  await studentPage.route('**/api/data', async (route) => {
    await route.fulfill({json: {success: true, data: []}});
  });
  await studentPage.route('**/api/exam-results*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('action') === 'status') {
      await route.fulfill({json: {success: true, data: {enabled: true}}});
      return;
    }
    if (url.searchParams.get('action') === 'ranking') {
      await route.fulfill({json: {success: true, data: {
        classRank: null,
        classParticipantCount: 1,
        institutionRank: null,
        institutionParticipantCount: 1,
        institutionPercentile: null,
      }}});
      return;
    }
    await route.fulfill({json: {success: true, data: [{
      id: 'local-e2e-result',
      importId: 'local-e2e-import',
      title: savedExamTitle,
      examDate: '2026-11-25',
      subjects: [{subjectId: 'math', subjectName: 'Matematik', correct: 17, incorrect: 3, questionCount: 20}],
      createdAt: '2026-11-25T10:00:00.000Z',
    }]}});
  });
  await studentPage.goto('/');
  await studentPage.getByRole('button', {name: /Performansım/}).click();
  await expect(studentPage.getByRole('heading', {name: 'Deneme Sonuçları', exact: true})).toBeVisible();
  await expect(studentPage.getByText(savedExamTitle, {exact: true})).toBeVisible();

  const metadataWorkbook = await workbookWithExamMetadata();
  await page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)').setInputFiles({
    name: 'synthetic-exam-metadata.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: metadataWorkbook,
  });
  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  await expect(page.getByLabel('Deneme adı')).toHaveValue('Otomatik Metadata E2E Denemesi');
  await expect(page.getByLabel('Sınav tarihi')).toHaveValue('2026-11-25');
  await expect(page.getByRole('heading', {name: 'Excel sütun eşleştirme (önizleme öncesi)'})).toHaveCount(0);
  expect(previewCalls).toBe(2);
});
