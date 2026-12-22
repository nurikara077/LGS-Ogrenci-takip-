import {expect, test, type Page} from '@playwright/test';
import type {DailyTask, User} from '../src/types';

const STORAGE_PREFIX = 'ogrenci_takip_state_v3';
const APP_ORIGIN = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4194';
const API_PAGE_LOCK_MOCK_ENABLED = process.env.VITE_DATA_STORE_PROVIDER !== 'LOCAL_STORAGE';
const VIEWPORTS = [
  {name: 'masaustu', width: 1440, height: 900},
  {name: 'tablet', width: 768, height: 1024},
  {name: 'mobil', width: 390, height: 844},
] as const;

type SyntheticPageLock = {
  taskId: string;
  studentId: string;
  resourceId: string;
  startPage: number;
  endPage: number;
  taskDate: string;
  isCompleted: boolean;
};

type SyntheticPageLockRequest = {
  studentIds?: string[];
  resourceId?: string;
  classId?: string;
  data?: SyntheticPageLock[];
  error?: string;
};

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

function syntheticStorage(pendingTaskCount = 1, includePageLockData = false): Record<string, unknown[]> {
  const alternateDay = weekday(today) === 'Pazar' ? shiftDate(today, -1) : shiftDate(today, 1);
  const olderDate = shiftDate(today, -10);
  const storage: Record<string, unknown[]> = {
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
      makeTask('task-other-teacher-secret', 'student-profile-synthetic', today, 'T08 BASKA OGRETMEN GIZLI ODEVI', {
        teacherId: 'other-teacher-profile-synthetic',
        targetQuestionCount: 40,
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
  if (includePageLockData) {
    storage.users.push(
      {
        ...syntheticUser('STUDENT'),
        id: 'user-student-c-synthetic',
        email: 'selin@t08.test',
        fullName: 'Selin Sentetik',
      },
      {
        ...syntheticUser('STUDENT'),
        id: 'user-independent-synthetic',
        email: 'ozel@t08.test',
        fullName: 'Özel Sentetik',
      },
      {
        ...syntheticUser('STUDENT'),
        id: 'user-independent-free-synthetic',
        email: 'ozel-bos@t08.test',
        fullName: 'Özel Boş Sentetik',
      },
    );
    storage.studentProfiles.push(
      {id: 'student-profile-c-synthetic', userId: 'user-student-c-synthetic', classId: 'class-a-synthetic', organizationId: 'org-t08-synthetic'},
      {id: 'student-profile-independent-synthetic', userId: 'user-independent-synthetic', classId: null, organizationId: 'org-t08-synthetic'},
      {id: 'student-profile-independent-free-synthetic', userId: 'user-independent-free-synthetic', classId: null, organizationId: 'org-t08-synthetic'},
    );
    storage.tsr.push(
      {id: 'teacher-student-c-synthetic', teacherId: 'teacher-profile-synthetic', studentId: 'student-profile-c-synthetic', organizationId: 'org-t08-synthetic', relationType: 'INSTITUTIONAL', isActive: true},
      {id: 'teacher-student-independent-synthetic', teacherId: 'teacher-profile-synthetic', studentId: 'student-profile-independent-synthetic', organizationId: 'org-t08-synthetic', relationType: 'PRIVATE_TUTOR', isActive: true},
      {id: 'teacher-student-independent-free-synthetic', teacherId: 'teacher-profile-synthetic', studentId: 'student-profile-independent-free-synthetic', organizationId: 'org-t08-synthetic', relationType: 'PRIVATE_TUTOR', isActive: true},
    );
    storage.resources.push(
      {id: 'book-page-lock-synthetic', organizationId: 'org-t08-synthetic', subjectId: 'subject-math-synthetic', title: 'T08 Kilitli Kitap', publisher: 'Sentetik', gradeLevel: 8, totalPages: 40, startPage: 1, endPage: 40, isArchived: false, status: 'ACTIVE', isDeleted: false, createdAt: today},
      {id: 'book-page-lock-alternate-synthetic', organizationId: 'org-t08-synthetic', subjectId: 'subject-math-synthetic', title: 'T08 Alternatif Kitap', publisher: 'Sentetik', gradeLevel: 8, totalPages: 20, startPage: 1, endPage: 20, isArchived: false, status: 'ACTIVE', isDeleted: false, createdAt: today},
    );
    storage.topics.push(
      {id: 'topic-page-lock-a-synthetic', resourceId: 'book-page-lock-synthetic', title: 'Kilitli sayfalar 1-10', startPage: 1, endPage: 10, orderIndex: 1},
      {id: 'topic-page-lock-class-synthetic', resourceId: 'book-page-lock-synthetic', title: 'Sınıfta kilitli sayfalar 10-20', startPage: 10, endPage: 20, orderIndex: 2},
      {id: 'topic-page-lock-free-synthetic', resourceId: 'book-page-lock-synthetic', title: 'Serbest sayfalar 21-30', startPage: 21, endPage: 30, orderIndex: 3},
      {id: 'topic-page-lock-partial-synthetic', resourceId: 'book-page-lock-synthetic', title: 'Kısmen kilitli sayfalar 10-30', startPage: 10, endPage: 30, orderIndex: 4},
      {id: 'topic-page-lock-alternate-synthetic', resourceId: 'book-page-lock-alternate-synthetic', title: 'Alternatif kitap sayfaları 1-10', startPage: 1, endPage: 10, orderIndex: 1},
    );
    storage.classResourceAssignments.push(
      {id: 'class-book-a-synthetic', organizationId: 'org-t08-synthetic', classId: 'class-a-synthetic', resourceId: 'book-page-lock-synthetic', assignedBy: null, isActive: true, assignedAt: today, createdAt: today, updatedAt: today},
      {id: 'class-book-b-synthetic', organizationId: 'org-t08-synthetic', classId: 'class-b-synthetic', resourceId: 'book-page-lock-synthetic', assignedBy: null, isActive: true, assignedAt: today, createdAt: today, updatedAt: today},
      {id: 'class-book-a-alternate-synthetic', organizationId: 'org-t08-synthetic', classId: 'class-a-synthetic', resourceId: 'book-page-lock-alternate-synthetic', assignedBy: null, isActive: true, assignedAt: today, createdAt: today, updatedAt: today},
      {id: 'class-book-b-alternate-synthetic', organizationId: 'org-t08-synthetic', classId: 'class-b-synthetic', resourceId: 'book-page-lock-alternate-synthetic', assignedBy: null, isActive: true, assignedAt: today, createdAt: today, updatedAt: today},
    );
    storage.studentResources.push(
      {id: 'private-book-synthetic', organizationId: 'org-t08-synthetic', studentId: 'student-profile-independent-synthetic', resourceId: 'book-page-lock-synthetic', assignedStartPage: 1, assignedEndPage: 40, status: 'ACTIVE', isActive: true, assignedAt: today},
      {id: 'private-book-free-synthetic', organizationId: 'org-t08-synthetic', studentId: 'student-profile-independent-free-synthetic', resourceId: 'book-page-lock-synthetic', assignedStartPage: 1, assignedEndPage: 40, status: 'ACTIVE', isActive: true, assignedAt: today},
      {id: 'private-book-alternate-synthetic', organizationId: 'org-t08-synthetic', studentId: 'student-profile-independent-synthetic', resourceId: 'book-page-lock-alternate-synthetic', assignedStartPage: 1, assignedEndPage: 20, status: 'ACTIVE', isActive: true, assignedAt: today},
      {id: 'private-book-free-alternate-synthetic', organizationId: 'org-t08-synthetic', studentId: 'student-profile-independent-free-synthetic', resourceId: 'book-page-lock-alternate-synthetic', assignedStartPage: 1, assignedEndPage: 20, status: 'ACTIVE', isActive: true, assignedAt: today},
    );
    storage.dailyTasks.push(
      makeTask('task-page-lock-class-peer-synthetic', 'student-profile-c-synthetic', olderDate, 'T08 sentetik sınıf arkadaşı önceden atanmış sayfalar', {
        resourceId: 'book-page-lock-synthetic',
        taskType: 'TOPIC_TARGET',
        startPage: 10,
        endPage: 20,
      }),
      makeTask('task-page-lock-independent-synthetic', 'student-profile-independent-synthetic', olderDate, 'T08 sentetik özel öğrenci önceden atanmış sayfalar', {
        resourceId: 'book-page-lock-synthetic',
        taskType: 'TOPIC_TARGET',
        startPage: 1,
        endPage: 10,
      }),
    );
  }
  return storage;
}

async function prepareSyntheticSession(
  page: Page,
  role: User['role'],
  pendingTaskCount = 1,
  options: {
    includePageLockData?: boolean;
    failPageLockRequest?: boolean;
    beforePageLockResponse?: (request: SyntheticPageLockRequest) => Promise<void> | undefined;
    restrictLockedBookToClassA?: boolean;
    onDataAction?: (action: string | undefined, details?: SyntheticPageLockRequest) => void;
  } = {},
): Promise<string[]> {
  const user = syntheticUser(role);
  const storage = syntheticStorage(pendingTaskCount, options.includePageLockData);
  if (options.restrictLockedBookToClassA) {
    storage.classResourceAssignments = storage.classResourceAssignments.filter((assignment) =>
      (assignment as {id: string}).id !== 'class-book-b-synthetic');
  }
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
      const sharedSnapshot = {
        version: 1,
        savedAt,
        organizations: entries.organizations,
        users: entries.users,
        studentProfiles: entries.studentProfiles,
        teacherProfiles: entries.teacherProfiles,
        teacherClassRelations: entries.tcr,
        classes: entries.classes,
        subjects: entries.subjects,
        resources: entries.resources,
        resourceTopics: entries.topics,
        studentResources: entries.studentResources,
      };
      localStorage.setItem(`${prefix}_supabaseSnapshot_v1:${scopeKey}`, JSON.stringify(sharedSnapshot));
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
    if (requestUrl.origin !== APP_ORIGIN) {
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
    const body = route.request().postDataJSON() as {
      entity?: string;
      action?: string;
      scope?: {userId?: string; role?: string; organizationId?: string};
      studentIds?: string[];
      resourceId?: string;
      classId?: string;
      data?: {assignments?: Array<Partial<DailyTask>>; studentIds?: string[]};
    } | null;
    if (body?.action === 'task-page-lock-list') {
      const requestDetails: SyntheticPageLockRequest = {
        studentIds: body.studentIds,
        resourceId: body.resourceId,
        classId: body.classId,
      };
      if (options.failPageLockRequest) {
        options.onDataAction?.(body.action, {
          ...requestDetails,
          error: 'Synthetic page-lock service unavailable.',
        });
        await route.fulfill({status: 503, json: {success: false, error: 'Synthetic page-lock service unavailable.'}});
        return;
      }

      const targetStudentIds = body.classId
        ? storage.studentProfiles
          .filter((student) => (student as {classId?: string}).classId === body.classId)
          .map((student) => (student as {id: string}).id)
        : body.studentIds ?? [];
      const locks = storage.dailyTasks.flatMap((task): SyntheticPageLock[] => {
        if (!task || typeof task !== 'object') return [];
        const row = task as Partial<DailyTask>;
        if (row.id === undefined
          || row.studentId === undefined
          || row.resourceId !== body.resourceId
          || typeof row.startPage !== 'number'
          || typeof row.endPage !== 'number'
          || row.taskDate === undefined
          || row.isCompleted === undefined
          || !targetStudentIds.includes(row.studentId)) {
          return [];
        }
        return [{
          taskId: row.id,
          studentId: row.studentId,
          resourceId: body.resourceId ?? '',
          startPage: row.startPage,
          endPage: row.endPage,
          taskDate: row.taskDate,
          isCompleted: row.isCompleted,
        }];
      });
      options.onDataAction?.(body.action, {...requestDetails, data: locks});
      await options.beforePageLockResponse?.(requestDetails);
      await route.fulfill({json: {success: true, data: locks}});
      return;
    }
    if (body?.action === 'task-create-class-batch') {
      const requestedStudentIds = Array.isArray(body.data?.studentIds)
        ? new Set(body.data.studentIds.filter((studentId: unknown): studentId is string =>
          typeof studentId === 'string'
        ))
        : undefined;
      const students = storage.studentProfiles.filter((student) =>
        (student as {classId?: string}).classId === body.classId
        && (!requestedStudentIds || requestedStudentIds.has((student as {id: string}).id))
      ) as Array<{id: string}>;
      const tasks = (body.data?.assignments ?? []).flatMap((assignment, assignmentIndex) =>
        students.map((student) => makeTask(
          `task-created-class-${storage.dailyTasks.length}-${assignmentIndex}-${student.id}-synthetic`,
          student.id,
          String(assignment.taskDate ?? today),
          String(assignment.description ?? 'Sentetik sınıf ödevi'),
          {
            resourceId: assignment.resourceId,
            resourceTopicId: assignment.resourceTopicId,
            taskType: assignment.taskType ?? 'TOPIC_TARGET',
            startPage: assignment.startPage,
            endPage: assignment.endPage,
          },
        ))
      );
      storage.dailyTasks.push(...tasks);
      options.onDataAction?.(body.action);
      await route.fulfill({json: {success: true, data: {
        tasks,
        studentCount: students.length,
        createdCount: tasks.length,
        replayed: false,
      }}});
      return;
    }

    options.onDataAction?.(body?.action);
    if (body?.action === 'snapshot') {
      await route.fulfill({json: {success: true, data: {
        organizations: storage.organizations,
        users: storage.users,
        studentProfiles: storage.studentProfiles,
        teacherProfiles: storage.teacherProfiles,
        teacherClassRelations: storage.tcr,
        classes: storage.classes,
        subjects: storage.subjects,
        resources: storage.resources,
        resourceTopics: storage.topics,
        studentResources: storage.studentResources,
      }}});
      return;
    }
    if (body?.action === 'scopedSnapshot') {
      const scope = body.scope;
      if (!scope || scope.userId !== user.id || scope.role !== user.role
        || scope.organizationId !== user.organizationId) {
        await route.fulfill({status: 409, json: {success: false, error: 'Session scope changed.'}});
        return;
      }
      await route.fulfill({json: {success: true, data: {
        scope,
        teacherStudentRelations: storage.tsr,
        teacherClassRelations: storage.tcr,
        classResourceAssignments: storage.classResourceAssignments,
        teacherResources: storage.teacherResources,
        studentCompletedPages: storage.completedPages,
        completedPagesSource: 'SUPABASE',
        weeklyPlans: storage.weeklyPlans,
        dailyTasks: storage.dailyTasks,
        studyRecords: storage.studyRecords,
        notifications: storage.notifications,
        auditLogs: storage.auditLogs,
        appSettings: [],
      }}});
      return;
    }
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
      const icon = card.querySelector<HTMLElement>(
        '.student-stat-icon, .student-homework-icon, .student-link-icon, .arena-student-menu-icon',
      );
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
    const heading = dashboard.querySelector<HTMLElement>('.student-dashboard-heading, .arena-student-heading');
    const headingStyle = heading ? getComputedStyle(heading) : null;
    const title = heading?.querySelector<HTMLElement>('h1');
    const stats = dashboard.querySelector<HTMLElement>('.student-dashboard-stats');
    const homework = dashboard.querySelector<HTMLElement>('.student-homework-card');
    const menuSection = dashboard.querySelector<HTMLElement>(
      '.student-dashboard-section, [aria-labelledby="arena-student-menu-title"]',
    );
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
      menu: {
        box: box(menuSection),
        titleMarginBottom: menuTitle ? getComputedStyle(menuTitle).marginBottom : null,
        cards: getCards('.student-dashboard-link-card, .arena-student-menu-card'),
      },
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
    const homeworkSummary = dashboard.getByRole('region', {name: 'Ödevlerim özeti'});
    await expect(homeworkSummary.getByText('Ödevlerim', {exact: true})).toBeVisible();
    await expect(homeworkSummary.getByText('Verdiğiniz ödevleri görüntüleyin ve yönetin.')).toBeVisible();
    const taskMetrics = homeworkSummary.locator('.tarhan-teacher-task-metric');
    await expect(taskMetrics).toHaveCount(4);
    const studentsSummary = taskMetrics.filter({hasText: 'Öğrencilerim'});
    const activeSummary = taskMetrics.filter({hasText: 'Aktif ödevler'});
    const pendingSummary = taskMetrics.filter({hasText: 'Kontrol bekleyen'});
    const overdueSummary = taskMetrics.filter({hasText: 'Geciken ödevler'});
    await expect(studentsSummary.getByText('Öğrencileri aç')).toBeVisible();
    await expect(studentsSummary.locator('strong')).toContainText(/\d+/);
    await expect(activeSummary.getByText('Aktif ödevleri görüntüle')).toBeVisible();
    await expect(pendingSummary.getByText('Kontrole git')).toBeVisible();
    await expect(overdueSummary.getByText('Geciken ödevleri gör')).toBeVisible();
    const createButton = homeworkSummary.getByRole('button', {name: /Ödev Ver Yeni ödev oluştur/});
    await expect(createButton).toBeVisible();
    const allTasksButton = homeworkSummary.getByRole('button', {name: /Tüm ödevlerim/});
    await expect(allTasksButton).toBeVisible();
    expect(await dashboard.locator('.tarhan-teacher-homework-card').evaluate((card) => card.tagName)).toBe('SECTION');
    const teacherMenu = dashboard.getByRole('region', {name: 'Öğretmen menüsü'});
    await expect(teacherMenu.getByRole('heading', {name: 'Öğretmen menüsü'})).toBeVisible();
    await expect(teacherMenu.locator('.student-dashboard-link-card')).toHaveCount(3);
    for (const title of ['Haftalık Plan', 'Kaynaklarım', 'Raporlar']) {
      await expect(teacherMenu.getByRole('button', {name: new RegExp(`^${title}`)})).toHaveCount(1);
    }
    await expect(teacherMenu.getByRole('button', {name: /^Öğrencilerim/})).toHaveCount(0);
    await expect(teacherMenu.getByRole('button', {name: /^Ödevlerim/})).toHaveCount(0);
    await expect(teacherMenu.getByRole('button', {name: /^Ödev Ver/})).toHaveCount(0);
    await expect(createButton).toContainText('Ödev Ver');
    await expect(createButton).toContainText('Yeni ödev oluştur');
    await expect(activeSummary).toContainText(/\d+/);
    await expect(pendingSummary.locator('strong')).toContainText(/\d+/);
    await expect(overdueSummary).toContainText(/\d+/);
    if (await pendingSummary.locator('strong').innerText() !== '0') {
      await expect(pendingSummary).toHaveClass(/has-pending/);
    }
    const gridColumns = await teacherMenu.locator('.student-dashboard-links').evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').length,
    );
    expect(gridColumns).toBe(viewport.width <= 639 ? 1 : viewport.width <= 1199 ? 2 : 3);
    const tileMetrics = await teacherMenu.locator('.student-dashboard-link-card').evaluateAll((tiles) =>
      tiles.map((tile) => {
        const box = tile.getBoundingClientRect();
        return {height: box.height, width: box.width, scrollHeight: tile.scrollHeight, clientHeight: tile.clientHeight};
      }),
    );
    expect(tileMetrics.every(({height, width, scrollHeight, clientHeight}) =>
      height >= 44 && width > 0 && scrollHeight <= clientHeight + 1,
    )).toBe(true);
    const summaryTargetHeights = await taskMetrics.evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().height),
    );
    expect(summaryTargetHeights.every((height) => height >= 44)).toBe(true);
    expect(await createButton.evaluate((button) => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await allTasksButton.evaluate((button) => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    const dashboardCards = await dashboard.locator(
      '.tarhan-teacher-task-metric, .tarhan-teacher-create-button, .tarhan-teacher-all-tasks-row button, .tarhan-teacher-dashboard-links .student-dashboard-link-card',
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
      const studentMenu = studentPage.getByRole('region', {name: 'Öğrenci menüsü'});
      const studentMenuCards = studentMenu.getByRole('button');
      await expect(studentMenuCards).toHaveCount(3);
      await studentMenuCards.last().scrollIntoViewIfNeeded();
      await studentPage.screenshot({path: testInfo.outputPath(`student-dashboard-menu-${viewport.width}x${viewport.height}.png`)});

      const teacherVisual = await readDashboardVisualMetrics(page);
      console.log(`[dashboard-visual-comparison] ${viewport.width}x${viewport.height} ${JSON.stringify({
        teacher: {
          root: teacherVisual.root,
          heading: teacherVisual.heading,
          homework: teacherVisual.homework,
          menuCardSizes: teacherVisual.menu.cards.map(({width, height}) => ({width, height})),
        },
        student: {
          root: studentVisual.root,
          heading: studentVisual.heading,
          homework: studentVisual.homework,
          menuCardSizes: studentVisual.menu.cards.map(({width, height}) => ({width, height})),
        },
      })}`);
      expect(teacherVisual.heading.titleFontSize).toBe(studentVisual.heading.titleFontSize);
      for (const dashboardVisual of [teacherVisual, studentVisual]) {
        expect(dashboardVisual.root.x).toBeGreaterThanOrEqual(0);
        expect(dashboardVisual.root.width).toBeGreaterThan(0);
        expect(dashboardVisual.root.x + dashboardVisual.root.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(Number.parseFloat(dashboardVisual.heading.marginBottom ?? '0')).toBeGreaterThan(0);
        expect(dashboardVisual.homework?.width).toBe(dashboardVisual.root.width);
        expect(dashboardVisual.homework?.height).toBeGreaterThanOrEqual(300);
        expect(dashboardVisual.menu.cards).toHaveLength(3);
        for (const card of dashboardVisual.menu.cards) {
          expect(card.x).toBeGreaterThanOrEqual(dashboardVisual.root.x);
          expect(card.x + card.width).toBeLessThanOrEqual(dashboardVisual.root.x + dashboardVisual.root.width + 1);
          expect(card.width).toBeGreaterThanOrEqual(44);
          expect(card.height).toBeGreaterThanOrEqual(44);
          expect(card.iconWidth).toBeGreaterThan(0);
          expect(card.iconHeight).toBeGreaterThan(0);
        }
      }
    } finally {
      await studentContext.close();
    }

    for (let index = 0; index < 30; index += 1) {
      if (await createButton.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(createButton).toBeFocused();
    expect(await createButton.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', {name: 'Yeni Ödev Ver'})).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await activeSummary.click();
    const activeFilteredTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(activeFilteredTasks.getByRole('button', {name: /Devam Eden/})).toBeVisible();
    await expect(activeFilteredTasks.getByText('T08 SENTETIK BUGUN GOREVI').filter({visible: true})).toBeVisible();
    await expect(activeFilteredTasks.getByText('T08 SENTETIK GECIKMIS GOREV')).toHaveCount(0);
    await expect(activeFilteredTasks.getByText('T08 BASKA OGRETMEN GIZLI ODEVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await pendingSummary.click();
    const pendingFilteredTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(pendingFilteredTasks.getByText('T08 SENTETIK KONTROL BEKLIYOR 1').filter({visible: true})).toBeVisible();
    await expect(pendingFilteredTasks.getByText('T08 SENTETIK GECIKMIS GOREV')).toHaveCount(0);
    await expect(pendingFilteredTasks.getByText('T08 BASKA OGRETMEN GIZLI ODEVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await overdueSummary.click();
    const overdueFilteredTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(overdueFilteredTasks.getByText('T08 SENTETIK GECIKMIS GOREV').filter({visible: true})).toBeVisible();
    await expect(overdueFilteredTasks.getByText('T08 SENTETIK BUGUN GOREVI')).toHaveCount(0);
    await expect(overdueFilteredTasks.getByText('T08 BASKA OGRETMEN GIZLI ODEVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await allTasksButton.click();
    const allTasks = page.locator('main[data-active-tab="teacher-tasks"]');
    await expect(allTasks.getByRole('button', {name: /Tümü/})).toBeVisible();
    await expect(allTasks.getByText('T08 SENTETIK BUGUN GOREVI').filter({visible: true})).toBeVisible();
    await expect(allTasks.getByText('T08 SENTETIK GECIKMIS GOREV').filter({visible: true})).toBeVisible();
    await expect(allTasks.getByText('T08 BASKA OGRETMEN GIZLI ODEVI')).toHaveCount(0);
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await studentsSummary.click();
    const studentList = page.locator('main[data-active-tab="teacher-students"]');
    await expect(studentList.getByRole('heading', {name: 'Öğrenci Yönetimi'})).toBeVisible();
    await expect(studentList.getByRole('button', {name: 'Efe Sentetik'}).first()).toBeVisible();
    await expect(studentList.getByText('Ödev Planla', {exact: true})).toHaveCount(0);
    await studentList.getByRole('button', {name: 'Detay'}).first().click();
    const studentDetail = page.locator('main[data-active-tab="student-detail"]');
    await expect(studentDetail.getByRole('heading', {name: 'Efe Sentetik'})).toBeVisible();
    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-students"]')).toBeVisible();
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
    await expect(main.getByRole('heading', {name: 'Öğretmen Raporları', exact: true})).toBeVisible();
    await expect(main.getByRole('heading', {name: 'Yönetici Raporları', exact: true})).toHaveCount(0);
    await expect(main.getByText('Efe Sentetik').first()).toBeVisible();
    await expect(main.getByText('Duru Sentetik').first()).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-a-synthetic');
    await page.getByRole('button', {name: 'Bugün', exact: true}).click();
    await expect(main.getByText('Hedef: 17').first()).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-b-synthetic');
    await expect(main.getByText('Duru Sentetik', {exact: true}).first()).toBeVisible();
    await expect(main.getByText('Efe Sentetik', {exact: true})).toHaveCount(0);
    await expect(main.getByText('Hedef: 30').first()).toBeVisible();
    await page.getByRole('button', {name: 'Bu Hafta', exact: true}).click();
    await expect(main.getByText('Hedef: 50').first()).toBeVisible();
    await page.getByRole('button', {name: 'Bu Ay', exact: true}).click();
    const monthClassBTotal = 30 + (today.slice(0, 7) === shiftDate(today, 1).slice(0, 7) ? 20 : 0);
    await expect(main.getByText(`Hedef: ${monthClassBTotal}`).first()).toBeVisible();
    await page.getByLabel('Sınıf filtresi').selectOption('class-a-synthetic');
    const monthClassATotal = 17 + (today.slice(0, 7) === shiftDate(today, -10).slice(0, 7) ? 18 : 0);
    await expect(main.getByText('Efe Sentetik').first()).toBeVisible();
    await expect(main.getByText('Duru Sentetik')).toHaveCount(0);
    await expect(main.getByText(`Hedef: ${monthClassATotal}`).first()).toBeVisible();
    await expectNoHorizontalOverflow(page, viewport.width);

    await page.getByRole('button', {name: 'Geri'}).click();
    await expect(page.locator('main[data-active-tab="teacher-dashboard"]')).toBeVisible();
    await teacherMenu.locator('.student-dashboard-link-card').last().scrollIntoViewIfNeeded();
    await page.screenshot({path: testInfo.outputPath(`teacher-dashboard-menu-${viewport.width}x${viewport.height}.png`)});
    await teacherMenu.getByRole('button', {name: /^Haftalık Plan/}).click();
    const planner = page.locator('main[data-active-tab="teacher-planner"]');
    await expect(planner.getByRole('heading', {name: 'Haftalık Çalışma Programlayıcı'})).toBeVisible();
    await expect(planner.getByText('Bugünün hedefi: Sayfa 10 - 12 (3 sayfa)', {exact: true})).toBeVisible();
    await expect(planner.getByText('Hedef: 5 soru', {exact: true})).toBeVisible();
    await expect(planner.getByText('Hedef: 12 soru', {exact: true})).toHaveCount(0);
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
    const studentMenu = page.getByRole('region', {name: 'Öğrenci menüsü'});
    const studentMenuCards = studentMenu.getByRole('button');
    await expect(studentMenuCards).toHaveCount(3);
    await studentMenuCards.last().scrollIntoViewIfNeeded();
    await page.screenshot({path: testInfo.outputPath(`student-dashboard-menu-${viewport.width}x${viewport.height}.png`)});
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', {name: /Ödevlerim.*Bugünkü görevler/}).click();
    const allTasks = page.locator('main[data-active-tab="student-all-tasks"]');
    await expect(allTasks.getByRole('heading', {name: 'Ödevlerim'})).toBeVisible();
    await allTasks.getByRole('button', {name: /^Bugün/}).click();
    await expect(allTasks.getByText('T08 SENTETIK BUGUN GOREVI')).toBeVisible();
    await expect(allTasks.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, viewport.width);

    await allTasks.getByRole('button', {name: /^Tamamlanan/}).click();
    await expect(allTasks.getByText('T08 SENTETIK TAMAMLANAN GOREV')).toBeVisible();
    await expect(allTasks.getByText('T08 BASKA OGRENCI GIZLI GOREVI')).toHaveCount(0);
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
  const successMessage = createForm.locator('.bg-emerald-50').first();
  await expect(successMessage).toHaveText('✓ 1/1 öğrenciye 1 ödev kaydı başarıyla atandı.', {timeout: 10_000});
  await expect(createForm.getByText(/Ödev ataması doğrulandı|Yeni kayıt oluşturulmadı|idempotent tekrar/i)).toHaveCount(0);
  await expect.poll(async () => page.evaluate((key) =>
    (JSON.parse(localStorage.getItem(key) || '[]') as unknown[]).length, tasksKey)).toBe(initialCount + 1);
  await expect.poll(async () => page.evaluate(({key, description}) => {
    const tasks = JSON.parse(localStorage.getItem(key) || '[]') as Array<Record<string, unknown>>;
    return tasks.filter((task) => task.description === description).length;
  }, {key: tasksKey, description: createdDescription})).toBe(1);
  const createdTask = await page.evaluate(({key, description}) => {
    const tasks = JSON.parse(localStorage.getItem(key) || '[]') as Array<Record<string, unknown>>;
    return tasks.find((task) => task.description === description);
  }, {key: tasksKey, description: createdDescription});
  expect(createdTask).toMatchObject({
    description: createdDescription,
    taskDate: tomorrow,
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
  await expect(planner.getByRole('button', {name: 'Akıllı Dağıtıcı'})).toHaveCount(0);
  await expect(planner.getByRole('button', {name: 'Görev Ekle'})).toHaveCount(0);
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
    const reviewButton = dashboard.locator('.tarhan-teacher-task-metric.is-pending');
    await expect(reviewButton).toBeVisible();
    await expect(reviewButton.locator('strong')).toHaveText(String(pendingCount));
    if (pendingCount > 0) await expect(reviewButton).toHaveClass(/has-pending/);
    else await expect(reviewButton).not.toHaveClass(/has-pending/);
    await expect(reviewButton.getByText('Kontrole git')).toBeVisible();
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

function pendingResponse() {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  return {pending, release};
}

for (const viewport of VIEWPORTS) {
  test(`T14 sentetik sayfa kilitleri – ${viewport.name}`, async ({page}) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    const classA = pendingResponse();
    const classB = pendingResponse();
    const pageLockRequests: SyntheticPageLockRequest[] = [];
    let batchWrites = 0;
    await prepareSyntheticSession(page, 'TEACHER', 1, {
      includePageLockData: true,
      beforePageLockResponse: ({classId}) => {
        if (classId === 'class-a-synthetic') return classA.pending;
        if (classId === 'class-b-synthetic') return classB.pending;
      },
      onDataAction: (action, details) => {
        if (action === 'task-create-class-batch') batchWrites++;
        if (action === 'task-page-lock-list' && details) pageLockRequests.push(details);
      },
    });
    await page.getByRole('button', {name: /Ödev Ver/}).click();
    const form = page.locator('form');
    const targetSelect = form.locator('select').first();
    const resourceSelect = form.locator('select').filter({hasText: 'T08 Kilitli Kitap'});
    const topicSelect = form.locator('#homework-topic');

    await targetSelect.selectOption('class-a-synthetic');
    await resourceSelect.selectOption('book-page-lock-synthetic');
    const ownPriorTopic = topicSelect.locator('option[value="topic-page-lock-a-synthetic"]');
    const peerPriorTopic = topicSelect.locator('option[value="topic-page-lock-class-synthetic"]');
    const partiallyLockedTopic = topicSelect.locator('option[value="topic-page-lock-partial-synthetic"]');
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      const expectPending = async () => {
        await expect(form.getByRole('status').filter({hasText: 'ödev geçmişi kontrol ediliyor'})).toBeVisible();
        await expect(topicSelect).toBeDisabled();
        await expect(form.getByRole('button', {name: 'Ödevi Ver'})).toBeDisabled();
      };
      try {
        await expect.poll(() => pageLockRequests.map(r => r.classId)).toEqual(['class-a-synthetic']);
        await expectPending();
        await targetSelect.selectOption('class-b-synthetic');
        await expect.poll(() => pageLockRequests[1]?.classId).toBe('class-b-synthetic');
        await expectPending();
        // Reuse A's in-flight request. B's empty response must not unlock A.
        await targetSelect.selectOption('class-a-synthetic');
        const stale = page.waitForResponse(response => {
          const request = response.request();
          if (request.method() !== 'POST') return false;
          const body = request.postDataJSON();
          return body?.action === 'task-page-lock-list' && body.classId === 'class-b-synthetic';
        });
        classB.release();
        await (await stale).finished();
        await expectPending();
        expect(batchWrites).toBe(0);
        expect(pageLockRequests.map(r => r.classId)).toEqual(['class-a-synthetic', 'class-b-synthetic']);
      } finally {
        classB.release();
        classA.release();
      }
      expect(pageLockRequests[0]).toMatchObject({
        classId: 'class-a-synthetic',
        data: [{
          taskId: 'task-page-lock-class-peer-synthetic',
          studentId: 'student-profile-c-synthetic',
          resourceId: 'book-page-lock-synthetic',
          startPage: 10,
          endPage: 20,
        }],
      });
      expect(pageLockRequests[0].studentIds).toEqual([]);
    }
    await expect(topicSelect).toBeEnabled();
    await expect(form.getByText('Seçilen hedeflerin ödev geçmişi kontrol ediliyor')).toHaveCount(0);
    await expect(ownPriorTopic).toBeEnabled();
    await expect(peerPriorTopic).toBeEnabled();
    await expect(partiallyLockedTopic).toBeEnabled();

    await topicSelect.selectOption('topic-page-lock-class-synthetic');
    const pageRangeSelect = form.locator('#homework-page-range');
    await expect(pageRangeSelect).toHaveValue('10-20');
    const availableStudentCheckbox = form.getByRole('checkbox', {name: /Efe Sentetik/});
    const previouslyAssignedStudentCheckbox = form.getByRole('checkbox', {name: /Selin Sentetik/});
    await expect(availableStudentCheckbox).toBeEnabled();
    await expect(availableStudentCheckbox).toBeChecked();
    await expect(previouslyAssignedStudentCheckbox).toBeDisabled();
    await expect(previouslyAssignedStudentCheckbox).not.toBeChecked();
    await form.getByRole('button', {name: 'Ödevi Ver'}).click();
    await expect(form.getByText('1/1 öğrenciye 1 ödev kaydı başarıyla atandı.').first()).toBeVisible();
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === 'class-a-synthetic'
        && request.resourceId === 'book-page-lock-synthetic'
      )).toHaveLength(2);
      expect(pageLockRequests.filter((request) =>
        request.classId === 'class-a-synthetic'
        && request.resourceId === 'book-page-lock-synthetic'
      )[1].data).toEqual(expect.arrayContaining([
        expect.objectContaining({startPage: 10, endPage: 20, studentId: 'student-profile-synthetic'}),
      ]));
    }
    await expect(peerPriorTopic).toBeDisabled();
    const tasksAfterPartialAssignment = await page.evaluate((prefix) =>
      JSON.parse(localStorage.getItem(`${prefix}_dailyTasks`) || '[]') as Array<Record<string, unknown>>,
    STORAGE_PREFIX);

    await topicSelect.selectOption('topic-page-lock-partial-synthetic');
    await expect(pageRangeSelect.locator('option[value="10-20"]')).toBeDisabled();
    await expect(pageRangeSelect.locator('option[value="10-20"]')).toHaveAttribute('style', /color:\s*rgb\(148,\s*163,\s*184\)/);
    await expect(pageRangeSelect.locator('option[value="21-30"]')).toBeEnabled();
    await expect(pageRangeSelect).toHaveValue('21-30');

    await targetSelect.selectOption('class-b-synthetic');
    await expect(topicSelect).toBeEnabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-a-synthetic"]')).toBeEnabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-class-synthetic"]')).toBeEnabled();
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === 'class-b-synthetic'
        && request.resourceId === 'book-page-lock-synthetic'
      )).toHaveLength(1);
      expect(pageLockRequests.find((request) => request.classId === 'class-b-synthetic'
        && request.resourceId === 'book-page-lock-synthetic')?.data).toEqual([]);
      expect(pageLockRequests.find((request) => request.classId === 'class-b-synthetic'
        && request.resourceId === 'book-page-lock-synthetic')?.studentIds).toEqual([]);
    }
    const alternateBookSelect = form.locator('select').filter({hasText: 'T08 Alternatif Kitap'});
    await alternateBookSelect.selectOption('book-page-lock-alternate-synthetic');
    await expect(topicSelect).toBeEnabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-alternate-synthetic"]')).toBeEnabled();
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === 'class-b-synthetic'
        && request.resourceId === 'book-page-lock-alternate-synthetic'
      )).toHaveLength(1);
    }
    await resourceSelect.selectOption('book-page-lock-synthetic');
    await expect(topicSelect).toBeEnabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-a-synthetic"]')).toBeEnabled();

    await targetSelect.selectOption('class-a-synthetic');
    await expect(peerPriorTopic).toBeDisabled();
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      // A refreshed after the first write. Switching back to either cached book needs no fetch.
      await expect(topicSelect).toBeEnabled();
      await expect(form.getByText(/Bu kaynakta 2\/2 öğrencinin/)).toBeVisible();
      expect(pageLockRequests.map(({classId, resourceId}) => [classId, resourceId])).toEqual([
        ['class-a-synthetic', 'book-page-lock-synthetic'],
        ['class-b-synthetic', 'book-page-lock-synthetic'],
        ['class-a-synthetic', 'book-page-lock-synthetic'],
        ['class-b-synthetic', 'book-page-lock-alternate-synthetic'],
      ]);
      expect(batchWrites).toBe(1);
    }
    const tasksBeforeCreate = await page.evaluate((prefix) => {
      return JSON.parse(localStorage.getItem(`${prefix}_dailyTasks`) || '[]') as Array<Record<string, unknown>>;
    }, STORAGE_PREFIX);
    expect(tasksBeforeCreate).toEqual(tasksAfterPartialAssignment);
    await topicSelect.selectOption('topic-page-lock-partial-synthetic');
    await expect(pageRangeSelect).toHaveValue('21-30');
    await form.getByRole('button', {name: 'Ödevi Ver'}).click();
    await expect(form.getByText('2/2 öğrenciye 2 ödev kaydı başarıyla atandı.').first()).toBeVisible();
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === 'class-a-synthetic'
        && request.resourceId === 'book-page-lock-synthetic'
      )).toHaveLength(3);
      const classALockRequests = pageLockRequests.filter((request) =>
        request.classId === 'class-a-synthetic'
        && request.resourceId === 'book-page-lock-synthetic'
      );
      expect(classALockRequests[1].data).toEqual(expect.arrayContaining([
        expect.objectContaining({startPage: 10, endPage: 20, studentId: 'student-profile-synthetic'}),
      ]));
      expect(batchWrites).toBe(2);
      expect(classALockRequests[2].data).toEqual(expect.arrayContaining([
        expect.objectContaining({startPage: 21, endPage: 30, studentId: 'student-profile-synthetic'}),
        expect.objectContaining({startPage: 21, endPage: 30, studentId: 'student-profile-c-synthetic'}),
      ]));
    }
    await expect(topicSelect.locator('option[value="topic-page-lock-class-synthetic"]')).toBeDisabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-partial-synthetic"]')).toBeDisabled();
    await expect(topicSelect.locator('option[value="topic-page-lock-free-synthetic"]')).toBeDisabled();
    await targetSelect.selectOption('INDEPENDENT');
    const privateStudentSelect = form.locator('select').filter({hasText: 'Özel Sentetik'});
    await privateStudentSelect.selectOption('student-profile-independent-synthetic');
    await resourceSelect.selectOption('book-page-lock-synthetic');
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.find((request) =>
        request.classId === undefined
        && request.resourceId === 'book-page-lock-synthetic'
        && request.studentIds?.[0] === 'student-profile-independent-synthetic'
      )).toMatchObject({
        studentIds: ['student-profile-independent-synthetic'],
        data: [{
          taskId: 'task-page-lock-independent-synthetic',
          studentId: 'student-profile-independent-synthetic',
          resourceId: 'book-page-lock-synthetic',
          startPage: 1,
          endPage: 10,
          taskDate: shiftDate(today, -10),
          isCompleted: false,
        }],
      });
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === undefined
        && request.resourceId === 'book-page-lock-synthetic'
        && request.studentIds?.[0] === 'student-profile-independent-synthetic'
      )).toHaveLength(1);
    }
    await expect(ownPriorTopic).toBeDisabled();
    await expect(ownPriorTopic).toHaveAttribute('style', /color:\s*rgb\(148,\s*163,\s*184\)/);
    await privateStudentSelect.selectOption('student-profile-independent-free-synthetic');
    if (API_PAGE_LOCK_MOCK_ENABLED) {
      await expect.poll(() => pageLockRequests.find((request) =>
        request.classId === undefined
        && request.resourceId === 'book-page-lock-synthetic'
        && request.studentIds?.[0] === 'student-profile-independent-free-synthetic'
      )).toMatchObject({
        studentIds: ['student-profile-independent-free-synthetic'],
        data: [],
      });
      await expect.poll(() => pageLockRequests.filter((request) =>
        request.classId === undefined
        && request.resourceId === 'book-page-lock-synthetic'
        && request.studentIds?.[0] === 'student-profile-independent-free-synthetic'
      )).toHaveLength(1);
    }
    await expect(ownPriorTopic).toBeEnabled();
  });
}

test('T14 sentetik sayfa kilitleri – tekil öğrenci geçmişi alınamazsa kayıt fail-closed olur', async ({page}) => {
  test.skip(process.env.VITE_DATA_STORE_PROVIDER !== 'SUPABASE', 'Requires the isolated Supabase-provider E2E build.');
  await page.setViewportSize({width: 1440, height: 900});
  const dataActions: string[] = [];
  const pageLockRequests: SyntheticPageLockRequest[] = [];
  await prepareSyntheticSession(page, 'TEACHER', 1, {
    includePageLockData: true,
    failPageLockRequest: true,
    onDataAction: (action, details) => {
      if (action) dataActions.push(action);
      if (action === 'task-page-lock-list' && details) pageLockRequests.push(details);
    },
  });

  const tasksKey = `${STORAGE_PREFIX}_dailyTasks`;
  const tasksBefore = await page.evaluate((key) =>
    JSON.parse(localStorage.getItem(key) || '[]') as unknown[], tasksKey);
  await page.getByRole('button', {name: /Ödev Ver/}).click();
  const form = page.locator('form');
  await form.locator('select').first().selectOption('INDEPENDENT');
  await form.locator('select').filter({hasText: 'Özel Sentetik'}).selectOption('student-profile-independent-synthetic');
  await form.locator('select').filter({hasText: 'T08 Kilitli Kitap'}).selectOption('book-page-lock-synthetic');
  await expect.poll(() => dataActions).toContain('task-page-lock-list');
  if (API_PAGE_LOCK_MOCK_ENABLED) {
    await expect.poll(() => pageLockRequests[0]).toMatchObject({
      studentIds: ['student-profile-independent-synthetic'],
      resourceId: 'book-page-lock-synthetic',
      classId: undefined,
      error: 'Synthetic page-lock service unavailable.',
    });
  }
  await expect(form.getByRole('alert').filter({hasText: 'Ödev geçmişi doğrulanamadı'})).toBeVisible();
  await expect(form.locator('#homework-topic')).toBeDisabled();
  await expect(form.getByRole('button', {name: 'Ödevi Ver'})).toBeDisabled();
  const tasksAfter = await page.evaluate((key) =>
    JSON.parse(localStorage.getItem(key) || '[]') as unknown[], tasksKey);
  expect(tasksAfter).toEqual(tasksBefore);
});

test('T14 sentetik sayfa kilitleri – sınıf değişince geçersiz kaynak temizlenir', async ({page}) => {
  await prepareSyntheticSession(page, 'TEACHER', 1, {
    includePageLockData: true,
    restrictLockedBookToClassA: true,
  });
  await page.getByRole('button', {name: /Ödev Ver/}).click();
  const form = page.locator('form');
  await form.locator('select').first().selectOption('class-a-synthetic');
  const resources = form.locator('select').filter({hasText: '(Serbest Görev / Kaynaksız)'});
  await resources.selectOption('book-page-lock-synthetic');
  await expect(form.locator('#homework-topic')).toBeEnabled();
  await form.locator('select').first().selectOption('class-b-synthetic');
  await expect(resources).toHaveValue('');
  await expect(form.locator('#homework-topic')).toHaveCount(0);
  await expect(form.getByText('Ödev geçmişi doğrulanamadı.', {exact: false})).toHaveCount(0);
  await resources.selectOption('book-page-lock-alternate-synthetic');
  await expect(form.locator('#homework-topic')).toBeEnabled();
});

test('T14 sentetik sayfa kilitleri – başarısız geçmiş sorgusu yeniden denenebilir', async ({page}) => {
  test.skip(process.env.VITE_DATA_STORE_PROVIDER !== 'SUPABASE', 'Requires the isolated Supabase-provider E2E build.');
  const pageLockRequests: SyntheticPageLockRequest[] = [];
  const options = {
    includePageLockData: true,
    failPageLockRequest: true,
    onDataAction: (action: string | undefined, details?: SyntheticPageLockRequest) => {
      if (action === 'task-page-lock-list' && details) pageLockRequests.push(details);
    },
  };
  await prepareSyntheticSession(page, 'TEACHER', 1, options);
  await page.getByRole('button', {name: /Ödev Ver/}).click();
  const form = page.locator('form');
  await form.locator('select').first().selectOption('INDEPENDENT');
  await form.locator('select').filter({hasText: 'Özel Sentetik'}).selectOption('student-profile-independent-synthetic');
  await form.locator('select').filter({hasText: 'T08 Kilitli Kitap'}).selectOption('book-page-lock-synthetic');
  await expect.poll(() => pageLockRequests).toHaveLength(1);
  expect(pageLockRequests[0]).toMatchObject({
    studentIds: ['student-profile-independent-synthetic'],
    resourceId: 'book-page-lock-synthetic',
    classId: undefined,
    error: 'Synthetic page-lock service unavailable.',
  });
  await expect(form.getByRole('alert').filter({hasText: 'Ödev geçmişi doğrulanamadı'})).toBeVisible();
  await expect(form.locator('#homework-topic')).toBeDisabled();
  options.failPageLockRequest = false;
  await form.getByRole('button', {name: 'Geçmişi yeniden kontrol et'}).click();
  await expect.poll(() => pageLockRequests).toHaveLength(2);
  expect(pageLockRequests[1]).toMatchObject({
    studentIds: ['student-profile-independent-synthetic'],
    resourceId: 'book-page-lock-synthetic',
    classId: undefined,
  });
  await expect(form.locator('#homework-topic')).toBeEnabled();
  await expect(form.locator('#homework-topic option[value="topic-page-lock-a-synthetic"]')).toBeDisabled();
  await expect(form.locator('#homework-topic option[value="topic-page-lock-class-synthetic"]')).toBeEnabled();
  await expect(form.locator('#homework-topic option[value="topic-page-lock-free-synthetic"]')).toBeEnabled();
  await expect(form.getByRole('alert').filter({hasText: 'Ödev geçmişi doğrulanamadı'})).toHaveCount(0);
  await form.locator('select').filter({hasText: 'T08 Kilitli Kitap'}).selectOption('');
  await expect(form.locator('#homework-topic')).toHaveCount(0);
});
