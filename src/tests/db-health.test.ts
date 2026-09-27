import {afterEach, describe, expect, it, vi} from 'vitest';

const {createClientMock, queryMock} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  queryMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

import handler from '../../api/db-health';

type MockResponse = {
  statusCode?: number;
  body?: unknown;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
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
  return result;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('/api/db-health', () => {
  it('eksik server konfigürasyonunda güvenli hata döndürür', async () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    const result = response();
    await handler({method: 'GET'}, result);

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({
      success: false,
      error: 'Veritabanı bağlantısı doğrulanamadı.',
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('Supabase organizations tablosuna yalnızca read-only SELECT yapar', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-test-key');
    queryMock.mockResolvedValue({data: [{id: 'hidden-from-response'}], error: null});
    createClientMock.mockReturnValue({
      from: (table: string) => {
        expect(table).toBe('organizations');
        return {
          select: (columns: string) => {
            expect(columns).toBe('id');
            return {
              limit: (count: number) => {
                expect(count).toBe(1);
                return queryMock();
              },
            };
          },
        };
      },
    });

    const result = response();
    await handler({method: 'GET'}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, database: 'supabase'});
    expect(JSON.stringify(result.body)).not.toContain('server-only-test-key');
    expect(JSON.stringify(result.body)).not.toContain('hidden-from-response');
    expect(createClientMock).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'server-only-test-key',
      expect.objectContaining({auth: expect.objectContaining({persistSession: false})}),
    );
  });

  it('GET dışındaki metotları reddeder', async () => {
    const result = response();
    await handler({method: 'POST'}, result);

    expect(result.statusCode).toBe(405);
    expect(result.body).toEqual({
      success: false,
      error: 'Yalnızca GET istekleri desteklenir.',
    });
  });
});
