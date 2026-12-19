import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {
  requireSupabaseAdminActor,
  SupabaseActorAuthenticationError,
} from './_lib/supabaseActor.js';

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }

  const sessionUserId = await requireCompletedPasswordChange(req, res);
  if (!sessionUserId || !await requireMiddleSchoolPortalAccess(req, res, sessionUserId)) return;

  try {
    await requireSupabaseAdminActor(sessionUserId);
  } catch (error) {
    if (error instanceof SupabaseActorAuthenticationError) {
      return res.status(403).json({success: false, error: 'Bu işlem için yetkili bir ADMIN hesabı gerekir.'});
    }

    return res.status(503).json({success: false, error: 'Bakım durumu doğrulanamadı.'});
  }

  return res.status(200).json({
    enabled: process.env.TASK_CREATION_MAINTENANCE?.trim().toLowerCase() === 'true',
  });
}
