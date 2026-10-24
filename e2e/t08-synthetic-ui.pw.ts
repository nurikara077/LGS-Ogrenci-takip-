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

function syntheticStorage(pendingTaskCount = 1): Record<string, unknown[]> {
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
      ...Array.from({length: pendingTaskCount}, (_, index) =>
        makeTask(
          `task-pending-${index + 1}-synthetic`,
          'student-profile-synthetic',
          today,
          `T08 SENTETIK KONTROL BEKLIYOR ${index + 1}`,
          {
            targetQuestionCount: 5,
            isCompleted: true,
            status: 'COMPLETED',
            verificationStatus: 'PENDING',
          },
        ),
      ),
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

async function prepareSyntheticSession(
  page: Page,
  role: User['role'],
  pendingTaskCount = 1,
): Promise<string[]> {
  const user = syntheticUser(role);
  const storage = syntheticStorage(pendingTaskCount);
  const blockedExternalOrigins: string[] = [];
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
      blockedExternalOrigins.push(requestUrl.origin);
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
  return blockedExternalOrigins;
}

async function expectNoHorizontalOverflow(page: Page, width: number): Promise<void> {
  const scrollWidth = await page.evaluate(() => Math.max(
    document.documentElement.scrollWidth,
    document.body.scrollWidth,
  ));
  expect(scrollWidth, `page width ${scrollWidth}px exceeds viewport ${width}px`).toBeLessThanOrEqual(width + 1);
}

async function readDashboardVisualMetrics(page: Page) {
  return page.locator('.student-dashboard').evaluate((dashboard) => {
    const getCards = (selector: string) => Array.from(dashboard.querySelectorAll<HTMLElement>(selector)).map((card) => {
      const style = getComputedStyle(card);
      const rect = card.getBoundingClientRect();
      const icon = card.querySelector<HTMLElement>('.student-stat-icon, .student-homework-icon, .student-link-icon');
      const iconRect = icon?.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        padding: style.padding,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        iconWidth: iconRect?.width ?? null,
        iconHeight: iconRect?.height ?? null,
      };
    });
    const style = getComputedStyle(dashboard);
    const heading = dashboard.querySelector<HTMLElement>('.student-dashboard-heading');
    const headingStyle = heading ? getComputedStyle(heading) : null;
    const title = heading?.querySelector<HTMLElement>('h1');
    const stats = dashboard.querySelector<HTMLElement>('.student-dashboard-stats');
    const homework = dashboard.querySelector<HTMLElement>('.student-homework-card');
    const menuSection = dashboard.querySelector<HTMLElement>('.student-dashboard-section');
    const menuTitle = menuSection?.querySelector<HTMLElement>('h2');
    const box = (element: HTMLElement | null | undefined) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {x: rect.x, y: rect.y, width: rect.width, height: rect.height};
    };
    return {
      root: {x: dashboard.getBoundingClientRect().x, width: dashboard.getBoundingClientRect().width, padding: style.padding},
      heading: {
        box: box(heading),
        marginBottom: headingStyle?.marginBottom,
        titleFontSize: title ? getComputedStyle(title).fontSize : null,
      },
      stats: {box: box(stats), cards: getCards('.student-stat-card')},
      homework: {
        ...box(homework),
        padding: homework ? getComputedStyle(homework).padding : null,
        borderRadius: homework ? getComputedStyle(homework).borderRadius : null,
        boxShadow: homework ? getComputedStyle(homework).boxShadow : null,
      },
      menu: {box: box(menuSection), titleMarginBottom: menuTitle ? getComputedStyle(menuTitle).marginBottom : null, cards: getCards('.student-dashboard-link-card')},
    };
  });
}

for (const viewport of VIEWPORTS) {
  test(`T08 öğretmen arayüzü – ${viewport.name} ${viewport.width}x${viewport.height}`, async ({page}, testInfo) => {
    test.setTimeout(60_000);
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await prepareSyntheticSession(page, 'TEACHER');
    await expectNoHorizontalOverflow(page, viewport.width);

    const dashboard = page.locator('main[data-active-tab="teacher-dashboard"]');
    await expect(dashboard.getByRole('heading', {name: 'Merhaba, T08'})).toBeVisible();
    await expect(dashboard.getByText('ÖĞRETMEN PORTALI')).toBeVisible();
    await expect(dashboard.locator('.tarhan-home-chip')).toHaveCount(0);
    await expect(dashboard.locator('.tarhan-home-tile')).toHaveCount(0);
    const summary = dashboard.getByRole('region', {name: 'Öğretmen özeti'});
    await expect(summary.locator('.student-stat-card')).toHaveCount(3);
    await expect(summary.getByText('Öğrencilerim')).toBeVisible();
    await expect(summary.getByText('Aktif ödevler')).toBeVisible();
    await expect(summary.getByText(/Toplam \d+ ödev/)).toBeVisible();
    await expect(summary.getByText('Geciken ödevler')).toBeVisible();
    await expect(summary.getByText('Gecikenleri incele')).toBeVisible();
    await expect(summary.getByText('Kontrol bekleyenler')).toHaveCount(0);
    const teacherMenu = dashboard.getByRole('region', {name: 'Öğretmen menüsü'});
    await expect(teacherMenu.getByRole('heading', {name: 'Öğretmen menüsü'})).toBeVisible();
    await expect(teacherMenu.locator('.student-dashboard-link-card')).toHaveCount(4);
    for (const title of ['Haftalık Plan', 'Kaynaklarım', 'Raporlar', 'Kontrole git']) {
      await expect(teacherMenu.getByRole('button', {name: new RegExp(`^${title}`)})).toHaveCount(1);
    }
    await expect(teacherMenu.getByRole('button', {name: /^Öğrencilerim/})).toHaveCount(0);
    await expect(teacherMenu.getByRole('button', {name: /^Ödevlerim/})).toHaveCount(0);
    await expect(teacherMenu.getByRole('button', {name: /^Ödev Ver/})).toHaveCount(0);
    const homeworkCard = dashboard.getByRole('button', {name: /^Ödev Ver\./});
    await expect(homeworkCard).toContainText('Ödev Ver');
    await expect(homeworkCard).toContainText('Sınıfa veya öğrenciye yeni ödev oluştur.');
    await expect(homeworkCard).not.toContainText('Kontrol bekleyen');
    await expect(homeworkCard).not.toContainText('Ödevlerime git');
    const assignTile = homeworkCard;
    await expect(assignTile).toHaveCount(1);
    await expect(assignTile).toContainText('Sınıfa veya öğrenciye yeni ödev oluştur.');
    await expect(dashboard.getByRole('button', {name: /Ödev Oluştur/})).toHaveCount(0);
    const studentsSummary = summary.getByRole('button', {name: /^Öğrencilerim/});
    const activeSummary = summary.getByRole('button', {name: /^Aktif ödevler/});
    const overdueSummary = summary.getByRole('button', {name: /^Geciken ödevler/});
    await expect(studentsSummary).toContainText('Öğrencileri aç');
    await expect(activeSummary).toContainText(/\d+/);
    await expect(activeSummary).toContainText(/Toplam \d+ ödev/);
    await expect(overdueSummary).toContainText(/\d+/);
    await expect(overdueSummary).toContainText('Gecikenleri incele');
    await expect(teacherMenu.getByRole('button', {name: /^Kontrole git/})).toContainText(/\d+ bekleyen kayıt/);
    await expect(summary.getByText('Kontrol bekleyenler')).toHaveCount(0);
    const gridColumns = await teacherMenu.locator('.student-dashboard-links').evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').length,
    );
    expect(gridColumns).toBe(viewport.width <= 639 ? 1 : viewport.width <= 1199 ? 2 : 4);
    const tileMetrics = await teacherMenu.locator('.student-dashboard-link-card').evaluateAll((tiles) =>
      tiles.map((tile) => {
        const box = tile.getBoundingClientRect();
        return {height: box.height, width: box.width, scrollHeight: tile.scrollHeight, clientHeight: tile.clientHeight};
      }),
    );
    expect(tileMetrics.every(({height, width, scrollHeight, clientHeight}) =>
      height >= 44 && width > 0 && scrollHeight <= clientHeight + 1,
    )).toBe(true);
    const summaryTargetHeights = await summary.locator('.student-stat-card').evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().height),
    );
    expect(summaryTargetHeights.every((height) => height >= 44)).toBe(true);
    expect(await homeworkCard.evaluate((card) => card.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    const dashboardCards = await dashboard.locator(
      '.tarhan-teacher-dashboard-stats .student-stat-card, .tarhan-teacher-homework-card, .tarhan-teacher-dashboard-links .student-dashboard-link-card',
    ).evaluateAll((cards) => cards.map((card) => {
      const {left, right, top, bottom} = card.getBoundingClientRect();
      return {left, right, top, bottom};
    }));
    for (let index = 0; index < dashboardCards.length; index += 1) {
      for (let next = index + 1; next < dashboardCards.length; next += 1) {
        const first = dashboardCards[index];
        const second = dashboardCards[next];
        const overlaps = first.left < second.right - 1 && first.right > second.left + 1
          && first.top < second.bottom - 1 && first.bottom > second.top + 1;
        expect(overlaps, `dashboard cards ${index} and ${next} overlap`).toBe(false);
      }
    }
    await page.screenshot({path: testInfo.outputPath(`teacher-dashboard-${viewport.width}x${viewport.height}.png`)});

    const browser = page.context().browser();
    if (!browser) throw new Error('Dashboard comparison requires a browser context.');
    const studentContext = await browser.newContext({viewport: {width: viewport.width, height: viewport.height}});
    try {
      const studentPage = await studentContext.newPage();
      await prepareSyntheticSession(studentPage, 'STUDENT');
      const studentVisual = await readDashboardVisualMetrics(studentPage);
      await studentPage.screenshot({path: testInfo.outputPath(`student-dashboard-${viewport.width}x${viewport.height}.png`)});
      await studentPage.locator('.student-dashboard-links .student-dashboard-link-card').last().scrollIntoViewIfNeeded();
      await studentPage.screenshot({path: testInfo.outputPath(`student-dashboard-menu-${viewport.width}x${viewport.height}.png`)});

      const teacherVisual = await readDashboardVisualMetrics(page);
      console.log(`[dashboard-visual-comparison] ${viewport.width}x${viewport.height} ${JSON.stringify({
        teacher: {
          root: teacherVisual.root,
          heading: teacherVisual.heading,
          summaryCardHeights: teacherVisual.stats.cards.map(({height}) => height),
          homework: teacherVisual.homework,
          menuCardSizes: teacherVisual.menu.cards.map(({width, height}) => ({width, height})),
        },
        student: {
          root: studentVisual.root,
          heading: studentVisual.heading,
          summaryCardHeights: studentVisual.stats.cards.map(({height}) => height),
          homework: studentVisual.homework,
          menuCardSizes: studentVisual.menu.cards.map(({width, height}) => ({width, height})),
        },
      })}`);
      expect(teacherVisual.root).toEqual(studentVisual.root);
      expect(teacherVisual.heading.marginBottom).toBe(studentVisual.heading.marginBottom);
      expect(teacherVisual.heading.titleFontSize).toBe(studentVisual.heading.titleFontSize);
      expect(teacherVisual.stats.cards.map(({padding, borderRadius, boxShadow, iconWidth, iconHeight}) =>
        ({padding, borderRadius, boxShadow, iconWidth, iconHeight}),
      )).toEqual(studentVisual.stats.cards.map(({padding, borderRadius, boxShadow, iconWidth, iconHeight}) =>
        ({padding, borderRadius, boxShadow, iconWidth, iconHeight}),
      ));
      expect(teacherVisual.homework).toMatchObject({
        width: studentVisual.homework?.width,
        padding: studentVisual.homework?.padding,
        borderRadius: studentVisual.homework?.borderRadius,
        boxShadow: studentVisual.homework?.boxShadow,
      });
      expect(teacherVisual.homework?.height).toBe(studentVisual.homework?.height);
      expect(teacherVisual.menu.titleMarginBottom).toBe(studentVisual.menu.titleMarginBottom);
      expect(teacherVisual.menu.cards[0]).toMatchObject({
        padding: studentVisual.menu.cards[0].padding,
        borderRadius: studentVisual.menu.cards[0].borderRadius,
        boxShadow: studentVisual.menu.cards[0].boxShadow,
        iconWidth: studentVisual.menu.cards[0].iconWidth,
        iconHeight: studentVisual.menu.cards[0].iconHeight,
      });
    } finally {
      await studentContext.close();
    }

    for (let index = 0; index < 20; index += 1) {
      if (await assignTile.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(assignTile).toBeFocused();
    expect(await assignTile.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', {name: 'Yeni Ödev Ver'})).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await studentsSummary.click();
    const studentsPage = page.locator('main[data-active-tab="teacher-students"]');
    await expect(studentsPage).toBeVisible();
    await expect(studentsPage.getByRole('heading', {name: 'Öğrenci Yönetimi'})).toBeVisible();
    await expect(studentsPage.getByPlaceholder('Öğrenci adı, soyadı veya numarası ara...')).toBeVisible();
    await expect(studentsPage.locator('select')).toBeVisible();
    await expect(studentsPage.getByRole('button', {name: 'Efe Sentetik', exact: true})).toBeVisible();
    await expect(studentsPage.getByText('No: —').filter({visible: true}).first()).toBeVisible();
    await expect(studentsPage.getByText('8-A Sentetik').filter({visible: true}).first()).toBeVisible();
    await expect(studentsPage.getByRole('button', {name: /Ödev Planla/})).toHaveCount(0);
    const detailButton = studentsPage.getByRole('button', {name: /^Detay/}).first();
    await expect(detailButton).toBeVisible();
    await page.screenshot({path: testInfo.outputPath(`teacher-students-no-plan-${viewport.width}x${viewport.height}.png`)});
    await detailButton.click();
    const studentDetail = page.locator('main[data-active-tab="student-detail"]');
    await expect(studentDetail).toBeVisible();
    await expect(studentDetail.getByText('Efe Sentetik', {exact: true}).first()).toBeVisible();
    await studentDetail.getByRole('button', {name: 'Öğrenci Listesine Dön'}).click();
    await expect(page.locator('main[data-active-tab="teacher-students"]')).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await activeSummary.click();
    const activeFilteredTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(activeFilteredTasks.getByRole('button', {name: /Devam Eden/})).toBeVisible();
    await expect(activeFilteredTasks.getByText('T08 SENTETIK BUGUN GOREVI').filter({visible: true})).toBeVisible();
    await expect(activeFilteredTasks.getByText('T08 SENTETIK GECIKMIS GOREV')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await overdueSummary.click();
    const overdueFilteredTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(overdueFilteredTasks.getByText('T08 SENTETIK GECIKMIS GOREV').filter({visible: true})).toBeVisible();
    await expect(overdueFilteredTasks.getByText('T08 SENTETIK BUGUN GOREVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);
    await teacherMenu.getByRole('button', {name: /^Kaynaklarım/}).click();
    await expect(page.locator('main[data-active-tab="teacher-resources"]')).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await teacherMenu.getByRole('button', {name: /^Haftalık Plan/}).click();
    const plannerNav = page.locator('main[data-active-tab="teacher-planner"]');
    await expect(plannerNav.getByRole('heading', {name: 'Haftalık Çalışma Programlayıcı'})).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();

    await teacherMenu.getByRole('button', {name: /^Raporlar/}).click();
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
    await page.getByRole('button', {name: 'Bu Ay', exact: true}).click();
    const monthClassBTotal = 30 + (today.slice(0, 7) === shiftDate(today, 1).slice(0, 7) ? 20 : 0);
    await expect(main.getByText(`Hedef: ${monthClassBTotal}`)).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-a-synthetic');
    const monthClassATotal = 17 + (today.slice(0, 7) === shiftDate(today, -10).slice(0, 7) ? 18 : 0);
    await expect(main.getByText('Efe Sentetik').first()).toBeVisible();
    await expect(main.getByText('Duru Sentetik')).toHaveCount(0);
    await expect(main.getByText(`Hedef: ${monthClassATotal}`)).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await activeSummary.click();
    await expect(page.locator('main[data-active-tab="teacher-tasks"]')).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await overdueSummary.click();
    await page.getByRole('button', {name: /Gecikenler/}).click();
    const tasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(tasks.getByText('T08 SENTETIK GECIKMIS GOREV').filter({visible: true})).toBeVisible();
    await expect(tasks.getByText('T08 SENTETIK BUGUN GOREVI')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    const pendingReviewLink = teacherMenu.getByRole('button', {name: /^Kontrole git/});
    await pendingReviewLink.scrollIntoViewIfNeeded();
    await expect(pendingReviewLink).toBeInViewport();
    await page.screenshot({path: testInfo.outputPath(`teacher-dashboard-menu-${viewport.width}x${viewport.height}.png`)});
    await pendingReviewLink.click();
    await expect(page.locator('main[data-active-tab="teacher-tasks"]').getByText('T08 SENTETIK KONTROL BEKLIYOR 1').filter({visible: true})).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await teacherMenu.getByRole('button', {name: /^Haftalık Plan/}).click();
    const planner = page.locator('main[data-active-tab="teacher-planner"]');
    await expect(planner.getByRole('heading', {name: 'Haftalık Çalışma Programlayıcı'})).toBeVisible();
    await expect(planner.getByText('Sayfa: 10 - 12')).toBeVisible();
    await expect(planner.getByText('12 Soru')).toBeVisible();
    for (const day of ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']) {
      await expect(planner.getByText(day, {exact: true}).first()).toBeVisible();
    }
    await expectNoHorizontalOverflow(page, viewport.width);
    expect(pageErrors).toEqual([]);
  });

  test(`T08 öğrenci arayüzü – ${viewport.name} ${viewport.width}x${viewport.height}`, async ({page}, testInfo) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    await prepareSyntheticSession(page, 'STUDENT');
    await expectNoHorizontalOverflow(page, viewport.width);

    await expect(page.getByRole('heading', {name: 'Merhaba, Efe'})).toBeVisible();
    await page.screenshot({path: testInfo.outputPath(`student-dashboard-start-${viewport.width}x${viewport.height}.png`)});
    await page.locator('.student-dashboard-links .student-dashboard-link-card').last().scrollIntoViewIfNeeded();
    await page.screenshot({path: testInfo.outputPath(`student-dashboard-menu-${viewport.width}x${viewport.height}.png`)});
    await page.evaluate(() => window.scrollTo(0, 0));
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
    await weekly.getByRole('button', {name: new RegExp(`${weekday(today)} \\d+/\\d+ Görev`)}).click();
    await expect(weekly.getByText(/Bugünün hedefi: Sayfa 10 - 12/)).toBeVisible();
    await expect(weekly.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Sonraki Hafta'}).click();
    await expectNoHorizontalOverflow(page, viewport.width);
    await page.getByRole('button', {name: 'Bugün', exact: true}).click();
    await expectNoHorizontalOverflow(page, viewport.width);
  });
}

test('T26 sentetik öğretmen akışları – standart ödev kaydı haftalık planda görünür', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 1440, height: 900});
  const pageErrors: string[] = [];
  const hookOrderConsoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /Rendered (more|fewer) hooks|change in the order of Hooks/i.test(message.text())) {
      hookOrderConsoleErrors.push(message.text());
    }
  });
  const blockedExternalOrigins = await prepareSyntheticSession(page, 'TEACHER');
  const tasksKey = `${STORAGE_PREFIX}_dailyTasks`;
  const initialCount = await page.evaluate((key) =>
    (JSON.parse(localStorage.getItem(key) || '[]') as unknown[]).length, tasksKey);

  await page.getByRole('button', {name: /Ödev Ver/}).click();
  const createForm = page.locator('form');
  await createForm.locator('select').first().selectOption('class-a-synthetic');
  await createForm.getByRole('button', {name: 'Ödevi Ver'}).click();
  await expect(createForm.getByText('Serbest görev için bir yönerge yazın.')).toBeVisible();

  const tomorrow = shiftDate(today, 1);
  const startDateButton = createForm.getByRole('button', {name: 'Başlangıç Tarihi'});
  await startDateButton.click();
  await createForm.getByRole('button', {name: String(Number(tomorrow.slice(-2))), exact: true}).click();
  const dueDateButton = createForm.getByRole('button', {name: 'Bitiş Tarihi (Son Gün)'});
  await dueDateButton.click();
  if (Number(tomorrow.slice(-2)) === 1) {
    await createForm.getByRole('button', {name: 'Önceki ay'}).click();
  }
  const earlierDueDay = createForm.getByRole('button', {name: String(Number(today.slice(-2))), exact: true});
  await expect(earlierDueDay).toBeDisabled();
  await createForm.getByRole('button', {name: String(Number(tomorrow.slice(-2))), exact: true}).click();

  const createdDescription = 'T26 sentetik geçerli ödev';
  await createForm.locator('textarea').fill(createdDescription);
  await createForm.getByRole('button', {name: 'Ödevi Ver'}).click();
  await expect(createForm.getByText(/1 ödev kaydı başarıyla kaydedildi\./)).toBeVisible({timeout: 10_000});
  await expect.poll(async () => page.evaluate(({key, description}) => {
    const tasks = JSON.parse(localStorage.getItem(key) || '[]') as Array<Record<string, unknown>>;
    return tasks.filter((task) => task.description === description).length;
  }, {key: tasksKey, description: createdDescription})).toBe(1);
  const createdTask = await page.evaluate(({key, description}) => {
    const tasks = JSON.parse(localStorage.getItem(key) || '[]') as Array<Record<string, unknown>>;
    return tasks.find((task) => task.description === description);
  }, {key: tasksKey, description: createdDescription});
  expect(createdTask).toMatchObject({
    taskDate: tomorrow,
    startDate: tomorrow,
    dueDate: tomorrow,
    taskType: 'FREE_TASK',
    studentId: 'student-profile-synthetic',
  });

  const assignedStudent = await page.evaluate((key) => {
    const students = JSON.parse(localStorage.getItem(key) || '[]') as Array<Record<string, unknown>>;
    return students.find((student) => student.id === 'student-profile-synthetic');
  }, `${STORAGE_PREFIX}_studentProfiles`);
  expect(assignedStudent).toMatchObject({classId: 'class-a-synthetic'});

  await page.getByRole('button', {name: 'Geri'}).click();
  const dashboard = page.locator('main[data-active-tab="teacher-dashboard"]');
  await expect(dashboard).toBeVisible();
  await dashboard.locator('.student-dashboard-links').getByRole('button', {name: /^Haftalık Plan/}).click();
  const planner = page.locator('main[data-active-tab="teacher-planner"]');
  await expect(planner.getByRole('heading', {name: 'Haftalık Çalışma Programlayıcı'})).toBeVisible();
  await planner.locator('select').selectOption(String(createdTask?.studentId));
  if (weekday(today) === 'Pazar') {
    await planner.getByRole('button', {name: 'Sonraki Hafta'}).click();
  }

  const createdTaskTitle = planner.getByText(createdDescription, {exact: true});
  await expect(createdTaskTitle).toBeVisible();
  const dayColumn = createdTaskTitle.locator('xpath=ancestor::div[contains(@class,"min-h-")][1]');
  await expect(dayColumn.getByText(weekday(tomorrow), {exact: true})).toBeVisible();
  await expect(planner.locator('select').first()).toHaveValue('student-profile-synthetic');
  await expect(planner.getByRole('button', {name: /Görev Ekle|Akıllı Dağıtıcı|Ödev Oluştur/})).toHaveCount(0);
  await expect(planner.getByRole('heading', {name: 'Yeni Ödev Ver'})).toHaveCount(0);
  await expect(planner.getByTitle('Düzenle')).toHaveCount(0);
  await expect(planner.getByTitle('Sil')).toHaveCount(0);
  const plannerTaskCount = await page.evaluate((key) =>
    (JSON.parse(localStorage.getItem(key) || '[]') as unknown[]).length, tasksKey);
  expect(plannerTaskCount).toBe(initialCount + 1);
  expect(blockedExternalOrigins).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(hookOrderConsoleErrors).toEqual([]);
});

test('T26 sentetik öğretmen akışları – boş, tekli ve çoklu kontrol kayıtları', async ({page}) => {
  for (const pendingCount of [0, 1, 3]) {
    const scenarioPage = await page.context().newPage();
    const blockedExternalOrigins = await prepareSyntheticSession(scenarioPage, 'TEACHER', pendingCount);
    const dashboard = scenarioPage.locator('main[data-active-tab="teacher-dashboard"]');
    const teacherMenu = dashboard.locator('.student-dashboard-links');
    const reviewButton = teacherMenu.getByRole('button', {name: /^Kontrole git/});
    await expect(reviewButton).toBeVisible();
    const summary = dashboard.getByRole('region', {name: 'Öğretmen özeti'});
    await expect(summary.getByText('Kontrol bekleyenler')).toHaveCount(0);
    await expect(reviewButton).toContainText(`${pendingCount} bekleyen kayıt`);
    await expect(dashboard.getByText(/T08 SENTETIK KONTROL BEKLIYOR/)).toHaveCount(0);

    await reviewButton.click();
    const pendingTasks = scenarioPage.locator('main[data-active-tab="teacher-tasks"]');
    if (pendingCount === 0) {
      await expect(pendingTasks.getByText('Seçilen kriterlere uygun ödev bulunamadı.')).toBeVisible();
    } else {
      for (let index = 1; index <= pendingCount; index += 1) {
        await expect(pendingTasks.getByText(`T08 SENTETIK KONTROL BEKLIYOR ${index}`).filter({visible: true})).toBeVisible();
      }
    }
    expect(blockedExternalOrigins).toEqual([]);
    await scenarioPage.close();
  }
});
