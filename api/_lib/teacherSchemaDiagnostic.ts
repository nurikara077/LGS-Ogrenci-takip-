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

function rowColumns(value: unknown, nestedKey?: string): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.keys(value).filter((key) => key !== nestedKey).sort();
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
  const [teachers, teacherProfiles, users] = await Promise.all([
    inspectTeachers(actor.organizationId),
    inspectTeacherProfiles(actor.organizationId),
    inspectUsers(actor.organizationId),
  ]);
  return {
    tables: {teachers, teacher_profiles: teacherProfiles, users},
    userLink: {profileField: 'user_id', userField: 'id'},
    tenantField: 'organization_id',
  };
}
