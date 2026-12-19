import {getSupabaseServerClient} from './supabase.js';

export type CreateAuthSessionInput = {
  sessionId: string;
  userId: string;
  expiresAt: string;
};

export class SupabaseAuthSessionsRepositoryError extends Error {
  constructor() {
    super('Supabase authentication session operation failed.');
    this.name = 'SupabaseAuthSessionsRepositoryError';
  }
}

export async function createAuthSession(input: CreateAuthSessionInput): Promise<void> {
  try {
    const client = getSupabaseServerClient();
    const now = new Date().toISOString();
    const {error: cleanupError} = await client
      .from('auth_sessions')
      .delete()
      .lt('expires_at', now);
    if (cleanupError) throw new SupabaseAuthSessionsRepositoryError();

    const {error} = await client
      .from('auth_sessions')
      .insert({
        session_id: input.sessionId,
        user_id: input.userId,
        expires_at: input.expiresAt,
      });
    if (error) throw new SupabaseAuthSessionsRepositoryError();
  } catch {
    throw new SupabaseAuthSessionsRepositoryError();
  }
}

export async function isAuthSessionActive(sessionId: string, userId: string): Promise<boolean> {
  try {
    const {data, error} = await getSupabaseServerClient()
      .from('auth_sessions')
      .select('session_id')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (error) throw new SupabaseAuthSessionsRepositoryError();
    if (data === null) return false;
    if (
      typeof data !== 'object'
      || Array.isArray(data)
      || (data as {session_id?: unknown}).session_id !== sessionId
    ) {
      throw new SupabaseAuthSessionsRepositoryError();
    }
    return true;
  } catch {
    throw new SupabaseAuthSessionsRepositoryError();
  }
}

export async function revokeAuthSession(sessionId: string, userId: string): Promise<void> {
  try {
    const {error} = await getSupabaseServerClient()
      .from('auth_sessions')
      .update({revoked_at: new Date().toISOString()})
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .is('revoked_at', null);
    if (error) throw new SupabaseAuthSessionsRepositoryError();
  } catch {
    throw new SupabaseAuthSessionsRepositoryError();
  }
}
