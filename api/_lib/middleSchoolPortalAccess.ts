import {resolveEducationLevelSelection} from '../../src/utils/educationLevel.js';
import {isEducationLevelSelectionEnabled, listEducationLevelAccess} from './educationLevelAccess.js';
import {sessionEducationLevel} from './session.js';
import {requireSupabaseActor, SupabaseActorAuthenticationError} from './supabaseActor.js';

type Request = Parameters<typeof sessionEducationLevel>[0];
type Response = {status: (statusCode: number) => {json: (body: unknown) => unknown}};

export async function requireMiddleSchoolPortalAccess(req: Request, res: Response, userId: string): Promise<boolean> {
  if (!isEducationLevelSelectionEnabled()) return true;
  try {
    const actor = await requireSupabaseActor(userId);
    const levels = await listEducationLevelAccess(actor);
    const {activeLevel} = resolveEducationLevelSelection(levels, sessionEducationLevel(req));
    if (activeLevel === 'MIDDLE_SCHOOL') return true;
    if (levels.length > 1 && !activeLevel) {
      res.status(409).json({success: false, code: 'EDUCATION_LEVEL_REQUIRED', error: 'Önce kademe seçin.'});
    } else {
      res.status(403).json({success: false, error: 'Bu işlem ortaokul panelinde kullanılabilir.'});
    }
  } catch (error) {
    if (error instanceof SupabaseActorAuthenticationError) {
      res.status(401).json({success: false, error: 'Oturum kullanıcısı artık aktif değil.'});
    } else {
      res.status(503).json({success: false, error: 'Kademe yetkileri doğrulanamadı.'});
    }
  }
  return false;
}
