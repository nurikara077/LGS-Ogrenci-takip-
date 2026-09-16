import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readStoredGoogleSnapshot,
  readStoredScopedSnapshot,
  resolveGoogleSheetsSyncResults,
  storeGoogleSnapshot,
  storeScopedSnapshot,
} from '../context/AppContext';
import {
  Resource,
  TeacherProfile,
  TeacherResource,
  TeacherStudentRelation,
  User,
} from '../types';

/**
 * Cache-first hydration tests: teacherProfiles and resources must hydrate
 * instantly from the persisted Google Sheets snapshot exactly like
 * studentProfiles already do, while role-scoped caches must never leak
 * across users or roles.
 */

const GOOGLE_SNAPSHOT_KEY = 'ogrenci_takip_state_v3_googleSnapshot_v1';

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

function createStorageStub() {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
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

    storeGoogleSnapshot(snapshotPayload());
    const restored = readStoredGoogleSnapshot();

    expect(restored?.teacherProfiles).toEqual([teacherProfile]);
    // Parola özeti asla cache'e yazılmaz.
    expect(JSON.stringify(restored)).not.toContain('passwordHash');
  });

  it('cache mevcutken kaynaklar anında hydrate edilir', () => {
    createStorageStub();

    storeGoogleSnapshot(snapshotPayload());
    const restored = readStoredGoogleSnapshot();

    expect(restored?.resources).toEqual([resource]);
  });

  it('bozuk veya eksik cache hydration için kullanılmaz, seed gösterilmez', () => {
    const storage = createStorageStub();

    storage.set(GOOGLE_SNAPSHOT_KEY, 'not-json');
    expect(readStoredGoogleSnapshot()).toBeUndefined();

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
    expect(readStoredGoogleSnapshot()).toBeUndefined();
  });
});

describe('Arka plan senkronizasyonu ve izolasyon', () => {
  it('arka planda gelen güncel snapshot ile cache ve türeyen listeler sessizce güncellenir', () => {
    createStorageStub();

    const staleResource: Resource = { ...resource, title: 'Eski Başlık' };
    storeGoogleSnapshot(snapshotPayload({ resources: [staleResource] }));
    expect(readStoredGoogleSnapshot()?.resources[0].title).toBe('Eski Başlık');

    // Arka plan senkronizasyonu yeni snapshot'ı getirdi: cache güncellenir.
    const freshTeacher: TeacherProfile = {
      ...teacherProfile,
      id: 'tp-2',
      userId: 'user-teacher-2',
      branch: 'Fen Bilimleri',
    };
    const freshResource: Resource = { ...resource, title: 'Yeni Başlık' };
    storeGoogleSnapshot(snapshotPayload({
      teacherProfiles: [teacherProfile, freshTeacher],
      resources: [freshResource],
    }));

    const refreshed = readStoredGoogleSnapshot();
    expect(refreshed?.resources[0].title).toBe('Yeni Başlık');
    expect(refreshed?.teacherProfiles).toHaveLength(2);

    // Uygulamanın liste türetme mantığı (AdminTeachersView gibi) güncel
    // veriden yeni listeyi üretir: profile + aktif kullanıcı eşleşmesi.
    const syncResult = resolveGoogleSheetsSyncResults(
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

    const result = resolveGoogleSheetsSyncResults(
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


