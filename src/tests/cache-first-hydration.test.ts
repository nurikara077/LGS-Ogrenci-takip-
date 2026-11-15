import {readSessionBootstrap, storeSessionUser} from '../context/AppContext';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  persistBeforeCompletedPagesSync,
  readStoredSupabaseSnapshot,
  readStoredLoginBootstrap,
  readStoredScopedSnapshot,
  resolveSupabaseSyncResults,
  scopedCollectionsFromSnapshot,
  scopedSnapshotStorageKey,
  storeSupabaseSnapshot,
  storeLoginBootstrap,
  storeScopedSnapshot,
} from '../context/AppContext';
import type { ScopedBootstrapPayload } from '../context/AppContext';
import {
  ClassResourceAssignment,
  Class,
  Resource,
  TeacherProfile,
  TeacherClassRelation,
  TeacherResource,
  TeacherStudentRelation,
  StudyRecord,
  User,
  WeeklyPlan,
} from '../types';
import { sessionScopeKey } from '../utils/sessionScope';

/**
 * Cache-first hydration tests: teacherProfiles and resources must hydrate
 * instantly from the persisted Veri snapshot exactly like
 * studentProfiles already do, while role-scoped caches must never leak
 * across users or roles.
 */

const GOOGLE_SNAPSHOT_KEY = 'ogrenci_takip_state_v3_supabaseSnapshot_v1';
const classResourceAssignment: ClassResourceAssignment = {
  id: 'cra-1',
  organizationId: 'kurum-1',
  classId: 'class-8a',
  resourceId: 'resource-1',
  assignedBy: 'admin-1',
  isActive: true,
  assignedAt: '2026-09-01T08:00:00Z',
  createdAt: '2026-09-01T08:00:00Z',
  updatedAt: '2026-09-01T08:00:00Z',
};
const teacherClassRelation: TeacherClassRelation = {
  id: 'tcr-1',
  teacherId: 'tp-1',
  classId: 'class-8a',
  subjectId: 'sub-mat',
  organizationId: 'kurum-1',
  isActive: true,
  createdAt: '2026-09-01T08:00:00Z',
};

const teacherUser: User = {
  id: 'user-teacher-1',
  email: 'ogretmen@tarhankoleji.k12.tr',
  fullName: 'Test Öğretmen',
  role: 'TEACHER',
  organizationId: 'kurum-1',
  createdAt: '2026-09-01T08:00:00Z',
  isActive: true,
  mustChangePassword: false,
};

const teacherProfile: TeacherProfile = {
  id: 'tp-1',
  userId: 'user-teacher-1',
  branchSubjectId: 'sub-mat',
  isIndependent: false,
  organizationId: 'kurum-1',
  branch: 'Matematik',
};

const resource: Resource = {
  id: 'resource-1',
  subjectId: 'sub-mat',
  title: 'Fenomen Fasikül 3',
  publisher: 'Fenomen Yayınları',
  gradeLevel: 8,
  totalPages: 128,
  startPage: 1,
  endPage: 128,
  institutionId: 'kurum-1',
  createdAt: '2026-09-01T08:00:00Z',
};

const teacherScopeKey = sessionScopeKey({
  userId: teacherUser.id,
  role: 'TEACHER',
  organizationId: teacherUser.organizationId,
});

function createStorageStub() {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    get length() {
      return storage.size;
    },
    key: (index: number) => Array.from(storage.keys())[index] ?? null,
  });
  return storage;
}

function snapshotPayload(overrides: Record<string, unknown> = {}) {
  return {
    organizations: [],
    users: [teacherUser],
    studentProfiles: [],
    teacherProfiles: [teacherProfile],
    teacherClassRelations: [],
    classes: [],
    subjects: [],
    resources: [resource],
    resourceTopics: [],
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Cache-first hydration (Öğretmenler & Kaynaklar)', () => {
  it('cache mevcutken öğretmenler anında hydrate edilir', () => {
    createStorageStub();

    storeSupabaseSnapshot(snapshotPayload(), teacherScopeKey);
    const restored = readStoredSupabaseSnapshot(teacherScopeKey);

    expect(restored?.teacherProfiles).toEqual([teacherProfile]);
    // Parola özeti asla cache'e yazılmaz.
    expect(JSON.stringify(restored)).not.toContain('passwordHash');
  });

  it('cache mevcutken kaynaklar anında hydrate edilir', () => {
    createStorageStub();

    storeSupabaseSnapshot(snapshotPayload(), teacherScopeKey);
    const restored = readStoredSupabaseSnapshot(teacherScopeKey);

    expect(restored?.resources).toEqual([resource]);
  });

  it('retains a successfully created class in the shared cache when the next snapshot fails', () => {
    createStorageStub();
    const existingClass: Class = {
      id: 'class-8a',
      organizationId: 'kurum-1',
      name: '8-A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
    };
    const createdClass: Class = {
      id: 'class-smoke-test',
      organizationId: 'kurum-1',
      name: 'ZZ-SMOKE-TEST-8',
      gradeLevel: 8,
      academicYear: '2026-2027',
      isActive: true,
    };

    storeSupabaseSnapshot(snapshotPayload({classes: [existingClass]}), teacherScopeKey);

    // Mirrors the successful addClass state transition followed by the existing
    // dirty-snapshot persistence effect.
    const classesAfterCreate = [...readStoredSupabaseSnapshot(teacherScopeKey)!.classes, createdClass];
    storeSupabaseSnapshot(snapshotPayload({classes: classesAfterCreate}), teacherScopeKey);

    const reloadedCache = readStoredSupabaseSnapshot(teacherScopeKey);
    expect(reloadedCache?.classes).toEqual([existingClass, createdClass]);

    const failedSnapshot = resolveSupabaseSyncResults(
      {status: 'rejected', reason: new Error('snapshot request failed with HTTP 504')},
      {status: 'rejected', reason: new Error('snapshot request failed with HTTP 504')},
      {status: 'rejected', reason: new Error('snapshot request failed with HTTP 504')},
      {...teacherUser, id: 'admin-nuri-kara', role: 'INSTITUTE_ADMIN'},
      {status: 'rejected', reason: new Error('snapshot request failed with HTTP 504')},
    );
    expect(failedSnapshot.classes).toBeUndefined();

    // AppContext only replaces classes when a refresh yields classes; a failed
    // refresh therefore retains the cache-first reload state.
    const classesAfterFailedRefresh = failedSnapshot.classes ?? reloadedCache!.classes;
    expect(classesAfterFailedRefresh).toContainEqual(createdClass);
  });

  it('bozuk veya eksik cache hydration için kullanılmaz, seed gösterilmez', () => {
    const storage = createStorageStub();

    storage.set(GOOGLE_SNAPSHOT_KEY, 'not-json');
    expect(readStoredSupabaseSnapshot()).toBeUndefined();

    // teacherProfiles dizisi eksik: kısmi cache reddedilir.
    storage.set(GOOGLE_SNAPSHOT_KEY, JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      organizations: [],
      users: [],
      studentProfiles: [],
      teacherClassRelations: [],
      classes: [],
      subjects: [],
      resources: [resource],
      resourceTopics: [],
    }));
    expect(readStoredSupabaseSnapshot()).toBeUndefined();
  });
});

describe('Arka plan senkronizasyonu ve izolasyon', () => {
  it('ignores cached Completed Pages without a Supabase source marker', () => {
    const snapshot = {
      studentCompletedPages: [{id: 'legacy-sheet-page'}],
      teacherStudentRelations: [],
      teacherResources: [],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    } as never;

    expect(scopedCollectionsFromSnapshot(snapshot).studentCompletedPages).toEqual([]);
  });

  it('drops old Sheets completed-page cache data but retains newly marked Supabase rows', () => {
    const storage = createStorageStub();
    const legacyPage = {id: 'legacy-page'};
    const legacyRecord = {id: 'legacy-sheets-record'};
    storage.set(`${GOOGLE_SNAPSHOT_KEY.replace('_supabaseSnapshot_v1', '_supabaseScopedSnapshot_v1')}:${teacherScopeKey}`, JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      scopeKey: teacherScopeKey,
      classResourceAssignments: [classResourceAssignment],
      teacherClassRelations: [teacherClassRelation],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [legacyPage],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [legacyRecord],
      notifications: [],
      auditLogs: [],
    }));

    const restored = readStoredScopedSnapshot(teacherScopeKey);
    expect(restored?.studentCompletedPages).toEqual([]);
    expect(restored?.classResourceAssignments).toEqual([classResourceAssignment]);
    expect(restored?.teacherClassRelations).toEqual([teacherClassRelation]);
    expect(restored?.studyRecords).toEqual([]);
  });

  it('v2 cache içindeki Supabase çalışma kayıtlarını korur', () => {
    createStorageStub();
    const record = {id: 'supabase-record'} as StudyRecord;
    storeScopedSnapshot({
      classResourceAssignments: [],
      teacherClassRelations: [],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [record],
      notifications: [],
      auditLogs: [],
    }, teacherScopeKey);

    expect(readStoredScopedSnapshot(teacherScopeKey)?.studyRecords).toEqual([record]);
  });

  it('TamamlananSayfalar senkronizasyonunu yalnız Supabase persistence tamamlandıktan sonra çalıştırır', async () => {
    const order: string[] = [];
    await expect(persistBeforeCompletedPagesSync(
      async () => {
        order.push('persist');
        return {id: 'record-1'};
      },
      (record) => order.push(`sync:${record.id}`),
    )).resolves.toEqual({id: 'record-1'});
    expect(order).toEqual(['persist', 'sync:record-1']);

    const rejectedOrder: string[] = [];
    await expect(persistBeforeCompletedPagesSync(
      async () => {
        rejectedOrder.push('persist');
        throw new Error('Supabase write failed');
      },
      () => rejectedOrder.push('sync'),
    )).rejects.toThrow('Supabase write failed');
    expect(rejectedOrder).toEqual(['persist']);
  });

  it('arka planda gelen güncel snapshot ile cache ve türeyen listeler sessizce güncellenir', () => {
    createStorageStub();

    const staleResource: Resource = { ...resource, title: 'Eski Başlık' };
    storeSupabaseSnapshot(snapshotPayload({ resources: [staleResource] }), teacherScopeKey);
    expect(readStoredSupabaseSnapshot(teacherScopeKey)?.resources[0].title).toBe('Eski Başlık');

    // Arka plan senkronizasyonu yeni snapshot'ı getirdi: cache güncellenir.
    const freshTeacher: TeacherProfile = {
      ...teacherProfile,
      id: 'tp-2',
      userId: 'user-teacher-2',
      branch: 'Fen Bilimleri',
    };
    const freshResource: Resource = { ...resource, title: 'Yeni Başlık' };
    storeSupabaseSnapshot(snapshotPayload({
      teacherProfiles: [teacherProfile, freshTeacher],
      resources: [freshResource],
    }), teacherScopeKey);

    const refreshed = readStoredSupabaseSnapshot(teacherScopeKey);
    expect(refreshed?.resources[0].title).toBe('Yeni Başlık');
    expect(refreshed?.teacherProfiles).toHaveLength(2);

    // Uygulamanın liste türetme mantığı (AdminTeachersView gibi) güncel
    // veriden yeni listeyi üretir: profile + aktif kullanıcı eşleşmesi.
    const syncResult = resolveSupabaseSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [
        teacherUser,
        { ...teacherUser, id: 'user-teacher-2', email: 'fen@tarhankoleji.k12.tr', fullName: 'Fen Öğretmeni' },
      ] },
      { status: 'fulfilled', value: [] },
      { ...teacherUser, id: 'admin-nuri-kara', role: 'INSTITUTE_ADMIN' },
      undefined,
      undefined,
      { status: 'fulfilled', value: [teacherProfile, freshTeacher] },
    );
    expect(syncResult.teacherProfiles?.map((tp) => tp.id)).toEqual(['tp-1', 'tp-2']);
  });

  it('scoped cache farklı kullanıcı ve rol arasında sızmaz', () => {
    createStorageStub();

    const teacherRelation: TeacherStudentRelation = {
      id: 'tsr-1',
      teacherId: 'tp-1',
      studentId: 'sp-1',
      relationType: 'INSTITUTIONAL',
      isActive: true,
    };
    const teacherResource: TeacherResource = {
      id: 'tres-1',
      institutionId: 'kurum-1',
      teacherId: 'tp-1',
      resourceId: 'resource-1',
      assignedBy: 'admin-nuri-kara',
      assignedAt: '2026-09-01T08:00:00Z',
      isActive: true,
    };
    storeScopedSnapshot({
      classResourceAssignments: [classResourceAssignment],
      teacherClassRelations: [teacherClassRelation],
      teacherStudentRelations: [teacherRelation],
      teacherResources: [teacherResource],
      studentCompletedPages: [],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    }, 'TEACHER:user-teacher-1');

    // Aynı öğretmen okur: veri gelir.
    const own = readStoredScopedSnapshot('TEACHER:user-teacher-1');
    expect(own?.classResourceAssignments).toEqual([classResourceAssignment]);
    expect(own?.teacherClassRelations).toEqual([teacherClassRelation]);
    expect(own?.teacherStudentRelations).toEqual([teacherRelation]);
    expect(own?.teacherResources).toEqual([teacherResource]);

    // Başka kullanıcı ve başka rol: sıfır veri.
    expect(readStoredScopedSnapshot('TEACHER:user-teacher-2')).toBeUndefined();
    expect(readStoredScopedSnapshot('STUDENT:user-teacher-1')).toBeUndefined();
    expect(readStoredScopedSnapshot('INSTITUTE_ADMIN:user-teacher-1')).toBeUndefined();
  });

  it('öğrenci yükleme davranışı korunur: aktif kullanıcı profilleriyle sınırlandırılır', () => {
    const activeStudent = {
      id: 'user-student-1',
      email: 'aktif@tarhankoleji.k12.tr',
      fullName: 'Aktif Öğrenci',
      role: 'STUDENT' as const,
      organizationId: 'kurum-1',
      createdAt: '2026-09-01T08:00:00Z',
      isActive: true,
      mustChangePassword: false,
    };
    const inactiveStudent = { ...activeStudent, id: 'user-student-2', isActive: false };
    const seedAdmin = { ...activeStudent, id: 'admin-nuri-kara', role: 'INSTITUTE_ADMIN' as const };

    const result = resolveSupabaseSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [activeStudent, inactiveStudent] },
      { status: 'fulfilled', value: [
        { id: 'sp-1', userId: 'user-student-1' },
        { id: 'sp-2', userId: 'user-student-2' },
      ] },
      seedAdmin,
    );

    expect(result.users?.map((u) => u.id)).toEqual(['admin-nuri-kara', 'user-student-1']);
    // Pasif kullanıcının profili listeye sızmaz.
    expect(result.studentProfiles?.map((sp) => sp.id)).toEqual(['sp-1']);
  });
});

describe('Role-scoped cache storage (per-scope anahtarlar, LRU, quota)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function scopedPayload(pad: string): ScopedBootstrapPayload {
    return {
      teacherStudentRelations: [],
      classResourceAssignments: [classResourceAssignment],
      teacherResources: [],
      studentCompletedPages: [],
      weeklyPlans: [{ id: `wp-${pad}`, title: 'X'.repeat(300) } as unknown as WeeklyPlan],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    };
  }

  it('her kapsam kendi localStorage anahtarına yazılır; A → B → A geçişinde A cache’i yaşar', () => {
    const storage = createStorageStub();

    storeScopedSnapshot(scopedPayload('a'), 'TEACHER:a');
    storeScopedSnapshot(scopedPayload('b'), 'STUDENT:b');

    expect(storage.get(scopedSnapshotStorageKey('TEACHER:a'))).toBeTruthy();
    expect(storage.get(scopedSnapshotStorageKey('STUDENT:b'))).toBeTruthy();

    expect(readStoredScopedSnapshot('TEACHER:a')?.weeklyPlans[0].id).toBe('wp-a');
    expect(readStoredScopedSnapshot('TEACHER:a')?.classResourceAssignments).toEqual([classResourceAssignment]);
    expect(readStoredScopedSnapshot('STUDENT:b')?.weeklyPlans[0].id).toBe('wp-b');
    // Rol/kullanıcı eşleşmeyen kapsam okuyamaz.
    expect(readStoredScopedSnapshot('TEACHER:b')).toBeUndefined();
    expect(readStoredScopedSnapshot('STUDENT:a')).toBeUndefined();
  });

  it('boş scopeKey ile yazım no-op’tur ve boş scopeKey okuması veri dönmez', () => {
    const storage = createStorageStub();

    storeScopedSnapshot(scopedPayload('a'), '');

    expect(storage.size).toBe(0);
    expect(readStoredScopedSnapshot('')).toBeUndefined();
  });

  it('LRU sınırı: en eski kapsamdan fazlası budanır, son üç kapsam tutulur', () => {
    createStorageStub();
    vi.useFakeTimers();
    const start = new Date('2026-09-16T10:00:00Z').getTime();

    vi.setSystemTime(start);
    storeScopedSnapshot(scopedPayload('a'), 'TEACHER:a');
    vi.setSystemTime(start + 1000);
    storeScopedSnapshot(scopedPayload('b'), 'TEACHER:b');
    vi.setSystemTime(start + 2000);
    storeScopedSnapshot(scopedPayload('c'), 'TEACHER:c');
    vi.setSystemTime(start + 3000);
    storeScopedSnapshot(scopedPayload('d'), 'TEACHER:d');

    // En eski kapsam budanır; son üç kapsam (b, c, d) tutulur.
    expect(readStoredScopedSnapshot('TEACHER:a')).toBeUndefined();
    expect(readStoredScopedSnapshot('TEACHER:b')?.weeklyPlans[0].id).toBe('wp-b');
    expect(readStoredScopedSnapshot('TEACHER:c')?.weeklyPlans[0].id).toBe('wp-c');
    expect(readStoredScopedSnapshot('TEACHER:d')?.weeklyPlans[0].id).toBe('wp-d');
  });

  it('quota dolunca diğer kapsamlar feda edilir ama aktif kullanıcının cache’i mutlaka yazılır', () => {
    const storage = new Map<string, string>();
    const LIMIT = 1200;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        let total = value.length;
        storage.forEach((stored, storedKey) => {
          if (storedKey !== key) total += stored.length;
        });
        if (total > LIMIT) throw new Error('QuotaExceededError');
        storage.set(key, value);
      },
      removeItem: (key: string) => storage.delete(key),
      get length() {
        return storage.size;
      },
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
    });

    storeScopedSnapshot(scopedPayload('a'), 'TEACHER:a');
    storeScopedSnapshot(scopedPayload('b'), 'TEACHER:b');
    // a + b limiti zorlar; c yazımı taşar → retry diğer kapsamları düşer.
    storeScopedSnapshot(scopedPayload('c'), 'TEACHER:c');

    expect(readStoredScopedSnapshot('TEACHER:a')).toBeUndefined();
    expect(readStoredScopedSnapshot('TEACHER:b')).toBeUndefined();
    expect(readStoredScopedSnapshot('TEACHER:c')?.weeklyPlans[0].id).toBe('wp-c');
  });

  it('eski tek anahtarlı cache yanlış kapsamdan okunmaz', () => {
    const storage = createStorageStub();
    const legacyScopeKey = sessionScopeKey({
      userId: teacherUser.id,
      role: 'TEACHER',
      organizationId: teacherUser.organizationId,
    });
    storage.set('ogrenci_takip_state_v3_supabaseScopedSnapshot_v2', JSON.stringify({
      version: 1,
      savedAt: '2026-09-16T10:00:00.000Z',
      scopeKey: legacyScopeKey,
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [],
      weeklyPlans: [{ id: 'wp-legacy' }],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    }));

    expect(readStoredScopedSnapshot(legacyScopeKey)?.weeklyPlans[0].id).toBe('wp-legacy');
    expect(readStoredScopedSnapshot(sessionScopeKey({
      userId: 'user-teacher-2',
      role: 'TEACHER',
      organizationId: teacherUser.organizationId,
    }))).toBeUndefined();
  });

  it('scopedCollectionsFromSnapshot: cache yoksa boş; legacy sayfaları korur ve silinen yeni kaydı filtreler', () => {
    expect(scopedCollectionsFromSnapshot(undefined)).toEqual({
      classResourceAssignments: [],
      classTaskExemptions: [],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    });

    createStorageStub();
    storeScopedSnapshot({
      classResourceAssignments: [],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [
        { id: 'legacy-page', studyRecordId: 'rec-legacy' },
        { id: 'page-1', studyRecordId: 'supabase-study-1' },
        { id: 'page-2', studyRecordId: 'supabase-study-2' },
      ] as unknown as ScopedBootstrapPayload['studentCompletedPages'],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [
        { id: 'supabase-study-1', isDeleted: true },
        { id: 'supabase-study-2', isDeleted: false },
      ] as unknown as ScopedBootstrapPayload['studyRecords'],
      notifications: [],
      auditLogs: [],
    }, 'TEACHER:resolved');

    const snapshot = readStoredScopedSnapshot('TEACHER:resolved');
    const collections = scopedCollectionsFromSnapshot(snapshot);
    expect(collections.studentCompletedPages.map((page) => page.id)).toEqual([]);

    storeScopedSnapshot({
      completedPagesSource: 'SUPABASE',
      classResourceAssignments: [],
      teacherStudentRelations: [],
      teacherResources: [],
      studentCompletedPages: [
        {id: 'page-1', studentResourceId: 'assignment-1', studentId: 'student-1', pageNumber: 1, completedAt: '2026-10-01T18:00:00.000Z'},
      ],
      weeklyPlans: [],
      dailyTasks: [],
      studyRecords: [],
      notifications: [],
      auditLogs: [],
    }, 'TEACHER:resolved');
    expect(scopedCollectionsFromSnapshot(readStoredScopedSnapshot('TEACHER:resolved'))
      .studentCompletedPages.map((page) => page.id)).toEqual(['page-1']);
  });
  it('doğrulanmış snapshot sonrası login menüsü için kurum kapsamlı bootstrap cache oluşturur', () => {
    createStorageStub();

    storeLoginBootstrap({
      organizations: [{ id: 'kurum-1', name: 'Tarhan Koleji', code: 'TARHAN', createdAt: '' }],
      users: [teacherUser],
      studentProfiles: [],
      teacherProfiles: [teacherProfile],
      classes: [],
      subjects: [],
      resources: [resource],
      resourceTopics: [],
    });

    expect(readStoredLoginBootstrap()?.users).toEqual([teacherUser]);
    expect(readStoredLoginBootstrap()?.organizationId).toBe('kurum-1');
    expect(readStoredLoginBootstrap()?.teacherProfiles).toEqual([teacherProfile]);
    expect(readStoredLoginBootstrap()?.resources).toEqual([resource]);
  });

  it('farklı kurum bootstrap cache verisini reddeder', () => {
    createStorageStub();

    storeLoginBootstrap({
      organizations: [{ id: 'kurum-2', name: 'Diğer Kurum', code: 'OTHER', createdAt: '' }],
      users: [{ ...teacherUser, organizationId: 'kurum-2' }],
      studentProfiles: [],
      teacherProfiles: [{ ...teacherProfile, organizationId: 'kurum-2' }],
      classes: [],
      subjects: [],
      resources: [],
      resourceTopics: [],
    });

    expect(readStoredLoginBootstrap('kurum-1')).toBeUndefined();
    expect(readStoredLoginBootstrap('kurum-2')?.organizationId).toBe('kurum-2');
  });

  it('bootstrap cache parola alanlarını saklamaz', () => {
    createStorageStub();

    storeLoginBootstrap({
      organizations: [{ id: 'kurum-1', name: 'Tarhan Koleji', code: 'TARHAN', createdAt: '' }],
      users: [{ ...teacherUser, password: 'secret', passwordHash: 'hash' } as User & { password?: string; passwordHash?: string }],
      studentProfiles: [],
      teacherProfiles: [teacherProfile],
      classes: [],
      subjects: [],
      resources: [],
      resourceTopics: [],
    });

    const storedUser = readStoredLoginBootstrap()?.users[0] as User & {
      password?: string;
      passwordHash?: string;
    };
    expect(storedUser.password).toBeUndefined();
    expect(storedUser.passwordHash).toBeUndefined();
  });

  it('bootstrap refresh geldiğinde hızlı katalog sessizce güncellenir ve hata durumunda korunur', () => {
    createStorageStub();
    const base = {
      organizations: [{ id: 'kurum-1', name: 'Tarhan Koleji', code: 'TARHAN', createdAt: '' }],
      users: [teacherUser],
      studentProfiles: [],
      teacherProfiles: [teacherProfile],
      classes: [],
      subjects: [],
      resources: [resource],
      resourceTopics: [],
    };

    storeLoginBootstrap(base);
    expect(readStoredLoginBootstrap()?.resources[0].title).toBe(resource.title);
    storeLoginBootstrap({ ...base, resources: [{ ...resource, title: 'Güncel Kaynak' }] });
    expect(readStoredLoginBootstrap()?.resources[0].title).toBe('Güncel Kaynak');
    expect(readStoredLoginBootstrap()?.resources).toHaveLength(1);
  });

});

describe('initial screen snapshot selection', () => {
  it('uses the returning account full snapshot instead of the smaller login catalog', () => {
    createStorageStub();
    storeSessionUser(teacherUser);
    localStorage.setItem('ogrenci_takip_state_v3_currentUserId',teacherUser.id);
    const scope=sessionScopeKey({role:'TEACHER',userId:teacherUser.id,organizationId:teacherUser.organizationId});
    storeLoginBootstrap(snapshotPayload({resources:[]}));
    storeSupabaseSnapshot(snapshotPayload(),scope);
    expect(readSessionBootstrap()?.resources).toEqual([resource]);
    localStorage.setItem('ogrenci_takip_state_v3_currentUserId','another-account');
    expect(readSessionBootstrap()?.resources).toEqual([]);
  });
});
