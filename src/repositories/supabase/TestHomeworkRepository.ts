export async function testHomeworkRequest<T>(
  action: string, data: Record<string, unknown> = {}, signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api/data', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action: 'test-homework-' + action, data}), signal,
  });
  const payload = await response.json() as {success: boolean; data: T; error?: string};
  if (!response.ok || !payload.success) throw new Error(payload.error || 'Test ödevi işlemi tamamlanamadı.');
  return payload.data;
}

export function refreshTestHomework() {
  window.dispatchEvent(new Event('test-homework-updated'));
}
