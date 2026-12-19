import {isTeacherPortalPreviewEnabled} from './_lib/teacherPortalPreview.js';
import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {
  listUnverifiedStudentClassMemberships,
  verifyStudentClassMembership,
} from './_lib/supabaseClassMembershipRepository.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';
import {SupabaseDailyTaskError} from './_lib/supabaseDailyTasksRepository.js';

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({success: false, error: 'Yalnızca POST istekleri desteklenir.'});
  }

  const actorId = await requireCompletedPasswordChange(req, res);
  if (!actorId) return;
  if (isTeacherPortalPreviewEnabled()) return res.status(403).json({success:false,error:'Kademe öğrenci yönetimini kullanın.'});
  if (!await requireMiddleSchoolPortalAccess(req, res, actorId)) return;
  const body = isRecord(req.body) ? req.body : {};

  try {
    if (body.action === 'list') {
      return res.status(200).json({
        success: true,
        data: await listUnverifiedStudentClassMemberships(actorId),
      });
    }
    if (body.action === 'verify') {
      return res.status(200).json({
        success: true,
        data: await verifyStudentClassMembership(actorId, body),
      });
    }
    return res.status(400).json({success: false, error: 'Öğrenci üyelik işlemi geçersiz.'});
  } catch (error) {
    if (error instanceof SupabaseActorAuthenticationError) {
      return res.status(403).json({success: false, error: 'Bu işlem için etkin ADMIN yetkisi gerekir.'});
    }
    if (error instanceof SupabaseDailyTaskError) {
      return res.status(error.status).json({success: false, error: error.message});
    }
    console.error('ADMIN_STUDENT_CLASS_MEMBERSHIP_FAILED', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return res.status(503).json({success: false, error: 'Öğrenci sınıf üyelik işlemi tamamlanamadı.'});
  }
}

