import {createHash} from 'node:crypto';
import type {DataManagementPreview, DataManagementResult} from '../../src/types.js';
import {hashPbkdf2Password} from './authCrypto.js';
import {
  findAuthCredentialByUserId,
  resetAuthCredentialIfUnchanged,
  type SupabaseAuthCredential,
} from './supabaseAuthRepository.js';
import {requireSupabaseAdminActor} from './supabaseActor.js';
import {getSupabaseServerClient} from './supabase.js';

export type StudentAccountOperation = 'STUDENT_DEACTIVATE' | 'STUDENT_PASSWORD_RESET';

export class StudentAccountManagementError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 | 409 | 502,
  ) {
    super(message);
    this.name = 'StudentAccountManagementError';
  }
}

type StudentAccount = {
  studentId: string;
  userId: string;
  organizationId: string;
  fullName: string;
  email: string;
  studentActive: boolean;
  userActive: boolean;
};

const EMPTY_PROTECTED_RECORDS = {
  users: 0,
  teachers: 0,
  students: 0,
  classes: 0,
  organizations: 0,
  subjects: 0,
  resources: 0,
  resourceTopics: 0,
  teacherClassRelations: 0,
  studentResourceAssignments: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requiredStudentId(value: string): string {
  const studentId = value.trim();
  if (!studentId) throw new StudentAccountManagementError('studentId is required.', 400);
  return studentId;
}

async function readStudentAccount(
  organizationId: string,
  studentIdValue: string,
): Promise<StudentAccount> {
  const studentId = requiredStudentId(studentIdValue);
  const supabase = getSupabaseServerClient();
  const {data: student, error: studentError} = await supabase
    .from('students')
    .select('id,organization_id,user_id,is_active')
    .eq('id', studentId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (studentError) throw new StudentAccountManagementError('Student account lookup failed.', 502);
  if (!isRecord(student)
    || student.id !== studentId
    || student.organization_id !== organizationId
    || typeof student.user_id !== 'string'
    || typeof student.is_active !== 'boolean') {
    throw new StudentAccountManagementError('Student was not found in the ADMIN organization.', 404);
  }

  const {data: user, error: userError} = await supabase
    .from('users')
    .select('id,organization_id,email,display_name,role,is_active')
    .eq('id', student.user_id)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (userError) throw new StudentAccountManagementError('Student user lookup failed.', 502);
  if (!isRecord(user)
    || user.id !== student.user_id
    || user.organization_id !== organizationId
    || user.role !== 'STUDENT'
    || typeof user.email !== 'string'
    || typeof user.display_name !== 'string'
    || typeof user.is_active !== 'boolean') {
    throw new StudentAccountManagementError('Student user was not found in the ADMIN organization.', 404);
  }

  return {
    studentId,
    userId: user.id,
    organizationId,
    fullName: user.display_name,
    email: user.email,
    studentActive: student.is_active,
    userActive: user.is_active,
  };
}

async function buildPreview(
  sessionUserId: string,
  operation: StudentAccountOperation,
  studentId: string,
): Promise<{preview: DataManagementPreview; credential: SupabaseAuthCredential | null}> {
  const actor = await requireSupabaseAdminActor(sessionUserId);
  const account = await readStudentAccount(actor.organizationId, studentId);
  if (!account.studentActive || !account.userActive) {
    throw new StudentAccountManagementError('Only active students can be managed here.', 409);
  }

  const credential = operation === 'STUDENT_PASSWORD_RESET'
    ? await findAuthCredentialByUserId(account.userId)
    : null;
  if (operation === 'STUDENT_PASSWORD_RESET' && !credential) {
    throw new StudentAccountManagementError('Student credential was not found.', 409);
  }

  const planToken = createHash('sha256').update([
    operation,
    actor.organizationId,
    account.studentId,
    account.userId,
    account.studentActive,
    account.userActive,
    credential?.passwordHash ?? '',
    credential?.mustChangePassword ?? '',
  ].join('|')).digest('hex');

  const preview: DataManagementPreview = {
    operation,
    organizationId: actor.organizationId,
    studentId: account.studentId,
    targetCount: operation === 'STUDENT_DEACTIVATE' ? 2 : 1,
    protectedPrivateTutorCount: 0,
    protectedRecords: EMPTY_PROTECTED_RECORDS,
    planToken,
    blocked: false,
    studentAccountEffects: {
      userId: account.userId,
      fullName: account.fullName,
      email: account.email,
      currentStatus: 'ACTIVE',
      action: operation === 'STUDENT_DEACTIVATE' ? 'DEACTIVATE' : 'RESET_PASSWORD',
      requiresPasswordChange: operation === 'STUDENT_PASSWORD_RESET',
    },
  };
  return {preview, credential};
}

export async function previewStudentAccountManagement(
  sessionUserId: string,
  operation: StudentAccountOperation,
  studentId: string,
): Promise<DataManagementPreview> {
  return (await buildPreview(sessionUserId, operation, studentId)).preview;
}

async function deactivateStudent(preview: DataManagementPreview): Promise<void> {
  const effects = preview.studentAccountEffects;
  if (!preview.studentId || !effects) {
    throw new StudentAccountManagementError('Student deactivation preview is invalid.', 409);
  }

  const supabase = getSupabaseServerClient();
  const {data: user, error: userError} = await supabase
    .from('users')
    .update({is_active: false})
    .eq('id', effects.userId)
    .eq('organization_id', preview.organizationId)
    .eq('role', 'STUDENT')
    .eq('is_active', true)
    .select('id,is_active')
    .maybeSingle();
  if (userError || !isRecord(user) || user.id !== effects.userId || user.is_active !== false) {
    throw new StudentAccountManagementError('Student user could not be deactivated.', 502);
  }

  const {data: student, error: studentError} = await supabase
    .from('students')
    .update({is_active: false})
    .eq('id', preview.studentId)
    .eq('organization_id', preview.organizationId)
    .eq('user_id', effects.userId)
    .eq('is_active', true)
    .select('id,user_id,is_active')
    .maybeSingle();
  if (!studentError && isRecord(student)
    && student.id === preview.studentId
    && student.user_id === effects.userId
    && student.is_active === false) {
    return;
  }

  const {error: rollbackError} = await supabase
    .from('users')
    .update({is_active: true})
    .eq('id', effects.userId)
    .eq('organization_id', preview.organizationId)
    .eq('role', 'STUDENT')
    .eq('is_active', false);
  if (rollbackError) {
    console.error('STUDENT_DEACTIVATION_ROLLBACK_FAILED');
  }
  throw new StudentAccountManagementError('Student profile could not be deactivated.', 502);
}

export async function executeStudentAccountManagement(
  sessionUserId: string,
  operation: StudentAccountOperation,
  studentId: string,
  confirmation: string,
  planToken: string,
): Promise<DataManagementResult> {
  const expectedConfirmation = operation === 'STUDENT_DEACTIVATE'
    ? 'ÖĞRENCİYİ PASİFE AL'
    : 'ŞİFREYİ 12345 YAP';
  if (confirmation !== expectedConfirmation) {
    throw new StudentAccountManagementError('Confirmation text is invalid.', 400);
  }

  const {preview, credential: expectedCredential} = await buildPreview(sessionUserId, operation, studentId);
  if (!planToken || planToken !== preview.planToken) {
    throw new StudentAccountManagementError('Preview is stale; request a new preview.', 409);
  }

  if (operation === 'STUDENT_DEACTIVATE') {
    await deactivateStudent(preview);
  } else {
    const userId = preview.studentAccountEffects?.userId;
    if (!userId || !expectedCredential) {
      throw new StudentAccountManagementError('Student password preview is invalid.', 409);
    }
    const updated = await resetAuthCredentialIfUnchanged(
      userId,
      expectedCredential.passwordHash,
      expectedCredential.mustChangePassword,
      hashPbkdf2Password('12345'),
    );
    if (!updated) {
      throw new StudentAccountManagementError('Preview is stale; request a new preview.', 409);
    }
  }

  return {
    ...preview,
    cleanedCount: preview.targetCount,
    residualCount: 0,
    studentAccountEffects: preview.studentAccountEffects
      ? {
        ...preview.studentAccountEffects,
        currentStatus: operation === 'STUDENT_DEACTIVATE' ? 'INACTIVE' : 'ACTIVE',
        requiresPasswordChange: operation === 'STUDENT_PASSWORD_RESET',
      }
      : undefined,
  };
}
