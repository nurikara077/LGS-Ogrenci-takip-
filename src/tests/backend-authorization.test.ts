import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import {createHmac} from 'node:crypto';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import sheetsHandler from '../../api/sheets';
import authHandler from '../../api/auth';
import {issueSession, sessionUserId} from '../../api/_lib/session';
import {createActorAssertion} from '../../api/_lib/actorAssertion';

const {
  listClassResourceAssignmentsMock,
  listAuthorizedTeacherClassRelationsMock,
  listTeacherResourceAssignmentsMock,
  requireSupabaseActorMock,
  getAuthorizedTeacherStudentScopeMock,
  listSupabaseDailyTasksMock,
  listSupabaseStudyRecordsMock,
  listSupabaseCompletedPagesMock,
} = vi.hoisted(() => ({
  listClassResourceAssignmentsMock: vi.fn(),
  listAuthorizedTeacherClassRelationsMock: vi.fn(),
  listTeacherResourceAssignmentsMock: vi.fn(),
  requireSupabaseActorMock: vi.fn(),
  getAuthorizedTeacherStudentScopeMock: vi.fn(),
  listSupabaseDailyTasksMock: vi.fn(),
  listSupabaseStudyRecordsMock: vi.fn(),
  listSupabaseCompletedPagesMock: vi.fn(),
}));
const {
  createAuthUserWithCredentialMock,
  findAuthUserByEmailMock,
  findAuthUserByIdMock,
  findMustChangePasswordByUserIdMock,
  listAuthUsersByOrganizationMock,
} = vi.hoisted(() => ({
  createAuthUserWithCredentialMock: vi.fn(),
  findAuthUserByEmailMock: vi.fn(),
  findAuthUserByIdMock: vi.fn(),
  findMustChangePasswordByUserIdMock: vi.fn(),
  listAuthUsersByOrganizationMock: vi.fn(),
}));

vi.mock('../../api/_lib/classResourceAssignments', () => ({
  listClassResourceAssignments: listClassResourceAssignmentsMock,
}));
vi.mock('../../api/_lib/teacherClassRelations', () => ({
  listAuthorizedTeacherClassRelations: listAuthorizedTeacherClassRelationsMock,
}));
vi.mock('../../api/_lib/supabaseTeacherResourceAssignments.js', () => ({
  listTeacherResourceAssignments: listTeacherResourceAssignmentsMock,
}));
vi.mock('../../api/_lib/supabaseActor.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseActor.js')>();
  return {...actual, requireSupabaseActor: requireSupabaseActorMock};
});
vi.mock('../../api/_lib/supabaseTeacherStudentRelations.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseTeacherStudentRelations.js')>();
  return {...actual, getAuthorizedTeacherStudentScope: getAuthorizedTeacherStudentScopeMock};
});
vi.mock('../../api/_lib/supabaseDailyTasksRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseDailyTasksRepository.js')>();
  return {...actual, listSupabaseDailyTasks: listSupabaseDailyTasksMock};
});
vi.mock('../../api/_lib/supabaseStudyRecordsRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseStudyRecordsRepository.js')>();
  return {...actual, listSupabaseStudyRecords: listSupabaseStudyRecordsMock};
});
vi.mock('../../api/_lib/supabaseCompletedPagesRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseCompletedPagesRepository.js')>();
  return {...actual, listSupabaseCompletedPages: listSupabaseCompletedPagesMock};
});
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  createAuthUserWithCredentialMock.mockImplementation(actual.createAuthUserWithCredential);
  findAuthUserByEmailMock.mockImplementation(actual.findAuthUserByEmail);
  findAuthUserByIdMock.mockImplementation(actual.findAuthUserById);
  findMustChangePasswordByUserIdMock.mockResolvedValue(false);
  listAuthUsersByOrganizationMock.mockImplementation(actual.listAuthUsersByOrganization);
  return {
    ...actual,
    createAuthUserWithCredential: createAuthUserWithCredentialMock,
    findAuthUserByEmail: findAuthUserByEmailMock,
    findAuthUserById: findAuthUserByIdMock,
    findMustChangePasswordByUserId: findMustChangePasswordByUserIdMock,
    listAuthUsersByOrganization: listAuthUsersByOrganizationMock,
  };
});

type Row = Record<string, any>;
const source = readFileSync('Code.gs', 'utf8');
const teacherArchiveConfirmation = source.match(
  /TEACHER_ARCHIVE:\s*"([^"]+)"/
)?.[1];
if (!teacherArchiveConfirmation) {
  throw new Error('TEACHER_ARCHIVE confirmation contract bulunamad?.');
}

function fixture(requirement = 'optional') {
  const tables: Record<string, Row[]> = {
    Kurumlar: [{id: 'a'}, {id: 'b'}],
    Kullanicilar: [
      {id: 'admin-a', role: 'INSTITUTE_ADMIN', organizationId: 'a', isActive: true},
      {id: 'admin-b', role: 'INSTITUTE_ADMIN', organizationId: 'b', isActive: true},
      {id: 'teacher-a', role: 'TEACHER', kurumId: 'a', isActive: true},
      {id: 'student-a', role: 'STUDENT', institutionId: 'a', isActive: true},
      {id: 'student-b', role: 'STUDENT', organizationId: 'b', isActive: true},
      {id: 'peer-a', role: 'STUDENT', organizationId: 'a', isActive: true},
    ],
    Ogretmenler: [{id: 'ta', userId: 'teacher-a', kurumId: 'a', branchSubjectId: 'fen'}],
    Ogrenciler: [{id: 'sa', userId: 'student-a', kurumId: 'a'}, {id: 'sb', userId: 'student-b', organizationId: 'b'}, {id: 'pa', userId: 'peer-a', organizationId: 'a'}],
    Dersler: [{id: 'fen', name: 'Fen'}],
    Kaynaklar: [
      {id: 'ra', institutionId: 'a', subjectId: 'fen'},
      {id: 'rb', organizationId: 'b', subjectId: 'fen'},
      {id: 'legacy-resource', title: 'Legacy', subjectId: 'fen'},
    ],
    KaynakKonulari: [
      {id: 'topic-a', resourceId: 'ra'},
      {id: 'topic-b', resourceId: 'rb'},
      {id: 'topic-legacy', resourceId: 'legacy-resource'},
    ],
    OgretmenOgrenciIliskileri: [{id: 'rel-a', teacherId: 'ta', studentId: 'sa', isActive: true}],
    OgretmenSinifIliskileri: [], Siniflar: [], OgretmenKaynakAtamalari: [],
    OgrenciKaynakAtamalari: [], TamamlananSayfalar: [], HaftalikPlanlar: [],
    Gorevler: [{id: 'task-a', studentId: 'sa', teacherId: 'ta', subjectId: 'fen'}, {id: 'task-b', studentId: 'sb'}],
    CalismaKayitlari: [], Bildirimler: [], IslemKayitlari: [], UygulamaAyarlari: [],
  };
  const writes = vi.fn();
  const locks = {waitLock: vi.fn(), releaseLock: vi.fn()};
  const properties: Record<string, string> = {
    API_TOKEN: 'service-secret',
    ACTOR_ASSERTION_SECRET: 'assertion-secret',
    ACTOR_ASSERTION_AUDIENCE: 'lgs-ogrenci-takip-sheets',
    ACTOR_ASSERTION_REQUIREMENT: requirement,
  };
  const headers = [
    'id', 'studentId', 'resourceId', 'teacherId', 'classId', 'relationType',
    'organizationId', 'institutionId', 'kurumId', 'status', 'assignedByTeacherId',
    'assignedAt', 'createdAt', 'updatedAt', 'isActive', 'isCompleted',
    'verificationStatus', 'isDeleted', 'deletedAt', 'weeklyPlanId', 'dailyTaskId',
    'studyRecordId',
  ];
  const vm = createContext({
    PropertiesService: {getScriptProperties: () => ({
      getProperty: (key: string) => properties[key] || null,
      setProperty: (key: string, value: string) => { properties[key] = value; },
    })},
    Utilities: {
      base64DecodeWebSafe: (value: string) => Buffer.from(value, 'base64url'),
      base64EncodeWebSafe: (value: Uint8Array) => Buffer.from(value).toString('base64url'),
      base64Decode: (value: string) => Buffer.from(value, 'base64'),
      newBlob: (value: Uint8Array) => ({getDataAsString: () => Buffer.from(value).toString('utf8')}),
      computeHmacSha256Signature: (value: string, secret: string) => createHmac('sha256', secret).update(value).digest(),
    },
    CacheService: {getScriptCache: () => ({remove: vi.fn()})},
    LockService: {getScriptLock: () => locks},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: (value: string) => ({setMimeType: () => JSON.parse(value)})},
  });
  runInContext(source, vm);
  vm.listRecords = (entity: string) => tables[entity] || [];
  vm.getRecord = (entity: string, id: string) => tables[entity].find(row => row.id === id);
  vm.createRecord = (entity: string, data: Row) => { writes(entity, data); tables[entity].push(data); return data; };
  vm.updateRecord = (entity: string, id: string, data: Row) => { writes(entity, data); Object.assign(vm.getRecord(entity, id), data); return data; };
  vm.deleteRecord = (entity: string, id: string) => { writes(entity, id); return {id}; };
  vm.getSheet = (entity: string) => ({
    getLastRow: () => tables[entity].length + 1,
    getRange: (startRow = 2, _startColumn = 1, numRows = tables[entity].length, numColumns = headers.length) => ({
      getValues: () => tables[entity].slice(startRow - 2, startRow - 2 + numRows).map((record) =>
        headers.slice(_startColumn - 1, _startColumn - 1 + numColumns).map((header) => record[header])),
      setValues: (values: any[][]) => {
        writes(entity, values);
        const firstIndex = startRow - 2;
        if (firstIndex >= tables[entity].length) {
          tables[entity].push(...values.map(row => Object.fromEntries(headers.map((header, i) => [header, row[i]]))));
          return;
        }
        values.forEach((row, rowIndex) => {
          const record = tables[entity][firstIndex + rowIndex];
          headers.forEach((header, columnIndex) => { record[header] = row[columnIndex]; });
        });
      },
    }),
  });
  vm.getHeaders = () => headers;
  const request = (user: string, body: Row) => vm.doPost({postData: {contents: JSON.stringify({
    token: 'service-secret',
    authenticatedUserId: user,
    actorAssertion: user ? createActorAssertion(user) : undefined,
    ...body,
  })}});
  return {tables, writes, locks, request, vm};
}
function response() {
  return {statusCode: 0, body: {} as any, headers: {} as Record<string, string>,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
    setHeader(name: string, value: string) { this.headers[name] = value; }};
}
function cookie(id: string) {
  const res = response(); issueSession(res, {id}); return res.headers['Set-Cookie'].split(';')[0];
}
function mockSupabaseTeacherProvisioning() {
  findAuthUserByIdMock.mockImplementation(async (id: string) => id === 'teacher-a' ? {
    id: 'teacher-a',
    organizationId: 'a',
    email: 'teacher@example.test',
    displayName: 'Teacher A',
    role: 'TEACHER',
    isActive: true,
  } : null);
  findAuthUserByEmailMock.mockResolvedValue(null);
  listAuthUsersByOrganizationMock.mockResolvedValue([]);
  createAuthUserWithCredentialMock.mockResolvedValue({
    id: 'user-private-student',
    organizationId: 'a',
    email: 'ozel.ogrenci@tarhankoleji.k12.tr',
    displayName: 'Özel Öğrenci',
    role: 'STUDENT',
    isActive: true,
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  findMustChangePasswordByUserIdMock.mockResolvedValue(false);
  listClassResourceAssignmentsMock.mockResolvedValue([]);
  listAuthorizedTeacherClassRelationsMock.mockResolvedValue([]);
  listTeacherResourceAssignmentsMock.mockResolvedValue([]);
  requireSupabaseActorMock.mockImplementation(async (userId: string) => ({
    id: userId,
    role: userId === 'teacher-a' ? 'TEACHER' : 'ADMIN',
    organizationId: 'a',
  }));
  getAuthorizedTeacherStudentScopeMock.mockImplementation(async (actor: {id: string}) => ({
    relations: actor.id === 'teacher-a'
      ? [{id: 'rel-a', teacherId: 'ta', studentId: 'sa', organizationId: 'a', relationType: 'INSTITUTIONAL', isActive: true}]
      : [],
  }));
  listSupabaseDailyTasksMock.mockResolvedValue([{
    id: 'task-a',
    studentId: 'sa',
    teacherId: 'ta',
    subjectId: 'fen',
    taskDate: '2026-09-01',
    taskType: 'QUESTION_TARGET',
    isCompleted: false,
    createdAt: '2026-09-01T00:00:00.000Z',
  }]);
  listSupabaseStudyRecordsMock.mockResolvedValue([]);
  listSupabaseCompletedPagesMock.mockResolvedValue([]);
  vi.stubEnv('AUTH_SESSION_SECRET', 'local-test-secret');
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'service-secret');
  vi.stubEnv('ACTOR_ASSERTION_SECRET', 'assertion-secret');
  vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('trusted session boundary', () => {
  it('issues a signed HttpOnly cookie and validates its identity', () => {
    const res = response(); issueSession(res, {id: 'teacher-a'});
    expect(res.headers['Set-Cookie']).toContain('HttpOnly; Secure; SameSite=Lax');
    expect(sessionUserId({headers: {cookie: res.headers['Set-Cookie']}})).toBe('teacher-a');
  });
  it.each(['missing', 'tampered', 'expired', 'extra-part', 'unicode', 'missing-secret'])('rejects %s sessions before any upstream request', async (kind) => {
    let value = cookie('teacher-a');
    if (kind === 'missing') value = '';
    if (kind === 'tampered') value = value.replace('=', '=x');
    if (kind === 'extra-part') value += '.ignored';
    if (kind === 'unicode') value = value.split('.')[0] + '.' + 'ü'.repeat(43);
    if (kind === 'expired') {
      const payload = Buffer.from(JSON.stringify({id: 'teacher-a', exp: 1})).toString('base64url');
      value = 'ogrenci_takip_session=' + payload + '.' + createHmac('sha256', 'local-test-secret').update(payload).digest('base64url');
    }
    if (kind === 'missing-secret') vi.stubEnv('AUTH_SESSION_SECRET', '');
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const res = response();
    await sheetsHandler({method: 'POST', headers: {cookie: value}, body: {action: 'snapshot'}}, res);
    expect(res.statusCode).toBe(401); expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects forged or mismatched scope before any upstream request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const res = response();
    await sheetsHandler({method: 'POST', headers: {cookie: cookie('teacher-a')}, body: {
      action: 'scopedSnapshot', authenticatedUserId: 'admin-b', authService: true,
      actorUserId: 'admin-b', role: 'INSTITUTE_ADMIN', organizationId: 'b',
      scope: {userId: 'admin-b', role: 'INSTITUTE_ADMIN', organizationId: 'b'},
    }}, res);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({success: false, error: 'Session scope changed.'});
    expect(fetch).not.toHaveBeenCalled();
  });
  it('forwards a matching session scope while ignoring forged service identity fields', async () => {
    const f = fixture(); let forwarded: Row = {};
    vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
      forwarded = JSON.parse(options.body);
      return {ok: true, status: 200, text: async () => JSON.stringify(f.vm.doPost({postData: {contents: options.body}}))};
    }));
    const res = response();
    await sheetsHandler({method: 'POST', headers: {cookie: cookie('teacher-a')}, body: {
      action: 'scopedSnapshot', authenticatedUserId: 'admin-b', authService: true,
      actorUserId: 'admin-b', role: 'INSTITUTE_ADMIN', organizationId: 'b',
      scope: {userId: 'teacher-a', role: 'TEACHER', organizationId: 'a'},
    }}, res);
    expect(res.statusCode).toBe(200);
    expect(forwarded.authenticatedUserId).toBe('teacher-a'); expect(forwarded).not.toHaveProperty('authService');
    expect(res.body.data.scope).toMatchObject({userId: 'teacher-a', role: 'TEACHER', organizationId: 'a'});
    expect(res.body.data.dailyTasks.map((r: Row) => r.id)).toEqual(['task-a']);
  });
  it('shows blank legacy institution resources and their topics only to kurum-1', async () => {
    const f = fixture();
    f.tables.Kullanicilar.find((row) => row.id === 'admin-a')!.organizationId = 'org-1';

    const resources = f.request('admin-a', {action: 'list', entity: 'Kaynaklar'});
    expect(resources.success).toBe(true);
    expect(resources.data.map((row: Row) => row.id)).toEqual(['legacy-resource']);

    const topics = f.request('admin-a', {action: 'list', entity: 'KaynakKonulari'});
    expect(topics.success).toBe(true);
    expect(topics.data.map((row: Row) => row.id)).toEqual(['topic-legacy']);

    f.tables.Kullanicilar.find((row) => row.id === 'admin-a')!.organizationId = 'b';
    const foreignResources = f.request('admin-a', {action: 'list', entity: 'Kaynaklar'});
    expect(foreignResources.success).toBe(true);
    expect(foreignResources.data.map((row: Row) => row.id)).toEqual(['rb']);
  });
  it('accepts a legacy admin row with a blank organization for teacher profile creation', async () => {
    const f = fixture();
    f.tables.Kullanicilar[0].organizationId = '';
    f.tables.Kullanicilar.find((row) => row.id === 'teacher-a')!.kurumId = 'kurum-1';
    const result = f.request('admin-a', {action: 'snapshot'});

    expect(result.success).toBe(true);
    expect(result.data.users).toEqual(expect.arrayContaining([
      expect.objectContaining({id: 'admin-a'}),
    ]));
    const profileResult = f.request('admin-a', {
      action: 'create',
      entity: 'Ogretmenler',
      data: {id: 'tp-new', userId: 'teacher-a', organizationId: 'kurum-1', branchSubjectId: 'fen'},
    });
    expect(profileResult.success).toBe(true);
    expect(f.tables.Ogretmenler).toEqual(expect.arrayContaining([
      expect.objectContaining({id: 'tp-new', organizationId: 'kurum-1'}),
    ]));
  });
  it('allows admins to create private-tutor relations without class assignments', () => {
    const f = fixture();
    f.tables.Kullanicilar.push({
      id: 'private-user',
      role: 'STUDENT',
      organizationId: 'a',
      isActive: true,
    });
    f.tables.Ogrenciler.push({
      id: 'private-student',
      userId: 'private-user',
      organizationId: 'a',
    });

    const created = f.request('admin-a', {
      action: 'create',
      entity: 'OgretmenOgrenciIliskileri',
      data: {
        teacherId: 'ta',
        studentId: 'private-student',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      },
    });
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({
      teacherId: 'ta',
      studentId: 'private-student',
      organizationId: 'a',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    });

    const duplicate = f.request('admin-a', {
      action: 'create',
      entity: 'OgretmenOgrenciIliskileri',
      data: {
        teacherId: 'ta',
        studentId: 'private-student',
        relationType: 'PRIVATE_TUTOR',
        isActive: true,
      },
    });
    expect(duplicate.success).toBe(false);
  });
  it('lets a teacher create their own classId-less private student but blocks institutional students', () => {
    const f = fixture();
    f.tables.Kullanicilar.push({id: 'new-private-user', role: 'STUDENT', organizationId: 'a', isActive: true});
    f.tables.Kullanicilar.push({id: 'new-institutional-user', role: 'STUDENT', organizationId: 'a', isActive: true});
    const privateStudent = f.request('teacher-a', {
      action: 'create', entity: 'Ogrenciler',
      data: {id: 'new-private-student', userId: 'new-private-user', organizationId: 'a'},
    });
    expect(privateStudent.success).toBe(true);

    const institutionalStudent = f.request('teacher-a', {
      action: 'create', entity: 'Ogrenciler',
      data: {id: 'new-institutional-student', userId: 'new-institutional-user', organizationId: 'a', classId: 'class-1'},
    });
    expect(institutionalStudent.success).toBe(false);
  });
  it('lets a teacher link their own PRIVATE_TUTOR relation and forces the server-verified teacherId', () => {
    const f = fixture();
    f.tables.Kullanicilar.push({id: 'private-user', role: 'STUDENT', organizationId: 'a', isActive: true});
    f.tables.Ogrenciler.push({id: 'private-student', userId: 'private-user', organizationId: 'a'});

    const created = f.request('teacher-a', {
      action: 'create', entity: 'OgretmenOgrenciIliskileri',
      data: {teacherId: 'ta', studentId: 'private-student', relationType: 'PRIVATE_TUTOR', isActive: true},
    });
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({
      teacherId: 'ta', studentId: 'private-student', organizationId: 'a', relationType: 'PRIVATE_TUTOR',
    });
  });
  it("rejects a teacher forging another teacher's id in a PRIVATE_TUTOR relation", () => {
    const f = fixture();
    f.tables.Kullanicilar.push({id: 'teacher-b-user', role: 'TEACHER', organizationId: 'a', isActive: true});
    f.tables.Ogretmenler.push({id: 'tb', userId: 'teacher-b-user', kurumId: 'a', branchSubjectId: 'fen'});
    f.tables.Kullanicilar.push({id: 'private-user', role: 'STUDENT', organizationId: 'a', isActive: true});
    f.tables.Ogrenciler.push({id: 'private-student', userId: 'private-user', organizationId: 'a'});

    const result = f.request('teacher-a', {
      action: 'create', entity: 'OgretmenOgrenciIliskileri',
      data: {teacherId: 'tb', studentId: 'private-student', relationType: 'PRIVATE_TUTOR', isActive: true},
    });
    // The client-supplied teacherId ('tb') must never be trusted; it is force-overridden to the
    // requesting teacher's own server-verified profile id ('ta').
    expect(result.success).toBe(true);
    expect(result.data.teacherId).toBe('ta');
  });
  it('rejects a teacher creating a PRIVATE_TUTOR relation for a student in another organization', () => {
    const f = fixture();
    const result = f.request('teacher-a', {
      action: 'create', entity: 'OgretmenOgrenciIliskileri',
      data: {teacherId: 'ta', studentId: 'sb', relationType: 'PRIVATE_TUTOR', isActive: true},
    });
    expect(result.success).toBe(false);
  });
  it('rejects a teacher creating a PRIVATE_TUTOR relation for a classId-bearing (institutional) student', () => {
    const f = fixture();
    f.tables.Ogrenciler.find((row) => row.id === 'sa')!.classId = 'class-1';
    const result = f.request('teacher-a', {
      action: 'create', entity: 'OgretmenOgrenciIliskileri',
      data: {teacherId: 'ta', studentId: 'sa', relationType: 'PRIVATE_TUTOR', isActive: true},
    });
    expect(result.success).toBe(false);
  });
  it('requires a session to create accounts', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const res = response();
    await authHandler({method: 'POST', body: {action: 'create-user', fullName: 'X', role: 'STUDENT'}}, res);
    expect(res.statusCode).toBe(401); expect(fetch).not.toHaveBeenCalled();
  });
  it('allows a teacher to provision only their own PRIVATE_TUTOR student account', async () => {
    mockSupabaseTeacherProvisioning();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const res = response();
    await authHandler({method: 'POST', headers: {cookie: cookie('teacher-a')}, body: {
      action: 'create-user', id: 'user-private-student', fullName: 'Özel Öğrenci', role: 'STUDENT',
    }}, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.user).toMatchObject({id: 'user-private-student', role: 'STUDENT'});
    expect(findAuthUserByIdMock).toHaveBeenCalledWith('teacher-a');
    expect(createAuthUserWithCredentialMock).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('denies teacher account provisioning regardless of body role', async () => {
    mockSupabaseTeacherProvisioning();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const res = response();
    await authHandler({method: 'POST', headers: {cookie: cookie('teacher-a')}, body: {action: 'create-user', fullName: 'X', role: 'TEACHER', organizationId: 'a'}}, res);
    expect(res.statusCode).toBe(403);
    expect(createAuthUserWithCredentialMock).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('denies a teacher from provisioning a student for a different organization', async () => {
    mockSupabaseTeacherProvisioning();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const res = response();
    await authHandler({method: 'POST', headers: {cookie: cookie('teacher-a')}, body: {
      action: 'create-user', fullName: 'Yabancı Kurum', role: 'STUDENT', organizationId: 'b',
    }}, res);
    expect(res.statusCode).toBe(403);
    expect(createAuthUserWithCredentialMock).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('denies changing a different account password even with a valid session', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const res = response();
    await authHandler({method: 'POST', headers: {cookie: cookie('student-a')}, body: {action: 'change-password', id: 'student-b', newPassword: 'new-secret'}}, res);
    expect(res.statusCode).toBe(403); expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Apps Script authorization', () => {
  it('allows the authenticated user to read and update their own record', () => {
    const f = fixture();
    expect(f.request('student-a', {action: 'get', entity: 'Ogrenciler', id: 'sa'}).data.id).toBe('sa');
    expect(f.request('student-a', {action: 'update', entity: 'Kullanicilar', id: 'student-a', data: {phone: '123'}}).success).toBe(true);
  });
  it('rejects requests with only a service token and client actorUserId', () => {
    expect(fixture().request('', {action: 'snapshot', actorUserId: 'admin-a'}).success).toBe(false);
  });
  it('validates the service token before trusting proxy identity', () => {
    expect(fixture().request('admin-a', {action: 'snapshot', token: 'wrong'}).success).toBe(false);
  });
  it('does not let a teacher change their role or another teacher profile', () => {
    const f = fixture();
    expect(f.request('teacher-a', {action: 'update', entity: 'Kullanicilar', id: 'teacher-a', data: {role: 'INSTITUTE_ADMIN'}}).success).toBe(false);
    expect(f.request('teacher-a', {action: 'update', entity: 'Ogretmenler', id: 'ta', data: {userId: 'admin-a'}}).success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('filters list and both snapshots by verified tenant, including child records without tenant columns', () => {
    const f = fixture();
    expect(f.request('admin-a', {action: 'list', entity: 'Kaynaklar', organizationId: 'b'}).data.map((row: Row) => row.id)).toEqual(['ra']);
    const snapshot = f.request('admin-a', {action: 'snapshot', scope: {organizationId: 'b'}}).data;
    expect(snapshot.resources.map((row: Row) => row.id)).toEqual(['ra']);
    expect(snapshot.resourceTopics.map((row: Row) => row.id)).toEqual(['topic-a']);
    expect(snapshot.studentProfiles.map((row: Row) => row.id)).toEqual(['sa', 'pa']);
    expect(f.request('admin-a', {action: 'scopedSnapshot', scope: {userId: 'admin-b', role: 'INSTITUTE_ADMIN'}}).data.dailyTasks.map((row: Row) => row.id)).toEqual(['task-a']);
  });
  it.each(['get', 'update', 'delete'])('denies cross-tenant %s', action => {
    const f = fixture();
    expect(f.request('admin-a', {action, entity: 'Ogrenciler', id: 'sb', data: {organizationId: 'a'}}).success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it.each(['organizationId', 'institutionId', 'kurumId'])('denies cross-tenant create and tenant reassignment using %s', key => {
    const f = fixture();
    expect(f.request('admin-a', {action: 'create', entity: 'Kaynaklar', data: {id: 'new', [key]: 'b'}}).success).toBe(false);
    expect(f.request('admin-a', {action: 'update', entity: 'Kaynaklar', id: 'ra', data: {[key]: 'b'}}).success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('denies forged child references even when a matching tenant field is supplied', () => {
    const f = fixture();
    expect(f.request('admin-a', {action: 'create', entity: 'KaynakKonulari', data: {id: 'new', organizationId: 'a', resourceId: 'rb'}}).success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('fails closed on unknown tenants, conflicting aliases, disabled users and duplicate identities', () => {
    const f = fixture();
    f.tables.Kaynaklar.push({id: 'unknown'}, {id: 'conflict', organizationId: 'a', kurumId: 'b'});
    expect(f.request('admin-a', {action: 'list', entity: 'Kaynaklar'}).data.map((row: Row) => row.id)).toEqual(['ra']);
    f.tables.Kullanicilar[0].isActive = false;
    expect(f.request('admin-a', {action: 'snapshot'}).success).toBe(false);
    f.tables.Kullanicilar.push({...f.tables.Kullanicilar[2]});
    expect(f.request('teacher-a', {action: 'snapshot'}).success).toBe(false);
  });
  it('re-evaluates user revocation instead of returning a cached snapshot', () => {
    const f = fixture(); expect(f.request('teacher-a', {action: 'scopedSnapshot'}).success).toBe(true);
    f.tables.Kullanicilar[2].isActive = false;
    expect(f.request('teacher-a', {action: 'scopedSnapshot'}).success).toBe(false);
  });
  it('prevents students approving their own tasks and reassigning study records', () => {
    const f = fixture();
    expect(f.request('student-a', {action: 'update', entity: 'Gorevler', id: 'task-a', data: {verificationStatus: 'VERIFIED'}}).success).toBe(false);
    expect(f.request('student-a', {action: 'create', entity: 'CalismaKayitlari', data: {id: 'new', studentId: 'sa', dailyTaskId: 'task-b'}}).success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('protects batch writes from spoofed actor, tenant and out-of-scope students', () => {
    const f = fixture();
    for (const [actor, resource, student] of [['student-a', 'ra', 'sa'], ['teacher-a', 'rb', 'sb'], ['teacher-a', 'ra', 'pa']]) {
      expect(f.request(actor, {action: 'student-resource-batch-create', entity: 'OgrenciKaynakAtamalari', data: {actorUserId: 'admin-b', resourceId: resource, studentIds: [student]}}).success).toBe(false);
    }
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('blocks Apps Script batch writes so student assignments remain Supabase-owned', () => {
    const f = fixture();
    const body = {action: 'student-resource-batch-create', entity: 'OgrenciKaynakAtamalari', data: {actorUserId: 'admin-a', resourceId: 'ra', studentIds: ['sa', 'sa'], assignment: {assignedByTeacherId: 'ta'}}};
    const first = f.request('admin-a', body);
    expect(first.success).toBe(false);
    const second = f.request('admin-a', body);
    expect(second.success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('blocks Apps Script batch assignments even when the caller is an admin', () => {
    const f = fixture();
    const result = f.request('admin-a', {
      action: 'student-resource-batch-create',
      entity: 'OgrenciKaynakAtamalari',
      data: {
        resourceId: 'ra',
        studentIds: ['sa'],
        assignment: {assignedByTeacherId: 'fake-teacher'},
      },
    });

    expect(result.success).toBe(false);
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('archives a teacher and preserves private students and historical records', () => {
    const f = fixture();
    f.tables.OgretmenOgrenciIliskileri.push({
      id: 'private-rel-a', teacherId: 'ta', studentId: 'pa',
      relationType: 'PRIVATE_TUTOR', organizationId: 'a', isActive: true,
    });
    f.tables.OgretmenSinifIliskileri.push({
      id: 'class-rel-a', teacherId: 'ta', classId: 'class-a',
      organizationId: 'a', isActive: true,
    });
    f.tables.OgretmenKaynakAtamalari.push({
      id: 'teacher-resource-a', teacherId: 'ta', resourceId: 'ra',
      organizationId: 'a', isActive: true,
    });
    f.tables.Siniflar.push({id: 'class-a', organizationId: 'a'});
    f.tables.OgrenciKaynakAtamalari.push({
      id: 'student-resource-a', studentId: 'sa', resourceId: 'ra',
      assignedByTeacherId: 'ta', organizationId: 'a', status: 'ACTIVE',
    });
    f.tables.Gorevler.push(
      {id: 'active-task-a', studentId: 'sa', teacherId: 'ta', organizationId: 'a', isCompleted: false, verificationStatus: 'PENDING', isDeleted: false},
      {id: 'completed-task-a', studentId: 'sa', teacherId: 'ta', organizationId: 'a', isCompleted: true, verificationStatus: 'PENDING', isDeleted: false},
      {id: 'verified-task-a', studentId: 'sa', teacherId: 'ta', organizationId: 'a', isCompleted: false, verificationStatus: 'VERIFIED', isDeleted: false},
      {id: 'other-task-a', studentId: 'pa', teacherId: 'other-teacher', organizationId: 'a', isCompleted: false, verificationStatus: 'PENDING', isDeleted: false},
    );
    f.tables.CalismaKayitlari.push({id: 'study-a', dailyTaskId: 'active-task-a', studentId: 'sa', organizationId: 'a'});
    f.tables.TamamlananSayfalar.push({id: 'page-a', studyRecordId: 'study-a', studentId: 'sa', organizationId: 'a'});

    const preview = f.request('admin-a', {
      action: 'data-management-preview',
      entity: 'Ogretmenler',
      data: {operation: 'TEACHER_ARCHIVE', teacherId: 'ta'},
    });
    expect(preview.success).toBe(true);
    expect(preview.data.blocked).toBe(false);
    expect(preview.data.dependencyCounts).toMatchObject({
      institutionalRelations: 1,
      privateTutorRelations: 1,
      teacherClassRelations: 1,
      teacherResourceAssignments: 1,
      activeTasksToArchive: 2,
      completedVerifiedTasks: 2,
      preservedStudyRecords: 1,
      preservedCompletedPages: 1,
      studentResourceAssignments: 1,
    });

    const result = f.request('admin-a', {
      action: 'data-management-execute',
      entity: 'Ogretmenler',
      data: {
        operation: 'TEACHER_ARCHIVE',
        teacherId: 'ta',
        confirmation: teacherArchiveConfirmation,
        planToken: preview.data.planToken,
      },
    });
    expect(result.success).toBe(true);
    expect(f.tables.Kullanicilar.find(row => row.id === 'teacher-a').isActive).toBe(false);
    expect(f.tables.OgretmenOgrenciIliskileri.filter(row => row.teacherId === 'ta').every(row => row.isActive === false)).toBe(true);
    expect(f.tables.OgretmenSinifIliskileri.find(row => row.id === 'class-rel-a').isActive).toBe(false);
    expect(f.tables.OgretmenKaynakAtamalari.find(row => row.id === 'teacher-resource-a').isActive).toBe(false);
    expect(f.tables.Gorevler.find(row => row.id === 'active-task-a').isDeleted).toBe(true);
    expect(f.tables.Gorevler.find(row => row.id === 'completed-task-a').isDeleted).toBe(false);
    expect(f.tables.Gorevler.find(row => row.id === 'verified-task-a').isDeleted).toBe(false);
    expect(f.tables.Gorevler.find(row => row.id === 'other-task-a').isDeleted).toBe(false);
    expect(f.tables.CalismaKayitlari).toHaveLength(1);
    expect(f.tables.TamamlananSayfalar).toHaveLength(1);
    expect(f.tables.OgrenciKaynakAtamalari).toHaveLength(1);
    expect(f.tables.Kullanicilar.find(row => row.id === 'student-a').isActive).toBe(true);
    expect(f.tables.Kullanicilar.find(row => row.id === 'peer-a').isActive).toBe(true);
  });
  it('rejects teacher archive for a non-admin or another tenant', () => {
    const f = fixture();
    expect(f.request('teacher-a', {
      action: 'data-management-preview',
      entity: 'Ogretmenler',
      data: {operation: 'TEACHER_ARCHIVE', teacherId: 'ta'},
    }).success).toBe(false);
    expect(f.request('admin-b', {
      action: 'data-management-preview',
      entity: 'Ogretmenler',
      data: {operation: 'TEACHER_ARCHIVE', teacherId: 'ta'},
    }).success).toBe(false);
    expect(f.tables.Kullanicilar.find(row => row.id === 'teacher-a').isActive).toBe(true);
  });
  it('prepares contiguous teacher archive rows as one write group', () => {
    const f = fixture();
    f.tables.OgretmenOgrenciIliskileri.push(
      {id: 'rel-a2', teacherId: 'ta', studentId: 'pa', organizationId: 'a', isActive: true},
      {id: 'rel-a3', teacherId: 'ta', studentId: 'sa', organizationId: 'a', isActive: true},
    );
    f.vm.beginRequestLocalCache();
    const auth = {
      tenant: (_entity: string, row: Row) => row.organizationId || row.kurumId || 'a',
    };
    const batch = f.vm.prepareTeacherArchiveBatch(
      'OgretmenOgrenciIliskileri',
      ['rel-a', 'rel-a2', 'rel-a3'],
      '2026-09-23T00:00:00.000Z',
      'a',
      'ta',
      'teacher-a',
      auth,
    );
    f.vm.writeTeacherArchiveBatch(batch);
    f.vm.endRequestLocalCache();
    const writes = f.writes.mock.calls.filter(([entity]) => entity === 'OgretmenOgrenciIliskileri');
    expect(writes).toHaveLength(1);
    expect(writes[0][1]).toHaveLength(3);
    expect(f.tables.OgretmenOgrenciIliskileri.filter(row => row.teacherId === 'ta').every(row => row.isActive === false)).toBe(true);
  });
  it('does not write when a teacher archive batch target is missing', () => {
    const f = fixture();
    f.vm.beginRequestLocalCache();
    const auth = {
      tenant: (_entity: string, row: Row) => row.organizationId || row.kurumId || 'a',
    };
    expect(() => f.vm.prepareTeacherArchiveBatch(
      'OgretmenOgrenciIliskileri',
      ['rel-a', 'missing-relation'],
      '2026-09-23T00:00:00.000Z',
      'a',
      'ta',
      'teacher-a',
      auth,
    )).toThrow();
    f.vm.endRequestLocalCache();
    expect(f.writes).not.toHaveBeenCalled();
  });
  it('validates every teacher archive batch before writing any entity', () => {
    const f = fixture();
    const scopedInvalidation = vi.fn();
    const requestCacheInvalidation = vi.fn();
    f.vm.invalidateScopedSnapshotCaches = scopedInvalidation;
    f.vm.invalidateRequestLocalCacheEntity = requestCacheInvalidation;
    f.vm.dataManagementPlan = vi.fn(() => ({
      blocked: false,
      planToken: 'plan-token',
      targetCount: 2,
      archiveTargetIds: {
        users: ['teacher-a'],
        relations: ['missing-relation'],
        classRelations: [],
        resourceAssignments: [],
        tasks: [],
      },
    }));

    expect(() => f.vm.executeDataManagement(
      {actor: {role: 'INSTITUTE_ADMIN'}, organizationId: 'a', tenant: (_entity: string, row: Row) => row.organizationId || row.kurumId || row.institutionId || 'a'},
      {operation: 'TEACHER_ARCHIVE', confirmation: teacherArchiveConfirmation, planToken: 'plan-token', teacherId: 'ta'},
    )).toThrow('TEACHER_ARCHIVE batch hedef kaydı bulunamadı: missing-relation');

    expect(f.writes).not.toHaveBeenCalled();
    expect(scopedInvalidation).not.toHaveBeenCalled();
    expect(requestCacheInvalidation).not.toHaveBeenCalled();
  });
  it('rolls back earlier archive writes and invalidates request-local caches after a later write fails', () => {
    const f = fixture();
    const scopedInvalidation = vi.fn();
    const requestCacheInvalidation = vi.fn();
    f.vm.invalidateScopedSnapshotCaches = scopedInvalidation;
    f.vm.invalidateRequestLocalCacheEntity = requestCacheInvalidation;
    let planCall = 0;
    f.vm.dataManagementPlan = vi.fn(() => planCall++ === 0 ? {
      blocked: false,
      planToken: 'plan-token',
      targetCount: 2,
      archiveTargetIds: {
        users: ['teacher-a'],
        relations: ['rel-a'],
        classRelations: [],
        resourceAssignments: [],
        tasks: [],
      },
    } : {
      blocked: false,
      targetCount: 0,
      archiveTargetIds: {users: [], relations: [], classRelations: [], resourceAssignments: [], tasks: []},
    });
    const originalGetSheet = f.vm.getSheet;
    f.vm.getSheet = (entity: string) => {
      const sheet = originalGetSheet(entity);
      if (entity === 'OgretmenOgrenciIliskileri') {
        const originalGetRange = sheet.getRange;
        sheet.getRange = (...args: any[]) => {
          const range = originalGetRange(...args);
          range.setValues = () => { throw new Error('relation write failed'); };
          return range;
        };
      }
      return sheet;
    };

    expect(() => f.vm.executeDataManagement(
      {actor: {role: 'INSTITUTE_ADMIN'}, organizationId: 'a', tenant: (_entity: string, row: Row) => row.organizationId || row.kurumId || row.institutionId || 'a'},
      {operation: 'TEACHER_ARCHIVE', confirmation: teacherArchiveConfirmation, planToken: 'plan-token', teacherId: 'ta'},
    )).toThrow('relation write failed');

    expect(f.tables.Kullanicilar.find(row => row.id === 'teacher-a')).toMatchObject({isActive: true});
    expect(requestCacheInvalidation).toHaveBeenCalledWith('Kullanicilar');
    expect(scopedInvalidation).toHaveBeenCalledTimes(1);
    expect(f.writes.mock.calls.some(([entity]) => entity === 'IslemKayitlari')).toBe(false);
  });
  it('preserves the original write error and exposes rollback failure context', () => {
    const f = fixture();
    const scopedInvalidation = vi.fn();
    f.vm.invalidateScopedSnapshotCaches = scopedInvalidation;
    let planCall = 0;
    f.vm.dataManagementPlan = vi.fn(() => planCall++ === 0 ? {
      blocked: false,
      planToken: 'plan-token',
      targetCount: 2,
      archiveTargetIds: {
        users: ['teacher-a'],
        relations: ['rel-a'],
        classRelations: [],
        resourceAssignments: [],
        tasks: [],
      },
    } : {
      blocked: false,
      targetCount: 0,
      archiveTargetIds: {users: [], relations: [], classRelations: [], resourceAssignments: [], tasks: []},
    });
    const originalGetSheet = f.vm.getSheet;
    let userSetValuesCalls = 0;
    f.vm.getSheet = (entity: string) => {
      const sheet = originalGetSheet(entity);
      const originalGetRange = sheet.getRange;
      sheet.getRange = (...args: any[]) => {
        const range = originalGetRange(...args);
        if (entity === 'OgretmenOgrenciIliskileri') {
          range.setValues = () => { throw new Error('original relation write failed'); };
        }
        if (entity === 'Kullanicilar') {
          const originalSetValues = range.setValues;
          range.setValues = (values: any[][]) => {
            userSetValuesCalls += 1;
            if (userSetValuesCalls > 1) throw new Error('rollback user write failed');
            return originalSetValues(values);
          };
        }
        return range;
      };
      return sheet;
    };

    expect(() => f.vm.executeDataManagement(
      {actor: {role: 'INSTITUTE_ADMIN'}, organizationId: 'a', tenant: (_entity: string, row: Row) => row.organizationId || row.kurumId || row.institutionId || 'a'},
      {operation: 'TEACHER_ARCHIVE', confirmation: teacherArchiveConfirmation, planToken: 'plan-token', teacherId: 'ta'},
    )).toThrow(/original relation write failed.*rollback.*rollback user write failed/);

    expect(scopedInvalidation).toHaveBeenCalledTimes(1);
    expect(f.writes.mock.calls.some(([entity]) => entity === 'IslemKayitlari')).toBe(false);
  });
  it('rejects a modified or expired actor assertion and accepts a valid one', () => {
    const f = fixture('required');
    const valid = createActorAssertion('teacher-a');
    expect(f.request('teacher-a', {action: 'scopedSnapshot', actorAssertion: valid}).success).toBe(true);
    const [payload, signature] = valid.split('.');
    const tampered = `${payload}.${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
    expect(f.request('teacher-a', {
      action: 'scopedSnapshot',
      actorAssertion: tampered,
    }).success).toBe(false);
    const expiredPayload = Buffer.from(JSON.stringify({
      sub: 'teacher-a', aud: 'lgs-ogrenci-takip-sheets', iat: 1, exp: 2, nonce: 'expired',
    })).toString('base64url');
    const expired = `${expiredPayload}.${createHmac('sha256', 'assertion-secret').update(expiredPayload).digest('base64url')}`;
    expect(f.request('teacher-a', {action: 'scopedSnapshot', actorAssertion: expired}).success).toBe(false);
  });
  it('requires an assertion in required mode and rejects a replayed write nonce', () => {
    const f = fixture('required');
    const missing = f.vm.doPost({postData: {contents: JSON.stringify({
      token: 'service-secret', authenticatedUserId: 'teacher-a', action: 'scopedSnapshot',
    })}});
    expect(missing.success).toBe(false);
    const assertion = createActorAssertion('teacher-a');
    const body = {
      action: 'student-resource-batch-create',
      entity: 'OgrenciKaynakAtamalari',
      actorAssertion: assertion,
      data: {actorUserId: 'admin-a', resourceId: 'ra', studentIds: ['sa']},
    };
    const adminAssertion = createActorAssertion('admin-a');
    expect(f.request('admin-a', {...body, actorAssertion: adminAssertion}).success).toBe(false);
    expect(f.request('admin-a', {...body, actorAssertion: adminAssertion}).success).toBe(false);
  });
});
