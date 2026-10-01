import type {Class} from '../../src/types.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

export class ClassCreationError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 = 400) {
    super(message);
    this.name = 'ClassCreationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export type CreateSupabaseClassInput = {
  name: string;
  gradeLevel: number;
  academicYear: string;
};

function canonicalClassName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

export async function createSupabaseClass(
  sessionUserId: string,
  input: CreateSupabaseClassInput,
): Promise<Class> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const name = input.name?.trim();
  const academicYear = input.academicYear?.trim();
  if (!name) throw new ClassCreationError('name is required.');
  if (!academicYear) throw new ClassCreationError('academicYear is required.');
  if (!Number.isInteger(input.gradeLevel) || input.gradeLevel <= 0) {
    throw new ClassCreationError('gradeLevel must be a positive integer.');
  }

  const canonicalName = canonicalClassName(name);
  const {data: existingClasses, error: existingClassesError} = await getSupabaseServerClient()
    .from('classes')
    .select('id,name')
    .eq('organization_id', actor.organizationId)
    .eq('academic_year', academicYear);
  if (existingClassesError || !Array.isArray(existingClasses)) {
    throw new Error('Class duplicate check failed.');
  }
  if (existingClasses.some((existing) => isRecord(existing)
    && typeof existing.name === 'string'
    && canonicalClassName(existing.name) === canonicalName)) {
    throw new ClassCreationError('A class with this name already exists for the academic year.', 409);
  }

  const classId = `class-${crypto.randomUUID()}`;
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .insert({
      id: classId,
      organization_id: actor.organizationId,
      name,
      grade_level: input.gradeLevel,
      academic_year: academicYear,
      is_active: true,
    })
    .select('id,organization_id,name,grade_level,academic_year,is_active')
    .single();
  if (error || !isRecord(data)
    || data.id !== classId
    || data.organization_id !== actor.organizationId
    || data.name !== name
    || data.grade_level !== input.gradeLevel
    || data.academic_year !== academicYear
    || data.is_active !== true) {
    throw new Error('Class creation failed.');
  }

  return {
    id: data.id,
    organizationId: data.organization_id,
    name: data.name,
    gradeLevel: data.grade_level,
    academicYear: data.academic_year,
    isActive: true,
  };
}

export async function readShadowClasses(): Promise<Class[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .select('id,organization_id,name,grade_level,academic_year,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) throw new Error('Classes read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    gradeLevel: row.grade_level ?? 0,
    academicYear: row.academic_year ?? '',
  }));
}
