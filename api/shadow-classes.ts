import {requireCompletedPasswordChange} from './_lib/firstLoginGuard.js';
import {requireMiddleSchoolPortalAccess} from './_lib/middleSchoolPortalAccess.js';
import {readShadowClasses} from './_lib/supabaseClassesRepository.js';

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
  const actorId = await requireCompletedPasswordChange(req, res);
  if (!actorId || !await requireMiddleSchoolPortalAccess(req, res, actorId)) return;
  try {
    const data = await readShadowClasses();
    return res.status(200).json({success: true, scope: 'kurum-1', limit: 100, data});
  } catch {
    return res.status(503).json({success: false, error: 'Sınıflar okunamadı.'});
  }
}
