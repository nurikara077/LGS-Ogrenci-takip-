import {sessionUserId} from './session.js';
import type {ComparableTeacher} from './_lib/compareTeachers.js';
import {compareTeachers} from './_lib/compareTeachers.js';
import sheetsHandler from './sheets.js';
import {readShadowTeachers} from './_lib/supabaseTeachersRepository.js';

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

function readSheetsResponse(req: VercelRequest): Promise<{status: number; body: unknown}> {
  return new Promise((resolve) => {
    let status = 200;
    const response: VercelResponse = {
      status: (code) => {
        status = code;
        return response;
      },
      json: (body) => {
        resolve({status, body});
        return response;
      },
      setHeader: () => undefined,
    };
    void sheetsHandler({
      method: 'POST',
      headers: req.headers,
      body: {action: 'list', entity: 'Ogretmenler'},
    }, response);
  });
}

function extractTeachers(body: unknown): ComparableTeacher[] {
  if (!body || typeof body !== 'object') return [];
  const data = (body as {data?: unknown}).data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((row) => {
      const item = row as Record<string, unknown>;
      return String(item.organizationId ?? item.kurumId ?? '') === 'kurum-1';
    })
    .map((row) => {
      const item = row as Record<string, unknown>;
      return {
        id: String(item.id ?? item.ID ?? ''),
        userId: String(item.userId ?? item.kullaniciId ?? ''),
        branchSubjectId: String(item.branchSubjectId ?? item.bransDersId ?? ''),
      };
    });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }
  if (!sessionUserId(req)) {
    return res.status(401).json({success: false, error: 'Authenticated session required.'});
  }

  const sheetsResponse = await readSheetsResponse(req);
  if (sheetsResponse.status >= 400) {
    return res.status(sheetsResponse.status).json(sheetsResponse.body);
  }

  try {
    const result = compareTeachers(extractTeachers(sheetsResponse.body), await readShadowTeachers());
    return res.status(200).json({success: true, scope: 'kurum-1', ...result});
  } catch {
    return res.status(503).json({success: false, error: 'Öğretmen karşılaştırması yapılamadı.'});
  }
}
