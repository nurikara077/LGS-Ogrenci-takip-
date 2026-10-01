import type {Class} from '../../src/types.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

export class ClassCreationError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 = 400) {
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
  academicYear?: string;
};

// `academicYear` has no backing column in the production `classes` table today;
// it is accepted for API/type compatibility and echoed back, never persisted.
export async function createSupabaseClass(
  sessionUserId: string,
  input: CreateSupabaseClassInput,
): Promise<Class> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const name = input.name?.trim();
  if (!name) throw new ClassCreationError('name is required.');
  if (!Number.isInteger(input.gradeLevel) || input.gradeLevel <= 0) {
    throw new ClassCreationError('gradeLevel must be a positive integer.');
  }

  const classId = `class-${crypto.randomUUID()}`;
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .insert({
      id: classId,
      organization_id: actor.organizationId,
      name,
      grade_level: input.gradeLevel,
      is_active: true,
    })
    .select('id,organization_id,name,grade_level,is_active')
    .single();
  if (error || !isRecord(data)
    || data.id !== classId
    || data.organization_id !== actor.organizationId
    || data.name !== name
    || data.grade_level !== input.gradeLevel
    || data.is_active !== true) {
    throw new Error('Class creation failed.');
  }

  return {
    id: data.id,
    organizationId: data.organization_id,
    name: data.name,
    gradeLevel: data.grade_level,
    academicYear: input.academicYear?.trim() || '',
    isActive: true,
  };
}

export async function readShadowClasses(): Promise<Class[]> {
  const {data, error} = await getSupabaseServerClient()
    .from('classes')
    .select('id,organization_id,name,grade_level,is_active')
    .eq('organization_id', 'kurum-1')
    .order('id')
    .limit(100);

  if (error) throw new Error('Classes read failed.');
  return (data ?? []).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    gradeLevel: row.grade_level ?? 0,
    academicYear: '',
  }));
}
