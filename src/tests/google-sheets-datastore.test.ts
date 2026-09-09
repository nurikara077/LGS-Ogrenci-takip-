import {beforeEach, describe, expect, it, vi} from 'vitest';
import {GoogleSheetsDataStore} from '../repositories/google/GoogleSheetsDataStore';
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

  it('geçersiz JSON ve API hatasını anlaşılır Error olarak döndürür', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ok: true, text: () => Promise.resolve('not-json')})));
    const store = new GoogleSheetsDataStore(fallback);
    await expect(store.organizations.getAll()).rejects.toThrow('geçerli JSON');

    vi.stubGlobal('fetch', vi.fn(() => response({success: false, error: 'Yetkisiz token'}, false)));
    await expect(store.organizations.getAll()).rejects.toThrow('Yetkisiz token');
  });
});
