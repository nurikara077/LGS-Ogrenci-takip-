import {sessionUserId} from './session.js';
import {readShadowSubjects} from './_lib/supabaseSubjectsRepository.js';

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
  if (!sessionUserId(req)) {
    return res.status(401).json({success: false, error: 'Authenticated session required.'});
  }
  try {
    const data = await readShadowSubjects();
    return res.status(200).json({success: true, scope: 'kurum-1', limit: 100, data});
  } catch {
    return res.status(503).json({success: false, error: 'Dersler okunamadı.'});
  }
}
