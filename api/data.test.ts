import {describe, expect, it} from 'vitest';
import {getTaskPageLockFailureDetails} from './data.js';
import {SupabaseDailyTaskError} from './_lib/supabaseDailyTasksRepository.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';

describe('task page-lock failure diagnostics', () => {
  const sensitiveDetails = [
    'postgresql://student:secret@db.example.test:5432/postgres',
    'service_role_key=super-secret-token',
    'select * from public.tasks where student_id = ezgi-can',
    'Ezgi Can',
  ];

  it('returns only safe stage/category data and a generic message for unexpected errors', () => {
    const error = new Error(sensitiveDetails.join(' '));
    const details = getTaskPageLockFailureDetails(error, 'task_lookup');
    const serialized = JSON.stringify(details);

    expect(details).toEqual({
      log: {stage: 'task_lookup', category: 'unexpected'},
      response: {
        status: 502,
        success: false,
        message: 'Ödev geçmişi sorgusu aşamasında doğrulanamadı. Lütfen daha sonra tekrar deneyin.',
        code: 'TASK_PAGE_LOCK_LOOKUP_FAILED',
      },
    });
    for (const sensitiveDetail of sensitiveDetails) {
      expect(serialized).not.toContain(sensitiveDetail);
    }
  });

  it('does not expose a task error message or an unrecognized stage', () => {
    const error = new SupabaseDailyTaskError(sensitiveDetails.join(' '), 403);
    const details = getTaskPageLockFailureDetails(error, sensitiveDetails.join(''));
    const serialized = JSON.stringify(details);

    expect(details).toEqual({
      log: {stage: 'request_validation', category: 'request_rejected'},
      response: {
        status: 403,
        success: false,
        message: 'Ödev geçmişi için yetkiniz yok.',
        code: 'TASK_PAGE_LOCK_LOOKUP_FAILED',
      },
    });
    for (const sensitiveDetail of sensitiveDetails) {
      expect(serialized).not.toContain(sensitiveDetail);
    }
  });

  it('keeps authentication failures generic and classified', () => {
    const details = getTaskPageLockFailureDetails(
      new SupabaseActorAuthenticationError('authentication failed'),
      'actor',
    );

    expect(details).toEqual({
      log: {stage: 'actor', category: 'authentication'},
      response: {
        status: 403,
        success: false,
        message: 'Etkin bir hesapla oturum açmanız gerekiyor.',
        code: 'TASK_PAGE_LOCK_LOOKUP_FAILED',
      },
    });
  });
});
