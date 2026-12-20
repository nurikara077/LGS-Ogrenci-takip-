import {expect, test} from '@playwright/test';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';
const organizationId = 'exam-net-summary-org';
const student = {
  id: 'exam-net-summary-student',
  email: 'exam-net-summary@example.test',
  fullName: 'Net Özeti Test Öğrencisi',
  role: 'STUDENT',
  organizationId,
  createdAt: '2026-01-01T00:00:00.000Z',
  isActive: true,
};

const regularSubjects = [
  {subjectId: 'turkish', subjectName: 'Türkçe', correct: 16, incorrect: 2},
  {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 8, incorrect: 1},
  {subjectId: 'religion', subjectName: 'Din Kültürü', correct: 8, incorrect: 1},
  {subjectId: 'english', subjectName: 'İngilizce', correct: 8, incorrect: 1},
  {subjectId: 'math', subjectName: 'Matematik', correct: 16, incorrect: 2},
  {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 16, incorrect: 2},
];

const vipSubjects = [
  {subjectId: 'turkish', subjectName: 'Türkçe', correct: 14, incorrect: 4},
  {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 7, incorrect: 3},
  {subjectId: 'religion', subjectName: 'Din Kültürü', correct: 8, incorrect: 2},
  {subjectId: 'english', subjectName: 'İngilizce', correct: 4, incorrect: 2},
  {subjectId: 'math', subjectName: 'Matematik', correct: 14, incorrect: 4},
  {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 11, incorrect: 4},
];

const results = [
  {
    id: 'vip-exam',
    importId: 'vip-import',
    title: 'VIP Yayınları',
    examDate: '2026-11-25',
    createdAt: '2026-11-25T10:00:00.000Z',
    subjects: vipSubjects,
  },
  {
    id: 'previous-exam',
    importId: 'previous-import',
    title: 'Önceki Deneme',
    examDate: '2026-11-15',
    createdAt: '2026-11-15T10:00:00.000Z',
    subjects: regularSubjects,
  },
  {
    id: 'numeric-only-exam',
    importId: 'numeric-only-import',
    title: 'Sayısal Oturum Denemesi',
    examDate: '2026-11-05',
    createdAt: '2026-11-05T10:00:00.000Z',
    subjects: [
      {subjectId: 'math', subjectName: 'Matematik', correct: 0, incorrect: 0},
      {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 0, incorrect: 0},
    ],
  },
];

test('shows section nets in each exam row on desktop and mobile, including absent sessions', async ({page}) => {
  const values = {
    organizations: [{id: organizationId, name: 'Net Özeti E2E', code: 'NET', createdAt: student.createdAt}],
    users: [student],
    classes: [],
    studentProfiles: [{id: 'exam-net-summary-profile', userId: student.id, organizationId}],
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
    await route.fulfill({json: {success: true, user: student, examResultsEnabled: true}});
  });
  await page.route('**/api/data', async (route) => {
    await route.fulfill({json: {success: true, data: []}});
  });
  await page.route('**/api/exam-results*', async (route) => {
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
    await route.fulfill({json: {success: true, data: results}});
  });

  await page.goto('/');
  await page.getByRole('button', {name: /Performansım/}).click();
  await expect(page.getByRole('heading', {name: 'Deneme Sonuçları', exact: true})).toBeVisible();

  const vipRow = page.getByRole('button', {name: /VIP Yayınları/});
  await expect(vipRow).toContainText('25 Kasım 2026');
  await expect(vipRow).toContainText('Sayısal Net');
  await expect(vipRow).toContainText('22,33');
  await expect(vipRow).toContainText('Sözel Net');
  await expect(vipRow).toContainText('29,33');
  await expect(vipRow).toContainText('Toplam Net');
  await expect(vipRow).toContainText('51,67');
  await expect(vipRow).toContainText('Önceki geçerli sınava göre');
  await expect(vipRow).toContainText('-17,33');

  const averages = page.getByRole('region', {name: 'Oturumlara göre ortalama net'});
  await expect(averages).toContainText('33,83');
  await expect(averages).toContainText('17,67');
  await expect(averages).toContainText('60,33');
  await expect(averages.getByText('2 sınav', {exact: true})).toHaveCount(2);
  await expect(averages.getByText('3 sınav', {exact: true})).toBeVisible();

  const numericOnlyRow = page.getByRole('button', {name: /Sayısal Oturum Denemesi/});
  await expect(numericOnlyRow.locator('[aria-label="Sayısal Net: 0,00"]')).toBeVisible();
  await expect(numericOnlyRow.locator('[aria-label="Sözel Net: Girmedi"]')).toBeVisible();
  await expect(numericOnlyRow.locator('[aria-label="Toplam Net: —"]')).toBeVisible();

  for (const viewport of [{width: 1280, height: 900}, {width: 375, height: 812}]) {
    await page.setViewportSize(viewport);
    await expect(vipRow).toBeVisible();
    const cards = vipRow.locator('[aria-label$="22,33"], [aria-label$="29,33"], [aria-label$="51,67"]');
    await expect(cards).toHaveCount(3);
    const boxes = await cards.evaluateAll((elements) => elements.map((element) => {
      const {x, y, width, height} = element.getBoundingClientRect();
      return {x, y, width, height};
    }));
    expect(boxes.every(({width, height}) => width >= 50 && height >= 40)).toBe(true);
    expect(new Set(boxes.map(({x}) => Math.round(x))).size).toBe(3);
  }
  await page.getByRole('tab', {name: 'Analizler'}).click();
  await expect(page.getByRole('img', {name: 'Toplam net gelişimi'}).locator('circle')).toHaveCount(2);
  await page.getByLabel('Grafikte gösterilecek net').selectOption('numeric');
  await expect(page.getByRole('img', {name: 'Sayısal net gelişimi'}).locator('circle')).toHaveCount(3);
  await page.getByLabel('Grafikte gösterilecek net').selectOption('math');
  await expect(page.getByRole('img', {name: 'Matematik net gelişimi'})).toBeVisible();
});
