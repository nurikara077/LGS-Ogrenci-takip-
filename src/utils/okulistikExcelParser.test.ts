import {Workbook} from 'exceljs';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';
import {describe, expect, it} from 'vitest';
import {
  EXCEL_SUBJECT_KEYS,
  ExamExcelParsingError,
  analyzeOkulistikExcel,
  parseOkulistikExcel,
  parseOkulistikExcelWithMapping,
} from './okulistikExcelParser';
import {hasCompleteExamExcelMapping} from './examExcelMapping';

const subjects = [
  'Türkçe',
  'Sosyal Bilgiler',
  'Din Kültürü ve Ahlak Bilgisi',
  'İngilizce',
  'Matematik',
  'Fen Bilimleri',
];

async function syntheticWorkbook(options: {
  invalidScore?: boolean;
  verbalScoresMissing?: boolean;
  oneScoreMissing?: boolean;
  missingScience?: boolean;
  examName?: string;
  examDate?: string | Date;
  metadataGap?: boolean;
  ambiguousExamDate?: string;
  includeUploadDate?: boolean;
  includeHiddenTable?: boolean;
} = {}) {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');

  let headerRow = 1;
  if (options.examName !== undefined || options.examDate !== undefined || options.ambiguousExamDate !== undefined) {
    worksheet.getCell('A1').value = 'Sınav Adı';
    worksheet.getCell(options.metadataGap ? 'F1' : 'B1').value = options.examName ?? '';
    worksheet.getCell('A2').value = 'Sınav Tarihi';
    if (options.ambiguousExamDate !== undefined) {
      worksheet.getCell(options.metadataGap ? 'F2' : 'B2').value = options.ambiguousExamDate;
    } else {
      worksheet.getCell(options.metadataGap ? 'F2' : 'B2').value = options.examDate ?? '';
    }
    headerRow = 3;
  }
  if (options.includeUploadDate) {
    worksheet.getCell(headerRow, 1).value = 'Dosya Yükleme Tarihi';
    worksheet.getCell(headerRow, 2).value = '25.11.2026';
    headerRow += 1;
  }

  worksheet.getCell(`A${headerRow}`).value = 'Sıra';
  worksheet.mergeCells(`B${headerRow}:D${headerRow}`);
  worksheet.getCell(`B${headerRow}`).value = 'Öğrenci Bilgileri';
  worksheet.getCell(`B${headerRow + 1}`).value = 'Sınıf';
  worksheet.getCell(`C${headerRow + 1}`).value = 'Öğrenci No';
  worksheet.getCell(`D${headerRow + 1}`).value = 'Öğrenci Adı Soyadı';

  let column = 5;
  for (const [index, subject] of subjects.entries()) {
    if (options.missingScience && index === subjects.length - 1) continue;
    worksheet.mergeCells(headerRow, column, headerRow, column + 2);
    worksheet.getCell(headerRow, column).value = subject;
    worksheet.getCell(headerRow + 1, column).value = 'Doğru';
    worksheet.getCell(headerRow + 1, column + 1).value = 'Yanlış';
    worksheet.getCell(headerRow + 1, column + 2).value = 'Net';
    column += 3;
  }
  worksheet.getCell(headerRow, column).value = 'HBS 78';
  worksheet.getCell(headerRow, column + 1).value = 'Puan';
  worksheet.getCell(headerRow, column + 2).value = 'Genel Ortalama';

  const dataRow = headerRow + 2;
  worksheet.getCell(`B${dataRow}`).value = '8-A';
  worksheet.getCell(`C${dataRow}`).value = 900001;
  worksheet.getCell(`C${dataRow}`).numFmt = '0000000';
  worksheet.getCell(`D${dataRow}`).value = 'Sentetik Öğrenci';
  column = 5;
  for (const [index] of subjects.entries()) {
    if (options.missingScience && index === subjects.length - 1) continue;
    const absent = options.verbalScoresMissing && index < 4;
    worksheet.getCell(dataRow, column).value = absent || (options.oneScoreMissing && index === 0) ? ' '
      : options.invalidScore && index === 0 ? 8.5 : options.verbalScoresMissing && index === 4 ? 0 : index + 10;
    worksheet.getCell(dataRow, column + 1).value = absent ? ' ' : index + 1;
    worksheet.getCell(dataRow, column + 2).value = 9.5;
    column += 3;
  }
  if (options.includeHiddenTable) {
    const metadata = workbook.addWorksheet('Metadata');
    metadata.state = 'hidden';
    metadata.addTable({
      name: 'MetadataTable',
      ref: 'A1',
      headerRow: true,
      columns: [{name: 'Key'}],
      rows: [['Value']],
    });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

async function workbookWithPrefixedSpreadsheetNamespace(): Promise<ArrayBuffer> {
  const archive = await JSZip.loadAsync(await syntheticWorkbook({includeHiddenTable: true}));
  const namespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

  await Promise.all(Object.values(archive.files).map(async (entry) => {
    if (entry.name === 'xl/_rels/workbook.xml.rels') {
      const xml = await entry.async('string');
      archive.file(entry.name, xml.replace(/Target=(["'])worksheets\//g, 'Target=$1/xl/worksheets/'));
      return;
    }
    if (/^xl\/worksheets\/_rels\/[^/]+\.rels$/i.test(entry.name)) {
      const xml = await entry.async('string');
      archive.file(entry.name, xml.replace(/Target=(["'])\.\.\//g, 'Target=$1/xl/'));
      return;
    }
    if (entry.dir || !/^xl\/(?:workbook|sharedStrings|styles|worksheets\/[^/]+|tables\/[^/]+)\.xml$/i.test(entry.name)) {
      return;
    }
    let xml = await entry.async('string');
    if (!xml.includes(`xmlns="${namespace}"`)) return;
    xml = xml.replace(`xmlns="${namespace}"`, `xmlns:x="${namespace}"`);
    xml = xml.replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g, '<$1x:$2');
    archive.file(entry.name, xml);
  }));

  return archive.generateAsync({type: 'arraybuffer'});
}

async function officialHbsWorkbook(): Promise<ArrayBuffer> {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');
  worksheet.getCell('B1').value = 'Kişisel Bilgiler';
  worksheet.getCell('B2').value = 'Grup';
  worksheet.getCell('C2').value = 'Numara';
  worksheet.getCell('D2').value = 'Öğrenci';

  const blocks = [
    {title: 'Türkçe (20)', code: 'Tür', scores: [18, 2]},
    {title: 'T.C. İnkılap Tarihi ve Atatürkçülük (10)', code: 'T.C', scores: [9, 1]},
    {title: 'Din Kültürü ve Ahlak Bilgisi (10)', code: 'Din', scores: [10, 0]},
    {title: 'Yabancı Dil (10)', code: 'Yab', scores: [8, 2]},
    {title: 'Matematik (20)', code: 'Mat', scores: [17, 3]},
    {title: 'Fen Bilimleri (20)', code: 'Fen', scores: [16, 4]},
  ];
  blocks.forEach((block, index) => {
    const column = 5 + (index * 5);
    worksheet.mergeCells(1, column, 1, column + 4);
    worksheet.getCell(1, column).value = block.title;
    worksheet.getCell(2, column).value = `${block.code} 01.D`;
    worksheet.getCell(2, column + 1).value = `${block.code} 02.Y`;
    worksheet.getCell(2, column + 2).value = `${block.code} 03.B`;
    worksheet.getCell(2, column + 3).value = `${block.code} 05.N`;
    worksheet.getCell(2, column + 4).value = `${block.code} 06.N%`;
    worksheet.getCell(3, column).value = block.scores[0];
    worksheet.getCell(3, column + 1).value = block.scores[1];
  });
  worksheet.getCell('B3').value = '8-A';
  worksheet.getCell('C3').value = 900002;
  worksheet.getCell('D3').value = 'Sentetik Öğrenci';
  [
    'En Yüksek',
    'Ortalama',
    'En Düşük',
    'Toplam',
    'Genel Ortalama',
    'İstatistikler',
    'Standart Sapma',
    'Minimum',
    'Maksimum',
  ].forEach((label, index) => {
    worksheet.getCell(4 + index, 4).value = label;
    worksheet.getCell(4 + index, 5).value = 20 - index;
    worksheet.getCell(4 + index, 6).value = index;
  });
  return workbook.xlsx.writeBuffer();
}

async function syntheticPublisherWorkbook(options: {
  sheetName: string;
  includeClass: boolean;
  layout: 'merged-split' | 'combined';
}): Promise<ArrayBuffer> {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet(options.sheetName);
  const subjectBlocks = [
    {key: 'science', title: 'Fen', correct: 18, incorrect: 2},
    {key: 'religion', title: 'D.K.A.B.', correct: 9, incorrect: 1},
    {key: 'social', title: 'İnk.', correct: 8, incorrect: 2},
    {key: 'turkish', title: 'Türk.', correct: 17, incorrect: 3},
    {key: 'english', title: 'Yabancı Dil', correct: 9, incorrect: 1},
    {key: 'math', title: 'Matem.', correct: 16, incorrect: 4},
  ] as const;
  const identityColumns = options.includeClass
    ? [{column: 1, title: 'Okul No'}, {column: 2, title: 'Ad Soyad'}, {column: 3, title: 'Sınıf'}]
    : [{column: 1, title: 'Okul No'}, {column: 2, title: 'Ad Soyad'}];
  identityColumns.forEach(({column, title}) => {
    if (options.layout === 'merged-split') {
      worksheet.mergeCells(1, column, 2, column);
      worksheet.getCell(1, column).value = title;
    } else {
      worksheet.getCell(1, column).value = title;
    }
  });

  let column = identityColumns.length + 1;
  for (const subject of subjectBlocks) {
    if (options.layout === 'merged-split') {
      worksheet.mergeCells(1, column, 1, column + 1);
      worksheet.getCell(1, column).value = subject.title;
      worksheet.getCell(2, column).value = 'Doğru Sayısı';
      worksheet.getCell(2, column + 1).value = 'Yanlış Sayısı';
      worksheet.getCell(3, column).value = subject.correct;
      worksheet.getCell(3, column + 1).value = subject.incorrect;
      column += 2;
    } else {
      worksheet.getCell(1, column).value = `${subject.title} D/Y`;
      worksheet.getCell(2, column).value = `${subject.correct}/${subject.incorrect}`;
      column += 1;
    }
  }
  const dataRow = options.layout === 'merged-split' ? 3 : 2;
  worksheet.getCell(dataRow, 1).value = '900100';
  worksheet.getCell(dataRow, 2).value = 'Sentetik Öğrenci';
  if (options.includeClass) worksheet.getCell(dataRow, 3).value = '8-A';
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

describe('parseOkulistikExcel', () => {
  it('recognizes and parses the supplied anonymized Tarhan360 workbook without relying on fixed student rows', async () => {
    const file = await readFile(new URL('../../tests/fixtures/Tarhan360_Anonim_Test.xlsx', import.meta.url));
    const buffer = new ArrayBuffer(file.byteLength);
    new Uint8Array(buffer).set(file);
    const archive = await JSZip.loadAsync(file);
    const xmlContents = await Promise.all(Object.values(archive.files)
      .filter((entry) => !entry.dir && /\.xml$/i.test(entry.name))
      .map((entry) => entry.async('string')));
    const workbookXml = xmlContents.join('\n');
    expect(workbookXml).toContain('Sentetik Okul');
    expect(workbookXml).toContain('Tarhan360 Synthetic Test Fixture');
    const analysis = await analyzeOkulistikExcel(buffer);
    const compatible = analysis.sheets.filter((sheet) => sheet.compatible);

    expect(compatible).toHaveLength(1);
    expect(analysis.selectedSheetName).toBe(compatible[0]?.sheetName);
    expect(hasCompleteExamExcelMapping(compatible[0]?.suggestedMapping)).toBe(true);
    expect(compatible[0]?.warnings).toEqual([]);
    expect(compatible[0]?.suggestedMapping).toMatchObject({
      studentNumberColumn: 3,
      studentNameColumn: 4,
      classNameColumn: 2,
      subjects: {
        turkish: {correct: 22, incorrect: 23},
        social: {correct: 27, incorrect: 28},
        religion: {correct: 32, incorrect: 33},
        english: {correct: 37, incorrect: 38},
        math: {correct: 42, incorrect: 43},
        science: {correct: 47, incorrect: 48},
      },
    });

    const parsed = await parseOkulistikExcel(buffer);
    expect(parsed.rows).toHaveLength(18);
    expect(new Set(parsed.rows.map((row) => row.studentNumber)).size).toBe(parsed.rows.length);
    expect(parsed.rows.every((row) => row.studentNumber && row.studentName && row.className)).toBe(true);
    expect(parsed.rows.every((row) => /^SYN-\d{4}$/.test(row.studentNumber))).toBe(true);
    expect(parsed.rows.every((row) => /^Sentetik Öğrenci \d{4}$/.test(row.studentName))).toBe(true);
    expect(parsed.rows.every((row) => row.className === '8-A' || row.className === '8-B')).toBe(true);
    expect(parsed.rows.every((row) => row.socialSubjectVariant === 'revolutionHistory')).toBe(true);
    expect(parsed.rows.every((row) => EXCEL_SUBJECT_KEYS.every((key) => (
      Number.isSafeInteger(row.subjects[key]?.correct) && Number.isSafeInteger(row.subjects[key]?.incorrect)
    )))).toBe(true);
    const summaryLabels = new Set([
      'en yuksek',
      'en dusuk',
      'ortalama',
      'genel ortalama',
      'toplam',
      'genel toplam',
      'istatistik',
      'istatistikler',
      'standart sapma',
      'minimum',
      'maksimum',
    ]);
    const summaryLikeRows = parsed.rows.filter((row) => summaryLabels.has(
      row.studentName.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('tr-TR').trim(),
    ))
      .map((row) => row.rowNumber);
    expect(summaryLikeRows).toEqual([]);
    expect(parsed.detectedExamName).toBeUndefined();
    expect(parsed.detectedExamDate).toBeUndefined();
  });

  it('reads the six Doğru/Yanlış pairs, preserves formatted student numbers, and ignores net/total fields', async () => {
    const parsed = await parseOkulistikExcel(await syntheticWorkbook());

    expect(parsed.rows).toEqual([{
      rowNumber: 3,
      studentNumber: '0900001',
      studentName: 'Sentetik Öğrenci',
      className: '8-A',
      socialSubjectVariant: 'socialStudies',
      subjects: {
        turkish: {correct: 10, incorrect: 1},
        social: {correct: 11, incorrect: 2},
        religion: {correct: 12, incorrect: 3},
        english: {correct: 13, incorrect: 4},
        math: {correct: 14, incorrect: 5},
        science: {correct: 15, incorrect: 6},
      },
    }]);
    expect(parsed.detectedExamName).toBeUndefined();
    expect(parsed.detectedExamDate).toBeUndefined();
  });

  it('reads valid OKULİSTİK workbooks that prefix SpreadsheetML elements', async () => {
    const parsed = await parseOkulistikExcel(await workbookWithPrefixedSpreadsheetNamespace());

    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      studentNumber: '0900001',
      className: '8-A',
      subjects: {
        turkish: {correct: 10, incorrect: 1},
        science: {correct: 15, incorrect: 6},
      },
    });
  });

  it('reads the official HBS Grup/Numara/Öğrenci and numbered D/Y headers', async () => {
    const buffer = await officialHbsWorkbook();
    const analysis = await analyzeOkulistikExcel(buffer);
    const mapping = analysis.sheets.find((sheet) => sheet.compatible)?.suggestedMapping;
    expect(mapping).toBeTruthy();
    expect(analysis.selectedSheetName).toBe('Sonuçlar');
    expect(hasCompleteExamExcelMapping(mapping)).toBe(true);
    const parsed = await parseOkulistikExcelWithMapping(buffer, mapping!);

    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      studentNumber: '900002',
      className: '8-A',
      socialSubjectVariant: 'revolutionHistory',
      subjects: {
        turkish: {correct: 18, incorrect: 2, questionCount: 20},
        social: {correct: 9, incorrect: 1, questionCount: 10},
        religion: {correct: 10, incorrect: 0, questionCount: 10},
        english: {correct: 8, incorrect: 2, questionCount: 10},
        math: {correct: 17, incorrect: 3, questionCount: 20},
        science: {correct: 16, incorrect: 4, questionCount: 20},
      },
    });
  });

  it('detects an abbreviated publisher format with merged multi-row headers and no class column', async () => {
    const buffer = await syntheticPublisherWorkbook({
      sheetName: 'Yayınevi Raporu - Sonuç Listesi',
      includeClass: false,
      layout: 'merged-split',
    });
    const analysis = await analyzeOkulistikExcel(buffer);
    const sheet = analysis.sheets.find((candidate) => candidate.compatible);
    expect(analysis.selectedSheetName).toBe('Yayınevi Raporu - Sonuç Listesi');
    expect(sheet?.suggestedMapping?.classNameColumn).toBeUndefined();
    expect(hasCompleteExamExcelMapping(sheet?.suggestedMapping)).toBe(true);

    const parsed = await parseOkulistikExcel(buffer);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).not.toHaveProperty('className');
    expect(parsed.rows[0]).toMatchObject({
      studentNumber: '900100',
      studentName: 'Sentetik Öğrenci',
      subjects: {
        turkish: {correct: 17, incorrect: 3},
        social: {correct: 8, incorrect: 2},
        religion: {correct: 9, incorrect: 1},
        english: {correct: 9, incorrect: 1},
        math: {correct: 16, incorrect: 4},
        science: {correct: 18, incorrect: 2},
      },
    });
  });

  it('detects a second synthetic publisher layout with a different sheet name and combined D/Y columns', async () => {
    const buffer = await syntheticPublisherWorkbook({
      sheetName: 'Öğrenci Karnesi',
      includeClass: true,
      layout: 'combined',
    });
    const parsed = await parseOkulistikExcel(buffer);
    expect(parsed.sheetName).toBe('Öğrenci Karnesi');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      studentNumber: '900100',
      studentName: 'Sentetik Öğrenci',
      className: '8-A',
      subjects: {
        turkish: {correct: 17, incorrect: 3},
        social: {correct: 8, incorrect: 2},
        religion: {correct: 9, incorrect: 1},
        english: {correct: 9, incorrect: 1},
        math: {correct: 16, incorrect: 4},
        science: {correct: 18, incorrect: 2},
      },
    });
  });

  it('detects exam name and date labels above the table without guessing missing values', async () => {
    const parsed = await parseOkulistikExcel(await syntheticWorkbook({
      examName: '  Mart HBS Denemesi  ',
      examDate: '15.03.2027',
    }));

    expect(parsed.detectedExamName).toBe('Mart HBS Denemesi');
    expect(parsed.detectedExamDate).toBe('2027-03-15');
    expect(parsed.rows[0]?.rowNumber).toBe(5);
  });

  it('maps result columns without treating the workbook upload date as the exam date', async () => {
    const buffer = await syntheticWorkbook({includeUploadDate: true});
    const analysis = await analyzeOkulistikExcel(buffer);
    const mapping = analysis.sheets.find((sheet) => sheet.sheetName === analysis.selectedSheetName)?.suggestedMapping;
    expect(mapping).toBeDefined();
    const parsed = await parseOkulistikExcelWithMapping(buffer, mapping!);
    expect(parsed).not.toHaveProperty('detectedExamDate');
    expect(parsed).not.toHaveProperty('detectedExamName');
    expect(parsed.rows[0]).toMatchObject({
      studentName: 'Sentetik Öğrenci',
      subjects: {turkish: {correct: 10, incorrect: 1}},
    });
  });

  it('finds labelled exam metadata in adjacent cells even when blank columns separate the values', async () => {
    const parsed = await parseOkulistikExcel(await syntheticWorkbook({
      examName: 'Nisan HBS Denemesi',
      examDate: '16.04.2027',
      metadataGap: true,
    }));

    expect(parsed.detectedExamName).toBe('Nisan HBS Denemesi');
    expect(parsed.detectedExamDate).toBe('2027-04-16');
  });

  it('leaves ambiguous or missing metadata empty', async () => {
    const missing = await parseOkulistikExcel(await syntheticWorkbook({examName: '', examDate: ''}));
    expect(missing.detectedExamName).toBeUndefined();
    expect(missing.detectedExamDate).toBeUndefined();

    const ambiguous = await parseOkulistikExcel(await syntheticWorkbook({
      examName: 'Nisan Denemesi',
      ambiguousExamDate: 'Mart 2027',
    }));
    expect(ambiguous.detectedExamName).toBe('Nisan Denemesi');
    expect(ambiguous.detectedExamDate).toBeUndefined();
  });

  it('rejects a workbook without every supported subject pair instead of guessing', async () => {
    const buffer = await syntheticWorkbook({missingScience: true});
    const analysis = await analyzeOkulistikExcel(buffer);
    expect(analysis.selectedSheetName).toBeUndefined();
    expect(hasCompleteExamExcelMapping(analysis.sheets[0]?.suggestedMapping)).toBe(false);
    await expect(parseOkulistikExcel(buffer))
      .rejects.toThrow('Öğrenci numarası, ad-soyad ve altı dersin Doğru/Yanlış');
  });

  it('leaves non-integer score values for administrator review instead of rounding them', async () => {
    await expect(parseOkulistikExcel(await syntheticWorkbook({invalidScore: true})))
      .rejects.toThrow('Türkçe doğru sayısı okunamadı');
  });

  it('reads a numeric-only student when the verbal score cells contain whitespace', async () => {
    const buffer = await syntheticWorkbook({verbalScoresMissing: true});
    const analysis = await analyzeOkulistikExcel(buffer);
    const mapping = analysis.sheets[0].suggestedMapping;
    expect(mapping).toBeDefined();
    const parsed = await parseOkulistikExcelWithMapping(buffer, mapping!);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].subjects).toEqual({
      math: {correct: 0, incorrect: 5},
      science: {correct: 15, incorrect: 6},
    });
  });

  it('requires review when only one value in a correct/incorrect pair is present', async () => {
    await expect(parseOkulistikExcel(await syntheticWorkbook({oneScoreMissing: true})))
      .rejects.toThrow('Türkçe doğru sayısı okunamadı');
  });

  it('detects a PDF selected with .xlsx extension and guides the user to PDF upload', async () => {
    const pdfBuffer = new TextEncoder().encode('%PDF-1.7 fake pdf content').buffer;
    await expect(parseOkulistikExcel(pdfBuffer))
      .rejects.toThrow('PDF biçiminde görünüyor');
  });

  it('returns a user-readable error for an invalid workbook', async () => {
    await expect(parseOkulistikExcel(new TextEncoder().encode('not a workbook').buffer))
      .rejects.toBeInstanceOf(ExamExcelParsingError);
  });

  it('accepts common header label variants and column order while keeping the same six-subject result model', async () => {
    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Rapor');

    // Identity columns in a different order and with label variants.
    worksheet.getCell('A1').value = 'Ad Soyad';
    worksheet.getCell('B1').value = 'Şube';
    worksheet.getCell('C1').value = 'Okul No';

    // Subjects in a different order, mixed D/Y and combined formats.
    worksheet.getCell('D1').value = 'Matematik D';
    worksheet.getCell('E1').value = 'Matematik Y';
    worksheet.getCell('F1').value = 'Fen Bilimleri D/Y';
    worksheet.getCell('G1').value = 'Türkçe D';
    worksheet.getCell('H1').value = 'Türkçe Y';
    worksheet.getCell('I1').value = 'Sosyal Bilgiler D';
    worksheet.getCell('J1').value = 'Sosyal Bilgiler Y';
    worksheet.getCell('K1').value = 'Din Kültürü D';
    worksheet.getCell('L1').value = 'Din Kültürü Y';
    worksheet.getCell('M1').value = 'İngilizce D/Y';

    worksheet.getCell('A2').value = 'Sentetik Öğrenci';
    worksheet.getCell('B2').value = '8-B';
    worksheet.getCell('C2').value = 900003;
    worksheet.getCell('C2').numFmt = '000';
    worksheet.getCell('D2').value = 18;
    worksheet.getCell('E2').value = 2;
    worksheet.getCell('F2').value = '17/3';
    worksheet.getCell('G2').value = 19;
    worksheet.getCell('H2').value = 1;
    worksheet.getCell('I2').value = 9;
    worksheet.getCell('J2').value = 1;
    worksheet.getCell('K2').value = 10;
    worksheet.getCell('L2').value = 0;
    worksheet.getCell('M2').value = '8-2';

    const buffer = await workbook.xlsx.writeBuffer();
    const parsed = await parseOkulistikExcel(buffer);

    expect(parsed.rows).toEqual([{
      rowNumber: 2,
      studentNumber: '900003',
      studentName: 'Sentetik Öğrenci',
      className: '8-B',
      socialSubjectVariant: 'socialStudies',
      subjects: {
        turkish: {correct: 19, incorrect: 1},
        social: {correct: 9, incorrect: 1},
        religion: {correct: 10, incorrect: 0},
        english: {correct: 8, incorrect: 2},
        math: {correct: 18, incorrect: 2},
        science: {correct: 17, incorrect: 3},
      },
    }]);
  });

  it('analyzes multiple visible sheets, reports ambiguity, and allows parsing with an explicit mapping', async () => {
    const workbook = new Workbook();

    const info = workbook.addWorksheet('Bilgi');
    info.getCell('A1').value = 'Açıklama';

    const sheetA = workbook.addWorksheet('LGS-1');
    sheetA.getCell('A1').value = 'No'; sheetA.getCell('B1').value = 'Ad Soyad'; sheetA.getCell('C1').value = 'Sınıf';
    sheetA.getCell('D1').value = 'Türkçe D'; sheetA.getCell('E1').value = 'Türkçe Y';
    sheetA.getCell('F1').value = 'Sosyal D'; sheetA.getCell('G1').value = 'Sosyal Y';
    sheetA.getCell('H1').value = 'Din D'; sheetA.getCell('I1').value = 'Din Y';
    sheetA.getCell('J1').value = 'İngilizce D'; sheetA.getCell('K1').value = 'İngilizce Y';
    sheetA.getCell('L1').value = 'Matematik D'; sheetA.getCell('M1').value = 'Matematik Y';
    sheetA.getCell('N1').value = 'Fen D'; sheetA.getCell('O1').value = 'Fen Y';
    sheetA.getCell('A2').value = 900004; sheetA.getCell('B2').value = 'Sentetik Öğrenci A'; sheetA.getCell('C2').value = '8-A';
    [10,0,8,2,9,1,7,3,12,8,15,5].forEach((v, i) => { sheetA.getCell(2, 4 + i).value = v; });

    const sheetB = workbook.addWorksheet('LGS-2');
    sheetB.getCell('A1').value = 'No'; sheetB.getCell('B1').value = 'Ad Soyad'; sheetB.getCell('C1').value = 'Sınıf';
    sheetB.getCell('D1').value = 'Türkçe D'; sheetB.getCell('E1').value = 'Türkçe Y';
    sheetB.getCell('F1').value = 'Sosyal D'; sheetB.getCell('G1').value = 'Sosyal Y';
    sheetB.getCell('H1').value = 'Din D'; sheetB.getCell('I1').value = 'Din Y';
    sheetB.getCell('J1').value = 'İngilizce D'; sheetB.getCell('K1').value = 'İngilizce Y';
    sheetB.getCell('L1').value = 'Matematik D'; sheetB.getCell('M1').value = 'Matematik Y';
    sheetB.getCell('N1').value = 'Fen D'; sheetB.getCell('O1').value = 'Fen Y';
    sheetB.getCell('A2').value = 900005; sheetB.getCell('B2').value = 'Sentetik Öğrenci B'; sheetB.getCell('C2').value = '8-B';
    [11,1,7,3,8,2,6,4,13,7,14,6].forEach((v, i) => { sheetB.getCell(2, 4 + i).value = v; });

    const buffer = await workbook.xlsx.writeBuffer();

    const analysis = await analyzeOkulistikExcel(buffer);
    expect(analysis.sheets.map((s) => s.sheetName)).toEqual(['Bilgi', 'LGS-1', 'LGS-2']);
    expect(analysis.sheets.find((s) => s.sheetName === 'LGS-1')?.compatible).toBe(true);
    expect(analysis.sheets.find((s) => s.sheetName === 'LGS-2')?.compatible).toBe(true);
    expect(analysis.selectedSheetName).toBeUndefined();
    expect(analysis.issues.join(' ')).toMatch(/Birden fazla sayfa/);

    // default parse remains strict when ambiguous
    await expect(parseOkulistikExcel(buffer)).rejects.toThrow(/Birden fazla Excel sayfası/);

    // explicit mapping resolves ambiguity without guessing
    const mapping = analysis.sheets.find((s) => s.sheetName === 'LGS-2')?.suggestedMapping;
    expect(mapping).toBeTruthy();
    const parsed = await parseOkulistikExcelWithMapping(buffer, mapping!);
    expect(parsed.sheetName).toBe('LGS-2');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({
      rowNumber: 2,
      studentNumber: '900005',
      studentName: 'Sentetik Öğrenci B',
      className: '8-B',
      subjects: {
        turkish: {correct: 11, incorrect: 1},
        math: {correct: 13, incorrect: 7},
        science: {correct: 14, incorrect: 6},
      },
    });
  });

  it('detects explicit question counts from headers in analysis metadata', async () => {
    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Sonuçlar');
    worksheet.getCell('A1').value = 'Öğrenci No'; worksheet.getCell('B1').value = 'Ad Soyad'; worksheet.getCell('C1').value = 'Sınıf';
    worksheet.getCell('D1').value = 'Türkçe (20) D'; worksheet.getCell('E1').value = 'Türkçe (20) Y';
    worksheet.getCell('F1').value = 'Sosyal (10) D'; worksheet.getCell('G1').value = 'Sosyal (10) Y';
    worksheet.getCell('H1').value = 'Din (10) D'; worksheet.getCell('I1').value = 'Din (10) Y';
    worksheet.getCell('J1').value = 'İngilizce (10) D'; worksheet.getCell('K1').value = 'İngilizce (10) Y';
    worksheet.getCell('L1').value = 'Matematik (20) D'; worksheet.getCell('M1').value = 'Matematik (20) Y';
    worksheet.getCell('N1').value = 'Fen (20) D'; worksheet.getCell('O1').value = 'Fen (20) Y';
    worksheet.getCell('A2').value = 900006; worksheet.getCell('B2').value = 'Sentetik Öğrenci C'; worksheet.getCell('C2').value = '8-C';
    [20,0,10,0,10,0,10,0,20,0,20,0].forEach((v, i) => { worksheet.getCell(2, 4 + i).value = v; });
    const buffer = await workbook.xlsx.writeBuffer();

    const analysis = await analyzeOkulistikExcel(buffer);
    const mapping = analysis.sheets[0]?.suggestedMapping;
    expect(mapping?.subjects.turkish.detectedQuestionCount).toBe(20);
    expect(mapping?.subjects.math.detectedQuestionCount).toBe(20);
    expect(mapping?.subjects.social.detectedQuestionCount).toBe(10);
  });

  it('analyzes and parses a valid synthetic workbook through the mapping flow used by the UI', async () => {
    const buffer = await syntheticWorkbook({
      examName: 'Deneme Sınavı',
      examDate: '01.04.2027',
    });
    const analysis = await analyzeOkulistikExcel(buffer);
    const sheet = analysis.sheets.find((candidate) => candidate.compatible);
    expect(sheet?.suggestedMapping).toBeTruthy();

    const parsed = await parseOkulistikExcelWithMapping(buffer, sheet!.suggestedMapping!);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.studentNumber).toBe('0900001');
    expect(parsed.detectedExamName).toBe('Deneme Sınavı');
    expect(parsed.detectedExamDate).toBe('2027-04-01');
  });

  it('reports unreadable or invalid xlsx files clearly instead of as a generic internal error', async () => {
    const invalid = new Uint8Array([0, 1, 2, 3, 4, 5]).buffer;
    await expect(analyzeOkulistikExcel(invalid)).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ExamExcelParsingError);
      expect((error as Error).message).toMatch(/Excel dosyası okunamadı/);
      expect((error as Error).message).not.toMatch(/beklenmeyen bir hata/);
      return true;
    });
  });
});
