import {createHash} from 'node:crypto';
import type {DataManagementPreview, DataManagementResult} from '../../src/types.js';
import {hashPbkdf2Password} from './authCrypto.js';
import {
  createAuthCredentialIfMissing,
  findAuthCredentialByUserId,
  resetAuthCredentialIfUnchanged,
  type SupabaseAuthCredential,
} from './supabaseAuthRepository.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

export class TeacherPasswordResetError extends Error {
  constructor(message: string, readonly statusCode: 400 | 404 | 409 | 502) {
    super(message);
    this.name = 'TeacherPasswordResetError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const EMPTY_PROTECTED_RECORDS = {
  users: 0, teachers: 0, students: 0, classes: 0, organizations: 0,
  subjects: 0, resources: 0, resourceTopics: 0, teacherClassRelations: 0,
  studentResourceAssignments: 0,
};

async function buildPreview(sessionUserId: string, teacherIdValue: string): Promise<{
  preview: DataManagementPreview;
  credential: SupabaseAuthCredential | null;
}> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const teacherId = teacherIdValue.trim();
  if (!teacherId) throw new TeacherPasswordResetError('teacherId is required.', 400);
  const supabase = getSupabaseServerClient();
  const {data: teacher, error: teacherError} = await supabase
    .from('teachers')
    .select('id,organization_id,user_id,is_active')
    .eq('id', teacherId)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (teacherError) throw new TeacherPasswordResetError('Teacher lookup failed.', 502);
  if (!isRecord(teacher)
    || teacher.id !== teacherId
    || teacher.organization_id !== actor.organizationId
    || typeof teacher.user_id !== 'string'
    || typeof teacher.is_active !== 'boolean') {
    throw new TeacherPasswordResetError('Teacher was not found in the ADMIN organization.', 404);
  }

  const {data: user, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,email,display_name,role,is_active')
    .eq('id', teacher.user_id)
    .eq('organization_id', actor.organizationId)
    .maybeSingle();
  if (userError) throw new TeacherPasswordResetError('Teacher user lookup failed.', 502);
  if (!isRecord(user)
    || user.id !== teacher.user_id
    || user.organization_id !== actor.organizationId
    || user.role !== 'TEACHER'
    || typeof user.email !== 'string'
    || typeof user.display_name !== 'string'
    || typeof user.is_active !== 'boolean') {
    throw new TeacherPasswordResetError('Teacher user was not found in the ADMIN organization.', 404);
  }
  if (!teacher.is_active || !user.is_active) {
    throw new TeacherPasswordResetError('Only active teachers can be reset.', 409);
  }

  const credential = await findAuthCredentialByUserId(user.id);
  if (credential && credential.userId !== user.id) {
    throw new TeacherPasswordResetError('Teacher credential does not match the account.', 409);
  }
  const planToken = createHash('sha256').update([
    'TEACHER_PASSWORD_RESET', actor.organizationId, teacherId, user.id,
    teacher.is_active, user.is_active, credential?.passwordHash ?? '',
    credential?.mustChangePassword ?? '',
  ].join('|')).digest('hex');

  return {
    credential,
    preview: {
      operation: 'TEACHER_PASSWORD_RESET',
      organizationId: actor.organizationId,
      teacherId,
      targetCount: 1,
      protectedPrivateTutorCount: 0,
      protectedRecords: EMPTY_PROTECTED_RECORDS,
      planToken,
      blocked: false,
      teacherAccountEffects: {
        userId: user.id,
        fullName: user.display_name,
        email: user.email,
        requiresPasswordChange: true,
      },
    },
  };
}

export async function previewTeacherPasswordReset(
  sessionUserId: string,
  teacherId: string,
): Promise<DataManagementPreview> {
  return (await buildPreview(sessionUserId, teacherId)).preview;
}

export async function executeTeacherPasswordReset(
  sessionUserId: string,
  teacherId: string,
  confirmation: string,
  planToken: string,
): Promise<DataManagementResult> {
  if (confirmation !== 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP') {
    throw new TeacherPasswordResetError('Confirmation text is invalid.', 400);
  }
  const {preview, credential} = await buildPreview(sessionUserId, teacherId);
  if (!planToken || planToken !== preview.planToken) {
    throw new TeacherPasswordResetError('Preview is stale; request a new preview.', 409);
  }
  const userId = preview.teacherAccountEffects?.userId;
  if (!userId) throw new TeacherPasswordResetError('Teacher preview is invalid.', 409);
  const passwordHash = hashPbkdf2Password('12345');
  const updated = credential
    ? await resetAuthCredentialIfUnchanged(
      userId,
      credential.passwordHash,
      credential.mustChangePassword,
      passwordHash,
    )
    : await createAuthCredentialIfMissing(userId, passwordHash);
  if (!updated) {
    throw new TeacherPasswordResetError('Preview is stale; request a new preview.', 409);
  }
  return {...preview, cleanedCount: 1, residualCount: 0};
}
