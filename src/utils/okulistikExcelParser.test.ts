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

async function syntheticWorkbook(options: {invalidScore?: boolean; missingScience?: boolean} = {}) {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet('Sonuçlar');
  worksheet.getCell('A1').value = 'Sıra';
  worksheet.mergeCells('B1:D1');
  worksheet.getCell('B1').value = 'Öğrenci Bilgileri';
  worksheet.getCell('B2').value = 'Sınıf';
  worksheet.getCell('C2').value = 'Öğrenci No';
  worksheet.getCell('D2').value = 'Öğrenci Adı Soyadı';

  let column = 5;
  for (const [index, subject] of subjects.entries()) {
    if (options.missingScience && index === subjects.length - 1) continue;
    worksheet.mergeCells(1, column, 1, column + 2);
    worksheet.getCell(1, column).value = subject;
    worksheet.getCell(2, column).value = 'Doğru';
    worksheet.getCell(2, column + 1).value = 'Yanlış';
    worksheet.getCell(2, column + 2).value = 'Net';
    column += 3;
  }
  worksheet.getCell(1, column).value = 'HBS 78';
  worksheet.getCell(1, column + 1).value = 'Puan';
  worksheet.getCell(1, column + 2).value = 'Genel Ortalama';

  worksheet.getCell('B3').value = '8-A';
  worksheet.getCell('C3').value = 517;
  worksheet.getCell('C3').numFmt = '0000';
  worksheet.getCell('D3').value = 'Aras Tutuk';
  column = 5;
  for (const [index] of subjects.entries()) {
    if (options.missingScience && index === subjects.length - 1) continue;
    worksheet.getCell(3, column).value = options.invalidScore && index === 0 ? 8.5 : index + 10;
    worksheet.getCell(3, column + 1).value = index + 1;
    worksheet.getCell(3, column + 2).value = 9.5;
    column += 3;
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

describe('parseOkulistikExcel', () => {
  it('reads the six Doğru/Yanlış pairs, preserves formatted student numbers, and ignores net/total fields', async () => {
    const rows = await parseOkulistikExcel(await syntheticWorkbook());

    expect(rows).toEqual([{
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
});
