export async function uploadPdfToSignedUrl(
  uploadUrl: string,
  file: Blob,
  request: typeof fetch = fetch,
): Promise<void> {
  const response = await request(uploadUrl, {
    method: 'PUT',
    headers: {'Content-Type': 'application/pdf'},
    body: file,
  });
  if (!response.ok) {
    throw new Error(`PDF staging dosya alanına yüklenemedi. HTTP ${response.status}.`);
  }
}
