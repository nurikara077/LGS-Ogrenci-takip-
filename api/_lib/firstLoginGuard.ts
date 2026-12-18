import {findMustChangePasswordByUserId} from './supabaseAuthRepository.js';
import {verifiedPortalSessionUserId} from './portalSession.js';

type VercelRequest = {headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

export async function requireCompletedPasswordChange(
  req: VercelRequest,
  res: VercelResponse,
): Promise<string | undefined> {
  try {
  const userId = await verifiedPortalSessionUserId(req);
  if (!userId) {
    res.status(401).json({success: false, error: 'Authenticated session required.'});
    return undefined;
  }

    const mustChangePassword = await findMustChangePasswordByUserId(userId);
    if (mustChangePassword === null) {
      res.status(401).json({success: false, error: 'Authenticated user is not valid.'});
      return undefined;
    }
    if (mustChangePassword) {
      res.status(403).json({
        success: false,
        error: 'Password change required.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
      return undefined;
    }
    return userId;
  } catch {
    res.status(503).json({success: false, error: 'Authentication state could not be verified.'});
    return undefined;
  }
}
