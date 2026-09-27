import {sessionUserId} from './_lib/session.js';
import type {ComparableTeacher, ComparableTeacherUser} from './_lib/compareTeachers.js';
import {buildTeacherUserMigrationPreview, compareTeacherUserDependencies, compareTeachers} from './_lib/compareTeachers.js';
import sheetsHandler from './sheets.js';
import {readShadowTeachers} from './_lib/supabaseTeachersRepository.js';
import {readShadowUsers} from './_lib/supabaseUsersRepository.js';

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

function readSheetsResponse(req: VercelRequest, entity: string): Promise<{status: number; body: unknown}> {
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
      body: {action: 'list', entity},
    }, response);
  });
}

function extractRows(body: unknown): Record<string, unknown>[] {
  if (!body || typeof body !== 'object') return [];
  const data = (body as {data?: unknown}).data;
  return Array.isArray(data) ? data.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object') : [];
}

function extractTeachers(body: unknown): ComparableTeacher[] {
  return extractRows(body)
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

function extractUsers(body: unknown): Array<ComparableTeacherUser & {organizationId: string}> {
  return extractRows(body)
    .map((item) => ({
      id: String(item.id ?? item.ID ?? ''),
      email: String(item.email ?? item.eposta ?? ''),
      displayName: String(item.fullName ?? item.adSoyad ?? item.name ?? ''),
      role: String(item.role ?? item.rol ?? ''),
      organizationId: String(item.organizationId ?? item.kurumId ?? ''),
    }));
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

  const [teachersResponse, usersResponse] = await Promise.all([
    readSheetsResponse(req, 'Ogretmenler'),
    readSheetsResponse(req, 'Kullanicilar'),
  ]);
  if (teachersResponse.status >= 400) {
    return res.status(teachersResponse.status).json(teachersResponse.body);
  }
  if (usersResponse.status >= 400) {
    return res.status(usersResponse.status).json(usersResponse.body);
  }

  try {
    const sheetsTeachers = extractTeachers(teachersResponse.body);
    const sheetsUsers = extractUsers(usersResponse.body);
    const supabaseUsers = await readShadowUsers();
    const result = compareTeachers(sheetsTeachers, await readShadowTeachers());
    const userDependencies = compareTeacherUserDependencies(
      sheetsTeachers,
      sheetsUsers.filter((user) => user.organizationId === 'kurum-1'),
      supabaseUsers,
    );
    const migrationPreview = buildTeacherUserMigrationPreview(
      sheetsTeachers,
      sheetsUsers,
      supabaseUsers,
    );
    return res.status(200).json({success: true, scope: 'kurum-1', ...result, userDependencies, migrationPreview});
  } catch {
    return res.status(503).json({success: false, error: 'Öğretmen karşılaştırması yapılamadı.'});
  }
}
