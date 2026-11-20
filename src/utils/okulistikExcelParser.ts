import type {Worksheet} from 'exceljs';
import type {ExamSubjectKey, ParsedExamExcelRow} from '../types';
import {getExamSubjectKey} from './examResultSubjects';

const MAX_ROWS = 1000;
const MAX_SHEET_ROWS = 5000;
const MAX_SHEET_COLUMNS = 200;
const HEADER_SCAN_ROWS = 30;
const SUBJECT_KEYS: ExamSubjectKey[] = ['turkish', 'social', 'religion', 'english', 'math', 'science'];

type HeaderRole = 'studentNumber' | 'studentName' | 'className';
type SubjectColumns = Record<ExamSubjectKey, {correct?: number; incorrect?: number; combined?: number}>;

type HeaderMap = {
  studentNumber: number;
  studentName: number;
  className: number;
  subjects: SubjectColumns;
  headerRow: number;
};

export class ExamExcelParsingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExamExcelParsingError';
  }
}

function scalarText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (!value || typeof value !== 'object') return '';
  if ('result' in value) return scalarText(value.result);
  if ('richText' in value && Array.isArray(value.richText)) {
    return value.richText.map((item) => scalarText((item as {text?: unknown}).text)).join('').trim();
  }
  if ('text' in value && typeof value.text === 'string') return value.text.trim();
  return '';
}

function normalizeHeader(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function cellHeader(worksheet: Worksheet, startRow: number, height: number, column: number): string {
  const parts: string[] = [];
  for (let row = startRow; row < startRow + height; row += 1) {
    const text = scalarText(worksheet.getCell(row, column).value);
    if (text && parts.at(-1) !== text) parts.push(text);
  }
  return normalizeHeader(parts.join(' '));
}

function headerRole(value: string): HeaderRole | undefined {
  if (/(?:^|\s)(?:ogrenci|ogr)\s*(?:no|numara|numarasi)(?:\s|$)/.test(value)
    || /(?:^|\s)okul\s*(?:no|numara|numarasi)(?:\s|$)/.test(value)
    || /(?:^|\s)student\s*(?:no|number)(?:\s|$)/.test(value)) return 'studentNumber';
  if (/(?:ogrenci\s*)?(?:adi\s*soyadi|ad\s*soyad)(?:\s|$)/.test(value)
    || /(?:^|\s)(?:full\s*)?name(?:\s|$)/.test(value)
    || /student\s*name/.test(value)) return 'studentName';
  if (/(?:^|\s)(?:sinif|class)(?:\s|$)/.test(value)) return 'className';
  return undefined;
}

function scoreKind(value: string): 'correct' | 'incorrect' | 'combined' | undefined {
  const tokens = value.split(' ');
  const correct = tokens.some((token) => ['dogru', 'dog', 'd'].includes(token));
  const incorrect = tokens.some((token) => ['yanlis', 'yanl', 'y'].includes(token));
  if (correct && incorrect) return 'combined';
  if (correct) return 'correct';
  if (incorrect) return 'incorrect';
  return undefined;
}

function emptySubjectColumns(): SubjectColumns {
  return {
    turkish: {},
    social: {},
    religion: {},
    english: {},
    math: {},
    science: {},
  };
}

function findHeader(worksheet: Worksheet): HeaderMap | undefined {
  if (worksheet.rowCount > MAX_SHEET_ROWS || worksheet.columnCount > MAX_SHEET_COLUMNS) {
    throw new ExamExcelParsingError('Excel sayfası izin verilen satır veya sütun sınırını aşıyor.');
  }
  const lastRow = Math.min(worksheet.rowCount, HEADER_SCAN_ROWS);
  for (let startRow = 1; startRow <= lastRow; startRow += 1) {
    for (let height = 1; height <= 3 && startRow + height - 1 <= lastRow; height += 1) {
      let studentNumber: number | undefined;
      let studentName: number | undefined;
      let className: number | undefined;
      const subjects = emptySubjectColumns();
      let invalid = false;

      for (let column = 1; column <= worksheet.columnCount; column += 1) {
        const header = cellHeader(worksheet, startRow, height, column);
        if (!header) continue;
        const role = headerRole(header);
        if (role) {
          if (role === 'studentNumber') {
            if (studentNumber !== undefined) invalid = true;
            studentNumber = column;
          } else if (role === 'studentName') {
            if (studentName !== undefined) invalid = true;
            studentName = column;
          } else {
            if (className !== undefined) invalid = true;
            className = column;
          }
        }

        const subjectKey = getExamSubjectKey('', header);
        const kind = scoreKind(header);
        if (!subjectKey || !kind) continue;
        const current = subjects[subjectKey];
        if (kind === 'combined') {
          if (current.combined !== undefined || current.correct !== undefined || current.incorrect !== undefined) {
            invalid = true;
          }
          current.combined = column;
        } else {
          if (current.combined !== undefined || current[kind] !== undefined) invalid = true;
          current[kind] = column;
        }
      }

      const hasAllSubjectPairs = SUBJECT_KEYS.every((key) => {
        const columns = subjects[key];
        return columns.combined !== undefined
          || (columns.correct !== undefined && columns.incorrect !== undefined);
      });
      if (!invalid && studentNumber !== undefined && studentName !== undefined && className !== undefined
        && hasAllSubjectPairs) {
        return {studentNumber, studentName, className, subjects, headerRow: startRow + height - 1};
      }
    }
  }
  return undefined;
}

function cellValue(worksheet: Worksheet, row: number, column: number): unknown {
  const value = worksheet.getCell(row, column).value;
  if (value && typeof value === 'object' && 'result' in value) return value.result;
  if (value && typeof value === 'object' && 'richText' in value && Array.isArray(value.richText)) {
    return scalarText(value);
  }
  if (value && typeof value === 'object' && 'text' in value && typeof value.text === 'string') {
    return value.text;
  }
  return value;
}

function requiredCellText(value: unknown, label: string, rowNumber: number): string {
  const text = scalarText(value).trim().replace(/\s+/g, ' ');
  if (!text || text.length > 200) {
    throw new ExamExcelParsingError(`${rowNumber}. satırdaki ${label} okunamadı; kayıt inceleme gerektiriyor.`);
  }
  return text;
}

function studentNumberText(worksheet: Worksheet, row: number, column: number): string {
  const cell = worksheet.getCell(row, column);
  const value = cellValue(worksheet, row, column);
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    const zeroFormat = /^0+$/.test(cell.numFmt) ? cell.numFmt.length : 0;
    return String(value).padStart(zeroFormat, '0');
  }
  return requiredCellText(value, 'öğrenci numarası', row);
}

function readScore(value: unknown, label: string, rowNumber: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  throw new ExamExcelParsingError(
    `${rowNumber}. satırdaki ${label} doğru/yanlış sayısı belirsiz; kayıt inceleme gerektiriyor.`,
  );
}

function readCombinedScore(value: unknown, label: string, rowNumber: number): {correct: number; incorrect: number} {
  const text = scalarText(value);
  const match = /^\s*(\d+)\s*(?:\/|[-–])\s*(\d+)\s*$/.exec(text);
  if (!match) {
    throw new ExamExcelParsingError(
      `${rowNumber}. satırdaki ${label} doğru/yanlış çifti okunamadı; kayıt inceleme gerektiriyor.`,
    );
  }
  return {correct: Number(match[1]), incorrect: Number(match[2])};
}

function rowHasData(worksheet: Worksheet, row: number, header: HeaderMap): boolean {
  const identity = [header.studentNumber, header.studentName, header.className]
    .some((column) => scalarText(cellValue(worksheet, row, column)) !== '');
  const scores = SUBJECT_KEYS.some((key) => {
    const columns = header.subjects[key];
    return [columns.correct, columns.incorrect, columns.combined]
      .some((column) => column !== undefined && scalarText(cellValue(worksheet, row, column)) !== '');
  });
  return identity || scores;
}

function parseWorksheet(worksheet: Worksheet, header: HeaderMap): ParsedExamExcelRow[] {
  if (worksheet.rowCount > MAX_SHEET_ROWS || worksheet.columnCount > MAX_SHEET_COLUMNS) {
    throw new ExamExcelParsingError('Excel sayfası izin verilen satır veya sütun sınırını aşıyor.');
  }

  const rows: ParsedExamExcelRow[] = [];
  for (let rowNumber = header.headerRow + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    if (!rowHasData(worksheet, rowNumber, header)) continue;
    const studentNumber = studentNumberText(worksheet, rowNumber, header.studentNumber);
    const studentName = requiredCellText(cellValue(worksheet, rowNumber, header.studentName), 'ad-soyad', rowNumber);
    const className = requiredCellText(cellValue(worksheet, rowNumber, header.className), 'sınıf', rowNumber);
    const subjects = {} as ParsedExamExcelRow['subjects'];

    for (const key of SUBJECT_KEYS) {
      const columns = header.subjects[key];
      if (columns.combined !== undefined) {
        subjects[key] = readCombinedScore(
          cellValue(worksheet, rowNumber, columns.combined),
          key,
          rowNumber,
        );
      } else if (columns.correct !== undefined && columns.incorrect !== undefined) {
        subjects[key] = {
          correct: readScore(cellValue(worksheet, rowNumber, columns.correct), `${key} doğru`, rowNumber),
          incorrect: readScore(cellValue(worksheet, rowNumber, columns.incorrect), `${key} yanlış`, rowNumber),
        };
      } else {
        throw new ExamExcelParsingError('Excel’de altı dersin doğru/yanlış sütunları bulunamadı.');
      }
    }
    rows.push({rowNumber, studentNumber, studentName, className, subjects});
    if (rows.length > MAX_ROWS) {
      throw new ExamExcelParsingError('Excel’de izin verilen 1000 öğrenci sınırı aşılıyor.');
    }
  }
  if (!rows.length) throw new ExamExcelParsingError('Excel’de işlenebilir öğrenci satırı bulunamadı.');
  return rows;
}

export async function parseOkulistikExcel(data: ArrayBuffer): Promise<ParsedExamExcelRow[]> {
  try {
    const {Workbook} = await import('exceljs');
    const workbook = new Workbook();
    await workbook.xlsx.load(data);
    const matchingWorksheets = workbook.worksheets.flatMap((worksheet) => {
      if (worksheet.state !== 'visible') return [];
      const header = findHeader(worksheet);
      return header ? [{worksheet, header}] : [];
    });
    if (matchingWorksheets.length !== 1) {
      throw new ExamExcelParsingError(matchingWorksheets.length
        ? 'Birden fazla Excel sayfasında sonuç tablosu bulundu; hangi tablonun kullanılacağı belirsiz.'
        : 'Excel biçimi desteklenmiyor. Öğrenci numarası, ad-soyad, sınıf ve altı dersin Doğru/Yanlış başlıklarını içeren OKULİSTİK HBS dosyası kullanın.');
    }
    return parseWorksheet(matchingWorksheets[0].worksheet, matchingWorksheets[0].header);
  } catch (error) {
    if (error instanceof ExamExcelParsingError) throw error;
    throw new ExamExcelParsingError('Excel dosyası güvenli biçimde okunamadı. Geçerli bir .xlsx dosyası seçip yeniden deneyin.');
  }
}
