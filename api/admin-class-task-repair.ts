import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {
  approveClassTaskRepairPlan,
  executeClassTaskRepairPlan,
  previewClassTaskRepair,
  proposeClassTaskRepairPlan,
} from './_lib/classTaskRepair.js';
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
  if (!actorId || !await requireMiddleSchoolPortalAccess(req, res, actorId)) return;

  const body = isRecord(req.body) ? req.body : {};
  const action = body.action;
  if (
    action !== 'preview'
    && action !== 'propose'
    && action !== 'approve'
    && action !== 'execute'
  ) {
    return res.status(400).json({success: false, error: 'Onarım işlemi geçersiz.'});
  }

  try {
    if (action === 'preview') {
      if (body.afterTaskId !== undefined && body.afterTaskId !== null && typeof body.afterTaskId !== 'string') {
        return res.status(400).json({success: false, error: 'Önizleme sayfalama bilgisi geçersiz.'});
      }
      return res.status(200).json({
        success: true,
        data: await previewClassTaskRepair(
          actorId,
          typeof body.afterTaskId === 'string' ? body.afterTaskId : undefined,
        ),
      });
    }

    if (action === 'propose') {
      return res.status(200).json({
        success: true,
        data: await proposeClassTaskRepairPlan(actorId, body.plan),
      });
    }

    if (action === 'approve') {
      return res.status(200).json({
        success: true,
        data: await approveClassTaskRepairPlan(actorId, body.planId, body.planHash),
      });
    }

    if (body.confirmation !== 'EXECUTE_ONCE') {
      return res.status(400).json({
        success: false,
        error: 'Yürütme için açık EXECUTE_ONCE onayı gerekir.',
      });
    }

    return res.status(200).json({
      success: true,
      data: await executeClassTaskRepairPlan(actorId, body.planId, body.planHash),
    });
  } catch (error) {
    if (error instanceof SupabaseActorAuthenticationError) {
      return res.status(403).json({success: false, error: 'Bu işlem için etkin ADMIN yetkisi gerekir.'});
    }
    if (error instanceof SupabaseDailyTaskError) {
      return res.status(error.status).json({success: false, error: error.message});
    }

    console.error('ADMIN_CLASS_TASK_REPAIR_FAILED', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return res.status(503).json({success: false, error: 'Sınıf ödevi onarım işlemi tamamlanamadı.'});
  }
}
