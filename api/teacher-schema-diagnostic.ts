import {sessionUserId} from './session.js';
import {diagnoseTeacherSchema} from './_lib/teacherSchemaDiagnostic.js';
import {SupabaseActorAuthenticationError} from './_lib/supabaseActor.js';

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
  const actorId = sessionUserId(req);
  if (!actorId) return res.status(401).json({success: false, error: 'Authenticated session required.'});

  try {
    return res.status(200).json({
      success: true,
      diagnostic: await diagnoseTeacherSchema(actorId),
    });
  } catch (error) {
    if (error instanceof SupabaseActorAuthenticationError) {
      return res.status(403).json({success: false, error: 'Bu tanılama için ADMIN yetkisi gerekir.'});
    }
    return res.status(503).json({success: false, error: 'Öğretmen şema tanılaması yapılamadı.'});
  }
}
