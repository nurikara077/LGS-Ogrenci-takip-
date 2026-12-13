import {describe, expect, it, vi} from 'vitest';
import {
  extractExamPdfPages,
  extractExamPdfText,
  parseExamResultsPdfPages,
  type ExamPdfSubject,
} from './examResultsPdf.js';

function createPdf(content: string): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1200 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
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

function createTextPdf(line: string): Uint8Array {
  return createPdf(`BT /F1 12 Tf 72 720 Td (${line}) Tj ET`);
}

function createHbsPdf(): Uint8Array {
  const items: Array<{text: string; x: number; y: number}> = [
    {text: 'Sira', x: 20, y: 700},
    {text: 'Sinif', x: 60, y: 700},
    {text: 'Ogrenci', x: 115, y: 700},
    {text: 'Turkce', x: 220, y: 700},
    {text: 'Sosyal Bilgiler', x: 300, y: 700},
    {text: 'Din Kulturu', x: 400, y: 700},
    {text: 'Ingilizce', x: 510, y: 700},
    {text: 'Matematik', x: 600, y: 700},
    {text: 'Fen Bilimleri', x: 700, y: 700},
    {text: 'HBS 78', x: 790, y: 700},
    {text: 'Puan', x: 850, y: 700},
  ];
  const addStudent = (number: string, firstName: string, surname: string, topY: number) => {
    items.push(
      {text: '8-A', x: 60, y: topY},
      {text: `${number}-${firstName}`, x: 115, y: topY},
      {text: '16.67', x: 215, y: topY},
      {text: '7.33', x: 305, y: topY},
      {text: '7.33', x: 400, y: topY},
      {text: '8.67', x: 500, y: topY},
      {text: '14.67', x: 600, y: topY},
      {text: '15.33', x: 700, y: topY},
      {text: '78', x: 790, y: topY},
      {text: '456', x: 850, y: topY},
      {text: surname, x: 115, y: topY - 12},
    );
    const pairXs = [[215, 255], [305, 350], [400, 450], [500, 550], [600, 650], [700, 750]];
    const counts = [[18, 2], [8, 2], [8, 2], [9, 1], [15, 3], [17, 2]];
    for (let index = 0; index < counts.length; index += 1) {
      const [correctX, incorrectX] = pairXs[index];
      items.push(
        {text: String(counts[index][0]), x: correctX, y: topY - 12},
        {text: String(counts[index][1]), x: incorrectX, y: topY - 12},
      );
    }
    items.push(
      {text: '78', x: 790, y: topY - 12},
      {text: '456', x: 850, y: topY - 12},
    );
  };
  addStudent('517', 'Aras', 'Tutuk', 660);
  addStudent('518', 'Defne', 'Yilmaz', 610);
  const content = [
    'BT /F1 8 Tf',
    ...items.map(({text, x, y}) =>
      `1 0 0 1 ${x} ${y} Tm (${text.replace(/[\\()]/g, '\\$&')}) Tj`),
    'ET',
  ].join('\n');
  return createPdf(content);
}

const hbsSubjects: ExamPdfSubject[] = [
  {id: 'turkish', name: 'Türkçe', code: 'TUR'},
  {id: 'social', name: 'Sosyal Bilgiler', code: 'SOS'},
  {id: 'religion', name: 'Din Kültürü', code: 'DIN'},
  {id: 'english', name: 'İngilizce', code: 'ING'},
  {id: 'math', name: 'Matematik', code: 'MAT'},
  {id: 'science', name: 'Fen Bilimleri', code: 'FEN'},
];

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

  it('extracts and parses an anonymous synthetic OKULİSTİK HBS table PDF', async () => {
    const pages = await extractExamPdfPages(createHbsPdf());
    const results = parseExamResultsPdfPages(pages, hbsSubjects);

    expect(results.rows).toHaveLength(2);
    expect(results.rows[0]).toMatchObject({
      studentNumber: '517',
      studentName: 'Aras Tutuk',
      subjects: [
        {subjectId: 'turkish', correct: 18, incorrect: 2},
        {subjectId: 'social', correct: 8, incorrect: 2},
        {subjectId: 'religion', correct: 8, incorrect: 2},
        {subjectId: 'english', correct: 9, incorrect: 1},
        {subjectId: 'math', correct: 15, incorrect: 3},
        {subjectId: 'science', correct: 17, incorrect: 2},
      ],
    });
  });


function createPuanAnaDersPdf(options?: {splitIdentity?: boolean; overflow?: boolean}): Uint8Array {
  const items: Array<{text: string; x: number; y: number}> = [
    {text: 'Puan Ana Ders Listesi', x: 40, y: 780},
    {text: '24.09.2026', x: 40, y: 765},
    // question-count header, split across lines like the real layout
    {text: '(10)', x: 390, y: 748},
    {text: '(90)', x: 210, y: 736},
    {text: '(50)', x: 255, y: 736},
    {text: '(40)', x: 300, y: 736},
    {text: '(20)', x: 345, y: 736},
    {text: '(10)', x: 435, y: 736},
    {text: '(10)', x: 480, y: 736},
    {text: '(20)', x: 525, y: 736},
    {text: '(20)', x: 570, y: 736},
  ];

  const addStudent = (
    rowIndex: number,
    identity: {serial: string; cls: string; number: string; name: string},
    totalsAndDy: number[],
  ) => {
    const baseY = 680 - rowIndex * 50;
    if (options?.splitIdentity && rowIndex === 1) {
      items.push(
        {text: `${identity.serial} ${identity.cls}`, x: 40, y: baseY},
        {text: `${identity.number}-${identity.name}`, x: 90, y: baseY - 5},
        {text: totalsAndDy.join(' '), x: 210, y: baseY - 10},
      );
      return;
    }
    items.push(
      {text: `${identity.serial} ${identity.cls} ${identity.number}-${identity.name}`, x: 40, y: baseY},
      {text: totalsAndDy.join(' '), x: 210, y: baseY - 8},
    );
  };

  // 9 column pairs: LGS, Sözel, Sayısal, Türkçe, T.C. İnkılap, Din, Yabancı Dil, Matematik, Fen
  addStudent(0, {serial: '1', cls: '8A', number: '701', name: 'Test Ogrenci Bir'}, [42,32,27,17,15,15,12,6,5,5,7,3,3,3,6,7,9,8]);
  addStudent(1, {serial: '2', cls: '8A', number: '702', name: 'Test Ogrenci Iki'}, options?.overflow
    ? [30,20,20,10,10,10,21,0,5,5,7,3,3,3,6,7,9,8] // Turkish 21/0 > 20
    : [63,23,35,15,28,8,16,4,6,4,7,3,6,4,13,4,15,4]);

  const content = [
    'BT /F1 8 Tf',
    ...items.map(({text, x, y}) => `1 0 0 1 ${x} ${y} Tm (${text.replace(/[\\()]/g, '\\$&')}) Tj`),
    'ET',
  ].join('\n');
  return createPdf(content);
}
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

  it('extracts and parses a synthetic Puan Ana Ders Listesi PDF with split header counts and a split identity row', async () => {
    const pages = await extractExamPdfPages(createPuanAnaDersPdf({splitIdentity: true}));
    const results = parseExamResultsPdfPages(pages, hbsSubjects);

    expect(results.detectedExamDate).toBe('2026-09-24');
    expect(results.rows).toHaveLength(2);
    expect(results.rows[0]).toMatchObject({
      studentNumber: '701',
      studentName: expect.stringContaining('Test Ogrenci Bir'),
      subjects: [
        {subjectId: 'turkish', correct: 12, incorrect: 6},
        {subjectId: 'social', correct: 5, incorrect: 5},
        {subjectId: 'religion', correct: 7, incorrect: 3},
        {subjectId: 'english', correct: 3, incorrect: 3},
        {subjectId: 'math', correct: 6, incorrect: 7},
        {subjectId: 'science', correct: 9, incorrect: 8},
      ],
    });
    expect(results.rows[1]).toMatchObject({
      studentNumber: '702',
      studentName: 'Test Ogrenci Iki',
      subjects: [
        {subjectId: 'turkish', correct: 16, incorrect: 4},
        {subjectId: 'social', correct: 6, incorrect: 4},
        {subjectId: 'religion', correct: 7, incorrect: 3},
        {subjectId: 'english', correct: 6, incorrect: 4},
        {subjectId: 'math', correct: 13, incorrect: 4},
        {subjectId: 'science', correct: 15, incorrect: 4},
      ],
    });
  });

  it('rejects a Puan Ana Ders Listesi PDF when a subject D/Y pair exceeds the header question count', async () => {
    const pages = await extractExamPdfPages(createPuanAnaDersPdf({overflow: true}));

    expect(() => parseExamResultsPdfPages(pages, hbsSubjects)).toThrow(
      'PDF ayrıştırma sonucu ders soru sınırını aşıyor; dosya belirsiz olduğu için kaydedilemez veya önizlenemez.',
    );
  });
});
