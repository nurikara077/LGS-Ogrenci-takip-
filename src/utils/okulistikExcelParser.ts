import type {Workbook as ExcelWorkbook, Worksheet} from 'exceljs';
import type {ExamSocialSubjectVariant, ExamSubjectKey, ExamSubjectScores, ParsedExamExcelRow} from '../types';
import {LGS_EXAM_SUBJECTS} from './examResultMetrics';
import {getExamSocialSubjectVariantFromLabel, getExamSubjectKey} from './examResultSubjects';

const MAX_ROWS = 1000;
const MAX_SHEET_ROWS = 5000;
const MAX_SHEET_COLUMNS = 200;
const HEADER_SCAN_ROWS = 30;
const MAX_XLSX_COMPRESSED_BYTES = 20 * 1024 * 1024;
const MAX_XLSX_ARCHIVE_ENTRIES = 1000;
const MAX_XLSX_ENTRY_BYTES = 32 * 1024 * 1024;
const MAX_XLSX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
export const EXCEL_SUBJECT_KEYS: ExamSubjectKey[] = ['turkish', 'social', 'religion', 'english', 'math', 'science'];

type HeaderRole = 'studentNumber' | 'studentName' | 'className';
type SubjectColumns = Record<ExamSubjectKey, {
  correct?: number;
  incorrect?: number;
  combined?: number;
  questionCount?: number;
  socialSubjectVariant?: ExamSocialSubjectVariant;
}>;

type HeaderMap = {
  studentNumber: number;
  studentName: number;
  className?: number;
  subjects: SubjectColumns;
  headerRow: number;
  headerHeight: number;
};

export type ParsedOkulistikExcelResult = {
  rows: ParsedExamExcelRow[];
  detectedExamName?: string;
  detectedExamDate?: string;
  /** @internal selected sheet name for analysis/mapping flows */
  sheetName?: string;
};

export type ExamExcelColumnOption = {
  column: number;
  label: string;
};

export type ExamExcelSubjectColumnMapping = {
  correct?: number;
  incorrect?: number;
  combined?: number;
  detectedQuestionCount?: number;
};

export type ExamExcelMapping = {
  sheetName: string;
  headerRow: number;
  headerHeight: number;
  studentNumberColumn?: number;
  studentNameColumn?: number;
  classNameColumn?: number;
  subjects: Record<ExamSubjectKey, ExamExcelSubjectColumnMapping>;
};

export type ExamExcelSheetAnalysis = {
  sheetName: string;
  compatible: boolean;
  suggestedMapping?: ExamExcelMapping;
  columnOptions: ExamExcelColumnOption[];
  warnings: string[];
};

export type ExamExcelAnalysis = {
  sheets: ExamExcelSheetAnalysis[];
  selectedSheetName?: string;
  issues: string[];
};

export class ExamExcelParsingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExamExcelParsingError';
  }
}

function scalarText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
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

function rawCellHeaderText(worksheet: Worksheet, startRow: number, height: number, column: number): string {
  const parts: string[] = [];
  for (let row = startRow; row < startRow + height; row += 1) {
    const text = scalarText(worksheet.getCell(row, column).value);
    if (text && parts.at(-1) !== text) parts.push(text);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function subjectLabelForMatch(header: string): string {
  const tokens = header.split(' ').filter(Boolean);
  const isDkabAbbreviation = tokens.slice(0, 4).join(' ') === 'd k a b';
  const filtered = tokens.filter((token, index) => {
    if (/^\d+$/.test(token)) return false;
    if (/^\(\d+\)$/.test(token) || /^\[\d+\]$/.test(token)) return false;
    if (isDkabAbbreviation && token === 'd' && index === 0) return true;
    return ![
      'dogru', 'dog', 'yanlis', 'yanl', 'd', 'y', 'dy', 'net', 'puan', 'soru', 'sayisi', 'sayi', 'adet',
      'correct', 'incorrect', 'wrong', 'right', 'count', 'true', 'false',
    ].includes(token);
  });
  return filtered.join(' ').trim();
}

function rawCellValue(worksheet: Worksheet, row: number, column: number): unknown {
  const value = worksheet.getCell(row, column).value;
  if (value && typeof value === 'object' && 'result' in value) return value.result;
  return value;
}

function normalizedLabelText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDetectedExamDate(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, '0');
    const day = String(value.getUTCDate()).padStart(2, '0');
    const iso = `${year}-${month}-${day}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : undefined;
  }
  const text = scalarText(value).trim();
  if (!text) return undefined;
  const numeric = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text)
    || /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!numeric) return undefined;
  let year: number;
  let month: number;
  let day: number;
  if (numeric[1].length === 4) {
    year = Number(numeric[1]);
    month = Number(numeric[2]);
    day = Number(numeric[3]);
  } else {
    day = Number(numeric[1]);
    month = Number(numeric[2]);
    year = Number(numeric[3]);
  }
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return undefined;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) {
    return undefined;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function detectExamMetadata(worksheet: Worksheet, headerRow: number): {detectedExamName?: string; detectedExamDate?: string} {
  const maxRow = Math.max(1, headerRow - 1);
  const maxColumn = Math.min(worksheet.columnCount || 30, MAX_SHEET_COLUMNS);
  let detectedExamName: string | undefined;
  let detectedExamDate: string | undefined;

  for (let row = 1; row <= maxRow; row += 1) {
    for (let column = 1; column <= maxColumn; column += 1) {
      const text = scalarText(rawCellValue(worksheet, row, column)).replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const normalized = normalizedLabelText(text);

      if (!detectedExamName) {
        const isExamNameLabel = /(^|[^a-z0-9])(sinav adi|deneme adi|deneme sinavi|sinav)([^a-z0-9]|$)/.test(normalized)
          && !/tarihi?/.test(normalized);
        if (isExamNameLabel) {
          const inline = text.replace(/^\s*(?:Sınav\s*Adı|Deneme\s*Adı|Deneme\s*Sınavı|Deneme|Sınav)\s*[:=\-–]\s*/iu, '').trim();
          const adjacentValues = Array.from({length: 5}, (_, index) => column + index + 1)
            .map((next) => scalarText(rawCellValue(worksheet, row, next)).replace(/\s+/g, ' ').trim())
            .filter((value) => value
              && !/^(?:sinav adi|deneme adi|sinav tarihi|deneme tarihi|tarih)$/u.test(normalizeHeader(value)));
          const candidate = (inline && inline !== text ? inline : '').trim()
            || adjacentValues.find((value) => value.length <= 120 && !parseDetectedExamDate(value))
            || '';
          if (candidate && candidate.length <= 120) detectedExamName = candidate.replace(/\s+/g, ' ').trim();
        }
      }

      if (!detectedExamDate) {
        const isDateLabel = /^(?:sinav tarihi|deneme tarihi|tarih)(?:\s*[:=\-–]|$)/.test(normalized);
        if (isDateLabel) {
          const inline = text.replace(/^\s*(?:Sınav\s*Tarihi|Deneme\s*Tarihi|Tarih)\s*[:=\-–]\s*/iu, '').trim();
          const candidates: unknown[] = [];
          if (inline && inline !== text) candidates.push(inline);
          for (let offset = 1; offset <= 5; offset += 1) {
            const adjacent = rawCellValue(worksheet, row, column + offset);
            if (/\btarih(?:i)?\b/.test(normalizedLabelText(scalarText(adjacent)))) break;
            candidates.push(adjacent);
          }
          for (const candidate of candidates) {
            const parsed = parseDetectedExamDate(candidate);
            if (parsed) {
              detectedExamDate = parsed;
              break;
            }
          }
        }
      }
    }
  }

  return {
    ...(detectedExamName ? {detectedExamName} : {}),
    ...(detectedExamDate ? {detectedExamDate} : {}),
  };
}

function detectQuestionCountFromHeader(header: string): number | undefined {
  // Explicit patterns only (no guessing): "Türkçe (20)", "Türkçe [10]", "Matematik - 20 Soru"
  const paren = /\((\d{1,3})\)/u.exec(header);
  if (paren) {
    const value = Number(paren[1]);
    return value > 0 && value <= 200 ? value : undefined;
  }
  const bracket = /\[(\d{1,3})\]/.exec(header);
  if (bracket) {
    const value = Number(bracket[1]);
    return value > 0 && value <= 200 ? value : undefined;
  }
  const suffix = /\b(\d{1,3})\s*soru\b/iu.exec(header);
  if (suffix) {
    const value = Number(suffix[1]);
    return value > 0 && value <= 200 ? value : undefined;
  }
  return undefined;
}

function headerRole(value: string): HeaderRole | undefined {
  if (/(?:^|\s)(?:ogrenci|ogr)\s*(?:no|numara|numarasi)(?:\s|$)/.test(value)
    || /(?:^|\s)okul\s*(?:no|numara|numarasi)(?:\s|$)/.test(value)
    || /^(?:no|num|numara|numarasi)$/.test(value)
    || /(?:^|\s)student\s*(?:no|number|id)(?:\s|$)/.test(value)
    || /(?:^|\s)school\s*(?:no|number|id)(?:\s|$)/.test(value)) return 'studentNumber';
  if (/(?:ogrenci|ogr\s*)?(?:adi\s*soyadi|ad\s*soyad|isim\s*soyisim)(?:\s|$)/.test(value)
    || /(?:^|\s)(?:ogrenci|ogr)\s*(?:adi|ismi)(?:\s|$)/.test(value)
    || /^(?:ogrenci|student)$/.test(value)
    || /(?:^|\s)(?:full\s*)?name(?:\s|$)/.test(value)
    || /student\s*name/.test(value)) return 'studentName';
  if (/(?:^|\s)(?:sinif|sinifi|sube|subesi|grup|class|branch|group)(?:\s|$)/.test(value)) return 'className';
  return undefined;
}

function scoreKind(value: string): 'correct' | 'incorrect' | 'combined' | undefined {
  const tokens = value.split(' ').filter(Boolean);
  const explicitCorrect = tokens.some((token) => ['dogru', 'dog', 'correct', 'right', 'true'].includes(token));
  const explicitIncorrect = tokens.some((token) => ['yanlis', 'yanl', 'incorrect', 'wrong', 'false'].includes(token));
  if (explicitCorrect || explicitIncorrect) {
    if (explicitCorrect && explicitIncorrect) return 'combined';
    return explicitCorrect ? 'correct' : 'incorrect';
  }
  const abbreviatedTokens = tokens.slice(0, 4).join(' ') === 'd k a b' ? tokens.slice(1) : tokens;
  const correct = abbreviatedTokens.includes('d');
  const incorrect = abbreviatedTokens.includes('y');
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
        const kind = scoreKind(header);
        const subjectLabel = subjectLabelForMatch(header);
        const subjectKey = kind
          ? (getExamSubjectKey('', subjectLabel) || getExamSubjectKey(subjectLabel.replace(/\s/g, ''), subjectLabel) || getExamSubjectKey('', header))
          : undefined;

        // Prefer subject score columns over identity labels when a subject+kind is recognized.
        if (subjectKey && kind) {
          const current = subjects[subjectKey];
          const socialSubjectVariant = subjectKey === 'social'
            ? getExamSocialSubjectVariantFromLabel(subjectLabel)
            : undefined;
          if (socialSubjectVariant) {
            if (current.socialSubjectVariant && current.socialSubjectVariant !== socialSubjectVariant) invalid = true;
            current.socialSubjectVariant = socialSubjectVariant;
          }
          if (kind === 'combined') {
            if (current.combined !== undefined || current.correct !== undefined || current.incorrect !== undefined) {
              invalid = true;
            }
            current.combined = column;
          } else {
            if (current.combined !== undefined || current[kind] !== undefined) invalid = true;
            current[kind] = column;
          }
          continue;
        }

        // K12NET'in "Öğrenci Toplu Sonuç Listesi" çıktısı kimlik alanlarında
        // üç katmanlı başlık kullanır (ör. "Kişisel Bilgiler / Öğrenci / Öğrenci").
        // Üst grup etiketleri anlamlı yaprak başlığı gölgelediğinde yalnızca en alt
        // başlığa geri düş; ders sütunları yukarıda zaten subject+kind olarak ayrıldı.
        const leafHeader = cellHeader(worksheet, startRow + height - 1, 1, column);
        const role = headerRole(header) || headerRole(leafHeader);
        if (role) {
          if (role === 'studentNumber') {
            if (studentNumber !== undefined) invalid = true;
            studentNumber = column;
          } else if (role === 'studentName') {
            // "Öğrenci" tek başına hem no hem ad için kullanılabildiğinden, no henüz yoksa
            // ve başlık salt "ogrenci"/"student" ise ad olarak alma.
            const isGenericStudent = /^(?:ogrenci|student)$/.test(header);
            if (isGenericStudent && studentNumber === undefined) continue;
            if (studentName !== undefined) invalid = true;
            studentName = column;
          } else {
            if (className !== undefined) invalid = true;
            className = column;
          }
        }
      }

      const hasAllSubjectPairs = EXCEL_SUBJECT_KEYS.every((key) => {
        const columns = subjects[key];
        return columns.combined !== undefined
          || (columns.correct !== undefined && columns.incorrect !== undefined);
      });
      if (!invalid && studentNumber !== undefined && studentName !== undefined && hasAllSubjectPairs) {
        return {
          studentNumber,
          studentName,
          ...(className !== undefined ? {className} : {}),
          subjects,
          headerRow: startRow + height - 1,
          headerHeight: height,
        };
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

function isBlankScore(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function readScore(value: unknown, label: string, rowNumber: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const score = Number(value.trim());
    if (Number.isSafeInteger(score)) return score;
  }
  throw new ExamExcelParsingError(
    `${rowNumber}. satırdaki ${label} okunamadı. Doğru ve yanlış hücrelerini kaynak raporla karşılaştırın.`,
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
    .filter((column): column is number => column !== undefined)
    .some((column) => scalarText(cellValue(worksheet, row, column)) !== '');
  const scores = EXCEL_SUBJECT_KEYS.some((key) => {
    const columns = header.subjects[key];
    return [columns.correct, columns.incorrect, columns.combined]
      .some((column) => column !== undefined && scalarText(cellValue(worksheet, row, column)) !== '');
  });
  return identity || scores;
}

const SUMMARY_ROW_LABELS = new Set([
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

function isSummaryLabel(value: string): boolean {
  const normalized = normalizedLabelText(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return SUMMARY_ROW_LABELS.has(normalized)
    || /(?:^|\s)(?:ortalama|toplam|istatistik(?:ler)?|en yuksek|en dusuk|standart sapma|min(?:imum)?|max(?:imum)?)(?:\s|$)/.test(normalized);
}

function isSummaryRow(worksheet: Worksheet, row: number, header: HeaderMap): boolean {
  const identity = [
    header.studentNumber,
    header.studentName,
    header.className,
  ].filter((column): column is number => column !== undefined)
    .map((column) => scalarText(cellValue(worksheet, row, column)).trim());
  return identity.some(isSummaryLabel) || identity.every((value) => !value);
}

const IGNORABLE_EXTRA_HEADER_TOKENS = new Set([
  'b',
  'bos',
  'basari',
  'dogru',
  'dusuk',
  'd',
  'geldigi',
  'giris',
  'gr',
  'grup',
  'h',
  'hatali',
  'istatistik',
  'istatistikler',
  'kb',
  'kisaltmalar',
  'kurum',
  'maksimum',
  'minimum',
  'n',
  'net',
  'okul',
  'ortalama',
  'p',
  'puan',
  'puanlari',
  'sapma',
  'sira',
  'standart',
  'toplam',
  'bolge',
  'y',
  'yuksek',
  'yanlis',
]);

function isIgnorableExtraHeader(value: string): boolean {
  const tokens = normalizeHeader(value).split(' ').filter((token) => !/^\d+$/.test(token));
  if (!tokens.length) return true;
  return tokens.some((token) => IGNORABLE_EXTRA_HEADER_TOKENS.has(token)
    || ['lgs', 'say', 'sayisal', 'soz', 'sozel'].includes(token));
}

function parseWorksheet(worksheet: Worksheet, header: HeaderMap): ParsedExamExcelRow[] {
  if (worksheet.rowCount > MAX_SHEET_ROWS || worksheet.columnCount > MAX_SHEET_COLUMNS) {
    throw new ExamExcelParsingError('Excel sayfası izin verilen satır veya sütun sınırını aşıyor.');
  }

  const rows: ParsedExamExcelRow[] = [];
  for (let rowNumber = header.headerRow + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    if (!rowHasData(worksheet, rowNumber, header)) continue;
    if (isSummaryRow(worksheet, rowNumber, header)) continue;
    const studentNumber = studentNumberText(worksheet, rowNumber, header.studentNumber);
    const studentName = requiredCellText(cellValue(worksheet, rowNumber, header.studentName), 'ad-soyad', rowNumber);
    const className = header.className === undefined
      ? undefined
      : scalarText(cellValue(worksheet, rowNumber, header.className)).trim().replace(/\s+/g, ' ') || undefined;
    if (className && className.length > 100) {
      throw new ExamExcelParsingError(`${rowNumber}. satırdaki sınıf alanı okunamadı; kayıt inceleme gerektiriyor.`);
    }
    const subjects: ParsedExamExcelRow['subjects'] = {};

    for (const {key, label} of LGS_EXAM_SUBJECTS) {
      const columns = header.subjects[key];
      let score: ExamSubjectScores;
      if (columns.combined !== undefined) {
        const combined = cellValue(worksheet, rowNumber, columns.combined);
        if (isBlankScore(combined)) continue;
        score = readCombinedScore(combined, label, rowNumber);
      } else if (columns.correct !== undefined && columns.incorrect !== undefined) {
        const correct = cellValue(worksheet, rowNumber, columns.correct);
        const incorrect = cellValue(worksheet, rowNumber, columns.incorrect);
        if (isBlankScore(correct) && isBlankScore(incorrect)) continue;
        score = {
          correct: readScore(correct, `${label} doğru sayısı`, rowNumber),
          incorrect: readScore(incorrect, `${label} yanlış sayısı`, rowNumber),
        };
      } else {
        throw new ExamExcelParsingError('Excel’de altı dersin doğru/yanlış sütunları bulunamadı.');
      }
      const questionCount = columns.questionCount;
      subjects[key] = questionCount !== undefined ? {...score, questionCount} : score;
    }
    if (Object.keys(subjects).length === 0) {
      throw new ExamExcelParsingError(`${rowNumber}. satırda hiçbir dersin doğru/yanlış sonucu yok.`);
    }
    rows.push({
      rowNumber,
      studentNumber,
      studentName,
      ...(className ? {className} : {}),
      ...(header.subjects.social.socialSubjectVariant
        ? {socialSubjectVariant: header.subjects.social.socialSubjectVariant}
        : {}),
      subjects,
    });
    if (rows.length > MAX_ROWS) {
      throw new ExamExcelParsingError('Excel’de izin verilen 1000 öğrenci sınırı aşılıyor.');
    }
  }
  if (!rows.length) throw new ExamExcelParsingError('Excel’de işlenebilir öğrenci satırı bulunamadı.');
  return rows;
}

const SPREADSHEETML_NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

type ZipEntrySizeMetadata = {
  _data?: {uncompressedSize?: number};
};

async function assertSafeSpreadsheetArchive(data: ArrayBuffer): Promise<void> {
  if (data.byteLength > MAX_XLSX_COMPRESSED_BYTES) {
    throw new ExamExcelParsingError('Excel dosyası 20 MiB güvenli yükleme sınırını aşıyor.');
  }
  const {default: JSZip} = await import('jszip');
  let archive: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    archive = await JSZip.loadAsync(data);
  } catch {
    throw new ExamExcelParsingError('Excel dosyası okunamadı. ZIP/OpenXML yapısı geçerli değil.');
  }
  const entries = Object.values(archive.files);
  if (entries.length > MAX_XLSX_ARCHIVE_ENTRIES) {
    throw new ExamExcelParsingError('Excel arşivinde güvenli sınırı aşan sayıda dosya bulunuyor.');
  }
  let totalUncompressedBytes = 0;
  for (const entry of entries) {
    const size = Number((entry as typeof entry & ZipEntrySizeMetadata)._data?.uncompressedSize ?? 0);
    if (!Number.isFinite(size) || size < 0 || size > MAX_XLSX_ENTRY_BYTES) {
      throw new ExamExcelParsingError('Excel arşivindeki bir bölüm güvenli boyut sınırını aşıyor.');
    }
    totalUncompressedBytes += size;
    if (totalUncompressedBytes > MAX_XLSX_UNCOMPRESSED_BYTES) {
      throw new ExamExcelParsingError('Excel arşivinin açılmış boyutu güvenli sınırı aşıyor.');
    }
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function normalizeSpreadsheetXmlPrefixes(data: ArrayBuffer): Promise<ArrayBuffer> {
  const {default: JSZip} = await import('jszip');
  const archive = await JSZip.loadAsync(data);
  const namespace = escapeRegExp(SPREADSHEETML_NAMESPACE);
  const prefixedNamespace = new RegExp(`xmlns:([A-Za-z_][\\w.-]*)=["']${namespace}["']`, 'g');
  const defaultNamespace = new RegExp(`xmlns=["']${namespace}["']`);
  let changed = false;

  await Promise.all(Object.values(archive.files).map(async (entry) => {
    if (entry.name === 'xl/_rels/workbook.xml.rels') {
      const xml = await entry.async('string');
      const normalized = xml.replace(/Target=(["'])\/xl\//g, 'Target=$1');
      if (normalized !== xml) {
        archive.file(entry.name, normalized);
        changed = true;
      }
      return;
    }
    if (/^xl\/worksheets\/_rels\/[^/]+\.rels$/i.test(entry.name)) {
      const xml = await entry.async('string');
      const normalized = xml.replace(/Target=(["'])\/xl\//g, 'Target=$1../');
      if (normalized !== xml) {
        archive.file(entry.name, normalized);
        changed = true;
      }
      return;
    }
    if (entry.dir || !/^xl\/(?:workbook|sharedStrings|styles|worksheets\/[^/]+|tables\/[^/]+)\.xml$/i.test(entry.name)) {
      return;
    }

    let xml = await entry.async('string');
    const prefixes = [...xml.matchAll(prefixedNamespace)].map((match) => match[1]);
    for (const prefix of prefixes) {
      const escapedPrefix = escapeRegExp(prefix);
      xml = xml.replace(new RegExp(`<(/?)${escapedPrefix}:`, 'g'), '<$1');
      const declaration = new RegExp(`\\s+xmlns:${escapedPrefix}=["']${namespace}["']`);
      xml = defaultNamespace.test(xml)
        ? xml.replace(declaration, '')
        : xml.replace(declaration, ` xmlns="${SPREADSHEETML_NAMESPACE}"`);
      changed = true;
    }
    if (prefixes.length) archive.file(entry.name, xml);
  }));

  return changed ? archive.generateAsync({type: 'arraybuffer'}) : data;
}

// Validation and parsing must accept the same OpenXML variants.
export async function loadExamExcelWorkbook(data: ArrayBuffer): Promise<ExcelWorkbook> {
  await assertSafeSpreadsheetArchive(data);
  const {default: ExcelJS} = await import('exceljs');
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data);
    return workbook;
  } catch {
    try {
      const normalized = await normalizeSpreadsheetXmlPrefixes(data);
      if (normalized === data) throw new Error('No supported SpreadsheetML prefix was found.');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(normalized);
      return workbook;
    } catch {
      throw new ExamExcelParsingError('Excel dosyası okunamadı. Dosyanın bozuk olmadığından ve geçerli bir .xlsx (Excel Çalışma Kitabı) olduğundan emin olun; farklı biçimde kaydedip yeniden deneyin.');
    }
  }
}

function worksheetColumnOptions(worksheet: Worksheet, header: HeaderMap): ExamExcelColumnOption[] {
  const maxColumn = Math.min(worksheet.columnCount || 0, MAX_SHEET_COLUMNS);
  const options: ExamExcelColumnOption[] = [];
  for (let column = 1; column <= maxColumn; column += 1) {
    const label = scalarText(rawCellValue(worksheet, header.headerRow, column)).replace(/\s+/g, ' ').trim()
      || cellHeader(worksheet, header.headerRow - header.headerHeight + 1, header.headerHeight, column).replace(/\s+/g, ' ').trim();
    if (!label) continue;
    options.push({column, label: label.slice(0, 120)});
  }
  return options;
}

function suggestedMappingFromHeader(sheetName: string, worksheet: Worksheet, header: HeaderMap): ExamExcelMapping {
  const subjects = {} as Record<ExamSubjectKey, ExamExcelSubjectColumnMapping>;
  for (const key of EXCEL_SUBJECT_KEYS) {
    const cols = header.subjects[key];
    const refColumn = cols.correct ?? cols.combined ?? cols.incorrect;
    const headerText = refColumn
      ? rawCellHeaderText(worksheet, header.headerRow - header.headerHeight + 1, header.headerHeight, refColumn)
      : '';
    subjects[key] = {
      ...(cols.correct !== undefined ? {correct: cols.correct} : {}),
      ...(cols.incorrect !== undefined ? {incorrect: cols.incorrect} : {}),
      ...(cols.combined !== undefined ? {combined: cols.combined} : {}),
      ...(headerText ? (() => {
        const q = detectQuestionCountFromHeader(headerText);
        return q ? {detectedQuestionCount: q} : {};
      })() : {}),
    };
  }
  return {
    sheetName,
    headerRow: header.headerRow,
    headerHeight: header.headerHeight,
    studentNumberColumn: header.studentNumber,
    studentNameColumn: header.studentName,
    classNameColumn: header.className,
    subjects,
  };
}

function headerFromMapping(mapping: ExamExcelMapping): HeaderMap {
  if (!mapping.studentNumberColumn || !mapping.studentNameColumn) {
    throw new ExamExcelParsingError('Excel sütun eşleştirmesi eksik: öğrenci numarası ve ad-soyad alanları seçilmelidir.');
  }
  const subjects = emptySubjectColumns();
  for (const key of EXCEL_SUBJECT_KEYS) {
    const m = mapping.subjects[key];
    if (!m) throw new ExamExcelParsingError('Excel sütun eşleştirmesi eksik: tüm ders alanları seçilmelidir.');
    const hasPair = m.correct !== undefined && m.incorrect !== undefined;
    const hasCombined = m.combined !== undefined;
    if (hasPair === hasCombined) {
      throw new ExamExcelParsingError(`${key} dersi için doğru/yanlış alanları belirsiz; ayrı D-Y veya birleşik alan seçin.`);
    }
    subjects[key] = {
      ...(m.correct !== undefined ? {correct: m.correct} : {}),
      ...(m.incorrect !== undefined ? {incorrect: m.incorrect} : {}),
      ...(m.combined !== undefined ? {combined: m.combined} : {}),
      ...(m.detectedQuestionCount !== undefined ? {questionCount: m.detectedQuestionCount} : {}),
    };
  }
  const allCols = [
    mapping.studentNumberColumn,
    mapping.studentNameColumn,
    ...(mapping.classNameColumn !== undefined ? [mapping.classNameColumn] : []),
    ...EXCEL_SUBJECT_KEYS.flatMap((key) => {
      const s = subjects[key];
      return [s.correct, s.incorrect, s.combined].filter((v): v is number => typeof v === 'number');
    }),
  ];
  if (new Set(allCols).size !== allCols.length) {
    throw new ExamExcelParsingError('Excel sütun eşleştirmesinde aynı sütun birden fazla alan için seçilemez.');
  }
  return {
    studentNumber: mapping.studentNumberColumn,
    studentName: mapping.studentNameColumn,
    ...(mapping.classNameColumn !== undefined ? {className: mapping.classNameColumn} : {}),
    subjects,
    headerRow: mapping.headerRow,
    headerHeight: mapping.headerHeight || 1,
  };
}

export async function analyzeOkulistikExcel(data: ArrayBuffer): Promise<ExamExcelAnalysis> {
  try {
    const workbook = await loadExamExcelWorkbook(data);
    const visibleSheets = workbook.worksheets.filter((w) => w.state === 'visible');
    const issues: string[] = [];
    const sheets: ExamExcelSheetAnalysis[] = visibleSheets.map((worksheet) => {
      if (worksheet.rowCount > MAX_SHEET_ROWS || worksheet.columnCount > MAX_SHEET_COLUMNS) {
        return {
          sheetName: worksheet.name,
          compatible: false,
          columnOptions: [],
          warnings: ['Sayfa izin verilen satır veya sütun sınırını aşıyor.'],
        };
      }
      const header = findHeader(worksheet);
      if (!header) {
        // best-effort: try to expose columns from first non-empty row for manual mapping context
        let fallbackRow = 1;
        for (let r = 1; r <= Math.min(worksheet.rowCount, HEADER_SCAN_ROWS); r += 1) {
          if (worksheet.getRow(r).cellCount > 0) { fallbackRow = r; break; }
        }
        const maxColumn = Math.min(worksheet.columnCount || 0, 40);
        const columnOptions: ExamExcelColumnOption[] = [];
        for (let column = 1; column <= maxColumn; column += 1) {
          const label = scalarText(rawCellValue(worksheet, fallbackRow, column)).replace(/\s+/g, ' ').trim();
          if (label) columnOptions.push({column, label: label.slice(0, 120)});
        }
        const draftSubjects = {} as Record<ExamSubjectKey, ExamExcelSubjectColumnMapping>;
        for (const key of EXCEL_SUBJECT_KEYS) draftSubjects[key] = {};
        return {
          sheetName: worksheet.name,
          compatible: false,
          suggestedMapping: {
            sheetName: worksheet.name,
            headerRow: fallbackRow,
            headerHeight: 1,
            subjects: draftSubjects,
          },
          columnOptions,
          warnings: ['Bu sayfada desteklenen altı dersin doğru/yanlış alanları otomatik algılanamadı. Lütfen sütun eşleştirmesini seçin.'],
        };
      }
      const suggestedMapping = suggestedMappingFromHeader(worksheet.name, worksheet, header);
      const warnings: string[] = [];
      const mappedColumns = new Set<number>([
        header.studentNumber, header.studentName, header.className,
        ...EXCEL_SUBJECT_KEYS.flatMap((key) => {
          const s = header.subjects[key];
          return [s.correct, s.incorrect, s.combined].filter((v): v is number => typeof v === 'number');
        }),
      ]);
      let extraHeaderCount = 0;
      for (let column = 1; column <= Math.min(worksheet.columnCount || 0, MAX_SHEET_COLUMNS); column += 1) {
        const label = cellHeader(worksheet, header.headerRow - header.headerHeight + 1, header.headerHeight, column);
        if (label && !mappedColumns.has(column) && !isIgnorableExtraHeader(label)) extraHeaderCount += 1;
      }
      if (extraHeaderCount > 0) {
        warnings.push('Algılanmayan ek sütunlar bulundu; bu alanlar içe aktarımın dışında kalır ve gerekirse inceleme gerektirir.');
      }
      return {
        sheetName: worksheet.name,
        compatible: true,
        suggestedMapping,
        columnOptions: worksheetColumnOptions(worksheet, header),
        warnings,
      };
    });

    const compatible = sheets.filter((s) => s.compatible);
    let selectedSheetName: string | undefined;
    if (compatible.length === 1) selectedSheetName = compatible[0].sheetName;
    else if (compatible.length > 1) issues.push('Birden fazla sayfada sonuç tablosu algılandı; lütfen kullanılacak sayfayı seçin.');
    else issues.push('Desteklenen sonuç tablosu otomatik algılanamadı; sütun eşleştirmesini kontrol edin.');

    return {sheets, ...(selectedSheetName ? {selectedSheetName} : {}), issues};
  } catch (error) {
    if (error instanceof ExamExcelParsingError) throw error;
    throw new ExamExcelParsingError('Excel dosyası analiz edilirken beklenmeyen bir hata oluştu. Dosya geçerliyse lütfen tekrar deneyin veya farklı bir biçimde kaydedin.');
  }
}

export async function parseOkulistikExcelWithMapping(
  data: ArrayBuffer,
  mapping: ExamExcelMapping,
): Promise<ParsedOkulistikExcelResult> {
  try {
    const workbook = await loadExamExcelWorkbook(data);
    const worksheet = workbook.worksheets.find((w) => w.name === mapping.sheetName && w.state === 'visible')
      || workbook.getWorksheet(mapping.sheetName);
    if (!worksheet) throw new ExamExcelParsingError('Seçilen Excel sayfası bulunamadı.');
    if (worksheet.rowCount > MAX_SHEET_ROWS || worksheet.columnCount > MAX_SHEET_COLUMNS) {
      throw new ExamExcelParsingError('Excel sayfası izin verilen satır veya sütun sınırını aşıyor.');
    }
    const header = headerFromMapping(mapping);
    const normalizedHeader: HeaderMap = {...header, headerHeight: Math.max(1, Math.min(3, header.headerHeight || 1))};
    const socialColumns = normalizedHeader.subjects.social;
    const socialReferenceColumn = socialColumns.correct ?? socialColumns.combined ?? socialColumns.incorrect;
    if (socialReferenceColumn !== undefined) {
      socialColumns.socialSubjectVariant = getExamSocialSubjectVariantFromLabel(subjectLabelForMatch(
        cellHeader(
          worksheet,
          normalizedHeader.headerRow - normalizedHeader.headerHeight + 1,
          normalizedHeader.headerHeight,
          socialReferenceColumn,
        ),
      ));
    }
    return {
      rows: parseWorksheet(worksheet, normalizedHeader),
      ...detectExamMetadata(worksheet, normalizedHeader.headerRow),
      sheetName: worksheet.name,
    };
  } catch (error) {
    if (error instanceof ExamExcelParsingError) throw error;
    throw new ExamExcelParsingError('Excel dosyası işlenirken beklenmeyen bir hata oluştu. Dosya geçerliyse lütfen tekrar deneyin veya farklı bir biçimde kaydedin.');
  }
}

export async function parseOkulistikExcel(data: ArrayBuffer): Promise<ParsedOkulistikExcelResult> {
  try {
    const workbook = await loadExamExcelWorkbook(data);
    const matchingWorksheets = workbook.worksheets.flatMap((worksheet) => {
      if (worksheet.state !== 'visible') return [];
      const header = findHeader(worksheet);
      return header ? [{worksheet, header}] : [];
    });
    if (matchingWorksheets.length !== 1) {
      throw new ExamExcelParsingError(matchingWorksheets.length
        ? 'Birden fazla Excel sayfasında sonuç tablosu bulundu; hangi tablonun kullanılacağı belirsiz.'
        : 'Excel biçimi desteklenmiyor. Öğrenci numarası, ad-soyad ve altı dersin Doğru/Yanlış başlıklarını içeren bir sonuç dosyası kullanın.');
    }
    const {worksheet, header} = matchingWorksheets[0];
    return {
      rows: parseWorksheet(worksheet, header),
      ...detectExamMetadata(worksheet, header.headerRow),
      sheetName: worksheet.name,
    };
  } catch (error) {
    if (error instanceof ExamExcelParsingError) throw error;
    throw new ExamExcelParsingError('Excel dosyası işlenirken beklenmeyen bir hata oluştu. Dosya geçerliyse lütfen tekrar deneyin veya farklı bir biçimde kaydedin.');
  }
}
