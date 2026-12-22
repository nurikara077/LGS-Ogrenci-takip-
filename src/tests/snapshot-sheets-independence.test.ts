import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {issueSession} from '../../api/_lib/session';
import {createFakeSupabase} from './helpers/fakeSupabase';
import {buildDirectoryTables, ORG, type DirectoryTables} from './helpers/directoryFixture';

const supabase = vi.hoisted(() => ({current: undefined as unknown}));
vi.mock('../../api/_lib/supabase.js', () => ({
  getSupabaseServerClient: () => supabase.current,
  productionSchoolPortalEnabled: () => false,
}));
// Catalogs that already come from Supabase and are unrelated to this phase.
vi.mock('../../api/_lib/supabaseResourcesRepository.js', () => ({readResources: async () => []}));
vi.mock('../../api/_lib/supabaseResourceTopicsRepository.js', () => ({readResourceTopics: async () => []}));
vi.mock('../../api/_lib/supabaseSubjectsRepository.js', () => ({readSubjects: async () => []}));
vi.mock('../../api/_lib/supabaseClassesRepository.js', () => ({listSupabaseClasses: async () => []}));
vi.mock('../../api/_lib/supabaseOrganizationsRepository.js', () => ({listSupabaseOrganizations: async () => []}));
vi.mock('../../api/_lib/studentResourceAssignments.js', () => ({listAuthorizedStudentResourceAssignments: async () => []}));
import realHandler from '../../api/data';

type MockResponse = {
  statusCode?: number;
  body?: Record<string, any>;
  status: (code: number) => MockResponse;
  json: (value: Record<string, any>) => MockResponse;
  setHeader: () => void;
};

function response(): MockResponse {
  const result = {} as MockResponse;
  result.status = (code) => { result.statusCode = code; return result; };
  result.json = (value) => { result.body = value; return result; };
  result.setHeader = () => undefined;
  return result;
}

let tables: DirectoryTables;
let queries: ReturnType<typeof createFakeSupabase>['queries'];
let fetchMock: ReturnType<typeof vi.fn>;

function install(next: DirectoryTables): void {
  tables = next;
  const fake = createFakeSupabase(next);
  queries = fake.queries;
  supabase.current = fake.client;
}

function disableAppsScript(): void {
  fetchMock = vi.fn(() => Promise.reject(new Error('retired transport unavailable')));
  vi.stubGlobal('fetch', fetchMock);
}

async function snapshotFor(userId: string): Promise<MockResponse> {
  let cookie = '';
  await issueSession({setHeader: (_name, value) => { cookie = value.split(';')[0]; }}, {id: userId});
  const result = response();
  await realHandler({method: 'POST', headers: {cookie}, body: {action: 'snapshot'}} as never, result as never);
  return result;
}

const idsOf = (items: Array<{id: string}>) => items.map((item) => item.id).sort();
const eightA = Array.from({length: 18}, (_, index) => `sp-8a-${String(index + 1).padStart(2, '0')}`);

beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_SECRET', 'unit-test-session-secret');
  vi.stubEnv('ACTOR_ASSERTION_SECRET', 'unit-test-assertion-secret');
  vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
  vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
  install(buildDirectoryTables());
  disableAppsScript();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('snapshot is independent of Supabase for users, teachers and students', () => {
  it('a Supabase-only teacher sees the class students although Sheets has no teacher, student or user rows', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', '');
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    const result = await snapshotFor('teacher-user-1');

    expect(result.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    const data = result.body!.data;
    expect(data.scope).toEqual({userId: 'teacher-user-1', role: 'TEACHER', organizationId: ORG});
    // The teacher directory is tenant-wide for every role (unchanged behavior).
    expect(idsOf(data.teacherProfiles)).toEqual(['tp-1', 'tp-2']);
    expect(data.users.find((user: {id: string}) => user.id === 'teacher-user-1')).toMatchObject({
      role: 'TEACHER', fullName: 'Nuri Kara',
    });
    expect(idsOf(data.studentProfiles)).toEqual([...eightA, 'sp-private'].sort());

    // The same derivation the teacher panel uses: active class relations -> class students.
    const taughtClassIds = new Set(data.teacherClassRelations
      .filter((relation: {teacherId: string; isActive: boolean}) => relation.teacherId === 'tp-1' && relation.isActive)
      .map((relation: {classId: string}) => relation.classId));
    expect(taughtClassIds.has('class-8a')).toBe(true);
    const classStudents = data.studentProfiles.filter((profile: {classId?: string}) =>
      profile.classId !== undefined && taughtClassIds.has(profile.classId));
    expect(classStudents.filter((profile: {classId: string}) => profile.classId === 'class-8a')).toHaveLength(18);
  });

  it('never contacts retired transport for any snapshot role', async () => {
    for (const actorId of ['teacher-user-1', 'admin-1', 'su-8b-01']) {
      const result = await snapshotFor(actorId);
      expect(result.statusCode).toBe(200);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('admin: every active student of the organization, admins as INSTITUTE_ADMIN, nothing from other tenants', async () => {
    const result = await snapshotFor('admin-1');

    expect(result.statusCode).toBe(200);
    const data = result.body!.data;
    expect(data.scope).toEqual({userId: 'admin-1', role: 'INSTITUTE_ADMIN', organizationId: ORG});
    expect(idsOf(data.studentProfiles)).toEqual([
      ...eightA, 'sp-8b-01', 'sp-released', 'sp-8c-01', 'sp-private', 'sp-private-other',
    ].sort());
    expect(data.users.find((user: {id: string}) => user.id === 'admin-1')).toMatchObject({role: 'INSTITUTE_ADMIN'});
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain('foreign');
    expect(serialized).not.toContain('admin-inactive');
    expect(idsOf(data.teacherProfiles)).toEqual(['tp-1', 'tp-2']);
  });

  it('student: only the own profile and account, never other students', async () => {
    const result = await snapshotFor('su-8b-01');

    expect(result.statusCode).toBe(200);
    const data = result.body!.data;
    expect(data.scope).toEqual({userId: 'su-8b-01', role: 'STUDENT', organizationId: ORG});
    expect(data.studentProfiles).toEqual([{id: 'sp-8b-01', userId: 'su-8b-01', classId: 'class-8b', organizationId: ORG}]);
    expect(data.users.filter((user: {role: string}) => user.role === 'STUDENT').map((user: {id: string}) => user.id))
      .toEqual(['su-8b-01']);
  });

  it('does not fall back to Sheets when Supabase returns no students: the result is simply empty', async () => {
    tables.students.rows = [];

    const result = await snapshotFor('admin-1');

    expect(result.statusCode).toBe(200);
    expect(result.body!.data.studentProfiles).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['students', 'students', {id: 'sp-bad', organization_id: ORG, user_id: 'su-bad', class_id: null, student_number: 5, phone: null, is_active: true}],
    ['users', 'users', {id: 'su-bad', organization_id: ORG, email: 'bad@example.test', display_name: 5, role: 'STUDENT', is_active: true}],
  ])('returns an explicit error and no Sheets data when the %s read is invalid', async (_label, table, badRow) => {
    tables[table as string].rows.push(badRow);

    const result = await snapshotFor('admin-1');

    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({success: false, error: 'Supabase başlangıç verisi okunamadı.'});
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('keeps Supabase scoped by organization on every directory query', async () => {
    await snapshotFor('teacher-user-1');
    const directoryTables = new Set(['students', 'teachers', 'teacher_student_relations']);
    for (const query of queries.filter((item) => directoryTables.has(item.table))) {
      expect(query.filters, query.table).toContainEqual(['organization_id', 'eq', ORG]);
    }
  });
});
