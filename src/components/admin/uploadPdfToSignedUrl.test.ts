import {describe, expect, it, vi} from 'vitest';
import {uploadPdfToSignedUrl} from './uploadPdfToSignedUrl';

describe('uploadPdfToSignedUrl', () => {
  it('uploads the PDF with the signed-upload PUT method', async () => {
    const request = vi.fn<typeof fetch>(async () => new Response(null, {status: 201}));
    const file = new Blob(['%PDF-1.4 test'], {type: 'application/pdf'});
    const uploadUrl = 'https://staging-project.supabase.co/storage/v1/object/upload/sign/bucket/test.pdf?token=redacted';

    await uploadPdfToSignedUrl(uploadUrl, file, request);

    expect(request).toHaveBeenCalledWith(uploadUrl, expect.objectContaining({
      method: 'PUT',
      headers: {'Content-Type': 'application/pdf'},
      body: file,
    }));
  });

  it('reports the HTTP status when Storage rejects the upload', async () => {
    const request = vi.fn<typeof fetch>(async () => new Response(null, {status: 400}));

    await expect(uploadPdfToSignedUrl('https://staging-project.supabase.co/signed-upload', new Blob(), request))
      .rejects.toThrow('PDF staging dosya alanına yüklenemedi. HTTP 400.');
  });
});
