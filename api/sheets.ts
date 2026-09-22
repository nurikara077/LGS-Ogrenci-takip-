import {sessionUserId} from './session.js';
import {createActorAssertion} from './actorAssertion.js';

type VercelRequest = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> };
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOm2HJzz8qXPW8XeM9zJDubo3qgzyw0vW0gSW-Y9WIktn99GkclK3Ko9eWXjfu_v18/exec';
const SHEETS_REQUEST_TIMEOUT_MS = 15_000;
const ALLOWED_ENTITIES = new Set([
  'Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Ogretmenler', 'Siniflar', 'Dersler',
  'OgretmenOgrenciIliskileri', 'OgretmenSinifIliskileri', 'Kaynaklar', 'KaynakKonulari',
  'OgretmenKaynakAtamalari', 'OgrenciKaynakAtamalari', 'TamamlananSayfalar',
  'HaftalikPlanlar', 'Gorevler', 'CalismaKayitlari', 'Bildirimler', 'IslemKayitlari',
  'UygulamaAyarlari',
]);
const PROTECTED_ADMIN_USER_IDS = new Set(['admin-nuri-kara', 'user-admin-kurum']);
const DATA_MANAGEMENT_OPERATIONS = new Set([
  'STUDENT_RESOURCE_ASSIGNMENTS',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER',
  'INSTITUTIONAL_RELATIONS_ALL',
  'INSTITUTIONAL_RELATION_BY_ID',
  'INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS',
  'TEACHER_ARCHIVE',
]);
const DATA_MANAGEMENT_CONFIRMATIONS: Record<string, string> = {
  STUDENT_RESOURCE_ASSIGNMENTS: 'KAYNAK ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_BY_TEACHER: 'ÖĞRENCİ ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_ALL: 'TÜM KURUMSAL ATAMALARI TEMİZLE',
  INSTITUTIONAL_RELATION_BY_ID: 'TEK KURUMSAL ATAMAYI KALDIR',
  INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: 'SEÇİLİ KURUMSAL ATAMALARI KALDIR',
  TEACHER_ARCHIVE: 'ÖĞRETMENİ ARŞİVLE',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Google Sheets servisine bağlanılamadı.';
}

function upstreamErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const record = payload as Record<string, unknown>;
  for (const key of ['error', 'message', 'details']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = upstreamErrorMessage(value);
      if (nested) return nested;
    }
  }
  return undefined;
}

function omitPasswordHash(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitPasswordHash);
  if (!value || typeof value !== 'object') return value;
  const sensitiveKeys = new Set(['passwordHash', 'password', 'accessToken', 'refreshToken', 'apiToken', 'token', 'secret']);
  const safeRecord = Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !sensitiveKeys.has(key))
  );
  return Object.fromEntries(
    Object.entries(safeRecord).map(([key, nestedValue]) => [key, omitPasswordHash(nestedValue)])
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Yalnızca POST istekleri desteklenir.' });
  }

  let body: Record<string, unknown>;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as Record<string, unknown>;
  } catch {
    return res.status(400).json({ success: false, error: 'İstek gövdesi geçerli JSON değil.' });
  }
  const isSnapshotRequest =
    body?.action === 'snapshot' || body?.action === 'scopedSnapshot';
  const isDataManagementRequest =
    body?.action === 'data-management-preview' || body?.action === 'data-management-execute';
  const operation = body?.data && typeof body.data === 'object' && !Array.isArray(body.data)
    ? String((body.data as Record<string, unknown>).operation || '')
    : '';
  const managementData = body?.data && typeof body.data === 'object' && !Array.isArray(body.data)
    ? body.data as Record<string, unknown>
    : {};
  if (isDataManagementRequest && !DATA_MANAGEMENT_OPERATIONS.has(operation)) {
    return res.status(400).json({ success: false, error: 'Geçersiz veri yönetimi işlemi.' });
  }
  if (isDataManagementRequest) {
    const expectedEntity = operation === 'STUDENT_RESOURCE_ASSIGNMENTS'
      ? 'OgrenciKaynakAtamalari'
      : operation === 'TEACHER_ARCHIVE' ? 'Ogretmenler' : 'OgretmenOgrenciIliskileri';
    if (body.entity !== expectedEntity) {
      return res.status(400).json({ success: false, error: 'Veri yönetimi entity eşleşmiyor.' });
    }
  }
  if (body?.action === 'data-management-execute'
    && String(managementData.confirmation || '') !== DATA_MANAGEMENT_CONFIRMATIONS[operation]) {
    return res.status(400).json({ success: false, error: 'Onay metni hatalı.' });
  }
  if (!body || typeof body !== 'object' || (!isSnapshotRequest && !isDataManagementRequest && (typeof body.entity !== 'string' || !ALLOWED_ENTITIES.has(body.entity as typeof ALLOWED_ENTITIES extends Set<infer T> ? T : never)))) {
    return res.status(400).json({ success: false, error: 'Geçersiz veya desteklenmeyen entity.' });
  }

  if (body.entity === 'Kullanicilar' && body.action === 'delete' && PROTECTED_ADMIN_USER_IDS.has(String(body.id))) {
    return res.status(403).json({ success: false, error: 'Ana kurum yöneticisi hesabı silinemez.' });
  }

  const actorId = sessionUserId(req);
  if (!actorId) return res.status(401).json({success: false, error: 'Authenticated session required.'});
  const requestedScope = body.scope as {userId?: string} | undefined;
  if (requestedScope && requestedScope.userId !== actorId) return res.status(409).json({success: false, error: 'Session scope changed.'});
  res.setHeader('Cache-Control', 'no-store');

  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) {
    return res.status(500).json({ success: false, error: 'GOOGLE_SHEETS_API_TOKEN Vercel ortamında tanımlı değil.' });
  }
  let actorAssertion: string;
  try {
    actorAssertion = createActorAssertion(actorId);
  } catch (error) {
    return res.status(503).json({
      success: false,
      error: error instanceof Error ? error.message : 'Actor assertion yapılandırması eksik.',
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SHEETS_REQUEST_TIMEOUT_MS);
  try {
    const upstream = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: body.action,
        entity: body.entity,
        id: body.id,
        data: body.data,
        scope: body.scope,
        authenticatedUserId: actorId,
        actorAssertion,
        token,
      }),
      signal: controller.signal,
    });
    const contentType = upstream.headers?.get('content-type') || '';
    const text = await upstream.text();
    if (contentType && !contentType.toLowerCase().includes('json')) {
      return res.status(502).json({
        success: false,
        error: `Apps Script JSON yerine ${contentType} döndürdü (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    if (!text.trim()) {
      return res.status(502).json({
        success: false,
        error: `Apps Script boş yanıt döndürdü (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return res.status(502).json({ success: false, error: 'Apps Script geçerli JSON döndürmedi.' });
    }
    const upstreamFailed = !upstream.ok || (payload && typeof payload === 'object' && 'success' in payload && payload.success === false);
    if (upstreamFailed) {
      return res.status(upstream.ok ? 502 : upstream.status).json({
        success: false,
        error: upstreamErrorMessage(payload) || `Google Sheets isteği başarısız oldu (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    if (body.action === 'snapshot' && payload && typeof payload === 'object') {
      const data = (payload as {data?: {users?: Array<Record<string, unknown>>; scope?: unknown}}).data;
      const actor = data?.users?.find((user) => user.id === actorId);
      if (!data || !actor) return res.status(409).json({success: false, error: 'Session scope unavailable.'});
      const organization = String(actor.organizationId || actor.institutionId || actor.kurumId || 'kurum-1').trim().toLowerCase();
      data.scope = {userId: actorId, role: actor.role, organizationId: organization === 'org-1' ? 'kurum-1' : organization};
    }
    const safePayload = omitPasswordHash(payload);
    return res.status(200).json(safePayload);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return res.status(504).json({ success: false, error: 'Google Sheets isteği zaman aşımına uğradı.' });
    }
    return res.status(502).json({ success: false, error: errorMessage(error) });
  } finally {
    clearTimeout(timeout);
  }
}
