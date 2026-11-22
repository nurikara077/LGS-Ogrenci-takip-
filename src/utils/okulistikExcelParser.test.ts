import {Workbook} from 'exceljs';
import {describe, expect, it} from 'vitest';
import {ExamExcelParsingError, parseOkulistikExcel} from './okulistikExcelParser';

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
  missingScience?: boolean;
  examName?: string;
  examDate?: string | Date;
  ambiguousExamDate?: string;
} = {}) {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');

  let headerRow = 1;
  if (options.examName !== undefined || options.examDate !== undefined || options.ambiguousExamDate !== undefined) {
    worksheet.getCell('A1').value = 'Sınav Adı';
    worksheet.getCell('B1').value = options.examName ?? '';
    worksheet.getCell('A2').value = 'Sınav Tarihi';
    if (options.ambiguousExamDate !== undefined) {
      worksheet.getCell('B2').value = options.ambiguousExamDate;
    } else {
      worksheet.getCell('B2').value = options.examDate ?? '';
    }
    headerRow = 3;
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
  worksheet.getCell(`C${dataRow}`).value = 517;
  worksheet.getCell(`C${dataRow}`).numFmt = '0000';
  worksheet.getCell(`D${dataRow}`).value = 'Aras Tutuk';
  column = 5;
  for (const [index] of subjects.entries()) {
    if (options.missingScience && index === subjects.length - 1) continue;
    worksheet.getCell(dataRow, column).value = options.invalidScore && index === 0 ? 8.5 : index + 10;
    worksheet.getCell(dataRow, column + 1).value = index + 1;
    worksheet.getCell(dataRow, column + 2).value = 9.5;
    column += 3;
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

describe('parseOkulistikExcel', () => {
  it('reads the six Doğru/Yanlış pairs, preserves formatted student numbers, and ignores net/total fields', async () => {
    const parsed = await parseOkulistikExcel(await syntheticWorkbook());

    expect(parsed.rows).toEqual([{
      rowNumber: 3,
      studentNumber: '0517',
      studentName: 'Aras Tutuk',
      className: '8-A',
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

  it('detects exam name and date labels above the table without guessing missing values', async () => {
    const parsed = await parseOkulistikExcel(await syntheticWorkbook({
      examName: '  Mart HBS Denemesi  ',
      examDate: '15.03.2027',
    }));

    expect(parsed.detectedExamName).toBe('Mart HBS Denemesi');
    expect(parsed.detectedExamDate).toBe('2027-03-15');
    expect(parsed.rows[0]?.rowNumber).toBe(5);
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
    await expect(parseOkulistikExcel(await syntheticWorkbook({missingScience: true})))
      .rejects.toThrow('Öğrenci numarası, ad-soyad, sınıf ve altı dersin Doğru/Yanlış');
  });

  it('leaves non-integer score values for administrator review instead of rounding them', async () => {
    await expect(parseOkulistikExcel(await syntheticWorkbook({invalidScore: true})))
      .rejects.toThrow('doğru/yanlış sayısı belirsiz');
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

    worksheet.getCell('A2').value = 'Deneme Öğrenci';
    worksheet.getCell('B2').value = '8-B';
    worksheet.getCell('C2').value = 42;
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
      studentNumber: '042',
      studentName: 'Deneme Öğrenci',
      className: '8-B',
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
});
