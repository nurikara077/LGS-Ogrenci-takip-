import type {ComparableClass} from './_lib/compareClasses.js';
import {compareClasses} from './_lib/compareClasses.js';
import sheetsHandler from './sheets.js';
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
      body: {action: 'list', entity: 'Siniflar'},
    }, response);
  });
}

function extractClasses(body: unknown): ComparableClass[] {
  if (!body || typeof body !== 'object') return [];
  const data = (body as {data?: unknown}).data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((row) => {
      const item = row as Record<string, unknown>;
      return String(item.organizationId ?? item.kurumId ?? item.institution_id ?? '') === 'kurum-1';
    })
    .map((row) => {
      const item = row as Record<string, unknown>;
      return {
        id: String(item.id ?? item.ID ?? ''),
        name: String(item.name ?? item.ad ?? item.sinifAdi ?? ''),
        gradeLevel: Number(item.gradeLevel ?? item.sinifSeviyesi ?? item.grade_level ?? 0),
      };
    });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }
  res.setHeader('Cache-Control', 'no-store');

  const sheetsResponse = await readSheetsResponse(req);
  if (sheetsResponse.status >= 400) {
    return res.status(sheetsResponse.status).json(sheetsResponse.body);
  }

  try {
    const result = compareClasses(
      extractClasses(sheetsResponse.body),
      (await readShadowClasses()).map(({id, name, gradeLevel}) => ({id, name, gradeLevel})),
    );
    return res.status(200).json({success: true, scope: 'kurum-1', ...result});
  } catch {
    return res.status(503).json({success: false, error: 'Sınıf karşılaştırması yapılamadı.'});
  }
}
