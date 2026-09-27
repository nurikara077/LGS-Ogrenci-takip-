import {sessionUserId} from './session.js';
import {getSupabaseServerClient} from './_lib/supabase.js';
import {runAuthCredentialMigrationPreflight} from './_lib/authCredentialMigrationPreflight.js';

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

async function isActiveAdmin(sessionId: string): Promise<boolean> {
  const {data, error} = await getSupabaseServerClient()
    .from('users')
    .select('id,organization_id,role,is_active')
    .eq('id', sessionId)
    .maybeSingle();
  if (error) throw new Error('Credential preflight actor lookup failed.');
  if (!data || data.id !== sessionId || data.is_active !== true) return false;
  if (typeof data.organization_id !== 'string' || !data.organization_id.trim()) return false;
  return data.role === 'ADMIN' || data.role === 'INSTITUTE_ADMIN';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }
  const actorId = sessionUserId(req);
  if (!actorId) return res.status(401).json({success: false, error: 'Authenticated session required.'});

  try {
    if (!(await isActiveAdmin(actorId))) {
      return res.status(403).json({success: false, error: 'Bu tanılama için ADMIN yetkisi gerekir.'});
    }
  } catch {
    return res.status(503).json({success: false, error: 'Credential preflight çalıştırılamadı.'});
  }

  try {
    return res.status(200).json(await runAuthCredentialMigrationPreflight());
  } catch {
    return res.status(503).json({success: false, error: 'Credential preflight çalıştırılamadı.'});
  }
}
