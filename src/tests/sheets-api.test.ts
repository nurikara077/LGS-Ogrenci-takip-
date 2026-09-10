import {describe, expect, it, vi} from 'vitest';
import handler from '../../api/sheets';

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
  setHeader: () => void;
};

function response(): MockResponse {
  const result = {} as MockResponse;
  result.status = (code) => {
    result.statusCode = code;
    return result;
  };
  result.json = (value) => {
    result.body = value;
    return result;
  };
  result.setHeader = () => undefined;
  return result;
}

describe('/api/sheets', () => {
  it('ana yönetici kullanıcısının delete isteğini Apps Script’e göndermeden reddeder', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({
      method: 'POST',
      body: {action: 'delete', entity: 'Kullanicilar', id: 'admin-nuri-kara'},
    }, result);

    expect(result.statusCode).toBe(403);
    expect(result.body).toEqual({success: false, error: 'Ana kurum yöneticisi hesabı silinemez.'});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Apps Script hata mesajını HTTP status ile birlikte secret sızdırmadan iletir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({success: false, error: 'Kullanicilar sekmesi bulunamadı.'})),
    })));

    const result = response();
    await handler({
      method: 'POST',
      body: {action: 'create', entity: 'Kullanicilar', data: {id: 'u-1'}},
    }, result);

    expect(result.statusCode).toBe(400);
    expect(result.body).toEqual({
      success: false,
      error: 'Kullanicilar sekmesi bulunamadı.',
      upstreamStatus: 400,
    });
    expect(JSON.stringify(result.body)).not.toContain('test-token');
  });
});
