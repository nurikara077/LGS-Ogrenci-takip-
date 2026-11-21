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

  it('detects a PDF selected with .xlsx extension and guides the user to PDF upload', async () => {
    const pdfBuffer = new TextEncoder().encode('%PDF-1.7 fake pdf content').buffer;
    await expect(parseOkulistikExcel(pdfBuffer))
      .rejects.toThrow('PDF biçiminde görünüyor');
  });

  it('returns a user-readable error for an invalid workbook', async () => {
    await expect(parseOkulistikExcel(new TextEncoder().encode('not a workbook').buffer))
      .rejects.toBeInstanceOf(ExamExcelParsingError);
  });
});
