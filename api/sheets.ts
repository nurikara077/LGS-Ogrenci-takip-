type VercelRequest = {method?: string; body?: unknown};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
  setHeader: (name: string, value: string) => void;
};

const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOm2HJzz8qXPW8XeM9zJDubo3qgzyw0vW0gSW-Y9WIktn99GkclK3Ko9eWXjfu_v18/exec';
const ALLOWED_ENTITIES = new Set([
  'Kurumlar', 'Kullanicilar', 'Ogrenciler', 'Ogretmenler', 'Siniflar', 'Dersler',
  'OgretmenOgrenciIliskileri', 'OgretmenSinifIliskileri', 'Kaynaklar', 'KaynakKonulari',
  'OgretmenKaynakAtamalari', 'OgrenciKaynakAtamalari', 'TamamlananSayfalar',
  'HaftalikPlanlar', 'Gorevler', 'CalismaKayitlari', 'Bildirimler', 'IslemKayitlari',
  'UygulamaAyarlari',
]);
const PROTECTED_ADMIN_USER_IDS = new Set(['admin-nuri-kara', 'user-admin-kurum']);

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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({success: false, error: 'Yalnızca POST istekleri desteklenir.'});
  }

  let body: Record<string, unknown>;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as Record<string, unknown>;
  } catch {
    return res.status(400).json({success: false, error: 'İstek gövdesi geçerli JSON değil.'});
  }
  if (!body || typeof body !== 'object' || typeof body.entity !== 'string' || !ALLOWED_ENTITIES.has(body.entity as typeof ALLOWED_ENTITIES extends Set<infer T> ? T : never)) {
    return res.status(400).json({success: false, error: 'Geçersiz veya desteklenmeyen entity.'});
  }

  if (body.entity === 'Kullanicilar' && body.action === 'delete' && PROTECTED_ADMIN_USER_IDS.has(String(body.id))) {
    return res.status(403).json({success: false, error: 'Ana kurum yöneticisi hesabı silinemez.'});
  }

  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) {
    return res.status(500).json({success: false, error: 'GOOGLE_SHEETS_API_TOKEN Vercel ortamında tanımlı değil.'});
  }

  try {
    const upstream = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...body, token}),
    });
    const text = await upstream.text();
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return res.status(502).json({success: false, error: 'Apps Script geçerli JSON döndürmedi.'});
    }
    const upstreamFailed = !upstream.ok || (payload && typeof payload === 'object' && 'success' in payload && payload.success === false);
    if (upstreamFailed) {
      return res.status(upstream.ok ? 502 : upstream.status).json({
        success: false,
        error: upstreamErrorMessage(payload) || `Google Sheets isteği başarısız oldu (HTTP ${upstream.status}).`,
        upstreamStatus: upstream.status,
      });
    }
    return res.status(200).json(payload);
  } catch (error) {
    return res.status(502).json({success: false, error: errorMessage(error)});
  }
}
