import {expect, test} from '@playwright/test';
import ExcelJS from 'exceljs';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {prefixExamWorkbookXml} from '../tests/fixtures/prefixedExamWorkbook';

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
const manualMatchStudent = {
  ...student,
  id: 'exam-import-manual-match-user',
  email: 'manual-match@example.test',
  fullName: 'Manuel Eşleştirme Öğrencisi',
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
  subjectNames.forEach((_, index) => values.push(...(index < 4 ? [' ', ' '] : [10 + index, index])));
  values.forEach((value, index) => {
    worksheet.getCell(4, index + 1).value = value;
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('real Okulistik workbook previews, handles unmatched students, bulk-saves, and shows results in the student profile', async ({page}, testInfo) => {
  const values = {
    organizations: [{
      id: admin.organizationId,
      name: 'Excel İçe Aktarma Test Kurumu',
      code: 'IMPORT',
      createdAt: admin.createdAt,
    }],
    users: [admin, student, manualMatchStudent],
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
    }, {
      id: 'exam-import-manual-match-profile',
      userId: manualMatchStudent.id,
      classId: 'exam-import-class',
      studentNumber: 'manual-match-number',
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
  let revalidateCalls = 0;
  let processCalls = 0;
  let initialPreviewMetadata: {title?: unknown; examDate?: unknown} | undefined;
  let processMetadata: {title?: unknown; examDate?: unknown; previewToken?: unknown} | undefined;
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
        title?: unknown;
        examDate?: unknown;
        previewToken?: unknown;
      };
      if (body.action === 'preview-excel' && Array.isArray(body.rows)) {
        previewCalls += 1;
        if (previewCalls === 1) initialPreviewMetadata = {title: body.title, examDate: body.examDate};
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
          corrected: false,
        }}});
        return;
      }
      if (body.action === 'revalidate-excel' && Array.isArray(body.rows)) {
        revalidateCalls += 1;
        previewRows = body.rows;
        const includedRows = previewRows.filter((row) => row.excluded !== true);
        const matchedCount = includedRows.filter((row) => Boolean(row.matchedStudentId)).length;
        await route.fulfill({json: {success: true, data: {
          previewToken: `local-e2e-revalidated-token-${revalidateCalls}`,
          rows: previewRows,
          matchedCount,
          pendingCount: includedRows.length - matchedCount,
          excludedCount: previewRows.length - includedRows.length,
          subjectQuestionCounts: {},
          corrected: true,
        }}});
        return;
      }
      if (body.action === 'process-excel') {
        processCalls += 1;
        processMetadata = {title: body.title, examDate: body.examDate, previewToken: body.previewToken};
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
  const workbookWithoutMetadata = await readFile(resolve('tests/fixtures/Tarhan360_Anonim_Test.xlsx'));
  await page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)').setInputFiles({
    name: 'genel-sonuc-2026-11-25-1430.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: workbookWithoutMetadata,
  });

  await expect(page.getByRole('button', {name: 'Sütun eşleştirmesini düzenle'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Excel sütun eşleştirme (önizleme öncesi)'})).toHaveCount(0);
  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  await expect(page.getByLabel('Deneme adı')).toHaveValue('');
  await expect(page.getByLabel('Sınav tarihi')).toHaveValue('');
  await expect(page.getByText('Kaydetmek için deneme adını girin.')).toBeVisible();
  await expect(page.getByText('Kaydetmek için sınav tarihini seçin.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(initialPreviewMetadata).toEqual({title: '', examDate: ''});
  expect(previewCalls).toBe(1);
  await expect(page.getByRole('button', {name: 'Kontrol et ve kaydet'})).toBeDisabled();

  expect(previewRows).toHaveLength(18);
  await expect(page.getByText('Otomatik eşleşen öğrenciler (1)')).toBeVisible();
  await expect(page.getByText(`Manuel eşleştirme gereken öğrenciler (${previewRows.length - 1})`)).toBeVisible();

  await page.getByRole('button',{name:/öğrenci eşleştirmesi/}).nth(1).click();
  await page.getByRole('dialog',{name:'Öğrenci seçimi'}).locator('[data-candidate-id="exam-import-manual-match-profile"]').click();
  await page.getByPlaceholder('Düzeltme nedeni').first().fill('Yerel uçtan uca test manuel eşleştirmesi.');
  await page.getByRole('button', {name: 'Düzeltmeleri doğrula'}).click();
  await expect(page.getByText(/Excel düzeltmeleri sunucuda doğrulandı/)).toBeVisible();
  expect(revalidateCalls).toBe(1);

  await page.getByLabel('Deneme adı').fill(savedExamTitle);
  await expect(page.getByRole('button', {name: 'Kontrol et ve kaydet'})).toBeDisabled();
  await page.getByLabel('Sınav tarihi').fill('2026-11-25');
  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Kontrol et ve kaydet'})).toBeEnabled();
  await page.getByRole('button', {name: 'Kontrol et ve kaydet'}).click();
  await expect(page.getByText(/öğrencinin sonucu kaydedildi/)).toBeVisible();
  expect(processCalls).toBe(1);
  expect(revalidateCalls).toBe(2);
  expect(processMetadata).toEqual({
    title: savedExamTitle,
    examDate: '2026-11-25',
    previewToken: 'local-e2e-revalidated-token-2',
  });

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
      subjects: [
        {subjectId: 'math', subjectName: 'Matematik', correct: 2, incorrect: 8, questionCount: 20},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 8, incorrect: 12, questionCount: 20},
      ],
      createdAt: '2026-11-25T10:00:00.000Z',
    }]}});
  });
  await studentPage.goto('/');
  await studentPage.getByRole('button', {name: /Performansım/}).click();
  await expect(studentPage.getByRole('heading', {name: 'Deneme Sonuçları', exact: true})).toBeVisible();
  await expect(studentPage.getByText(savedExamTitle, {exact: true})).toBeVisible();
  const sectionAverages = studentPage.getByRole('region', {name: 'Oturumlara göre ortalama net'});
  await expect(sectionAverages.getByText('3,33', {exact: true})).toBeVisible();
  await expect(sectionAverages.getByText('0 sınav', {exact: true})).toHaveCount(2);
  await studentPage.getByRole('button', {name: new RegExp(savedExamTitle)}).click();
  const report = studentPage.getByRole('dialog');
  await expect(report.getByText('Girmedi', {exact: true})).toBeVisible();
  await expect(report.getByText('3,33', {exact: false})).toBeVisible();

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
  expect(previewRows[0]?.socialSubjectVariant).toBe('socialStudies');
  expect(Object.keys(previewRows[0]?.subjects as object)).toEqual(['math', 'science']);
  await expect(page.getByRole('cell', {name: 'Sonuç yok', exact: true})).toHaveCount(4);

  await page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)')
    .setInputFiles(resolve('tests/fixtures/Tarhan360_Anonim_Test.xlsx'));
  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  await expect(page.getByLabel('Deneme adı')).toHaveValue('');
  await expect(page.getByLabel('Sınav tarihi')).toHaveValue('');
  await expect(page.getByRole('button', {name: 'Kontrol et ve kaydet'})).toBeDisabled();
  expect(previewCalls).toBe(3);
  expect(previewRows).toHaveLength(18);
  expect(previewRows.every((row) => row.socialSubjectVariant === 'revolutionHistory')).toBe(true);

  const stagingWorkbookPath = resolve('tests/fixtures/PR96-Staging-Sentetik-Deneme-Sonuclari.xlsx');
  const fileInput = page.getByLabel('Sınav PDF veya Excel dosyası (en fazla 20 MB)');
  const fileSelectionErrors: string[] = [];
  const onPageError = (error: Error) => fileSelectionErrors.push(error.message);
  const onConsoleMessage = (message: import('@playwright/test').ConsoleMessage) => {
    if (message.type() === 'error') fileSelectionErrors.push(message.text());
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsoleMessage);
  await fileInput.setInputFiles(stagingWorkbookPath);
  const selectedFile = await fileInput.evaluate((input: HTMLInputElement) => {
    const file = input.files?.[0];
    return file ? {name: file.name, size: file.size, type: file.type} : null;
  });
  expect(selectedFile).toEqual({
    name: 'PR96-Staging-Sentetik-Deneme-Sonuclari.xlsx',
    size: 7609,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  await expect(page.getByRole('heading', {name: 'Excel içeriği ve eşleştirme önizlemesi'})).toBeVisible();
  page.off('pageerror', onPageError);
  page.off('console', onConsoleMessage);
  expect(fileSelectionErrors).toEqual([]);
  expect(previewCalls).toBe(4);
  expect(previewRows).toHaveLength(8);
  for (const studentName of [
    'Staging Test Student',
    'Test Öğrenci A',
    'Test Öğrenci B',
    'Test Öğrenci C',
    'Test Öğrenci D',
    'Test Öğrenci E',
    'Ahmet Demir',
    'Mehmet Ddemir',
  ]) {
    await expect(page.getByText(studentName, {exact: true}).first()).toBeVisible();
  }

  // Exercise the browser's file picker with the same results in the OpenXML format that failed on Staging.
  const prefixedWorkbookPath = testInfo.outputPath('prefixed-staging-results.xlsx');
  const prefixedWorkbook = await prefixExamWorkbookXml(await readFile(stagingWorkbookPath));
  await writeFile(prefixedWorkbookPath, new Uint8Array(prefixedWorkbook));
  const fileChooser = page.waitForEvent('filechooser');
  await fileInput.click();
  await (await fileChooser).setFiles(prefixedWorkbookPath);
  await expect.poll(() => previewCalls).toBe(5);
  await expect(page.getByText(/Excel önizlemesi hazır/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(previewRows).toHaveLength(8);
  expect(processCalls).toBe(1);
});
