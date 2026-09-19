import { afterEach, describe, expect, it, vi } from 'vitest';
import { upsertAuthenticatedUser, resolveGoogleSheetsSyncResults } from '../context/AppContext';
import { isUserInOrganization } from '../components/admin/AdminTeachersView';
import { GoogleSheetsDataStore } from '../repositories/google/GoogleSheetsDataStore';
import { LocalStorageDataStore } from '../repositories/local/LocalStorageDataStore';
import {
  CANONICAL_ORGANIZATION_ID,
  isResourceVisibleForOrganization,
  normalizeOrganizationId,
  organizationIdsMatch,
  resolveWriteOrganizationId,
} from '../utils/organizationUtils';
import { collectLocalWritesSince, mergeRemoteCollectionById } from '../utils/collectionUtils';
import { Resource, StudentProfile, TeacherStudentRelation, User } from '../types';

/**
 * FAZ 5 regression suite — canonical kurum kimliği (`kurum-1`).
 *
 * Google Sheets, Tarhan Koleji için üç farklı organizationId taşıyor:
 * `kurum-1` (canonical), legacy `org-1` ve tamamen boş satırlar. Bu üç değer
 * TEK kurum gibi değerlendirilmezse, elle eklenen legacy Matematik kaynağı
 * remote snapshot geldikten sonra yönetici ekranından kayboluyordu.
 */

function response(body: unknown, ok = true) {
  return Promise.resolve({
    ok,
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

const adminKurum: User = {
  id: 'admin-nuri-kara',
  email: 'nuri.kara@tarhankoleji.k12.tr',
  fullName: 'Nuri Kara',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'kurum-1',
  createdAt: '2026-01-01T08:00:00Z',
  isActive: true,
  mustChangePassword: false,
};

/** Kullanicilar sekmesindeki korumalı yönetici satırı: organizationId hücresi boş. */
const adminBlankOrganization: User = { ...adminKurum, organizationId: undefined };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Kurum kimliği normalizasyonu (kurum-1 / org-1 / boş)', () => {
  it('legacy org-1 aliasını kurum-1 olarak normalize eder, başka kurumları değiştirmez', () => {
    expect(normalizeOrganizationId('org-1')).toBe(CANONICAL_ORGANIZATION_ID);
    expect(normalizeOrganizationId(' ORG-1 ')).toBe(CANONICAL_ORGANIZATION_ID);
    expect(normalizeOrganizationId('kurum-1')).toBe(CANONICAL_ORGANIZATION_ID);
    expect(normalizeOrganizationId('org-2')).toBe('org-2');
    expect(normalizeOrganizationId('kurum-7')).toBe('kurum-7');
  });

  describe('Bireysel özel ders öğrenci modeli', () => {
    const independentStudent: StudentProfile = {
      id: 'sp-private',
      userId: 'user-private',
      organizationId: CANONICAL_ORGANIZATION_ID,
      classId: undefined,
    };
    const privateTutorRelation: TeacherStudentRelation = {
      id: 'tsr-private',
      teacherId: 'tp-math',
      studentId: independentStudent.id,
      organizationId: CANONICAL_ORGANIZATION_ID,
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    };

    it('kurum-1 tenantını, boş classId ve aktif PRIVATE_TUTOR ilişkisini korur', () => {
      expect(independentStudent.organizationId).toBe(CANONICAL_ORGANIZATION_ID);
      expect(independentStudent.classId).toBeUndefined();
      expect(privateTutorRelation).toMatchObject({
        studentId: independentStudent.id,
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
        organizationId: CANONICAL_ORGANIZATION_ID,
      });
    });

    it('bireysel öğrenci gerçek sınıfa veya yeni sınıf kaydına ihtiyaç duymaz', () => {
      const classes = [{id: 'class-8a'}, {id: 'class-8b'}];
      expect(classes.some((item) => item.id === independentStudent.classId)).toBe(false);
      expect(classes).toHaveLength(2);
    });

    it('atanmış öğretmen görür, atanmamış öğretmen ve yabancı tenant göremez', () => {
      const students = [independentStudent];
      const relations = [privateTutorRelation];
      const visibleFor = (teacherId: string, organizationId: string) => students.filter((student) =>
        resolveWriteOrganizationId(student.organizationId) === resolveWriteOrganizationId(organizationId)
        && relations.some((relation) =>
          relation.teacherId === teacherId
          && relation.studentId === student.id
          && relation.relationType === 'PRIVATE_TUTOR'
          && relation.isActive
        )
      );

      expect(visibleFor('tp-math', CANONICAL_ORGANIZATION_ID)).toEqual([independentStudent]);
      expect(visibleFor('tp-other', CANONICAL_ORGANIZATION_ID)).toEqual([]);
      expect(visibleFor('tp-math', 'org-2')).toEqual([]);
    });
  });

  it('boş veya tanımsız organizationId undefined döner, yazma sınırında kurum-1 olur', () => {
    expect(normalizeOrganizationId('')).toBeUndefined();
    expect(normalizeOrganizationId('   ')).toBeUndefined();
    expect(normalizeOrganizationId(undefined)).toBeUndefined();

    expect(resolveWriteOrganizationId(undefined)).toBe(CANONICAL_ORGANIZATION_ID);
    expect(resolveWriteOrganizationId('')).toBe(CANONICAL_ORGANIZATION_ID);
    expect(resolveWriteOrganizationId('org-1')).toBe(CANONICAL_ORGANIZATION_ID);
    // Yabancı kurum kimliği yazma sınırında korunur.
    expect(resolveWriteOrganizationId('org-2')).toBe('org-2');
  });

  it('karşılaştırıcı boş/legacy satırları kurum-1 sayar, yabancı kurumu eşleştirmez', () => {
    expect(organizationIdsMatch(undefined, CANONICAL_ORGANIZATION_ID)).toBe(true);
    expect(organizationIdsMatch('org-1', undefined)).toBe(true);
    expect(organizationIdsMatch('org-1', CANONICAL_ORGANIZATION_ID)).toBe(true);
    expect(organizationIdsMatch(undefined, undefined)).toBe(true);
    expect(organizationIdsMatch('org-2', CANONICAL_ORGANIZATION_ID)).toBe(false);
    expect(organizationIdsMatch('org-2', undefined)).toBe(false);
    expect(organizationIdsMatch('org-2', 'org-2')).toBe(true);
  });
});

describe('Google Sheets Kaynaklar map normalizasyonu', () => {
  /** Kaynaklar sekmesindeki gerçek satırlar: Fen kurum-1, Matematik elle eklenmiş org-1. */
  const kaynaklarRows = [
    {
      id: 'res-matematik', subjectId: 'subject-matematik', title: 'Matematik Soru Bankası',
      publisher: 'Elle Eklenen', organizationId: 'org-1', institutionId: 'org-1',
    },
    {
      id: 'res-fen', subjectId: 'subject-fen', title: 'Fen Bilimleri Soru Bankası',
      publisher: 'Fenomen', organizationId: 'kurum-1', institutionId: '',
    },
    {
      id: 'res-eski-bos', subjectId: 'subject-matematik', title: 'Eski Kaynak',
      publisher: 'Bilinmiyor', organizationId: '', institutionId: '',
    },
    {
      id: 'res-izmir', subjectId: 'subject-fen', title: 'İzmir Kaynağı',
      publisher: 'İzmir', organizationId: 'org-2', institutionId: 'org-2',
    },
  ];

  function stubSnapshot() {
    const fetchMock = vi.fn((_url: string, _options?: { body?: string }) => response({
      success: true,
      data: {
        organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
        teacherClassRelations: [], classes: [], subjects: [],
        resources: kaynaklarRows,
        resourceTopics: [], studentResources: [],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('legacy org-1 kaynak kurum-1 olarak map edilir, yabancı kurum kimliği korunur', async () => {
    stubSnapshot();
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);

    const snapshot = await store.getInitialSnapshot();

    expect(snapshot.resources.map((resource) => [
      resource.id,
      resource.organizationId,
      resource.institutionId,
    ])).toEqual([
      ['res-matematik', CANONICAL_ORGANIZATION_ID, CANONICAL_ORGANIZATION_ID],
      ['res-fen', CANONICAL_ORGANIZATION_ID, undefined],
      ['res-eski-bos', undefined, undefined],
      ['res-izmir', 'org-2', 'org-2'],
    ]);
  });

  it('regresyon: legacy org-1 Matematik kaynağı kurum-1 yöneticisinden kaybolmaz', async () => {
    stubSnapshot();
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);
    const snapshot = await store.getInitialSnapshot();

    // Yönetici oturumu kanonik, legacy ya da boş organizationId taşıyabilir;
    // üç durumda da kurum kaynağı görünür kalmalıdır.
    for (const adminOrgId of [CANONICAL_ORGANIZATION_ID, 'org-1', undefined]) {
      const visible = snapshot.resources.filter((resource) => isResourceVisibleForOrganization(resource, adminOrgId));
      expect(visible.map((resource) => resource.id)).toEqual(['res-matematik', 'res-fen', 'res-eski-bos']);
    }

    // Yabancı kurum yöneticisi hiçbir Tarhan kaynağını göremez.
    const foreign = snapshot.resources.filter((resource) => isResourceVisibleForOrganization(resource, 'org-2'));
    expect(foreign.map((resource) => resource.id)).toEqual(['res-izmir']);
  });

  it('yeni kurum kaynağı Google Sheets’e kurum-1 olarak yazılır', async () => {
    const fetchMock = vi.fn((_url: string, _options?: { body?: string }) => response({
      success: true,
      data: {
        id: 'res-yeni', subjectId: 'subject-matematik', title: 'Yeni Matematik',
        publisher: 'Yayın', organizationId: 'kurum-1', institutionId: 'kurum-1',
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);

    // Eski `currentUser.organizationId || 'org-1'` davranışının yerini alan
    // yazma sınırı: boş organizationId kurum-1'e çözümlenir.
    const organizationId = resolveWriteOrganizationId(adminBlankOrganization.organizationId);
    await store.resources.create({
      id: 'res-yeni',
      subjectId: 'subject-matematik',
      title: 'Yeni Matematik',
      publisher: 'Yayın',
      gradeLevel: 8,
      totalPages: 120,
      startPage: 1,
      endPage: 120,
      organizationId,
      institutionId: organizationId,
      createdAt: '2026-09-16T00:00:00.000Z',
    });

    const createCall = fetchMock.mock.calls.find((call) =>
      JSON.parse(String(call[1]?.body)).action === 'create'
    );
    expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({
      entity: 'Kaynaklar',
      data: {
        id: 'res-yeni',
        organizationId: CANONICAL_ORGANIZATION_ID,
        institutionId: CANONICAL_ORGANIZATION_ID,
      },
    });
  });
});
describe('Boot revalidation: geç dönen snapshot local state’i ezmez', () => {
  const cachedResource: Resource = {
    id: 'res-cache',
    subjectId: 'subject-fen',
    title: 'Cache Kaynağı',
    publisher: 'Fenomen',
    gradeLevel: 8,
    totalPages: 100,
    startPage: 1,
    endPage: 100,
    organizationId: 'kurum-1',
    institutionId: 'kurum-1',
    createdAt: '2026-09-01T00:00:00.000Z',
  };

  const newResource: Resource = {
    ...cachedResource,
    id: 'res-yeni',
    title: 'Oturum İçinde Eklenen Matematik',
    subjectId: 'subject-matematik',
  };

  it('snapshot isteği sürerken yazılan satırları tespit eder, cache satırlarını tespit etmez', () => {
    // Oturum içinde eklenen satır: before listesinde yok.
    expect(collectLocalWritesSince([cachedResource], [cachedResource, newResource]).map((item) => item.id))
      .toEqual(['res-yeni']);
    // İçeriği değişen satır da yerel yazı sayılır.
    expect(collectLocalWritesSince([cachedResource], [{ ...cachedResource, title: 'Güncellendi' }]).map((item) => item.id))
      .toEqual(['res-cache']);
    // Değişmeyen cache satırı korunmaz (Sheets’ten silinen satır geri gelmez).
    expect(collectLocalWritesSince([cachedResource], [cachedResource])).toEqual([]);
    expect(collectLocalWritesSince(undefined, [cachedResource])).toEqual([]);
  });

  it('regresyon: geç dönen snapshot oturum içinde oluşturulan kaynağı silmez', () => {
    const atRequest = [cachedResource];
    const currentState = [cachedResource, newResource];
    const localWrites = collectLocalWritesSince(atRequest, currentState);
    // Apps Script 60 sn snapshot cache’i yeni kaydı henüz bilmiyor.
    const lateRemoteSnapshot = [cachedResource];

    const merged = mergeRemoteCollectionById<Resource>(localWrites, lateRemoteSnapshot)!;

    expect(merged.map((item) => item.id)).toEqual(['res-cache', 'res-yeni']);
    expect(merged.find((item) => item.id === 'res-yeni')?.title).toBe('Oturum İçinde Eklenen Matematik');
  });

  it('Sheets’ten elle silinen legacy satır local cache yüzünden geri gelmez', () => {
    // Cache’te duran ama bu oturumda yazılmayan satır korunmaz:
    const localWrites = collectLocalWritesSince([cachedResource], [cachedResource]);
    const merged = mergeRemoteCollectionById<Resource>(localWrites, []);

    expect(merged).toEqual([]);
  });

  it('çakışan satırda yerel (Sheets ile doğrulanmış) sürüm kazanır, remote sırası korunur', () => {
    const refreshed = { ...cachedResource, title: 'Sheets’e Yazıldı' };
    const otherRemote: Resource = { ...cachedResource, id: 'res-remote', title: 'Sadece Remote' };

    const merged = mergeRemoteCollectionById<Resource>([refreshed], [cachedResource, otherRemote])!;

    expect(merged.map((item) => item.id)).toEqual(['res-cache', 'res-remote']);
    expect(merged[0].title).toBe('Sheets’e Yazıldı');
  });
});

describe('Oturum geri yükleme kurum kimliği koruması', () => {
  it('legacy boş organizationId payload’ı seed yöneticinin kurum-1 kimliğini silmez', () => {
    const fromLegacySheetRow: User = { ...adminKurum, organizationId: '' };
    const merged = upsertAuthenticatedUser([adminKurum], fromLegacySheetRow);

    expect(merged).toHaveLength(1);
    expect(merged[0].organizationId).toBe(CANONICAL_ORGANIZATION_ID);
  });

  it('legacy org-1 payload kurum-1 olarak normalize edilir, yabancı kurum korunur', () => {
    expect(upsertAuthenticatedUser([adminKurum], { ...adminKurum, organizationId: 'org-1' })[0].organizationId)
      .toBe(CANONICAL_ORGANIZATION_ID);
    expect(upsertAuthenticatedUser([adminKurum], { ...adminKurum, organizationId: 'org-2' })[0].organizationId)
      .toBe('org-2');
  });

  it('ilk kez gelen boş organizationId kullanıcısı yine de kurum-1 kapsamında değerlendirilir', () => {
    const teacherWithoutOrganization: User = {
      ...adminKurum,
      id: 'user-teacher-legacy',
      fullName: 'Legacy Öğretmen',
      role: 'TEACHER',
      organizationId: '',
    };
    const merged = upsertAuthenticatedUser([], teacherWithoutOrganization);

    expect(merged[0].organizationId).toBeUndefined();
    expect(resolveWriteOrganizationId(merged[0].organizationId)).toBe(CANONICAL_ORGANIZATION_ID);
    expect(isUserInOrganization(merged[0], adminBlankOrganization, [])).toBe(true);
  });

  it('regresyon: Kullanicilar satırı boş olan yönetici öğretmenlerini kaybetmez', () => {
    const teacher: User = { ...adminKurum, id: 'user-teacher-1', role: 'TEACHER' };
    expect(isUserInOrganization(teacher, adminBlankOrganization, [])).toBe(true);
    expect(isUserInOrganization(teacher, adminKurum, [])).toBe(true);
  });
});

describe('Kabul kriteri: revalidation sonrası kaynak görünürlüğü', () => {
  it('Fen kaynakları gelir, elle eklenen legacy Matematik kaynağı kaybolmaz', async () => {
    const fetchMock = vi.fn((_url: string, _options?: { body?: string }) => response({
      success: true,
      data: {
        organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
        teacherClassRelations: [], classes: [], subjects: [],
        resources: [
          {
            id: 'res-matematik', subjectId: 'subject-matematik', title: 'Matematik Soru Bankası',
            publisher: 'Elle Eklenen', organizationId: 'org-1', institutionId: 'org-1',
          },
          {
            id: 'res-fen', subjectId: 'subject-fen', title: 'Fen Bilimleri Soru Bankası',
            publisher: 'Fenomen', organizationId: 'kurum-1', institutionId: '',
          },
        ],
        resourceTopics: [], studentResources: [],
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);
    const snapshot = await store.getInitialSnapshot();

    // `resolveGoogleSheetsSyncResults` korumalı yöneticiyi her zaman kurum-1
    // seed’iyle döndürür: remote snapshot geldiğinde oturumun kurum kimliği
    // kanonik hale gelir ve legacy org-1 satırı eşleşmeyi kaybetmemelidir.
    const syncResult = resolveGoogleSheetsSyncResults(
      { status: 'fulfilled', value: snapshot.organizations },
      { status: 'fulfilled', value: snapshot.users },
      { status: 'fulfilled', value: snapshot.studentProfiles },
      adminKurum,
      { status: 'fulfilled', value: snapshot.classes },
      { status: 'fulfilled', value: snapshot.subjects },
      { status: 'fulfilled', value: snapshot.teacherProfiles },
      { status: 'fulfilled', value: snapshot.teacherClassRelations },
      { status: 'fulfilled', value: snapshot.resources },
      { status: 'fulfilled', value: snapshot.resourceTopics },
    );

    expect(syncResult.error).toBeUndefined();
    const refreshedAdmin = syncResult.users!.find((user) => user.id === adminKurum.id)!;
    expect(refreshedAdmin.organizationId).toBe(CANONICAL_ORGANIZATION_ID);

    const visibleForAdmin = syncResult.resources!.filter(
      (resource) => isResourceVisibleForOrganization(resource, refreshedAdmin.organizationId) && !resource.isArchived
    );
    expect(visibleForAdmin.map((resource) => resource.title)).toEqual([
      'Matematik Soru Bankası',
      'Fen Bilimleri Soru Bankası',
    ]);

    // Legacy Matematik satırı Google Sheets’te kurum-1 sahibi olarak kalır.
    expect(syncResult.resources![0]).toMatchObject({
      id: 'res-matematik',
      organizationId: CANONICAL_ORGANIZATION_ID,
      institutionId: CANONICAL_ORGANIZATION_ID,
    });
  });
});
