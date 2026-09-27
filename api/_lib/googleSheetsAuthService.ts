const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOm2HJzz8qXPW8XeM9zJDubo3qgzyw0vW0gSW-Y9WIktn99GkclK3Ko9eWXjfu_v18/exec';
const REQUEST_TIMEOUT_MS = 15_000;

export async function readGoogleAuthUsersForCredentialPreflight(): Promise<Record<string, unknown>[]> {
  const token = process.env.GOOGLE_SHEETS_API_TOKEN;
  if (!token) throw new Error('Credential preflight source is unavailable.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(process.env.GOOGLE_SHEETS_API_URL || DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        action: 'list',
        entity: 'Kullanicilar',
        authService: true,
        token,
      }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok || !text.trim()) throw new Error('Credential preflight source is unavailable.');

    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('Credential preflight source is unavailable.');
    }
    if (
      !payload
      || typeof payload !== 'object'
      || (payload as {success?: unknown}).success !== true
      || !Array.isArray((payload as {data?: unknown}).data)
    ) {
      throw new Error('Credential preflight source is unavailable.');
    }
    const rows = (payload as {data: unknown[]}).data;
    if (rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
      throw new Error('Credential preflight source is unavailable.');
    }
    return rows as Record<string, unknown>[];
  } catch {
    throw new Error('Credential preflight source is unavailable.');
  } finally {
    clearTimeout(timeout);
  }
}
