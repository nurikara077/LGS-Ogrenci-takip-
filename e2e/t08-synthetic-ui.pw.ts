import {expect, test, type Page} from '@playwright/test';
import type {DailyTask, User} from '../src/types';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';
const VIEWPORTS = [
  {name: 'masaustu', width: 1440, height: 900},
  {name: 'tablet', width: 768, height: 1024},
  {name: 'mobil', width: 390, height: 844},
] as const;

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function weekday(date: string): DailyTask['dayOfWeek'] {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return (['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'] as const)[day];
}

function syntheticUser(role: User['role']): User {
  const teacher = role === 'TEACHER';
  return {
    id: teacher ? 'user-teacher-synthetic' : 'user-student-synthetic',
    email: teacher ? 'ogretmen@t08.test' : 'ogrenci@t08.test',
    fullName: teacher ? 'T08 Öğretmen' : 'Efe Sentetik',
    role,
    organizationId: 'org-t08-synthetic',
    createdAt: '2026-01-01T00:00:00.000Z',
    isActive: true,
    avatarUrl: '/images/tarhan-logo.png',
  };
}

function makeTask(
  id: string,
  studentId: string,
  taskDate: string,
  description: string,
  overrides: Partial<DailyTask> = {},
): DailyTask {
  return {
    id,
    studentId,
    teacherId: 'teacher-profile-synthetic',
    subjectId: 'subject-math-synthetic',
    taskDate,
    startDate: taskDate,
    dueDate: taskDate,
    dayOfWeek: weekday(taskDate),
    taskType: 'QUESTION_TARGET',
    targetQuestionCount: 1,
    isCompleted: false,
    createdAt: `${taskDate}T09:00:00.000Z`,
    description,
    ...overrides,
  };
}

function syntheticStorage(): Record<string, unknown[]> {
  const alternateDay = weekday(today) === 'Pazar' ? shiftDate(today, -1) : shiftDate(today, 1);
  const olderDate = shiftDate(today, -10);
  return {
    organizations: [{id: 'org-t08-synthetic', name: 'T08 Sentetik Kurum', code: 'T08', createdAt: today}],
    users: [
      syntheticUser('TEACHER'),
      syntheticUser('STUDENT'),
      {
        ...syntheticUser('STUDENT'),
        id: 'user-student-b-synthetic',
        email: 'duru@t08.test',
        fullName: 'Duru Sentetik',
      },
    ],
    classes: [
      {id: 'class-a-synthetic', organizationId: 'org-t08-synthetic', name: '8-A Sentetik', gradeLevel: 8, academicYear: '2026-2027', isActive: true},
      {id: 'class-b-synthetic', organizationId: 'org-t08-synthetic', name: '8-B Sentetik', gradeLevel: 8, academicYear: '2026-2027', isActive: true},
    ],
    subjects: [{id: 'subject-math-synthetic', name: 'Matematik Sentetik', code: 'T08-MAT', colorHex: '#2563EB'}],
    teacherProfiles: [{
      id: 'teacher-profile-synthetic',
      userId: 'user-teacher-synthetic',
      branchSubjectId: 'subject-math-synthetic',
      isIndependent: false,
      organizationId: 'org-t08-synthetic',
    }],
    studentProfiles: [
      {id: 'student-profile-synthetic', userId: 'user-student-synthetic', classId: 'class-a-synthetic', organizationId: 'org-t08-synthetic'},
      {id: 'student-profile-b-synthetic', userId: 'user-student-b-synthetic', classId: 'class-b-synthetic', organizationId: 'org-t08-synthetic'},
    ],
    tcr: [
      {id: 'teacher-class-a-synthetic', teacherId: 'teacher-profile-synthetic', classId: 'class-a-synthetic', subjectId: 'subject-math-synthetic', organizationId: 'org-t08-synthetic', isActive: true},
      {id: 'teacher-class-b-synthetic', teacherId: 'teacher-profile-synthetic', classId: 'class-b-synthetic', subjectId: 'subject-math-synthetic', organizationId: 'org-t08-synthetic', isActive: true},
    ],
    tsr: [
      {id: 'teacher-student-synthetic', teacherId: 'teacher-profile-synthetic', studentId: 'student-profile-synthetic', organizationId: 'org-t08-synthetic', relationType: 'INSTITUTIONAL', isActive: true},
    ],
    dailyTasks: [
      makeTask('task-today-synthetic', 'student-profile-synthetic', today, 'T08 SENTETIK BUGUN GOREVI', {
        targetQuestionCount: 12,
        startPage: 10,
        endPage: 12,
        dueDate: shiftDate(today, 1),
      }),
      makeTask('task-pending-synthetic', 'student-profile-synthetic', today, 'T08 SENTETIK KONTROL BEKLIYOR', {
        targetQuestionCount: 5,
        isCompleted: true,
        status: 'COMPLETED',
        verificationStatus: 'PENDING',
      }),
      makeTask('task-overdue-synthetic', 'student-profile-synthetic', olderDate, 'T08 SENTETIK GECIKMIS GOREV', {
        targetQuestionCount: 10,
        dueDate: olderDate,
        status: 'OVERDUE',
      }),
      makeTask('task-completed-synthetic', 'student-profile-synthetic', olderDate, 'T08 SENTETIK TAMAMLANAN GOREV', {
        targetQuestionCount: 8,
        isCompleted: true,
        status: 'COMPLETED',
        verificationStatus: 'VERIFIED',
      }),
      makeTask('task-class-b-synthetic', 'student-profile-b-synthetic', alternateDay, 'T08 SENTETIK 8B GOREVI', {
        targetQuestionCount: 20,
      }),
      makeTask('task-other-student-secret', 'student-profile-b-synthetic', today, 'T08 BASKA OGRENCI GIZLI GOREVI', {
        targetQuestionCount: 30,
      }),
    ],
    resources: [],
    teacherResources: [],
    studentResources: [],
    classResourceAssignments: [],
    topics: [],
    completedPages: [],
    weeklyPlans: [],
    studyRecords: [],
    notifications: [],
    auditLogs: [],
  };
}

async function prepareSyntheticSession(page: Page, role: User['role']): Promise<void> {
  const user = syntheticUser(role);
  const storage = syntheticStorage();
  await page.addInitScript(({prefix, entries}) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [suffix, value] of Object.entries(entries)) {
      localStorage.setItem(`${prefix}_${suffix}`, JSON.stringify(value));
    }
    const savedAt = new Date().toISOString();
    for (const [role, userId] of [
      ['TEACHER', 'user-teacher-synthetic'],
      ['STUDENT', 'user-student-synthetic'],
    ]) {
      const scopeKey = JSON.stringify(['org-t08-synthetic', role, userId]);
      const snapshot = {
        version: 2,
        savedAt,
        scopeKey,
        teacherClassRelations: entries.tcr,
        teacherStudentRelations: entries.tsr,
        teacherResources: entries.teacherResources,
        studentCompletedPages: entries.completedPages,
        weeklyPlans: entries.weeklyPlans,
        dailyTasks: entries.dailyTasks,
        studyRecords: entries.studyRecords,
        notifications: entries.notifications,
        auditLogs: entries.auditLogs,
        classResourceAssignments: entries.classResourceAssignments,
      };
      localStorage.setItem(`${prefix}_supabaseScopedSnapshot_v2:${scopeKey}`, JSON.stringify(snapshot));
    }
  }, {prefix: STORAGE_PREFIX, entries: storage});

  await page.route('**/*', async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== 'http://127.0.0.1:4174') {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.route('**/api/auth', async (route) => {
    const body = route.request().postDataJSON() as {action?: string} | null;
    if (route.request().method() === 'POST' && body?.action === 'restore-session') {
      await route.fulfill({json: {success: true, user}});
      return;
    }
    await route.fulfill({json: {success: true, user}});
  });
  await page.route('**/api/data', async (route) => {
    const body = route.request().postDataJSON() as {entity?: string; action?: string} | null;
    const data = body?.entity === 'OgretmenSinifIliskileri' && body.action === 'list'
      ? storage.tcr
      : [];
    await route.fulfill({json: {success: true, data}});
  });
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  await expect(page.locator(`main[data-active-tab="${role === 'TEACHER' ? 'teacher-dashboard' : 'student-dashboard'}"]`)).toBeVisible({timeout: 15_000});
}

async function expectNoHorizontalOverflow(page: Page, width: number): Promise<void> {
  const scrollWidth = await page.evaluate(() => Math.max(
    document.documentElement.scrollWidth,
    document.body.scrollWidth,
  ));
  expect(scrollWidth, `page width ${scrollWidth}px exceeds viewport ${width}px`).toBeLessThanOrEqual(width + 1);
}

for (const viewport of VIEWPORTS) {
  test(`T08 öğretmen arayüzü – ${viewport.name} ${viewport.width}x${viewport.height}`, async ({page}) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    await prepareSyntheticSession(page, 'TEACHER');
    await expectNoHorizontalOverflow(page, viewport.width);

    const dashboard = page.locator('main[data-active-tab="teacher-dashboard"]');
    await expect(dashboard.getByRole('heading', {name: 'Merhaba, T08'})).toBeVisible();
    await expect(dashboard.getByText('Öğretmen Portalı')).toBeVisible();
    await expect(dashboard.locator('.tarhan-home-chip')).toHaveCount(3);
    await expect(dashboard.getByText('onay bekleyen')).toBeVisible();
    await expect(dashboard.getByText('geciken ödev')).toBeVisible();
    await expect(dashboard.locator('.tarhan-home-tile')).toHaveCount(6);
    await expect(dashboard.getByRole('button', {name: /Ödev Planla/})).toHaveClass(/is-featured/);
    await expect(dashboard.getByRole('button', {name: /Ödevlerim/})).toHaveClass(/tone-amber/);
    await expect(dashboard.getByRole('button', {name: /Ödev Oluştur/})).toHaveClass(/tone-red/);
    await expect(dashboard.getByRole('button', {name: /Ödev Oluştur/})).toBeVisible();
    const gridColumns = await dashboard.locator('.tarhan-home-tiles').evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').length,
    );
    expect(gridColumns).toBe(viewport.width <= 639 ? 1 : viewport.width >= 768 ? 3 : 2);
    await dashboard.getByRole('button', {name: /Ödev Oluştur/}).click();
    await expect(page.getByRole('heading', {name: 'Yeni Ödev Ver'})).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Raporlar'}).click();
    const main = page.locator('main[data-active-tab="teacher-reports"]');
    await expect(main.getByRole('heading', {name: 'Öğretmen Analiz & Raporlar'})).toBeVisible();
    await expect(main.getByText('Efe Sentetik').first()).toBeVisible();
    await expect(main.getByText('Duru Sentetik').first()).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-a-synthetic');
    await page.getByRole('button', {name: 'Bugün', exact: true}).click();
    await expect(main.getByText('Hedef: 17')).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-b-synthetic');
    await expect(main.getByText('Duru Sentetik')).toBeVisible();
    await expect(main.getByText('Efe Sentetik')).toHaveCount(0);
    await expect(main.getByText('Hedef: 30')).toBeVisible();
    await page.getByRole('button', {name: 'Bu Hafta', exact: true}).click();
    await expect(main.getByText('Hedef: 50')).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await page.getByRole('button', {name: 'Ödevlerim'}).click();
    await page.getByRole('button', {name: /Gecikenler/}).click();
    const tasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(tasks.getByText('T08 SENTETIK GECIKMIS GOREV').filter({visible: true})).toBeVisible();
    await expect(tasks.getByText('T08 SENTETIK BUGUN GOREVI')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    const pendingReviewLink = page.getByRole('button', {name: /Kontrole git/});
    await pendingReviewLink.scrollIntoViewIfNeeded();
    await pendingReviewLink.click();
    await expect(page.locator('main[data-active-tab="teacher-tasks"]').getByText('T08 SENTETIK KONTROL BEKLIYOR').filter({visible: true})).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await page.getByRole('button', {name: /Ödev Planla/}).click();
    const planner = page.locator('main[data-active-tab="teacher-planner"]');
    await expect(planner.getByRole('heading', {name: 'Haftalık Çalışma Programlayıcı'})).toBeVisible();
    await expect(planner.getByText('Sayfa: 10 - 12')).toBeVisible();
    await expect(planner.getByText('12 Soru')).toBeVisible();
    for (const day of ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']) {
      await expect(planner.getByText(day, {exact: true}).first()).toBeVisible();
    }
    await expectNoHorizontalOverflow(page, viewport.width);
  });

  test(`T08 öğrenci arayüzü – ${viewport.name} ${viewport.width}x${viewport.height}`, async ({page}) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    await prepareSyntheticSession(page, 'STUDENT');
    await expectNoHorizontalOverflow(page, viewport.width);

    await expect(page.getByRole('heading', {name: 'Merhaba, Efe'})).toBeVisible();
    await page.getByRole('button', {name: /Bugünkü görevleri aç/}).click();
    const todayTasks = page.locator('main[data-active-tab="student-tasks"]');
    await expect(todayTasks.getByRole('heading', {name: 'Bugünkü Görevlerim'})).toBeVisible();
    await expect(todayTasks.getByText('T08 SENTETIK BUGUN GOREVI')).toBeVisible();
    await expect(todayTasks.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await page.getByRole('button', {name: /Tamamlanan görevler/}).click();
    const completedTasks = page.locator('main[data-active-tab="student-completed"]');
    await expect(completedTasks.getByText('T08 SENTETIK TAMAMLANAN GOREV')).toBeVisible();
    await expect(completedTasks.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await page.getByRole('button', {name: /Haftalık Programım/}).click();
    const weekly = page.locator('main[data-active-tab="student-weekly"]');
    await expect(weekly.getByRole('heading', {name: 'Haftalık Programım'})).toBeVisible();
    await weekly.getByRole('button', {name: /Pazartesi.*Görev/}).click();
    await expect(weekly.getByRole('heading', {name: /Pazartesi .* Görevleri/})).toBeVisible();
    await weekly.getByRole('button', {name: new RegExp(`${weekday(today)}.*Görev`)}).click();
    await expect(weekly.getByText(/Bugünün hedefi: Sayfa 10 - 12/)).toBeVisible();
    await expect(weekly.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Sonraki Hafta'}).click();
    await expectNoHorizontalOverflow(page, viewport.width);
    await page.getByRole('button', {name: 'Bugün', exact: true}).click();
    await expectNoHorizontalOverflow(page, viewport.width);
  });
}
