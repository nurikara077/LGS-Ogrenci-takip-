
import type {DataManagementPreview, DataManagementResult} from '../../src/types.js';

export class TeacherPasswordResetError extends Error {
  constructor(message: string, readonly statusCode: 403 | 400 | 404 | 409 | 502) {
    super(message);
    this.name = 'TeacherPasswordResetError';
  }
}


export async function previewTeacherPasswordReset(
  sessionUserId: string,
  teacherId: string,
): Promise<DataManagementPreview> {
  throw new TeacherPasswordResetError('Use school account management.', 403);
}

export async function executeTeacherPasswordReset(
  sessionUserId: string,
  teacherId: string,
  confirmation: string,
  planToken: string,
): Promise<DataManagementResult> {
  throw new TeacherPasswordResetError('Use school account management.', 403);
}
