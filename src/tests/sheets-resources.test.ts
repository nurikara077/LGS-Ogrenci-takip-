import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {
  readResources,
  readResourceTopics,
  readSubjects,
  readTeacherProfiles,
  requireSupabaseActor,
  sessionUserId,
  listAuthorizedStudentResourceAssignments,
} = vi.hoisted(() => ({
  readResources: vi.fn(),
  readResourceTopics: vi.fn(),
  readSubjects: vi.fn(),
  readTeacherProfiles: vi.fn(),
  requireSupabaseActor: vi.fn(),
  sessionUserId: vi.fn(),
  listAuthorizedStudentResourceAssignments: vi.fn(async () => []),
}));
vi.mock('../../api/_lib/studentResourceAssignments.js', () => ({
  listAuthorizedStudentResourceAssignments,
}));
vi.mock('../../api/_lib/supabaseResourcesRepository.js', () => ({readResources}));
vi.mock('../../api/_lib/supabaseResourceTopicsRepository.js', () => ({readResourceTopics}));
vi.mock('../../api/_lib/supabaseSubjectsRepository.js', () => ({readSubjects}));
vi.mock('../../api/_lib/supabaseTeachersRepository.js', () => ({
  readTeacherProfiles,
  readTeacherDirectory: async () => ({users: [], teacherProfiles: []}),
}));
vi.mock('../../api/_lib/supabaseDirectoryRepository.js', () => ({
  readSnapshotDirectory: async () => ({users: [], studentProfiles: []}),
}));
vi.mock('../../api/_lib/supabaseClassesRepository.js', () => ({
  listSupabaseClasses: async () => [],
}));
vi.mock('../../api/_lib/supabaseOrganizationsRepository.js', () => ({
  listSupabaseOrganizations: async () => [],
}));
vi.mock('../../api/_lib/supabaseActor.js', () => ({
  requireSupabaseActor,
  withSupabaseActorRequest: <T>(operation: () => T): T => operation(),
  diagnoseSupabaseActor: vi.fn(),
  SupabaseActorAuthenticationError: class extends Error {},
}));
vi.mock('../../api/_lib/session.js', () => ({
  sessionUserId,
  sessionMatchesCredential: () => true,
}));
vi.mock('../../api/_lib/supabaseAuthRepository.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/supabaseAuthRepository.js')>();
  return {
    ...actual,
    findAuthCredentialByUserId: async (userId: string) => ({
      userId,
      passwordHash: 'test-credential-hash',
      mustChangePassword: false,
    }),
  };
});
vi.mock('../../api/_lib/classResourceAssignments.js', () => ({listClassResourceAssignments: async () => []}));
vi.mock('../../api/_lib/teacherClassRelations.js', () => ({
  listAuthorizedTeacherClassRelations: async () => null,
  teacherClassRelationsForTeacherRead: async () => [],
}));
import handler from '../../api/data.js';

function response() {
  return {status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn()};
}
const resources = [{
  id: 'supabase-resource',
  organizationId: 'org-server',
  institutionId: 'org-server',
  subjectId: 'subject-1',
  title: 'Book',
  publisher: 'Publisher',
  gradeLevel: 8,
  totalPages: 120,
  startPage: 1,
  endPage: 120,
  imageUrl: 'https://example.test/book.png',
  status: 'ACTIVE' as const,
  isArchived: false,
  isDeleted: false,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-02',
}];
const resourceTopics = [{id: 'supabase-topic', resourceId: 'supabase-resource', title: 'Chapter'}];
beforeEach(() => {
  vi.clearAllMocks();
  sessionUserId.mockReturnValue('session-user');
  readResources.mockResolvedValue(resources);
  readResourceTopics.mockResolvedValue(resourceTopics);
  readSubjects.mockResolvedValue([
    {id: 'subject-din', name: 'Din Kültürü', code: 'DIN', colorHex: '#2563EB', isCustom: false},
    {id: 'subject-fen', name: 'Fen Bilimleri', code: 'FEN', colorHex: '#2563EB', isCustom: false},
    {id: 'subject-ingilizce', name: 'İngilizce', code: 'ING', colorHex: '#2563EB', isCustom: false},
    {id: 'subject-matematik', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false},
    {id: 'subject-sosyal', name: 'Sosyal Bilgiler', code: 'SOS', colorHex: '#2563EB', isCustom: false},
    {id: 'subject-turkce', name: 'Türkçe', code: 'TUR', colorHex: '#2563EB', isCustom: false},
  ]);
  readTeacherProfiles.mockResolvedValue([]);
  listAuthorizedStudentResourceAssignments.mockResolvedValue([]);
  requireSupabaseActor.mockResolvedValue({
    id: 'session-user', organizationId: 'org-server', role: 'ADMIN', isActive: true,
  });
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
});
afterEach(() => {vi.unstubAllGlobals(); vi.unstubAllEnvs();});

describe('resources read routing', () => {
  it.each(['list', 'get'])('routes %s without Sheets configuration or requests', async (action) => {
    const res = response();
    await handler({method: 'POST', body: {action, entity: 'Kaynaklar', id: 'supabase-resource'}}, res);
    expect(readResources).toHaveBeenCalledWith('session-user', action === 'get' ? 'supabase-resource' : undefined);
    expect(res.json).toHaveBeenCalledWith({success: true, data: action === 'get' ? resources[0] : resources});
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['list', 'get'])('routes resource topics %s through Supabase', async (action) => {
    const res = response();
    await handler({method: 'POST', body: {action, entity: 'KaynakKonulari', id: 'supabase-topic'}}, res);
    expect(readResourceTopics).toHaveBeenCalledWith(
      'session-user', action === 'get' ? 'supabase-topic' : undefined,
    );
    expect(res.json).toHaveBeenCalledWith({
      success: true, data: action === 'get' ? resourceTopics[0] : resourceTopics,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('replaces resources and resource topics in the initial snapshot only', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    const data = {users: [{id: 'session-user'}], resources: [{id: 'old-sheet-resource'}],
      resourceTopics: [{id: 'old-sheet-topic'}], studentResources: [{id: 'assignment-unchanged'}]};
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data}), {headers: {'Content-Type': 'application/json'}}));
    const res = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({data: expect.objectContaining({
      resources: [expect.objectContaining({
        id: 'supabase-resource',
        title: 'Book',
        imageUrl: 'https://example.test/book.png',
      })],
      resourceTopics,
      studentResources: [],
    })}));
    expect(readResources).toHaveBeenCalledWith('session-user');
    expect(readResourceTopics).toHaveBeenCalledWith('session-user');
    expect(readSubjects).toHaveBeenCalledWith('session-user');
    expect(listAuthorizedStudentResourceAssignments).toHaveBeenCalledWith('session-user');
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({data: expect.objectContaining({
      subjects: expect.arrayContaining([
        expect.objectContaining({id: 'subject-din'}),
        expect.objectContaining({id: 'subject-fen'}),
        expect.objectContaining({id: 'subject-ingilizce'}),
        expect.objectContaining({id: 'subject-matematik'}),
        expect.objectContaining({id: 'subject-sosyal'}),
        expect.objectContaining({id: 'subject-turkce'}),
      ]),
    })}));
  });

  it('does not fall back to Sheets on a resources read error', async () => {
    readResources.mockRejectedValue(new Error('database unavailable'));
    const res = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Kaynaklar'}}, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects the snapshot instead of exposing stale Sheets resources when Supabase fails', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data: {
      users: [{id: 'session-user'}], resources: [{id: 'stale-resource'}],
    }}), {headers: {'Content-Type': 'application/json'}}));
    readResources.mockRejectedValue(new Error('Resources read failed.'));
    const res = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
  });

  it('rejects the snapshot instead of exposing stale Sheets topics when Supabase fails', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data: {
      users: [{id: 'session-user'}], resourceTopics: [{id: 'stale-topic'}],
    }}), {headers: {'Content-Type': 'application/json'}}));
    readResourceTopics.mockRejectedValue(new Error('Resource topics read failed.'));
    const res = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
  });

  it('retires generic resource writes without contacting Sheets', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data: {id: 'resource'}}),
      {headers: {'Content-Type': 'application/json'}}));
    const res = response();
    await handler({method: 'POST', body: {action: 'update', entity: 'Kaynaklar', id: 'resource', data: {title: 'Book'}}}, res);
    expect(res.status).toHaveBeenCalledWith(410);
    expect(fetch).not.toHaveBeenCalled();
    expect(readResources).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated resource reads', async () => {
    sessionUserId.mockReturnValue(undefined);
    const res = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Kaynaklar'}}, res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(readResources).not.toHaveBeenCalled();
  });
});
