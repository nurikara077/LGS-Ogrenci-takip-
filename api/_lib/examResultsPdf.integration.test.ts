import {describe, expect, it, vi} from 'vitest';
import {extractExamPdfPages, extractExamPdfText} from './examResultsPdf.js';

function createTextPdf(line: string): Uint8Array {
  const content = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

describe('PDF text extraction', () => {
  it('extracts text locally from an embedded PDF text layer', async () => {
    const bytes = createTextPdf('Synthetic PDF text');
    const originalBytes = bytes.slice();

    await expect(extractExamPdfText(bytes))
      .resolves.toContain('Synthetic PDF text');
    expect(bytes).toEqual(originalBytes);
  });

  it('preserves the PDF text item coordinates used by the report parser', async () => {
    const pages = await extractExamPdfPages(createTextPdf('Synthetic PDF text'));

    expect(pages).toHaveLength(1);
    expect(pages[0].items).toEqual(expect.arrayContaining([
      expect.objectContaining({text: 'Synthetic PDF text', x: 72, y: 720}),
    ]));
  });

  it('logs only safe diagnostics when PDF.js cannot read the document', async () => {
    const unsafeText = 'PRIVATE-STUDENT-DATA';
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bytes = new TextEncoder().encode(`%PDF-${unsafeText}`);

    await expect(extractExamPdfPages(bytes)).rejects.toMatchObject({
      message: 'Yüklenen dosya geçerli veya okunabilir bir PDF değil.',
      statusCode: 400,
    });

    const logged = JSON.stringify(diagnostic.mock.calls);
    expect(logged).toContain('EXAM_RESULTS_PDF_READ_FAILED');
    expect(logged).not.toContain(unsafeText);
    diagnostic.mockRestore();
  });
});
