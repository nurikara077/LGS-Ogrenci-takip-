import {beforeEach, describe, expect, it, vi} from 'vitest';
import {extractRows, GoogleSheetsDataStore} from '../repositories/google/GoogleSheetsDataStore';
import {LocalStorageDataStore} from '../repositories/local/LocalStorageDataStore';

function response(body: unknown, ok = true) {
  return Promise.resolve({
    ok,
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

describe('GoogleSheetsDataStore', () => {
  const fallback = {} as LocalStorageDataStore;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('Apps Script iç içe liste yanıtlarını da satır dizisine dönüştürür', () => {
    expect(extractRows({success: true, result: {rows: [{id: 'student-1'}]}}))
      .toEqual([{id: 'student-1'}]);
  });

  it('Kurumlar listesini mevcut Organization modeline dönüştürür', async () => {
    const fetchMock = vi.fn(() => response({success: true, data: [{id: 'org-1', ad: 'Tarhan Koleji', kod: 'TARHAN'}]}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.organizations.getAll()).resolves.toEqual([{
      id: 'org-1',
      name: 'Tarhan Koleji',
      code: 'TARHAN',
      logoUrl: undefined,
      createdAt: '1970-01-01T00:00:00.000Z',
    }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/sheets', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({action: 'list', entity: 'Kurumlar'}),
    }));
  });

  it('Siniflar ve Dersler listelerini uygulama modellerine dönüştürür', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({success: true, data: [{
        id: 'class-8b',
        kurumId: 'kurum-1',
        sinifAdi: '8-B',
        sinifSeviyesi: '8',
        akademikYil: '2026-2027',
      }]}))
      .mockImplementationOnce(() => response({success: true, data: [{
        id: 'sub-fen',
        name: 'Fen Bilimleri',
        code: 'FEN',
        colorHex: '#059669',
        isCustom: false,
      }]}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.classes.getAll()).resolves.toEqual([{
      id: 'class-8b',
      organizationId: 'kurum-1',
      name: '8-B',
      gradeLevel: 8,
      academicYear: '2026-2027',
    }]);
    await expect(store.subjects.getAll()).resolves.toEqual([{
      id: 'sub-fen',
      name: 'Fen Bilimleri',
      code: 'FEN',
      colorHex: '#059669',
      isCustom: false,
    }]);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'Siniflar'}),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'Dersler'}),
    }));
  });

  it('Siniflar ve Dersler repositorylerini salt okunur tutar', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.classes.update('class-8b', {academicYear: '2027-2028'}))
      .rejects.toThrow('henüz desteklenmiyor');
    await expect(store.subjects.create({name: 'Matematik', code: 'MAT', colorHex: '#2563EB'}))
      .rejects.toThrow('henüz desteklenmiyor');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ogrenciler update işlemini id ve data ile gönderir', async () => {
    const fetchMock = vi.fn(() => response({success: true, data: {id: 'sp-1', userId: 'u-1', notes: 'Güncel'}}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.studentProfiles.update('sp-1', {notes: 'Güncel'})).resolves.toMatchObject({
      id: 'sp-1',
      notes: 'Güncel',
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'update', entity: 'Ogrenciler', id: 'sp-1', data: {notes: 'Güncel'}}),
    }));
  });

  it('yeni kullanıcı ve öğrenci kayıtlarını ilgili Google Sheets sekmelerine gönderir', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({success: true, data: {
        id: 'user-student-1',
        email: 'yeni.ogrenci@okul.k12.tr',
        fullName: 'Yeni Öğrenci',
        role: 'STUDENT',
        organizationId: 'org-1',
        createdAt: '2026-09-09T00:00:00.000Z',
        isActive: true,
      }}))
      .mockImplementationOnce(() => response({success: true, data: {
        id: 'sp-1',
        userId: 'user-student-1',
        studentNumber: '100',
        organizationId: 'org-1',
      }}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await store.users.create({
      id: 'user-student-1',
      email: 'yeni.ogrenci@okul.k12.tr',
      fullName: 'Yeni Öğrenci',
      role: 'STUDENT',
      organizationId: 'org-1',
      createdAt: '2026-09-09T00:00:00.000Z',
      isActive: true,
    });
    await store.studentProfiles.create({
      id: 'sp-1',
      userId: 'user-student-1',
      studentNumber: '100',
      organizationId: 'org-1',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Kullanicilar',
        data: {
          id: 'user-student-1',
          email: 'yeni.ogrenci@okul.k12.tr',
          fullName: 'Yeni Öğrenci',
          role: 'STUDENT',
          organizationId: 'org-1',
          createdAt: '2026-09-09T00:00:00.000Z',
          isActive: true,
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Ogrenciler',
        data: {
          id: 'sp-1',
          userId: 'user-student-1',
          studentNumber: '100',
          organizationId: 'org-1',
        },
      }),
    }));
  });

  it('öğretmen profilini Ogretmenler sekmesine kaydeder', async () => {
    const persistedProfile = {
      id: 'tp-1',
      userId: 'user-teacher-1',
      branchSubjectId: 'subject-science',
      branch: 'Fen Bilimleri',
      isIndependent: false,
      organizationId: 'kurum-1',
    };
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({success: true, data: []}))
      .mockImplementationOnce(() => response({success: true, data: persistedProfile}))
      .mockImplementationOnce(() => response({success: true, data: [persistedProfile]}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.teacherProfiles.create({
      id: 'tp-1',
      userId: 'user-teacher-1',
      branchSubjectId: 'subject-science',
      branch: 'Fen Bilimleri',
      isIndependent: false,
      organizationId: 'kurum-1',
    })).resolves.toMatchObject({id: 'tp-1', userId: 'user-teacher-1'});
    await expect(store.teacherProfiles.getByUserId('user-teacher-1'))
      .resolves.toEqual(persistedProfile);

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'Ogretmenler'}),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'Ogretmenler',
        data: {
          id: 'tp-1',
          userId: 'user-teacher-1',
          branchSubjectId: 'subject-science',
          branch: 'Fen Bilimleri',
          isIndependent: false,
          organizationId: 'kurum-1',
        },
      }),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'Ogretmenler'}),
    }));
  });

  it('aynı userId için ikinci öğretmen profilini create çağrısı yapmadan reddeder', async () => {
    const fetchMock = vi.fn(() => response({success: true, data: [{
      id: 'tp-existing', userId: 'user-teacher-1', branchSubjectId: 'sub-mat', branch: 'Matematik',
      isIndependent: false, organizationId: 'kurum-1',
    }]}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.teacherProfiles.create({
      userId: 'user-teacher-1', branchSubjectId: 'sub-fen', branch: 'Fen', isIndependent: false, organizationId: 'kurum-1',
    })).rejects.toThrow('öğretmen profili zaten kayıtlı');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'Ogretmenler'}),
    }));
  });

  it('eş zamanlı aynı userId profil isteklerinden yalnız birini oluşturur', async () => {
    let releaseList!: () => void;
    const listBlocked = new Promise<void>((resolve) => { releaseList = resolve; });
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string};
      if (body.action === 'list') {
        await listBlocked;
        return response({success: true, data: []});
      }
      return response({success: true, data: {
        id: 'tp-concurrent', userId: 'user-concurrent', branchSubjectId: 'sub-mat',
        branch: 'Matematik', isIndependent: false, organizationId: 'kurum-1',
      }});
    });
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);
    const profile = {
      userId: 'user-concurrent', branchSubjectId: 'sub-mat', branch: 'Matematik',
      isIndependent: false, organizationId: 'kurum-1',
    };

    const firstCreate = store.teacherProfiles.create(profile);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await expect(store.teacherProfiles.create(profile)).rejects.toThrow('Bu kullanıcı için öğretmen profili zaten kayıtlı.');
    releaseList();
    await expect(firstCreate).resolves.toMatchObject({id: 'tp-concurrent', userId: 'user-concurrent'});

    const createCalls = fetchMock.mock.calls.filter(([, options]) =>
      JSON.parse(String(options?.body)).action === 'create'
    );
    expect(createCalls).toHaveLength(1);
  });

  it('öğretmen-sınıf ilişkisini OgretmenSinifIliskileri sekmesine yazar ve ID alanlarını korur', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response({success: true, data: []}))
      .mockImplementationOnce(() => response({success: true, data: {
        id: 'tcr-1', teacherId: 'tp-1', classId: 'class-8a', subjectId: 'subject-fen', createdAt: '2026-09-12T00:00:00.000Z',
      }}));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.teacherClassRelations.create({
      id: 'tcr-1',
      teacherId: 'tp-1',
      classId: 'class-8a',
      subjectId: 'subject-fen',
      organizationId: 'kurum-1',
      isActive: true,
      createdAt: '2026-09-12T00:00:00.000Z',
    })).resolves.toMatchObject({id: 'tcr-1', teacherId: 'tp-1', classId: 'class-8a', subjectId: 'subject-fen'});

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({action: 'list', entity: 'OgretmenSinifIliskileri'}),
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/sheets', expect.objectContaining({
      body: JSON.stringify({
        action: 'create',
        entity: 'OgretmenSinifIliskileri',
        data: {
          id: 'tcr-1',
          teacherId: 'tp-1',
          classId: 'class-8a',
          subjectId: 'subject-fen',
          createdAt: '2026-09-12T00:00:00.000Z',
        },
      }),
    }));
  });

  it('ana yönetici kullanıcısının Google Sheets silinmesini engeller', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore(fallback);

    await expect(store.users.delete('admin-nuri-kara')).rejects.toThrow('silinemez');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('geçersiz JSON ve API hatasını anlaşılır Error olarak döndürür', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ok: true, text: () => Promise.resolve('not-json')})));
    const store = new GoogleSheetsDataStore(fallback);
    await expect(store.organizations.getAll()).rejects.toThrow('geçerli JSON');

    vi.stubGlobal('fetch', vi.fn(() => response({success: false, error: 'Yetkisiz token'}, false)));
    await expect(store.organizations.getAll()).rejects.toThrow('Yetkisiz token');
  });
});
