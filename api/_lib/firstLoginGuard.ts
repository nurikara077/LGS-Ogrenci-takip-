import {findAuthCredentialByUserId, type SupabaseAuthCredential} from './supabaseAuthRepository.js';
import {sessionMatchesCredential, sessionUserId} from './session.js';

type VercelRequest = {headers?: Record<string, string | string[] | undefined>};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

export async function requireCompletedPasswordChange(
  req: VercelRequest,
  res: VercelResponse,
): Promise<string | undefined> {
  const session = await readSessionCredential(req, res);
  if (!session) return undefined;
  if (session.credential.mustChangePassword) {
    res.status(403).json({
      success: false,
      error: 'Password change required.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    return undefined;
  }
  return session.userId;
}

export async function readSessionCredential(
  req: VercelRequest,
  res: VercelResponse,
): Promise<{userId: string; credential: SupabaseAuthCredential} | undefined> {
  const userId = sessionUserId(req);
  if (!userId) {
    res.status(401).json({success: false, error: 'Authenticated session required.'});
    return undefined;
  }

  try {
    const credential = await findAuthCredentialByUserId(userId);
    if (!credential || credential.userId !== userId || !sessionMatchesCredential(req, credential.passwordHash)) {
      res.status(401).json({success: false, error: 'Authenticated session is no longer valid.'});
      return undefined;
    }
    return {userId, credential};
  } catch {
    res.status(503).json({success: false, error: 'Authentication state could not be verified.'});
    return undefined;
  }
}
