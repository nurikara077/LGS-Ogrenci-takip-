import type {ComparableSubject} from './_lib/compareSubjects.js';
import {compareSubjects} from './_lib/compareSubjects.js';
import sheetsHandler from './sheets.js';
import {readShadowOrganization} from './_lib/supabaseOrganizationsRepository.js';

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
      body: {action: 'list', entity: 'Kurumlar'},
    }, response);
  });
}

function extractOrganizations(body: unknown): ComparableSubject[] {
  if (!body || typeof body !== 'object') return [];
  const data = (body as {data?: unknown}).data;
  if (!Array.isArray(data)) return [];
  return data.map((row) => {
    const item = row as Record<string, unknown>;
    return {
      id: String(item.id ?? item.ID ?? ''),
      name: String(item.name ?? item.ad ?? item.kurumAdi ?? ''),
      code: String(item.code ?? item.kod ?? ''),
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
    const supabaseOrganization = await readShadowOrganization();
    const result = compareSubjects(
      extractOrganizations(sheetsResponse.body),
      supabaseOrganization ? [{id: supabaseOrganization.id, name: supabaseOrganization.name, code: supabaseOrganization.code}] : [],
    );
    return res.status(200).json({success: true, scope: 'kurum-1', ...result});
  } catch {
    return res.status(503).json({success: false, error: 'Kurum karşılaştırması yapılamadı.'});
  }
}
