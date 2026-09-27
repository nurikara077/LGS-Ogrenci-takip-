import {issueSession} from '../../api/_lib/session';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import realAuthHandler from '../../api/auth';
const authHandler: typeof realAuthHandler = async (req, res) => {
  const body = req.body as {action?: string; id?: string};
  if (body.action === 'change-password') {
    let cookie = '';
    issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: String(body.id)});
    return realAuthHandler({...req, headers: {cookie}}, res);
  }
  if (body.action !== 'create-user') return realAuthHandler(req, res);
  // Supply the newly required caller lookup independently of each scenario's
  // credential persistence/duplicate-check fixture.
  const upstream = globalThis.fetch;
  let actorLookup = true;
  globalThis.fetch = ((url, options) => {
    const request = JSON.parse(String(options?.body));
    if (actorLookup && request.action === 'get' && request.entity === 'Kullanicilar') {
      actorLookup = false;
      return Promise.resolve({ok: true, json: async () => ({success: true, data: {id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1', isActive: true}})} as Response);
    }
    return upstream(url, options);
  }) as typeof fetch;
  try { return await realAuthHandler({...req, headers: {cookie: testCookie}}, res); }
  finally { globalThis.fetch = upstream; }
};
import {
  normalizeTurkishChars,
  emailLocalPart,
  createUniqueUserEmail,
} from '../utils/accountUtils';
import {
  hashPbkdf2Password,
  verifyPbkdf2Password,
} from '../../api/_lib/authCrypto';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function createMockResponse() {
  const result: {setHeader: () => void; statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  return result;
}

describe('/api/auth create-user kimlik bilgisi kalıcılığı', () => {
  it('öğretmen hesabını PBKDF2 ilk şifreyle oluşturur ve yeniden okuyarak doğrular', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    let createdUser: Record<string, unknown> | undefined;
    const actions: string[] = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string; data?: Record<string, unknown>};
      actions.push(body.action);
      if (body.action === 'find-user-by-email') {
        return {ok: true, json: async () => ({success: true, data: {duplicateEmail: false, duplicateId: false}})};
      }
      if (body.action === 'create') {
        createdUser = body.data;
        return {ok: true, json: async () => ({success: true, data: createdUser})};
      }
      return {ok: true, json: async () => ({success: true, data: createdUser ? [createdUser] : []})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'user-teacher-1', fullName: 'Yeni Öğretmen', role: 'TEACHER', organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      created: true,
      user: {id: 'user-teacher-1', role: 'TEACHER', mustChangePassword: true},
    });
    expect(String(createdUser?.passwordHash)).toMatch(/^pbkdf2\$120000\$/);
    expect(verifyPbkdf2Password('12345', String(createdUser?.passwordHash))).toBe(true);
    expect(createdUser?.mustChangePassword).toBe(true);
    expect(actions).toEqual(['find-user-by-email', 'create']);
    expect(result.body).not.toHaveProperty('user.passwordHash');
  });

  it('kurum-1 içinde aynı e-postaya sahip aktif öğretmeni 409 ile reddeder ve duplicate yazmaz', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string; email?: string; role?: string; organizationId?: string; isActive?: boolean};
      expect(body.action).toBe('find-user-by-email');
      expect(body.email).toBe('emre.aktas@tarhankoleji.k12.tr');
      expect(body.role).toBe('TEACHER');
      expect(body.organizationId).toBe('kurum-1');
      expect(body.isActive).toBe(true);
      return {ok: true, json: async () => ({success: true, data: {duplicateEmail: true, duplicateId: false}})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'user-teacher-new', fullName: 'EMRE AKTAS', role: 'TEACHER', organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(409);
    expect(result.body).toEqual({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('eksik profil recovery adayı için mevcut öğretmen hesabını yeniden kullanır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const existingUser = {
      id: 'user-existing-teacher',
      email: 'eksik.profil@tarhankoleji.k12.tr',
      fullName: 'Eksik Profil',
      role: 'TEACHER',
      organizationId: 'kurum-1',
      isActive: true,
      mustChangePassword: true,
      passwordHash: 'pbkdf2$120000$secret',
    };
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string};
      if (body.action === 'find-user-by-email') {
        return {ok: true, json: async () => ({
          success: true,
          data: {duplicateEmail: true, duplicateId: false, existingUser},
        })};
      }
      return {ok: true, json: async () => ({success: true, data: []})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user',
      id: 'user-new-request',
      fullName: 'Eksik Profil',
      role: 'TEACHER',
      organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      created: false,
      recovery: true,
      user: {id: 'user-existing-teacher', email: existingUser.email},
    });
    expect(result.body).not.toHaveProperty('user.passwordHash');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('recovery responseu farklı rol veya organizasyon bilgisine güvenmez', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string};
      if (body.action === 'find-user-by-email') {
        return {ok: true, json: async () => ({
          success: true,
          data: {
            duplicateEmail: true,
            duplicateId: false,
            existingUser: {
              id: 'user-foreign',
              email: 'foreign@example.test',
              role: 'STUDENT',
              organizationId: 'other-org',
              isActive: true,
            },
          },
        })};
      }
      return {ok: true, json: async () => ({success: true, data: []})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user',
      id: 'user-new-request',
      fullName: 'Foreign User',
      role: 'TEACHER',
      organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(409);
    expect(result.body).toEqual({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
  });

  it('aynı kurumun org-1 alias organizasyonunu kabul eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          duplicateEmail: true,
          duplicateId: false,
          existingUser: {
            id: 'teacher-existing-alias',
            email: 'ayni.kurum@tarhankoleji.k12.tr',
            role: 'TEACHER',
            organizationId: 'kurum-1',
            isActive: true,
          },
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'teacher-alias-org', fullName: 'Aynı Kurum', role: 'TEACHER',
      organizationId: 'kurum-1', institutionId: 'org-1', kurumId: 'kurum-1',
    }}, result);

    expect(result.statusCode).not.toBe(403);
    expect(result.body).not.toEqual({success: false, error: 'Organization access denied.'});
  });

  it('farklı kurum organizasyonunu reddeder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'teacher-foreign-org', fullName: 'Farklı Kurum', role: 'TEACHER', organizationId: 'org-2',
    }}, result);

    expect(result.statusCode).toBe(403);
    expect(result.body).toEqual({success: false, error: 'Organization access denied.'});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('org-1 öğretmen kaydını kurum-1 duplicate kontrolüne dahil etmez', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    let persistedUser: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string; data?: Record<string, unknown>};
      if (body.action === 'find-user-by-email') {
        return {ok: true, json: async () => ({success: true, data: {duplicateEmail: false, duplicateId: false}})};
      }
      if (body.action === 'create') {
        persistedUser = body.data;
        return {ok: true, json: async () => ({success: true, data: [persistedUser]})};
      }
      if (body.action === 'update') {
        persistedUser = {...persistedUser, ...body.data};
        return {ok: true, json: async () => ({success: true})};
      }
      return {ok: true, json: async () => ({success: true, data: persistedUser ? [persistedUser] : [{
        id: 'legacy-emre', email: 'emre.aktas@tarhankoleji.k12.tr', role: 'TEACHER', isActive: true, organizationId: 'org-1',
      }]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'kurum-emre', fullName: 'Emre Aktas', role: 'TEACHER', organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, created: true, user: {id: 'kurum-emre', organizationId: 'kurum-1'}});
  });

  it('eş zamanlı aynı öğretmen isteklerinden ikincisini backend kilidiyle reddeder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    let releaseFirstLookup!: () => void;
    const firstLookupBlocked = new Promise<void>((resolve) => { releaseFirstLookup = resolve; });
    let persistedUser: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string; data?: Record<string, unknown>};
      if (body.action === 'find-user-by-email') {
        await firstLookupBlocked;
        return {ok: true, json: async () => ({success: true, data: {duplicateEmail: false, duplicateId: false}})};
      }
      if (body.action === 'create') {
        persistedUser = body.data;
        return {ok: true, json: async () => ({success: true, data: [persistedUser]})};
      }
      if (body.action === 'update') persistedUser = {...persistedUser, ...body.data};
      return {ok: true, json: async () => ({success: true, data: persistedUser ? [persistedUser] : []})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const firstResult = createMockResponse();
    const secondResult = createMockResponse();
    const requestBody = {action: 'create-user', fullName: 'Eş Zamanlı Öğretmen', role: 'TEACHER', organizationId: 'kurum-1'};

    const firstRequest = authHandler({method: 'POST', body: {...requestBody, id: 'teacher-first'}}, firstResult);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await authHandler({method: 'POST', body: {...requestBody, id: 'teacher-second'}}, secondResult);
    releaseFirstLookup();
    await firstRequest;

    expect(firstResult.statusCode).toBe(200);
    expect(secondResult.statusCode).toBe(409);
    expect(secondResult.body).toEqual({success: false, error: 'Bu e-posta ile aktif bir öğretmen zaten kayıtlı.'});
    expect(fetchMock.mock.calls.filter(([, options]) => JSON.parse(String(options?.body)).action === 'create')).toHaveLength(1);
  });

  it('kimlik bilgisi read-back doğrulaması başarısız olursa yeni kullanıcıyı geri alır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const actions: string[] = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {action: string; data?: Record<string, unknown>};
      actions.push(body.action);
      if (body.action === 'find-user-by-email') {
        return {ok: true, json: async () => ({success: true, data: {duplicateEmail: false, duplicateId: false}})};
      }
      if (body.action === 'create') {
        return {ok: true, json: async () => ({success: true, data: [{id: 'user-teacher-rollback'}]})};
      }
      return {ok: true, json: async () => ({success: true, data: []})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = createMockResponse();

    await authHandler({method: 'POST', body: {
      action: 'create-user', id: 'user-teacher-rollback', fullName: 'Rollback Öğretmen', role: 'TEACHER', organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(503);
    expect(actions.at(-1)).toBe('delete');
    expect(actions.filter((action) => action === 'create')).toHaveLength(1);
  });

  it('oluşturulan kullanıcının passwordHash ve mustChangePassword alanlarını doğrular', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    let createdPasswordHash = '';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        data?: {passwordHash?: string; mustChangePassword?: boolean};
      };
      if (body.action === 'list' && !createdPasswordHash) {
        return {ok: true, json: async () => ({success: true, data: []})};
      }
      if (body.action === 'create') {
        createdPasswordHash = String(body.data?.passwordHash ?? '');
        return {ok: true, json: async () => ({success: true, data: [{id: 'user-student-1'}]})};
      }
      return {ok: true, json: async () => ({success: true, data: [{
        id: 'user-student-1',
        email: 'yeni.ogrenci@tarhankoleji.k12.tr',
        fullName: 'Yeni Öğrenci',
        role: 'STUDENT',
        organizationId: 'kurum-1',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: true,
        passwordHash: createdPasswordHash,
        mustChangePassword: true,
      }]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result: {setHeader: () => void; statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      setHeader() {},
    status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };

    await authHandler({method: 'POST', body: {
      action: 'create-user',
      id: 'user-student-1',
      fullName: 'Yeni Öğrenci',
      role: 'STUDENT',
      organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(createdPasswordHash).toMatch(/^pbkdf2\$120000\$/);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-student-1', mustChangePassword: true}});
  });

  it('şifre değişikliğini tekrar okuyup doğrular ve string boolean alanlarını işler', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const salt = randomBytes(16);
    const initialHash = `pbkdf2$120000$${salt.toString('hex')}$${pbkdf2Sync('12345', salt, 120_000, 32, 'sha256').toString('hex')}`;
    let persistedHash = initialHash;
    let mustChangePassword: boolean | string = 'TRUE';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        data?: {passwordHash?: string; mustChangePassword?: boolean};
      };
      if (body.action === 'update') {
        persistedHash = String(body.data?.passwordHash ?? '');
        mustChangePassword = body.data?.mustChangePassword ?? true;
        return {ok: true, json: async () => ({success: true})};
      }
      return {ok: true, json: async () => ({success: true, data: [{
        id: 'user-student-1',
        email: 'yeni.ogrenci@tarhankoleji.k12.tr',
        fullName: 'Yeni Öğrenci',
        role: 'STUDENT',
        organizationId: 'kurum-1',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: 'TRUE',
        passwordHash: persistedHash,
        mustChangePassword,
      }]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result: {setHeader: () => void; statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      setHeader() {},
    status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };

    await authHandler({method: 'POST', body: {
      action: 'change-password',
      id: 'user-student-1',
      email: 'yeni.ogrenci@tarhankoleji.k12.tr',
      newPassword: 'YeniGucluSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [, iterations, persistedSalt, expectedHash] = persistedHash.split('$');
    const actualHash = pbkdf2Sync(
      'YeniGucluSifre*2026',
      Buffer.from(persistedSalt, 'hex'),
      Number(iterations),
      expectedHash.length / 2,
      'sha256',
    ).toString('hex');
    expect(actualHash).toBe(expectedHash);
    expect(result.body).toMatchObject({
      success: true,
      user: {id: 'user-student-1', isActive: true, mustChangePassword: false},
    });
  });
});

describe('/api/auth login kararlılığı', () => {
  it('Google Sheets HTML döndürürse dışarıya 503 JSON uyumlu hata verir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({'Content-Type': 'text/html; charset=utf-8'}),
      text: async () => '<!DOCTYPE html><html><body>Google login</body></html>',
    })));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'ogrenci@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({
      success: false,
      error: 'Google Sheets servisi JSON yerine text/html; charset=utf-8 döndürdü (HTTP 200).',
    });
  });

  it('Google Sheets HTTP 200 ile başarısız JSON döndürürse güvenli error alanını korur', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({'Content-Type': 'application/json'}),
      text: async () => JSON.stringify({success: false, error: 'TEST_ERROR'}),
    })));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'ogrenci@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({
      success: false,
      error: 'TEST_ERROR',
    });
  });

  it('Google Sheets isteği iptal edilirse timeout hatasını JSON olarak verir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(abortError)));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'ogrenci@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(503);
    expect(result.body).toEqual({
      success: false,
      error: 'Google Sheets kimlik doğrulama isteği zaman aşımına uğradı.',
    });
  });

  function apiHash(password: string): string {
    const salt = randomBytes(16);
    return `pbkdf2$120000$${salt.toString('hex')}$${pbkdf2Sync(password, salt, 120_000, 32, 'sha256').toString('hex')}`;
  }

  function mockResponse() {
    const result: {setHeader: () => void; statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      setHeader() {},
    status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    return result;
  }

  it('ilk giriş kullanıcısını başlangıç parolası ve string TRUE alanlarıyla kabul eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [{
      id: 'user-student-1',
      email: 'ilk.giris@tarhankoleji.k12.tr',
      fullName: 'İlk Giriş',
      role: 'STUDENT',
      createdAt: '2026-09-11T00:00:00.000Z',
      isActive: 'TRUE',
      passwordHash: apiHash('12345'),
      mustChangePassword: 'TRUE',
    }]})})));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: ' ILK.GIRIS@TARHANKOLEJI.K12.TR ',
      password: '12345',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {isActive: true, mustChangePassword: true}});
  });

  it('şifresi değiştirilmiş kullanıcıda başlangıç parolasını reddeder, yeni parolayı kabul eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const changedHash = apiHash('YeniGucluSifre*2026');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [{
      id: 'user-student-1',
      email: 'degismis@tarhankoleji.k12.tr',
      fullName: 'Şifresi Değişmiş',
      role: 'STUDENT',
      createdAt: '2026-09-11T00:00:00.000Z',
      isActive: 'TRUE',
      passwordHash: changedHash,
      mustChangePassword: 'FALSE',
    }]})})));

    const initialPasswordResult = mockResponse();
    await authHandler({method: 'POST', body: {
      email: 'degismis@tarhankoleji.k12.tr', password: '12345',
    }}, initialPasswordResult);
    expect(initialPasswordResult.statusCode).toBe(401);

    const changedPasswordResult = mockResponse();
    await authHandler({method: 'POST', body: {
      email: 'degismis@tarhankoleji.k12.tr', password: 'YeniGucluSifre*2026',
    }}, changedPasswordResult);
    expect(changedPasswordResult.statusCode).toBe(200);
    expect(changedPasswordResult.body).toMatchObject({success: true, user: {mustChangePassword: false}});
  });

  it('aynı e-postalı pasif satır önce gelse bile aktif kullanıcıyla giriş yapar', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const activeHash = apiHash('AktifSifre*2026');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [
      {
        id: 'user-inactive',
        email: 'ortak@tarhankoleji.k12.tr',
        fullName: 'Pasif Kayıt',
        role: 'STUDENT',
        createdAt: '2026-09-10T00:00:00.000Z',
        isActive: 'FALSE',
        passwordHash: apiHash('EskiSifre'),
        mustChangePassword: 'FALSE',
      },
      {
        id: 'user-active',
        email: 'ortak@tarhankoleji.k12.tr',
        fullName: 'Aktif Kayıt',
        role: 'STUDENT',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: 'TRUE',
        passwordHash: activeHash,
        mustChangePassword: 'FALSE',
      },
    ]})})));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'ortak@tarhankoleji.k12.tr', password: 'AktifSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-active', isActive: true}});
  });

  it('aynı normalize e-postaya sahip birden fazla aktif kullanıcıyı reddeder ve güvenli log bırakır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const duplicateEmail = 'duplicate@tarhankoleji.k12.tr';
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [
      {id: 'user-1', email: duplicateEmail, isActive: true, passwordHash: apiHash('12345')},
      {id: 'user-2', email: duplicateEmail.toUpperCase(), isActive: 'TRUE', passwordHash: apiHash('12345')},
    ]})})));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: ` ${duplicateEmail.toUpperCase()} `, password: '12345',
    }}, result);

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
    expect(consoleError).toHaveBeenCalledWith('DUPLICATE_ACTIVE_EMAIL', {
      action: 'login', email: duplicateEmail, count: 2,
    });
  });

  it('hızlı menü exact kullanıcı ID ile duplicate e-postadaki profilli öğretmeni doğrular', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const teacherHash = apiHash('12345');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [
      {id: 'user-teacher-orphan', email: 'emre.aktas@tarhankoleji.k12.tr', role: 'TEACHER', isActive: true, passwordHash: apiHash('12345'), mustChangePassword: true},
      {id: 'user-teacher-profiled', email: 'emre.aktas@tarhankoleji.k12.tr', role: 'TEACHER', isActive: true, passwordHash: teacherHash, mustChangePassword: true},
    ]})})));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'emre.aktas@tarhankoleji.k12.tr', password: '12345', id: 'user-teacher-profiled',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-teacher-profiled', mustChangePassword: true}});
  });

  it('change-password işleminde email duplicate olsa bile yalnızca exact ID kaydını günceller', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const email = 'duplicate@tarhankoleji.k12.tr';
    const initialHash = apiHash('12345');
    let targetHash = initialHash;
    let targetMustChangePassword = true;
    let updatedId = '';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        id?: string;
        data?: {passwordHash?: string; mustChangePassword?: boolean};
      };
      if (body.action === 'update') {
        updatedId = String(body.id ?? '');
        targetHash = String(body.data?.passwordHash ?? '');
        targetMustChangePassword = body.data?.mustChangePassword ?? true;
        return {ok: true, json: async () => ({success: true})};
      }
      if (body.action === 'get') {
        return {ok: true, json: async () => ({success: true, data: {
          id: 'user-target',
          email,
          isActive: true,
          passwordHash: targetHash,
          mustChangePassword: targetMustChangePassword,
        }})};
      }
      return {ok: true, json: async () => ({success: true, data: [
        {id: 'user-wrong', email, isActive: true, passwordHash: apiHash('12345'), mustChangePassword: true},
        {id: 'user-target', email, isActive: true, passwordHash: targetHash, mustChangePassword: targetMustChangePassword},
      ]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      action: 'change-password',
      id: 'user-target',
      email,
      newPassword: 'YeniExactSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(updatedId).toBe('user-target');
    expect(result.body).toMatchObject({success: true, user: {id: 'user-target', mustChangePassword: false}});
  });

  it('şifre kalıcılığı ilk okumada gecikirse sınırlı retry ile exact ID kaydını doğrular', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const initialHash = apiHash('12345');
    let updatedHash = '';
    let getCount = 0;
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        data?: {passwordHash?: string};
      };
      if (body.action === 'update') {
        updatedHash = String(body.data?.passwordHash ?? '');
        return {ok: true, json: async () => ({success: true})};
      }
      if (body.action === 'list') {
        return {ok: true, json: async () => ({success: true, data: [{
          id: 'user-target',
          email: 'retry@tarhankoleji.k12.tr',
          isActive: true,
          passwordHash: initialHash,
          mustChangePassword: true,
        }]})};
      }
      expect(body.action).toBe('get');
      getCount += 1;
      const persisted = getCount >= 3;
      return {ok: true, json: async () => ({success: true, data: {
        id: 'user-target',
        email: 'retry@tarhankoleji.k12.tr',
        isActive: true,
        passwordHash: persisted ? updatedHash : initialHash,
        mustChangePassword: persisted ? false : true,
      }})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      action: 'change-password', id: 'user-target', newPassword: 'RetrySifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(getCount).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('configured admin hash yolunu korur', async () => {
    const adminHash = apiHash('GuvenliAdmin*2026');
    vi.stubEnv('ADMIN_EMAIL', 'nuri.kara@tarhankoleji.k12.tr');
    vi.stubEnv('ADMIN_PASSWORD_HASH', adminHash);
    vi.stubEnv('NODE_ENV', 'production');
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'NURI.KARA@TARHANKOLEJI.K12.TR', password: 'GuvenliAdmin*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'admin-nuri-kara'}});
  });

  it('zayıf admin fallback girişini production ortamında kapatır', async () => {
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('NODE_ENV', 'production');
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: 'herhangi-bir-sifre',
    }}, result);

    expect(result.statusCode).toBe(401);
  });

  it('admin fallback giriş davranışını korur', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    vi.stubEnv('NODE_ENV', 'development');
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      user: {id: 'admin-nuri-kara', role: 'INSTITUTE_ADMIN', mustChangePassword: false},
    });
  });

  it('production admin girişinde configured hash yolunu kullanır', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_EMAIL', 'nuri.kara@tarhankoleji.k12.tr');
    vi.stubEnv('ADMIN_PASSWORD_HASH', apiHash('GuvenliAdminSifresi*2026'));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'NURI.KARA@TARHANKOLEJI.K12.TR', password: 'GuvenliAdminSifresi*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'admin-nuri-kara'}});
  });

  it('production admin configured hash eşleşmezse Sheets passwordHash doğrulamasına devam eder', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_EMAIL', 'nuri.kara@tarhankoleji.k12.tr');
    vi.stubEnv('ADMIN_PASSWORD_HASH', apiHash('FarkliAdminSifresi*2026'));
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const storedHash = apiHash('SheetsAdminSifresi*2026');
    let requestBody = '';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      requestBody = String(options?.body ?? '');
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: [{
            id: 'admin-nuri-kara',
            email: 'nuri.kara@tarhankoleji.k12.tr',
            fullName: 'Nuri Kara',
            role: 'INSTITUTE_ADMIN',
            organizationId: 'kurum-1',
            isActive: true,
            passwordHash: storedHash,
            mustChangePassword: false,
          }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: 'SheetsAdminSifresi*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'admin-nuri-kara'}});
    expect(result.body).not.toHaveProperty('user.passwordHash');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(requestBody)).toMatchObject({action: 'find-user-by-email', entity: 'Kullanicilar'});
  });

  it('restore-session kullanıcı ID ile targeted get kullanır ve passwordHash döndürmez', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('AUTH_SESSION_SECRET', 'test-session-secret');
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const request = JSON.parse(String(options?.body ?? '')) as {action?: string; entity?: string; id?: string};
      expect(request).toMatchObject({action: 'get', entity: 'Kullanicilar', id: 'user-1'});
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 'user-1',
            email: 'user-1@tarhankoleji.k12.tr',
            fullName: 'User One',
            role: 'STUDENT',
            isActive: true,
            passwordHash: 'internal-only',
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    let cookie = '';
    issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: 'user-1'});
    const result = mockResponse();

    await authHandler({method: 'POST', headers: {cookie}, body: {action: 'restore-session'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-1'}});
    expect(result.body).not.toHaveProperty('user.passwordHash');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('production admin iki passwordHash de eşleşmezse 401 döndürür', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_EMAIL', 'nuri.kara@tarhankoleji.k12.tr');
    vi.stubEnv('ADMIN_PASSWORD_HASH', apiHash('FarkliAdminSifresi*2026'));
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        success: true,
        data: [{
          id: 'admin-nuri-kara',
          email: 'nuri.kara@tarhankoleji.k12.tr',
          role: 'INSTITUTE_ADMIN',
          isActive: true,
          passwordHash: apiHash('BaskaSheetsSifresi*2026'),
        }],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: 'YanlisSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('production ortamında zayıf admin fallback girişini reddeder', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(401);
    expect(result.body).toEqual({success: false, error: 'Geçersiz e-posta adresi veya parola.'});
  });
});

describe('Otomatik E-posta Üretimi ve Türkçe Karakter Normalizasyonu', () => {
  it('Türkçe karakterleri kurallara uygun olarak İngilizce karşılıklarına dönüştürmeli', () => {
    // ç->c, ğ->g, ı->i, ö->o, ş->s, ü->u, İ->i, I->i, Ç->c, Ğ->g, Ö->o, Ş->s, Ü->u
    expect(normalizeTurkishChars('çğışöüÇĞİŞÖÜ')).toBe('cgisoucgisou');
    expect(normalizeTurkishChars('Nuri Kara')).toBe('nuri kara');
    expect(normalizeTurkishChars('Yusuf Eren Kara')).toBe('yusuf eren kara');
    expect(normalizeTurkishChars('Şule Çağlar')).toBe('sule caglar');
    expect(normalizeTurkishChars('Ömür Özgül')).toBe('omur ozgul');
  });

  it('Ad-soyaddan doğru yerel e-posta parçası oluşturmalı', () => {
    expect(emailLocalPart('Nuri Kara')).toBe('nuri.kara');
    expect(emailLocalPart('Yusuf Eren Kara')).toBe('yusuf.eren.kara');
    expect(emailLocalPart('Çağla Öztürk')).toBe('cagla.ozturk');
    expect(emailLocalPart('Ahmet')).toBe('ahmet');
    expect(emailLocalPart('Ali   Veli   Can')).toBe('ali.veli.can');
  });

  it('@tarhankoleji.k12.tr alan adıyla tekil e-posta oluşturmalı', () => {
    const existingEmails = ['nuri.kara@tarhankoleji.k12.tr', 'yusuf.eren.kara@tarhankoleji.k12.tr'];

    // İlk defa eklenen
    const email1 = createUniqueUserEmail('Zeynep Demir', existingEmails);
    expect(email1).toBe('zeynep.demir@tarhankoleji.k12.tr');

    // Çakışan isim (aynı isimde ikinci kişi)
    const emailCollision = createUniqueUserEmail('Nuri Kara', existingEmails);
    expect(emailCollision).toBe('nuri.kara2@tarhankoleji.k12.tr');

    // Üçüncü çakışma
    const emailCollision3 = createUniqueUserEmail('Nuri Kara', [...existingEmails, 'nuri.kara2@tarhankoleji.k12.tr']);
    expect(emailCollision3).toBe('nuri.kara3@tarhankoleji.k12.tr');
  });
});

describe('PBKDF2 Parola Güvenliği ve Hash Doğrulama', () => {
  it('Varsayılan şifre 12345 için güvenli PBKDF2 hash üretmeli ve doğrulamalı', () => {
    const hash = hashPbkdf2Password('12345');
    expect(hash).toMatch(/^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);

    // Doğru şifre başarılı doğrulanmalı
    expect(verifyPbkdf2Password('12345', hash)).toBe(true);

    // Yanlış şifre reddedilmeli
    expect(verifyPbkdf2Password('yanlis_sifre', hash)).toBe(false);
    expect(verifyPbkdf2Password('123456', hash)).toBe(false);
    expect(verifyPbkdf2Password('', hash)).toBe(false);
  });

  it('Rastgele tuz (salt) nedeniyle aynı şifre için farklı hashler üretilmeli', () => {
    const hash1 = hashPbkdf2Password('12345');
    const hash2 = hashPbkdf2Password('12345');
    expect(hash1).not.toBe(hash2);
    expect(verifyPbkdf2Password('12345', hash1)).toBe(true);
    expect(verifyPbkdf2Password('12345', hash2)).toBe(true);
  });

  it('Farklı ve karmaşık şifreleri de başarıyla hashleyip doğrulamalı', () => {
    const newPassword = 'YeniGucluSifre*2026';
    const hash = hashPbkdf2Password(newPassword);
    expect(verifyPbkdf2Password(newPassword, hash)).toBe(true);
    expect(verifyPbkdf2Password('YeniGucluSifre', hash)).toBe(false);
  });
});

let testCookie = '';
beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_SECRET', 'unit-test-session-secret');
  issueSession({setHeader: (_name, value) => { testCookie = value.split(';')[0]; }}, {id: 'test-admin'});
});
