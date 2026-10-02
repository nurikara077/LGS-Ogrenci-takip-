import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AppProvider,
  readApiPayload,
  readStoredGoogleSnapshot,
  readStoredSessionUser,
  reconcileTeacherProfiles,
  resolveGoogleSheetsSyncResults,
  sanitizeUsersForStorage,
  storeSessionUser,
  storeGoogleSnapshot,
  upsertAuthenticatedUser,
  useApp,
  GOOGLE_SNAPSHOT_MAX_AGE_MS,
  isGoogleSnapshotStale,
  resolveStudentResourcesFromSnapshot,
  resolveSubjectsForUi,
} from '../context/AppContext';
import { User } from '../types';
import { acquireTeacherSaveLock, isUserInOrganization, teacherSaveButtonState } from '../components/admin/AdminTeachersView';
import { canUseInitialPasswordQuickLogin } from '../components/auth/LoginView';
import { sessionScopeKey } from '../utils/sessionScope';

const admin: User = {
  id: 'admin-nuri-kara',
  email: 'nuri.kara@tarhankoleji.k12.tr',
  fullName: 'Nuri Kara',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'kurum-1',
  createdAt: '2026-01-01T08:00:00Z',
  isActive: true,
  mustChangePassword: false,
};

const activeStudent: User = {
  id: 'student-active',
  email: 'aktif.ogrenci@tarhankoleji.k12.tr',
  fullName: 'Aktif Öğrenci',
  role: 'STUDENT',
  organizationId: 'kurum-1',
  createdAt: '2026-09-11T08:00:00Z',
  isActive: true,
  mustChangePassword: true,
};

const inactiveStudent: User = {
  ...activeStudent,
  id: 'student-inactive',
  email: 'pasif.ogrenci@tarhankoleji.k12.tr',
  fullName: 'Pasif Öğrenci',
  isActive: false,
};

const studentScopeKey = sessionScopeKey({
  userId: activeStudent.id,
  role: 'STUDENT',
  organizationId: activeStudent.organizationId,
});

describe('Google Sheets giriş listesi kararlılığı', () => {
  it('classResourceAssignments alanını AppContext tüketicisine aktarır', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
      get length() { return storage.size; },
    });
    let receivedAssignments: ReturnType<typeof useApp>['classResourceAssignments'] | undefined;
    const CaptureContext = () => {
      receivedAssignments = useApp().classResourceAssignments;
      return null;
    };

    try {
      renderToString(
        React.createElement(AppProvider, null, React.createElement(CaptureContext))
      );

      expect(receivedAssignments).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('kullanıcı sorgusu hata verirse mevcut users ve studentProfiles state değerlerini korur', () => {
    const result = resolveGoogleSheetsSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'rejected', reason: new Error('Kullanıcı sorgusu başarısız') },
      { status: 'fulfilled', value: [] },
      admin,
    );

    expect(result.users).toBeUndefined();
    expect(result.studentProfiles).toBeUndefined();
    expect(result.error).toBeInstanceOf(Error);
  });

  it('organizasyon veya profil sorgusu hata verse de başarılı aktif kullanıcı listesini korur', () => {
    const result = resolveGoogleSheetsSyncResults(
      { status: 'rejected', reason: new Error('Organizasyon sorgusu başarısız') },
      { status: 'fulfilled', value: [activeStudent, inactiveStudent] },
      { status: 'rejected', reason: new Error('Profil sorgusu başarısız') },
      admin,
    );

    expect(result.organizations).toBeUndefined();
    expect(result.users?.map((user) => user.id)).toEqual([admin.id, activeStudent.id]);
    expect(result.studentProfiles).toBeUndefined();
  });

  it('pasif kullanıcıları çıkarır, admini korur ve profilleri aktif userId ile sınırlar', () => {
    const result = resolveGoogleSheetsSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [activeStudent, inactiveStudent] },
      {
        status: 'fulfilled', value: [
          { id: 'sp-active', userId: activeStudent.id },
          { id: 'sp-inactive', userId: inactiveStudent.id },
        ]
      },
      admin,
    );

    expect(result.users?.map((user) => user.id)).toEqual([admin.id, activeStudent.id]);
    expect(result.studentProfiles?.map((profile) => profile.id)).toEqual(['sp-active']);
  });

  it('ilk senkronizasyonda Google Sheets sınıf ve ders listelerini kullanır', () => {
    const remoteClasses = [{
      id: 'class-8b',
      organizationId: 'kurum-1',
      name: '8-B',
      gradeLevel: 8,
      academicYear: '2026-2027',
    }];
    const remoteSubjects = [{
      id: 'sub-fen',
      name: 'Fen Bilimleri',
      code: 'FEN',
      colorHex: '#059669',
    }];

    const result = resolveGoogleSheetsSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [] },
      admin,
      { status: 'fulfilled', value: remoteClasses },
      { status: 'fulfilled', value: remoteSubjects },
    );

    expect(result.classes).toEqual(remoteClasses);
    expect(result.subjects).toEqual(remoteSubjects);
    expect(result.error).toBeUndefined();
  });

  it('geçerli boş Google Sheets Dersler listesine seed eklemez', () => {
    expect(resolveSubjectsForUi([])).toEqual([]);
  });

  it('aktif öğretmen kullanıcılarını profilleriyle exact userId üzerinden eşleştirir', () => {
    const profileUser: User = {
      ...activeStudent,
      id: 'user-teacher-profiled',
      email: 'emre.aktas@tarhankoleji.k12.tr',
      fullName: 'Emre Aktas',
      role: 'TEACHER',
    };
    const duplicateWithoutProfile: User = { ...profileUser, id: 'user-teacher-duplicate' };
    const profiles = [{
      id: 'tp-emre',
      userId: profileUser.id,
      branchSubjectId: 'sub-mat',
      branch: 'Matematik',
      isIndependent: false,
      organizationId: 'org-1',
    }];

    const result = resolveGoogleSheetsSyncResults(
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [duplicateWithoutProfile, profileUser] },
      { status: 'fulfilled', value: [] },
      admin,
      undefined,
      undefined,
      { status: 'fulfilled', value: profiles },
    );

    expect(result.users?.map((user) => user.id)).toEqual([admin.id, profileUser.id]);
    expect(result.teacherProfiles).toEqual(profiles);
    expect(reconcileTeacherProfiles([profileUser], [...profiles, { ...profiles[0], id: 'tp-duplicate' }]))
      .toEqual(profiles);
  });

  it('kurum-1, legacy org-1 ve boş organizationId öğretmenlerini kurum listesine dahil eder, yabancı kurumu dışlar', () => {
    const validTeacher = { ...activeStudent, id: 'teacher-1', role: 'TEACHER' as const, organizationId: 'kurum-1' };
    const legacyTeacher = { ...validTeacher, id: 'teacher-legacy', organizationId: 'org-1' };
    const blankOrgTeacher = { ...validTeacher, id: 'teacher-blank' } as User;
    delete (blankOrgTeacher as { organizationId?: string }).organizationId;
    const foreignTeacher = { ...validTeacher, id: 'teacher-izmir', organizationId: 'org-2' };
    const blankOrgAdmin = { ...admin } as User;
    delete (blankOrgAdmin as { organizationId?: string }).organizationId;

    expect(isUserInOrganization(validTeacher, admin, [])).toBe(true);
    // Legacy `org-1` (Tarhan) ve organizationId'siz satırlar kurum-1 sayılır:
    // aksi halde Sheets'teki eski kayıtlar yönetici ekranından kaybolurdu.
    expect(isUserInOrganization(legacyTeacher, admin, [])).toBe(true);
    expect(isUserInOrganization(blankOrgTeacher, admin, [])).toBe(true);
    // Kullanicilar satırı boş olan korumalı yönetici de öğretmenlerini görür.
    expect(isUserInOrganization(validTeacher, blankOrgAdmin, [])).toBe(true);
    // Gerçek yabancı kurum asla eşleşmez (tenant izolasyonu).
    expect(isUserInOrganization(foreignTeacher, admin, [])).toBe(false);
    expect(isUserInOrganization(validTeacher, { ...admin, organizationId: 'org-2' }, [])).toBe(false);
  });

  it('öğretmen kaydı sürerken düğmeyi kilitler ve hızlı girişi yalnız ilk şifre hesabına açar', () => {
    expect(teacherSaveButtonState(true)).toEqual({ disabled: true, label: 'Kaydediliyor…' });
    expect(teacherSaveButtonState(false)).toEqual({ disabled: false, label: 'Öğretmeni Kaydet' });
    expect(canUseInitialPasswordQuickLogin({ mustChangePassword: true })).toBe(true);
    expect(canUseInitialPasswordQuickLogin({ mustChangePassword: false })).toBe(false);
    const lock = { current: false };
    expect(acquireTeacherSaveLock(lock)).toBe(true);
    expect(acquireTeacherSaveLock(lock)).toBe(false);
  });

  it('backend kullanıcısını email yerine exact ID ile upsert eder', () => {
    const staleDuplicate: User = {
      ...activeStudent,
      id: 'student-stale',
      email: activeStudent.email,
      mustChangePassword: true,
    };
    const authenticatedUser: User = {
      ...activeStudent,
      mustChangePassword: false,
    };

    const result = upsertAuthenticatedUser([staleDuplicate, activeStudent], authenticatedUser);

    expect(result.find((user) => user.id === authenticatedUser.id)?.mustChangePassword).toBe(false);
    expect(result.filter((user) => user.id === authenticatedUser.id)).toHaveLength(1);
  });

  it('kullanıcı LocalStorage verisine passwordHash yazmaz', () => {
    const usersWithRuntimeHash = [
      { ...activeStudent, passwordHash: 'secret-hash' },
    ] as Array<User & { passwordHash: string }>;
    const serialized = JSON.stringify(sanitizeUsersForStorage(usersWithRuntimeHash));

    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('secret-hash');
  });

  it('login-bootstrap sanitizer removes password salt and credential/token objects', () => {
    const unsafeUser = {
      ...activeStudent,
      passwordSalt: 'salt-secret',
      password_salt: 'salt-secret-snake',
      auth_credentials: {password_hash: 'hash-secret'},
      credentials: {token: 'token-secret'},
      resetSecret: 'reset-secret',
    } as User;

    const serialized = JSON.stringify(sanitizeUsersForStorage([unsafeUser]));

    expect(serialized).not.toMatch(/passwordSalt|password_salt|auth_credentials|credentials|resetSecret/);
    expect(serialized).not.toMatch(/salt-secret|hash-secret|token-secret|reset-secret/);
  });

  it('yenilemede oturumu parola özeti saklamadan geri yükler', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      storeSessionUser({ ...activeStudent, passwordHash: 'never-store-this' } as User);
      const restored = readStoredSessionUser();

      expect(restored).toMatchObject({ id: activeStudent.id, email: activeStudent.email });
      expect(JSON.stringify([...storage.values()])).not.toContain('never-store-this');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Google Sheets snapshotını parola özeti olmadan saklar ve geri yükler', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      storeGoogleSnapshot({
        organizations: [],
        users: [{ ...activeStudent, passwordHash: 'never-store-this' } as User],
        studentProfiles: [],
        teacherProfiles: [],
        teacherClassRelations: [],
        classes: [],
        subjects: [],
        resources: [],
        resourceTopics: [],
        studentResources: [{
          id: 'sr-1',
          studentId: 'sp-1',
          resourceId: 'resource-1',
          assignedByTeacherId: 'tp-1',
          assignedStartPage: 1,
          assignedEndPage: 10,
          status: 'ACTIVE',
          assignedAt: '2026-09-13T00:00:00.000Z',
        }],
      }, studentScopeKey);

      const restored = readStoredGoogleSnapshot(studentScopeKey);
      expect(restored?.users).toEqual([activeStudent]);
      expect(restored?.studentResources?.[0]).toMatchObject({ id: 'sr-1', studentId: 'sp-1' });
      expect(JSON.stringify([...storage.values()])).not.toContain('passwordHash');
      expect(JSON.stringify([...storage.values()])).not.toContain('never-store-this');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('fresh snapshotı stale saymaz, maksimum yaş aşılınca stale kabul eder', () => {
    const now = Date.parse('2026-09-14T12:00:00.000Z');
    expect(isGoogleSnapshotStale({ savedAt: new Date(now - GOOGLE_SNAPSHOT_MAX_AGE_MS + 1).toISOString() }, now)).toBe(false);
    expect(isGoogleSnapshotStale({ savedAt: new Date(now - GOOGLE_SNAPSHOT_MAX_AGE_MS - 1).toISOString() }, now)).toBe(true);
  });

  it('stale snapshotı çöpe atmadan okunabilir bırakır', () => {
    const storage = new Map<string, string>([
      [`ogrenci_takip_state_v3_googleSnapshot_v1:${studentScopeKey}`, JSON.stringify({
        version: 1,
        savedAt: '2020-01-01T00:00:00.000Z',
        organizations: [], users: [], studentProfiles: [], teacherProfiles: [],
        teacherClassRelations: [], classes: [], subjects: [], resources: [], resourceTopics: [],
        studentResources: [{ id: 'sr-stale', studentId: 'sp-1', resourceId: 'res-1', assignedByTeacherId: 'tp-1', assignedStartPage: 1, assignedEndPage: 2, status: 'ACTIVE', assignedAt: '2020-01-01T00:00:00.000Z' }],
      })],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const snapshot = readStoredGoogleSnapshot(studentScopeKey);
      expect(snapshot?.studentResources).toHaveLength(1);
      expect(isGoogleSnapshotStale(snapshot!)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('eski dokuz gruplu response mevcut studentResources stateini ezmez', () => {
    const current = [{ id: 'sr-existing', studentId: 'sp-1', resourceId: 'res-1', assignedByTeacherId: 'tp-1', assignedStartPage: 1, assignedEndPage: 2, status: 'ACTIVE' as const, assignedAt: '2026-09-13T00:00:00.000Z' }];
    expect(resolveStudentResourcesFromSnapshot(undefined, current)).toBe(current);
    expect(resolveStudentResourcesFromSnapshot([], current)).toEqual([]);
  });

  it('eksik Google Sheets snapshotını geçersiz kabul eder', () => {
    const storage = new Map<string, string>([
      ['ogrenci_takip_state_v3_googleSnapshot_v1', JSON.stringify({ version: 1, savedAt: '2026-09-13T00:00:00.000Z', users: [] })],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      expect(readStoredGoogleSnapshot(studentScopeKey)).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('auth route SPA HTML döndürürse anlaşılır deployment hatası üretir', async () => {
    const response = new Response('<!DOCTYPE html><html><body>SPA fallback</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });

    await expect(readApiPayload(response)).rejects.toThrow(
      "Kimlik doğrulama API'si JSON yerine text/html; charset=utf-8 döndürdü (HTTP 200)."
    );
  });

  it('JSON Content-Type ile bozuk body döndürülürse parse hatasını güvenli raporlar', async () => {
    const response = new Response('<not-json>', {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });

    await expect(readApiPayload(response)).rejects.toThrow(
      "Kimlik doğrulama API'si geçersiz JSON döndürdü (HTTP 502)."
    );
  });

  it('changePassword HTML API yanıtındaki açıklayıcı mesajı korur', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
      key: (index: number) => Array.from(storage.keys())[index] ?? null,
      get length() { return storage.size; },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      '<!DOCTYPE html><html><body>SPA fallback</body></html>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    )));
    let changePassword: ReturnType<typeof useApp>['changePassword'] | undefined;
    const CaptureContext = () => {
      changePassword = useApp().changePassword;
      return null;
    };

    try {
      renderToString(
        React.createElement(AppProvider, null, React.createElement(CaptureContext))
      );
      const result = await changePassword!('YeniSifre*2026');

      expect(result).toEqual({
        success: false,
        message: "Kimlik doğrulama API'si JSON yerine text/html; charset=utf-8 döndürdü (HTTP 200). Uygulamayı Express API sunucusu üzerinden çalıştırın ve /api yollarının SPA yönlendirmesine düşmediğini kontrol edin.",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
