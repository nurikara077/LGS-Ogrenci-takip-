import {issueSession} from '../../api/_lib/session';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import realHandler from '../../api/sheets';
const {requireSupabaseActor, readTeacherProfiles} = vi.hoisted(() => ({
  requireSupabaseActor: vi.fn(),
  readTeacherProfiles: vi.fn(),
}));
vi.mock('../../api/_lib/supabaseActor.js', () => ({
  requireSupabaseActor,
  diagnoseSupabaseActor: vi.fn(),
  SupabaseActorAuthenticationError: class extends Error {},
}));
vi.mock('../../api/_lib/supabaseTeachersRepository.js', () => ({readTeacherProfiles}));
vi.mock('../../api/_lib/supabaseResourcesRepository.js', () => ({readResources: vi.fn(async () => [])}));
vi.mock('../../api/_lib/supabaseResourceTopicsRepository.js', () => ({readResourceTopics: vi.fn(async () => [])}));
const handler: typeof realHandler = (req, res) => realHandler({...req, headers: {cookie: testCookie}}, res);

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
      body: { action: 'delete', entity: 'Kullanicilar', id: 'admin-nuri-kara' },
    }, result);

    expect(result.statusCode).toBe(403);
    expect(result.body).toEqual({ success: false, error: 'Ana kurum yöneticisi hesabı silinemez.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Apps Script hata mesajını HTTP status ile birlikte secret sızdırmadan iletir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({ success: false, error: 'Kullanicilar sekmesi bulunamadı.' })),
    })));

    const result = response();
    await handler({
      method: 'POST',
      body: { action: 'create', entity: 'Kullanicilar', data: { id: 'u-1' } },
    }, result);

    expect(result.statusCode).toBe(400);
    expect(result.body).toEqual({
      success: false,
      error: 'Kullanicilar sekmesi bulunamadı.',
      upstreamStatus: 400,
    });
    expect(JSON.stringify(result.body)).not.toContain('test-token');
  });

  it('Kullanicilar list ve get yanıtlarından passwordHash alanını çıkarır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true, data: [{
          id: 'user-1',
          email: 'ogrenci@tarhankoleji.k12.tr',
          passwordHash: 'secret-hash',
          mustChangePassword: true,
        }]
      })),
    })));

    for (const action of ['list', 'get']) {
      const result = response();
      await handler({
        method: 'POST', body: {
          action, entity: 'Kullanicilar', id: action === 'get' ? 'user-1' : undefined,
        }
      }, result);

      expect(result.statusCode).toBe(200);
      expect(JSON.stringify(result.body)).not.toContain('passwordHash');
      expect(result.body).toMatchObject({ success: true, data: [{ mustChangePassword: true }] });
    }
  });

  it('snapshot action entity olmadan geçer ve tüm hassas alanları response içinden çıkarır', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true, data: {
          organizations: [],
          users: [{
            id: 'test-admin',
            role: 'INSTITUTE_ADMIN',
            organizationId: 'kurum-1',
            passwordHash: 'hash',
            password: 'password',
            accessToken: 'access',
            refreshToken: 'refresh',
            apiToken: 'api',
            token: 'token',
            secret: 'secret',
            fullName: 'User',
          }],
          studentProfiles: [],
          teacherProfiles: [],
          teacherClassRelations: [],
          classes: [],
          subjects: [],
          resources: [],
          resourceTopics: [],
        }
      })),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    const supabaseTeacher = {
      id: 'teacher-profile-supabase',
      userId: 'teacher-user-supabase',
      branchSubjectId: 'subject-supabase',
      isIndependent: false,
      organizationId: 'org-server',
    };
    readTeacherProfiles.mockResolvedValueOnce([supabaseTeacher]);
    await handler({ method: 'POST', body: { action: 'snapshot' } }, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {
      teacherProfiles: [supabaseTeacher],
      users: [{id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1'}],
      studentProfiles: [],
      classes: [],
      subjects: [],
      resources: [],
      resourceTopics: [],
    }});
    expect(requireSupabaseActor).toHaveBeenCalledWith('test-admin');
    expect(readTeacherProfiles).toHaveBeenCalledWith({
      id: 'test-admin',
      organizationId: 'org-server',
      role: 'ADMIN',
      isActive: true,
    });
    const forwarded = JSON.parse(String((fetchMock.mock.calls[0] as unknown[])[1] && ((fetchMock.mock.calls[0] as unknown[])[1] as {body?: string}).body));
    expect(forwarded).toMatchObject({
      action: 'snapshot',
      authenticatedUserId: 'test-admin',
      token: 'test-token',
    });
    expect(forwarded.actorAssertion).toEqual(expect.any(String));
    const assertionPayload = JSON.parse(Buffer.from(forwarded.actorAssertion.split('.')[0], 'base64url').toString('utf8'));
    expect(assertionPayload).toMatchObject({
      sub: 'test-admin',
      aud: 'lgs-ogrenci-takip-sheets',
    });
    const serialized = JSON.stringify(result.body);
    expect(serialized).toContain('fullName');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('accessToken');
    expect(serialized).not.toContain('refreshToken');
    expect(serialized).not.toContain('apiToken');
    expect(serialized).not.toContain('token');
    expect(serialized).not.toContain('secret');
  });

  it('snapshot actor fixture içinde yoksa session scope unavailable döndürür', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: { users: [{ id: 'another-user', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1' }] },
      })),
    })));

    const result = response();
    await handler({ method: 'POST', body: { action: 'snapshot' } }, result);

    expect(result.statusCode).toBe(409);
    expect(result.body).toEqual({ success: false, error: 'Session scope unavailable.' });
  });

  it('snapshot öğretmen Supabase READ hatasında mevcut Google öğretmenlerini korur', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const googleTeacher = {id: 'teacher-profile-google', userId: 'teacher-user-google'};
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1'}],
          teacherProfiles: [googleTeacher],
          studentProfiles: [{id: 'student-profile-1'}],
          classes: [{id: 'class-1'}],
          subjects: [{id: 'subject-1'}],
          resources: [],
          resourceTopics: [],
        },
      })),
    })));
    readTeacherProfiles.mockRejectedValueOnce(new Error('read failed'));

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {
      teacherProfiles: [googleTeacher],
      studentProfiles: [{id: 'student-profile-1'}],
      classes: [{id: 'class-1'}],
      subjects: [{id: 'subject-1'}],
      resources: [],
      resourceTopics: [],
    }});
  });

  it('successful empty Supabase teacher READ replaces stale Google teachers with an empty list', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({
        success: true,
        data: {
          users: [{id: 'test-admin', role: 'INSTITUTE_ADMIN', organizationId: 'kurum-1'}],
          teacherProfiles: [{id: 'stale-google-teacher'}],
          studentProfiles: [],
          classes: [],
          subjects: [],
          resources: [],
          resourceTopics: [],
        },
      })),
    })));
    readTeacherProfiles.mockResolvedValueOnce([]);

    const result = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({data: {teacherProfiles: []}});
  });

  it('Ogretmenler list Supabase READ sonucunu döndürür', async () => {
    const teacher = {id: 'teacher-profile-1', userId: 'teacher-user-1', organizationId: 'org-server'};
    readTeacherProfiles.mockResolvedValueOnce([teacher]);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Ogretmenler'}}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({success: true, data: [teacher]});
    expect(readTeacherProfiles).toHaveBeenCalledWith(
      {id: 'test-admin', organizationId: 'org-server', role: 'ADMIN', isActive: true},
      undefined,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ogretmenler create/update/delete isteklerini mevcut Apps Script yolunda tutar', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({success: true, data: {id: 'teacher-1'}})),
    }));
    vi.stubGlobal('fetch', fetchMock);

    for (const action of ['create', 'update', 'delete']) {
      const result = response();
      await handler({
        method: 'POST',
        body: {action, entity: 'Ogretmenler', id: 'teacher-1', data: {id: 'teacher-1'}},
      }, result);

      expect(result.statusCode).toBe(200);
    }

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(requireSupabaseActor).not.toHaveBeenCalled();
    expect(readTeacherProfiles).not.toHaveBeenCalled();
  });

  it('normal list action için entity validation devam eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = response();

    await handler({ method: 'POST', body: { action: 'list' } }, result);

    expect(result.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Apps Script HTML döndürürse 502 JSON hata üretir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/html; charset=utf-8' }),
      text: () => Promise.resolve('<!DOCTYPE html><html><body>Google login</body></html>'),
    })));

    const result = response();
    await handler({ method: 'POST', body: { action: 'list', entity: 'Kullanicilar' } }, result);

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({
      success: false,
      error: 'Apps Script JSON yerine text/html; charset=utf-8 döndürdü (HTTP 200).',
      upstreamStatus: 200,
    });
  });

  it('Apps Script isteği iptal edilirse 504 timeout hatası üretir', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(abortError)));

    const result = response();
    await handler({ method: 'POST', body: { action: 'list', entity: 'Kullanicilar' } }, result);

    expect(result.statusCode).toBe(504);
    expect(result.body).toEqual({ success: false, error: 'Google Sheets isteği zaman aşımına uğradı.' });
  });
});

let testCookie = '';
beforeEach(() => {
  vi.clearAllMocks();
  requireSupabaseActor.mockReset();
  readTeacherProfiles.mockReset();
  vi.stubEnv('AUTH_SESSION_SECRET', 'unit-test-session-secret');
  vi.stubEnv('ACTOR_ASSERTION_SECRET', 'unit-test-assertion-secret');
  vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
  requireSupabaseActor.mockResolvedValue({
    id: 'test-admin',
    organizationId: 'org-server',
    role: 'ADMIN',
    isActive: true,
  });
  readTeacherProfiles.mockResolvedValue([]);
  issueSession({setHeader: (_name, value) => { testCookie = value.split(';')[0]; }}, {id: 'test-admin'});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
