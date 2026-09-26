import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';

type TableDiagnostic = {
  accessible: boolean;
  count: number | null;
  columns: string[];
  error?: 'READ_FAILED';
};

export type TeacherSchemaDiagnostic = {
  tables: {
    teachers: TableDiagnostic;
    teacher_profiles: TableDiagnostic;
    users: TableDiagnostic;
  };
  teacherCount: number | null;
  teacherUserCount: number | null;
  matchedCount: number | null;
  unmatchedTeacherCount: number | null;
  tenantMismatchCount: number | null;
  userLink: {
    profileField: 'user_id';
    userField: 'id';
  };
  tenantField: 'organization_id';
};

const unavailable = (): TableDiagnostic => ({
  accessible: false,
  count: null,
  columns: [],
  error: 'READ_FAILED',
});

const MATCH_QUERY_PAGE_SIZE = 1000;
const USER_ID_BATCH_SIZE = 100;

function rowColumns(value: unknown, nestedKey?: string): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.keys(value).filter((key) => key !== nestedKey).sort();
}

type TeacherUserMatchCounts = {
  matchedCount: number | null;
  unmatchedTeacherCount: number | null;
  tenantMismatchCount: number | null;
};

type TeacherUserReference = {user_id: unknown};
type MatchedUserReference = {id: unknown; organization_id: unknown; role: unknown};

async function inspectTeacherUserMatches(organizationId: string): Promise<TeacherUserMatchCounts> {
  try {
    const supabase = getSupabaseServerClient();
    const teacherReferences: TeacherUserReference[] = [];
    for (let offset = 0; ; offset += MATCH_QUERY_PAGE_SIZE) {
      const result = await supabase.from('teachers')
        .select('user_id')
        .eq('organization_id', organizationId)
        .range(offset, offset + MATCH_QUERY_PAGE_SIZE - 1);
      if (result.error || !Array.isArray(result.data)) throw new Error('Teacher link read failed.');
      teacherReferences.push(...result.data as TeacherUserReference[]);
      if (result.data.length < MATCH_QUERY_PAGE_SIZE) break;
    }

    const teacherUserIds = [...new Set(teacherReferences
      .map((teacher) => teacher.user_id)
      .filter((userId): userId is string => typeof userId === 'string' && Boolean(userId.trim())))];
    const matchedUsers: MatchedUserReference[] = [];
    for (let offset = 0; offset < teacherUserIds.length; offset += USER_ID_BATCH_SIZE) {
      const userIds = teacherUserIds.slice(offset, offset + USER_ID_BATCH_SIZE);
      const result = await supabase.from('users')
        .select('id,organization_id,role')
        .in('id', userIds);
      if (result.error || !Array.isArray(result.data)) throw new Error('Teacher user link lookup failed.');
      matchedUsers.push(...result.data as MatchedUserReference[]);
    }

    const usersById = new Map(matchedUsers
      .filter((user): user is MatchedUserReference & {id: string} => typeof user.id === 'string')
      .map((user) => [user.id, user]));
    let matchedCount = 0;
    let unmatchedTeacherCount = 0;
    let tenantMismatchCount = 0;
    for (const teacher of teacherReferences) {
      const userId = typeof teacher.user_id === 'string' ? teacher.user_id : '';
      const user = userId ? usersById.get(userId) : undefined;
      if (user && user.organization_id !== organizationId) {
        tenantMismatchCount += 1;
      }
      if (user?.organization_id === organizationId && user.role === 'TEACHER') {
        matchedCount += 1;
      } else {
        unmatchedTeacherCount += 1;
      }
    }

    return {matchedCount, unmatchedTeacherCount, tenantMismatchCount};
  } catch {
    return {matchedCount: null, unmatchedTeacherCount: null, tenantMismatchCount: null};
  }
}

async function inspectTeachers(organizationId: string): Promise<TableDiagnostic> {
  let columns: string[] = [];
  try {
    const supabase = getSupabaseServerClient();
    const sample = await supabase.from('teachers')
      .select('*')
      .eq('organization_id', organizationId)
      .order('id')
      .limit(1);
    if (sample.error) return unavailable();
    columns = rowColumns(sample.data?.[0]);
  } catch {
    return unavailable();
  }

  try {
    const supabase = getSupabaseServerClient();
    const result = await supabase.from('teachers')
      .select('id', {count: 'exact', head: true})
      .eq('organization_id', organizationId);
    if (result.error || result.count === null) return {...unavailable(), accessible: true, columns};
    return {accessible: true, count: result.count, columns};
  } catch {
    return {...unavailable(), accessible: true, columns};
  }
}

async function inspectTeacherProfiles(organizationId: string): Promise<TableDiagnostic> {
  let columns: string[] = [];
  try {
    const supabase = getSupabaseServerClient();
    const sample = await supabase.from('teacher_profiles')
      .select('*,users!inner(organization_id)')
      .eq('users.organization_id', organizationId)
      .order('id')
      .limit(1);
    if (sample.error) return unavailable();
    columns = rowColumns(sample.data?.[0], 'users');
  } catch {
    return unavailable();
  }

  try {
    const supabase = getSupabaseServerClient();
    const result = await supabase.from('teacher_profiles')
      .select('id,users!inner(organization_id)', {count: 'exact', head: true})
      .eq('users.organization_id', organizationId);
    if (result.error || result.count === null) return {...unavailable(), accessible: true, columns};
    return {accessible: true, count: result.count, columns};
  } catch {
    return {...unavailable(), accessible: true, columns};
  }
}

async function inspectUsers(organizationId: string): Promise<TableDiagnostic> {
  let columns: string[] = [];
  try {
    const supabase = getSupabaseServerClient();
    const sample = await supabase.from('users')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('role', 'TEACHER')
      .order('id')
      .limit(1);
    if (sample.error) return unavailable();
    columns = rowColumns(sample.data?.[0]);
  } catch {
    return unavailable();
  }

  try {
    const supabase = getSupabaseServerClient();
    const result = await supabase.from('users')
      .select('id', {count: 'exact', head: true})
      .eq('organization_id', organizationId)
      .eq('role', 'TEACHER');
    if (result.error || result.count === null) return {...unavailable(), accessible: true, columns};
    return {accessible: true, count: result.count, columns};
  } catch {
    return {...unavailable(), accessible: true, columns};
  }
}

export async function diagnoseTeacherSchema(sessionUserId: string): Promise<TeacherSchemaDiagnostic> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const [teachers, teacherProfiles, users, teacherUserMatches] = await Promise.all([
    inspectTeachers(actor.organizationId),
    inspectTeacherProfiles(actor.organizationId),
    inspectUsers(actor.organizationId),
    inspectTeacherUserMatches(actor.organizationId),
  ]);
  return {
    tables: {teachers, teacher_profiles: teacherProfiles, users},
    teacherCount: teachers.accessible ? teachers.count : null,
    teacherUserCount: users.accessible ? users.count : null,
    ...teacherUserMatches,
    userLink: {profileField: 'user_id', userField: 'id'},
    tenantField: 'organization_id',
  };
}
