import {createRequire} from 'node:module';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {getDocument, GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {PDFDocumentProxy, TextItem} from 'pdfjs-dist/types/src/display/api.js';
import type {StudentExamResultSubject} from '../../src/types.js';
import {ExamResultsRequestError} from './examResultsErrors.js';

const appRequire = createRequire(join(process.cwd(), 'package.json'));
GlobalWorkerOptions.workerSrc = pathToFileURL(
  appRequire.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs'),
).href;

export type ExamPdfSubject = {
  id: string;
  name: string;
  code: string;
};

export type ExamPdfTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height?: number;
};

export type ExamPdfPage = {
  items: ExamPdfTextItem[];
};

export type ParsedExamPdfRow = {
  studentLabel: string;
  studentName: string;
  studentNumber?: string;
  subjects: Array<Pick<StudentExamResultSubject, 'subjectId' | 'subjectName' | 'correct' | 'incorrect'>>;
};

export type ParsedExamPdfDocument = {
  rows: ParsedExamPdfRow[];
  detectedExamName?: string;
  detectedExamDate?: string;
};

export type ExamStudentMatchCandidate = {
  id: string;
  fullName: string;
  studentNumber?: string;
};

type ExamPdfLine = {
  y: number;
  items: ExamPdfTextItem[];
};

export const DEFAULT_HBS_SUBJECT_QUESTION_COUNTS: Record<string, number> = {
  turkish: 15,
  social: 10,
  religion: 10,
  english: 10,
  math: 15,
  science: 15,
};

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ');
}

const DETECTED_PDF_DATE_PATTERN = /(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)/;

function parseDetectedPdfDate(value: string): string | undefined {
  const match = DETECTED_PDF_DATE_PATTERN.exec(value);
  if (!match) return undefined;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) {
    return undefined;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function cleanDetectedExamName(value: string): string {
  const normalizedLine = value.replace(/\s+/g, ' ').trim();
  const dateMatch = DETECTED_PDF_DATE_PATTERN.exec(normalizedLine);
  if (!dateMatch) return normalizedLine;

  const before = normalizedLine.slice(0, dateMatch.index).replace(/[-–—:|,]+$/g, '').trim();
  const after = normalizedLine.slice(dateMatch.index + dateMatch[0].length).replace(/^[-–—:|,]+/g, '').trim();
  const normalizedBefore = normalizeText(before);
  const beforeLooksLikeExamName = normalizedBefore.length >= 8
    && (normalizedBefore.includes('okulistik') || normalizedBefore.includes('hbs') || /\b(deneme|sinav|tyt|ayt|lgs)\b/.test(normalizedBefore));

  if (beforeLooksLikeExamName) return before;

  const withoutDate = `${before} ${after}`.replace(/\s+/g, ' ').trim();
  return withoutDate || normalizedLine;
}

export function detectPdfMetadata(pages: ExamPdfPage[]): {detectedExamName?: string; detectedExamDate?: string} {
  const pageLines = pages.map((page) => groupItemsByLine(page.items).map(lineText));
  const allLines = pageLines.flat();
  let detectedExamDate: string | undefined;
  for (const line of allLines) {
    detectedExamDate = parseDetectedPdfDate(line);
    if (detectedExamDate) break;
  }
  const normalizedCandidates = allLines
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 8 && line.length <= 160);
  const examName = normalizedCandidates.find((line) => {
    const normalized = normalizeText(line);
    return (normalized.includes('okulistik') || normalized.includes('hbs'))
      && !/^(?:sira|sinif|ogrenci|turkce|sosyal bilgiler|din kulturu|ingilizce|matematik|fen bilimleri)\b/.test(normalized);
  });
  const cleanedExamName = examName ? cleanDetectedExamName(examName) : undefined;
  return {
    ...(cleanedExamName ? {detectedExamName: cleanedExamName} : {}),
    ...(detectedExamDate ? {detectedExamDate} : {}),
  };
}

function normalizeMatchTokens(value: string): string {
  return normalizeText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function splitStudentNumber(studentLabel: string): {studentName: string; studentNumber?: string} {
  const match = /^\s*([\p{L}\p{N}-]+)\s+(.+)\s*$/u.exec(studentLabel);
  if (!match || !/\p{L}/u.test(match[2])) return {studentName: studentLabel.trim()};
  return {studentName: match[2].trim(), studentNumber: match[1]};
}

function subjectPosition(line: string, subject: ExamPdfSubject): number {
  const normalizedLine = normalizeText(line);
  const name = normalizeText(subject.name);
  const namePosition = normalizedLine.indexOf(name);
  if (namePosition >= 0) return namePosition;

  const compactLine = normalizedLine.replace(/[^\p{L}\p{N}]/gu, '');
  if (name.includes('din kulturu') && name.includes('ahlak bilgisi')) {
    const distinctiveWords = name.split(' ').filter((word) => word.length > 2 && word !== 've');
    if (distinctiveWords.includes('din') && distinctiveWords.includes('ahlak')
      && compactLine.includes('din') && compactLine.includes('ahlak')) {
      return compactLine.indexOf('din');
    }
  }

  const code = normalizeText(subject.code);
  let codePosition = normalizedLine.indexOf(code);
  while (codePosition >= 0) {
    const before = codePosition > 0 ? normalizedLine[codePosition - 1] : undefined;
    const afterIndex = codePosition + code.length;
    const after = afterIndex < normalizedLine.length ? normalizedLine[afterIndex] : undefined;
    if ((!before || !/[\p{L}\p{N}]/u.test(before)) && (!after || !/[\p{L}\p{N}]/u.test(after))) {
      return codePosition;
    }
    codePosition = normalizedLine.indexOf(code, codePosition + 1);
  }
  return -1;
}

function parseHeader(lines: string[], subjects: ExamPdfSubject[]) {
  for (let index = 0; index < lines.length; index += 1) {
    for (let lineCount = 1; lineCount <= 3 && index + lineCount <= lines.length; lineCount += 1) {
      const header = normalizeText(lines.slice(index, index + lineCount).join(' '));
      const orderedSubjects = subjects
        .map((subject) => ({subject, position: subjectPosition(header, subject)}))
        .filter((entry) => entry.position >= 0)
        .sort((left, right) => left.position - right.position);
      if (orderedSubjects.length === 0) continue;

      const hasCorrectLabel = /(?:^|\s)d(?:\s|$)|dogru/.test(header);
      const hasIncorrectLabel = /(?:^|\s)y(?:\s|$)|yanlis/.test(header);
      if (hasCorrectLabel && hasIncorrectLabel) {
        return {
          lineIndex: index + lineCount - 1,
          subjects: orderedSubjects.map((entry) => entry.subject),
        };
      }
    }
  }
  throw new ExamResultsRequestError(
    'PDF tablosunun biçimi desteklenmiyor. Ders başlıkları ile Doğru/Yanlış sütunları belirgin olan bireysel sonuç PDF’si veya OKULİSTİK HBS toplu sonuç tablosu kullanın.',
    400,
  );
}

export function parseExamResultsText(text: string, subjects: ExamPdfSubject[]): ParsedExamPdfRow[] {
  if (!subjects.length) {
    throw new ExamResultsRequestError('Kurumda etkin ders bulunamadı.', 400);
  }
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const {lineIndex, subjects: orderedSubjects} = parseHeader(lines, subjects);
  const identityHeader = normalizeText(lines.slice(0, lineIndex + 1).join(' '));
  const hasStudentNumberHeader = /\b(?:ogrenci|ogr)\b/.test(identityHeader)
    && /\b(?:no|numara|numarasi)\b/.test(identityHeader);
  const scoreCount = orderedSubjects.length * 2;
  const rows: ParsedExamPdfRow[] = [];

  for (const line of lines.slice(lineIndex + 1)) {
    const values = [...line.matchAll(/(?<![\p{L}\p{N}])\d+(?![\p{L}\p{N}])/gu)];
    if (values.length < scoreCount) continue;
    const scoreValues = values.slice(-scoreCount);
    const firstScoreOffset = scoreValues[0].index ?? 0;
    const studentLabel = line.slice(0, firstScoreOffset).trim();
    if (!/\p{L}/u.test(studentLabel)) continue;

    const parsedScores = scoreValues.map((value) => Number(value[0]));
    if (parsedScores.some((value) => !Number.isSafeInteger(value))) {
      throw new ExamResultsRequestError('PDF’de geçersiz doğru/yanlış sayısı bulundu.', 400);
    }
    const identity = hasStudentNumberHeader
      ? splitStudentNumber(studentLabel)
      : {studentName: studentLabel};
    rows.push({
      studentLabel,
      ...identity,
      subjects: orderedSubjects.map(({id, name}, subjectIndex) => ({
        subjectId: id,
        subjectName: name,
        correct: parsedScores[subjectIndex * 2],
        incorrect: parsedScores[subjectIndex * 2 + 1],
      })),
    });
  }

  if (rows.length === 0) {
    throw new ExamResultsRequestError(
      'PDF’de sonuç satırı bulunamadı. Metin seçilebilir, ders başlıkları tanınabilir bir PDF kullanın.',
      400,
    );
  }
  return rows;
}

function groupItemsByLine(items: ExamPdfTextItem[]): ExamPdfLine[] {
  const lines: ExamPdfLine[] = [];
  for (const item of [...items].sort((left, right) => right.y - left.y || left.x - right.x)) {
    const tolerance = Math.max(1.5, Math.min(4.5, ((item.height ?? 8) || 8) * 0.8));
    let line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= tolerance);
    if (!line) {
      line = {y: item.y, items: []};
      lines.push(line);
    }
    const previousCount = line.items.length;
    line.y = (line.y * previousCount + item.y) / (previousCount + 1);
    line.items.push(item);
  }
  return lines.map((line) => ({
    ...line,
    items: line.items.sort((left, right) => left.x - right.x),
  })).sort((left, right) => right.y - left.y);
}

function joinTextItems(items: ExamPdfTextItem[]): string {
  let value = '';
  let previous: ExamPdfTextItem | undefined;
  for (const item of [...items].sort((left, right) => left.x - right.x)) {
    if (previous && value && !/\s$/.test(value) && !/^\s/.test(item.text)) {
      const gap = item.x - (previous.x + previous.width);
      if (gap > 2.5) value += ' ';
    }
    value += item.text;
    previous = item;
  }
  return value.replace(/\s+/g, ' ').trim();
}

function lineText(line: ExamPdfLine): string {
  return joinTextItems(line.items);
}

function isHeaderMarker(text: string, marker: 'd' | 'y'): boolean {
  const normalized = normalizeText(text).replace(/[.\s]/g, '');
  return new RegExp(`^(?:0?[1-9])?${marker}$`).test(normalized);
}

function findCrystalHeader(lines: ExamPdfLine[]): {y: number; correctX: number; incorrectX: number} | undefined {
  for (const line of lines) {
    const correct = line.items.find((item) => item.x >= 150 && item.x < 180 && isHeaderMarker(item.text, 'd'));
    const incorrect = line.items.find((item) => item.x >= 180 && item.x < 210 && isHeaderMarker(item.text, 'y'));
    if (correct && incorrect && incorrect.x > correct.x) {
      return {y: line.y, correctX: correct.x, incorrectX: incorrect.x};
    }
  }
  return undefined;
}

function isNameLabel(value: string): boolean {
  return /\b(?:adi(?:\s+soyadi)?|ad(?:\s+soyad)?|soyadi?)\b/.test(value);
}

function isStudentNumberLabel(value: string): boolean {
  return /\b(?:ogrenci|ogr)\b/.test(value)
    && /\b(?:no|numara|numarasi)\b/.test(value);
}

function identityValue(
  page: ExamPdfPage,
  lines: ExamPdfLine[],
  matchesLabel: (value: string) => boolean,
  join: (items: ExamPdfTextItem[]) => string,
): string | undefined {
  const labelLine = lines.find((line) => {
    const label = normalizeText(joinTextItems(line.items.filter((item) => item.x < 150)));
    return matchesLabel(label);
  });
  if (!labelLine) return undefined;
  const valueItems = page.items.filter((item) =>
    item.x >= 150 && item.x < 300 && Math.abs(item.y - labelLine.y) <= 1.5);
  const value = join(valueItems);
  return value || undefined;
}

function parseCrystalReportPage(
  page: ExamPdfPage,
  lines: ExamPdfLine[],
  header: {y: number; correctX: number; incorrectX: number},
  subjects: ExamPdfSubject[],
): ParsedExamPdfRow {
  const studentName = identityValue(page, lines, isNameLabel, joinTextItems);
  if (!studentName) {
    throw new ExamResultsRequestError('PDF’de öğrenci adı güvenilir biçimde okunamadı.', 400);
  }
  const studentNumber = identityValue(page, lines, isStudentNumberLabel, (items) =>
    items.sort((left, right) => left.x - right.x)
      .map((item) => item.text)
      .join('')
      .replace(/\s+/g, ''));
  const studentLabel = [studentNumber, studentName].filter(Boolean).join(' ');
  const parsedSubjects: ParsedExamPdfRow['subjects'] = [];
  const parsedSubjectIds = new Set<string>();

  for (const line of lines) {
    if (line.y >= header.y || line.y <= header.y - 120) continue;
    const text = normalizeText(lineText(line));
    const matches = subjects
      .map((subject) => ({subject, position: subjectPosition(text, subject)}))
      .filter((entry) => entry.position >= 0);
    if (!matches.length) continue;

    const scoreItems = page.items.filter((item) =>
      Math.abs(item.y - line.y) <= 1.5
      && /^\d+$/.test(item.text.trim())
      && item.x >= header.correctX
      && item.x < header.incorrectX + 25);
    const correctItems = scoreItems.filter((item) => item.x < header.incorrectX);
    const incorrectItems = scoreItems.filter((item) => item.x >= header.incorrectX);
    if (!scoreItems.length) continue;
    if (matches.length !== 1 || correctItems.length !== 1 || incorrectItems.length !== 1) {
      throw new ExamResultsRequestError('PDF’de doğru/yanlış sayıları güvenilir biçimde eşleştirilemedi.', 400);
    }
    const {subject} = matches[0];
    if (parsedSubjectIds.has(subject.id)) {
      throw new ExamResultsRequestError('PDF’de aynı ders için birden fazla sonuç satırı bulundu.', 400);
    }
    const correct = Number(correctItems[0].text.trim());
    const incorrect = Number(incorrectItems[0].text.trim());
    if (!Number.isSafeInteger(correct) || !Number.isSafeInteger(incorrect)) {
      throw new ExamResultsRequestError('PDF’de geçersiz doğru/yanlış sayısı bulundu.', 400);
    }
    parsedSubjects.push({
      subjectId: subject.id,
      subjectName: subject.name,
      correct,
      incorrect,
    });
    parsedSubjectIds.add(subject.id);
  }

  if (!parsedSubjects.length) {
    throw new ExamResultsRequestError(
      'PDF’de tanınan dersler için doğru/yanlış sonuçları bulunamadı.',
      400,
    );
  }
  return {
    studentLabel,
    studentName: studentName.trim(),
    ...(studentNumber ? {studentNumber: studentNumber.trim()} : {}),
    subjects: parsedSubjects,
  };
}

const HBS_SUBJECT_ORDER = ['turkish', 'social', 'religion', 'english', 'math', 'science'] as const;

const HBS_SUBJECTS = [
  {key: 'turkish', aliases: ['turkce']},
  {key: 'social', aliases: ['sosyal bilgiler']},
  {key: 'religion', aliases: ['din kulturu', 'din kulturu ve ahlak bilgisi']},
  {key: 'english', aliases: ['ingilizce']},
  {key: 'math', aliases: ['matematik']},
  {key: 'science', aliases: ['fen bilimleri']},
] as const;

type HbsSubjectKey = typeof HBS_SUBJECTS[number]['key'];

type HbsSubjectColumn = {
  key: HbsSubjectKey;
  subject: ExamPdfSubject;
  center: number;
  left: number;
  right: number;
};

type HbsTableHeader = {
  lineIndex: number;
  line: ExamPdfLine;
  columns: HbsSubjectColumn[];
};

function hbsSubjectKey(subject: ExamPdfSubject): HbsSubjectKey | undefined {
  const code = normalizeText(subject.code).replace(/[^a-z0-9]/g, '');
  const name = normalizeText(subject.name);
  if (code === 'tur' || name.includes('turkce')) return 'turkish';
  if (code === 'sos' || name.includes('sosyal bilgiler')) return 'social';
  if (code === 'din' || name.includes('din kultur')) return 'religion';
  if (code === 'ing' || name.includes('ingilizce')) return 'english';
  if (code === 'mat' || name.includes('matematik')) return 'math';
  if (code === 'fen' || name.includes('fen bilimleri')) return 'science';
  return undefined;
}

function hbsLabelPosition(text: string, key: HbsSubjectKey): number {
  const normalized = normalizeText(text);
  let bestPosition = -1;
  for (const alias of HBS_SUBJECTS.find((entry) => entry.key === key)?.aliases ?? []) {
    let position = normalized.indexOf(alias);
    while (position >= 0) {
      const before = position > 0 ? normalized[position - 1] : undefined;
      const afterIndex = position + alias.length;
      const after = afterIndex < normalized.length ? normalized[afterIndex] : undefined;
      if ((!before || !/[\p{L}\p{N}]/u.test(before))
        && (!after || !/[\p{L}\p{N}]/u.test(after))) {
        bestPosition = bestPosition < 0 ? position : Math.min(bestPosition, position);
        break;
      }
      position = normalized.indexOf(alias, position + 1);
    }
  }
  return bestPosition;
}

function lineItemWindows(line: ExamPdfLine): Array<{
  text: string;
  center: number;
  startIndex: number;
  endIndex: number;
}> {
  const windows: Array<{text: string; center: number; startIndex: number; endIndex: number}> = [];
  for (let startIndex = 0; startIndex < line.items.length; startIndex += 1) {
    for (let endIndex = startIndex; endIndex < Math.min(line.items.length, startIndex + 4); endIndex += 1) {
      if (endIndex > startIndex) {
        const previous = line.items[endIndex - 1];
        if (line.items[endIndex].x - (previous.x + previous.width) > 24) break;
      }
      const items = line.items.slice(startIndex, endIndex + 1);
      windows.push({
        text: joinTextItems(items),
        center: (items[0].x + items[items.length - 1].x + items[items.length - 1].width) / 2,
        startIndex,
        endIndex,
      });
    }
  }
  return windows;
}

function findHbsSubjectAnchor(
  line: ExamPdfLine,
  key: HbsSubjectKey,
): {center: number; startIndex: number; endIndex: number} | undefined {
  const candidates = lineItemWindows(line).filter((window) => {
    const matches = HBS_SUBJECTS.filter((entry) => hbsLabelPosition(window.text, entry.key) >= 0);
    return matches.length === 1 && matches[0].key === key;
  }).sort((left, right) =>
    (left.endIndex - left.startIndex) - (right.endIndex - right.startIndex)
      || left.center - right.center);

  const distinct: typeof candidates = [];
  for (const candidate of candidates) {
    if (distinct.some((existing) =>
      candidate.startIndex <= existing.endIndex && candidate.endIndex >= existing.startIndex)) continue;
    distinct.push(candidate);
  }
  return distinct.length === 1 ? distinct[0] : undefined;
}

function isHbsIdentityHeader(text: string): boolean {
  const normalized = normalizeText(text);
  return /(?:^|\s)(?:sira|sinif|ogrenci)(?:\s|$)/.test(normalized)
    || (normalized.includes('ogrenci') && (normalized.includes('adi') || normalized.includes('soyadi') || normalized.includes('no')));
}

function isHbsSummaryHeader(text: string): boolean {
  const normalized = normalizeText(text);
  return /(?:^|\s)(?:hbs|puan|toplam|genel|siralama|derece)(?:\s|$)/.test(normalized);
}

function findHbsTableHeader(
  lines: ExamPdfLine[],
  subjects: ExamPdfSubject[],
): HbsTableHeader | undefined {
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const text = lineText(line);
    if (!isHbsIdentityHeader(text) || !isHbsSummaryHeader(text)) continue;

    const anchors = HBS_SUBJECTS.flatMap(({key}) => {
      const anchor = findHbsSubjectAnchor(line, key);
      return anchor ? [{key, ...anchor}] : [];
    });
    if (anchors.length !== HBS_SUBJECTS.length) continue;

    const columns = anchors.map(({key, center}) => {
      const candidates = subjects.filter((subject) => hbsSubjectKey(subject) === key);
      if (candidates.length !== 1) {
        throw new ExamResultsRequestError(
          'OKULİSTİK HBS tablosundaki dersler kurumun etkin dersleriyle eşleştirilemedi.',
          400,
        );
      }
      return {key, center, subject: candidates[0]};
    }).sort((left, right) => left.center - right.center);

    const otherCenters = lineItemWindows(line)
      .filter((window) => HBS_SUBJECTS.every((entry) => hbsLabelPosition(window.text, entry.key) < 0))
      .filter((window) => isHbsIdentityHeader(window.text) || isHbsSummaryHeader(window.text))
      .map((window) => window.center)
      .filter((center, index, values) => values.findIndex((value) => Math.abs(value - center) < 2) === index);
    const allCenters = [...columns.map((column) => column.center), ...otherCenters]
      .filter((center, index, values) => values.findIndex((value) => Math.abs(value - center) < 2) === index)
      .sort((left, right) => left - right);

    const positionedColumns = columns.map((column, index) => {
      const centerIndex = allCenters.findIndex((center) => Math.abs(center - column.center) < 2);
      const previous = centerIndex > 0 ? allCenters[centerIndex - 1] : undefined;
      const next = centerIndex >= 0 ? allCenters[centerIndex + 1] : undefined;
      const fallbackGap = columns[index + 1]?.center - column.center
        || column.center - columns[index - 1]?.center
        || 40;
      const left = previous === undefined ? column.center - fallbackGap / 2 : (previous + column.center) / 2;
      const right = next === undefined ? column.center + fallbackGap / 2 : (column.center + next) / 2;
      return {...column, left, right} as HbsSubjectColumn;
    });

    if (positionedColumns.some((column) => column.left >= column.right)) {
      throw new ExamResultsRequestError('OKULİSTİK HBS ders sütunları güvenilir biçimde belirlenemedi.', 400);
    }
    return {
      lineIndex,
      line,
      columns: positionedColumns,
    };
  }
  return undefined;
}

function parseHbsStudentIdentity(
  line: ExamPdfLine,
  firstSubjectLeft: number,
): {studentNumber: string; studentName: string} | undefined {
  const identityItems = line.items
    .filter((item) => item.x < firstSubjectLeft)
    .sort((left, right) => left.x - right.x);
  const identityText = joinTextItems(identityItems).trim();
  if (!identityText) return undefined;
  const normalized = normalizeText(identityText);
  if (/^(?:ortalama|genel ortalama|sinif ortalamasi|okul ortalamasi)(?:\b|$)/.test(normalized)) return undefined;

  const dashedCandidates = [
    ...identityItems.map((item) => item.text.replace(/\s+/g, ' ').trim()).filter(Boolean),
    identityText,
  ];
  for (const candidate of dashedCandidates) {
    const dashedPrefixes = [...candidate.matchAll(/(?<![\p{L}\p{N}])(\d{1,})\s*[-‐‑‒–—]\s*/gu)];
    for (const prefix of dashedPrefixes.reverse()) {
      let studentName = candidate.slice((prefix.index ?? 0) + prefix[0].length).replace(/\s+/g, ' ').trim();
      if (!studentName) continue;
      // Strip trailing numeric/score noise that can appear in compact identity rows.
      const nameMatch = studentName.match(/^[\p{L}\p{M}'’ .-]+/u);
      studentName = (nameMatch?.[0] || '').replace(/\s+/g, ' ').trim();
      if (!studentName || !/\p{L}/u.test(studentName)) continue;
      // Avoid class/section codes like "8-A" being misread as student identity.
      if (studentName.replace(/[\s.'’-]/g, '').length < 2) continue;
      if (/^[\p{L}\p{M}'’ .-]+$/u.test(studentName)) {
        return {studentNumber: prefix[1], studentName};
      }
    }
  }

  // "517 Aras Tutuk" or number and name in the same identity cell without a dash.
  // Prefer a single identity item so separate class/rank cells on the same row do not pollute the name.
  const candidates = [
    ...identityItems.map((item) => item.text.replace(/\s+/g, ' ').trim()).filter(Boolean),
    identityText,
  ];
  for (const candidate of candidates) {
    const compact = /^\s*(\d{1,})\s+([\p{L}\p{M}].*?)\s*$/u.exec(candidate);
    if (!compact) continue;
    const studentName = compact[2].replace(/\s+/g, ' ').trim();
    // Allow letters/digits in names, but reject class/rank-like suffix noise from a full-row join.
    if (!studentName || !/\p{L}/u.test(studentName)) continue;
    if (!/^[\p{L}\p{M}\d'’ .-]+$/u.test(studentName)) continue;
    if (candidate === identityText && identityItems.length > 1) {
      // Full-row join may include class/rank; keep only when it looks like a plain name.
      if (/[\/]/u.test(studentName)) continue;
    }
    return {studentNumber: compact[1], studentName};
  }

  return undefined;
}

function hbsNameContinuation(line: ExamPdfLine, firstSubjectLeft: number): string | undefined {
  const text = joinTextItems(line.items.filter((item) => item.x < firstSubjectLeft)).trim();
  const normalized = normalizeText(text);
  if (!text || /\d/u.test(text)
    || !/^[\p{L}\p{M}'’ .-]+$/u.test(text)
    || /^(?:net|dogru|yanlis|d|y|toplam|puan|hbs|sira|sinif|ortalama|genel ortalama)$/.test(normalized)) {
    return undefined;
  }
  return text;
}

function hbsQuestionCount(
  column: HbsSubjectColumn,
  questionCounts?: Partial<Record<HbsSubjectKey, number>>,
): number | undefined {
  return questionCounts?.[column.key];
}

function hbsScorePairs(
  line: ExamPdfLine,
  columns: HbsSubjectColumn[],
  options?: {questionCounts?: Partial<Record<HbsSubjectKey, number>>},
): Array<Pick<StudentExamResultSubject, 'subjectId' | 'subjectName' | 'correct' | 'incorrect'>> | null | undefined {
  const questionCounts = options?.questionCounts;
  const tokens = line.items.flatMap((item, itemIndex) =>
    [...item.text.matchAll(/(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?(?![\p{L}\p{N}])/gu)]
      .map((match, matchIndex) => {
        const raw = match[0];
        const x = item.x + item.width * ((match.index ?? 0) + raw.length / 2) / Math.max(item.text.length, 1);
        return {
          raw,
          value: Number(raw.replace(',', '.')),
          integer: /^\d+$/.test(raw),
          x,
          order: itemIndex * 100 + matchIndex,
        };
      }));

  const pairs = columns.map((column) => tokens
    .filter((token) => token.x >= column.left && token.x < column.right)
    .sort((left, right) => left.x - right.x || left.order - right.order));
  if (pairs.every((pair) => pair.length === 0)) return undefined;

  let ambiguous = false;
  const resolved = columns.map((column, index) => {
    const pair = pairs[index];
    if (pair.length === 2 && pair.every((token) => token.integer && Number.isSafeInteger(token.value) && token.value >= 0)) {
      return [pair[0].value, pair[1].value] as [number, number];
    }
    // Net rows (decimals) should not be treated as D/Y score rows.
    if (pair.length > 0 && pair.every((token) => !token.integer)) return undefined;
    // Missing/merged/extra integers in a subject column are ambiguous for D/Y extraction.
    if (pair.some((token) => token.integer)) ambiguous = true;
    return undefined;
  });

  if (resolved.some((pair) => pair === undefined)) return ambiguous ? null : undefined;

  for (let index = 0; index < columns.length; index += 1) {
    const [correct, incorrect] = resolved[index] as [number, number];
    const questionCount = hbsQuestionCount(columns[index], questionCounts);
    if (questionCount !== undefined && correct + incorrect > questionCount) return null;
  }

  return columns.map((column, index) => ({
    subjectId: column.subject.id,
    subjectName: column.subject.name,
    correct: (resolved[index] as [number, number])[0],
    incorrect: (resolved[index] as [number, number])[1],
  }));
}

type CompactHbsTableLayout = {
  anchorLineIndex: number;
  startLineIndex: number;
  columns: HbsSubjectColumn[];
  identityRight: number;
};

function parseParenthesizedIntegers(text: string): number[] {
  return [...text.matchAll(/\((\d+)\)/g)].map((match) => Number(match[1]));
}

function findCompactHbsTableLayout(
  lines: ExamPdfLine[],
  subjects: ExamPdfSubject[],
): CompactHbsTableLayout | undefined {
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const countItems = line.items
      .map((item) => ({item, values: parseParenthesizedIntegers(item.text.trim())}))
      .flatMap(({item, values}) => values.length === 1 ? [{x: item.x + item.width / 2, value: values[0], item}] : [])
      .sort((left, right) => left.x - right.x);
    if (countItems.length < 7) continue;

    // Prefer the canonical "(75) (15)(10)(10)(10)(15)(15)" question-count row.
    const windows: Array<{items: typeof countItems; offset: number}> = [];
    for (let offset = 0; offset <= countItems.length - 7; offset += 1) {
      windows.push({items: countItems.slice(offset, offset + 7), offset});
    }
    const window = windows.find(({items}) => items[0].value === 75
      && items.slice(1).every(({value}, index) => value === DEFAULT_HBS_SUBJECT_QUESTION_COUNTS[HBS_SUBJECT_ORDER[index]]))
      || windows[0];
    if (!window || window.items.length !== 7) continue;

    const centers = window.items.map(({x}) => x);
    const totalCenter = centers[0];
    const subjectCenters = centers.slice(1);

    // Validate subject context in a nearby header band when possible.
    const bandText = lines.slice(Math.max(0, lineIndex - 3), Math.min(lines.length, lineIndex + 4))
      .map(lineText).join(' ');
    const bandNormalized = normalizeText(bandText);
    // "Puan Ana Ders Listesi" reports include total columns (LGS/Sözel/Sayısal/Tür) and a
    // different question-count layout; they are handled by a dedicated detector/parser.
    if (bandNormalized.includes('puan ana ders listesi')
      || (bandNormalized.includes('lgs') && bandNormalized.includes('sozel')
        && bandNormalized.includes('sayisal') && /\btur\b/.test(bandNormalized))) {
      continue;
    }
    const hasSubjectHints = ['turkce', 'sosyal', 'din', 'ingilizce', 'matematik', 'fen']
      .filter((hint) => bandNormalized.includes(hint)).length >= 4;
    const hasIdentityHint = /ogrenci|adi|soyadi/.test(bandNormalized) || /hbs/.test(bandNormalized);
    if (!hasSubjectHints && !hasIdentityHint) continue;

    const columns = HBS_SUBJECT_ORDER.map((key, index) => {
      const candidates = subjects.filter((subject) => hbsSubjectKey(subject) === key);
      if (candidates.length !== 1) {
        throw new ExamResultsRequestError(
          'OKULİSTİK HBS tablosundaki dersler kurumun etkin dersleriyle eşleştirilemedi.',
          400,
        );
      }
      return {key, center: subjectCenters[index], subject: candidates[0]};
    });

    const allCenters = [totalCenter, ...subjectCenters].sort((left, right) => left - right);
    const positionedColumns = columns.map((column) => {
      const centerIndex = allCenters.findIndex((center) => Math.abs(center - column.center) < 2);
      const previous = centerIndex > 0 ? allCenters[centerIndex - 1] : undefined;
      const next = centerIndex >= 0 ? allCenters[centerIndex + 1] : undefined;
      const fallbackGap = (subjectCenters[1] - subjectCenters[0]) || 40;
      const left = previous === undefined ? column.center - fallbackGap / 2 : (previous + column.center) / 2;
      const right = next === undefined ? column.center + fallbackGap / 2 : (column.center + next) / 2;
      return {...column, left, right} as HbsSubjectColumn;
    });
    if (positionedColumns.some((column) => column.left >= column.right)) continue;

    return {
      anchorLineIndex: lineIndex,
      startLineIndex: lineIndex + 1,
      columns: positionedColumns,
      identityRight: positionedColumns[0].left,
    };
  }
  return undefined;
}

function compactHbsIdentityLine(
  line: ExamPdfLine,
  identityRight: number,
): {studentNumber: string; studentName: string} | undefined {
  const identity = parseHbsStudentIdentity({
    ...line,
    items: line.items.filter((item) => item.x < identityRight),
  }, identityRight);
  if (!identity) return undefined;
  return {
    studentNumber: String(identity.studentNumber || '').trim(),
    studentName: String(identity.studentName || '').trim(),
  };
}

function compactHbsIdentityContinuation(line: ExamPdfLine, identityRight: number): string | undefined {
  // Only the left identity/name area; exclude total-score/summary cells that also fall left of subject columns.
  const nameAreaRight = Math.min(identityRight, 185);
  const text = joinTextItems(line.items.filter((item) => item.x < nameAreaRight)).trim();
  const normalized = normalizeText(text);
  if (!text || !normalized) return undefined;
  if (/^\d/u.test(text)) return undefined;
  if (/^(?:ortalama|genel ortalama|sinif ortalamasi|okul ortalamasi)(?:\b|$)/.test(normalized)) return undefined;
  if (/^(?:net|dogru|yanlis|d|y|toplam|puan|hbs|sira|sinif|grp|n|s)(?:\b|$)/.test(normalized)) return undefined;
  // Continuation should be a plain name fragment (no numeric score tokens).
  if (/\d/u.test(text)) return undefined;
  if (!/^[\p{L}\p{M}'’ .-]+$/u.test(text) || !/\p{L}/u.test(text)) return undefined;
  return text.replace(/\s+/g, ' ').trim() || undefined;
}

function parseCompactHbsResultsPage(
  lines: ExamPdfLine[],
  layout: CompactHbsTableLayout,
  options?: {questionCounts?: Partial<Record<HbsSubjectKey, number>>},
): ParsedExamPdfRow[] {
  const rows: ParsedExamPdfRow[] = [];
  let pendingIdentity: {studentNumber: string; studentName: string} | undefined;
  let pendingNameParts: string[] = [];

  for (let lineIndex = layout.startLineIndex; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const score = hbsScorePairs(line, layout.columns, options);
    const identity = compactHbsIdentityLine(line, layout.identityRight);
    const continuation = compactHbsIdentityContinuation(line, layout.identityRight);

    if (score) {
      const sameLineIdentity = identity; // rare; keep possible
      const baseIdentity = pendingIdentity || sameLineIdentity;
      if (!baseIdentity) {
        throw new ExamResultsRequestError(
          'OKULİSTİK HBS tablosunda öğrenci numarası ve adı okunamadı.',
          400,
        );
      }
      const nameParts = [baseIdentity.studentName, ...pendingNameParts];
      // If D/Y line contains a surname/name fragment in identity area (and not the identity itself), include it.
      if (continuation && !(sameLineIdentity && continuation === sameLineIdentity.studentName)) {
        if (!pendingIdentity || continuation !== pendingIdentity.studentName) nameParts.push(continuation);
      }
      const studentName = nameParts.join(' ').replace(/\s+/g, ' ').trim();
      if (!studentName) {
        throw new ExamResultsRequestError('OKULİSTİK HBS tablosunda öğrenci adı güvenilir biçimde okunamadı.', 400);
      }
      rows.push({
        studentLabel: `${baseIdentity.studentNumber} ${studentName}`.trim(),
        studentName,
        studentNumber: baseIdentity.studentNumber || undefined,
        subjects: score,
      });
      pendingIdentity = undefined;
      pendingNameParts = [];
      continue;
    }

    if (score === null) {
      // A student identity/summary line can contain non-D/Y integers in subject columns;
      // only treat as ambiguous D/Y when it's not a clear identity line.
      if (identity) {
        if (pendingIdentity) {
          throw new ExamResultsRequestError(
            'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.',
            400,
          );
        }
        pendingIdentity = identity;
        pendingNameParts = [];
        continue;
      }
      const normalized = normalizeText(lineText(line));
      if (/^(?:ortalama|genel ortalama|sinif ortalamasi|okul ortalamasi)(?:\b|$)/.test(normalized)
        || /\bortalama\b/.test(normalized)) {
        continue;
      }
      // Footer/legend notes below the table (e.g. "Ders listesi sütununda... Doğru/Yanlış sayısını")
      if (rows.length > 0 && !pendingIdentity
        && /\b(?:ders listesi|sutununda|dogru sayis|yanlis sayis|sol taraf|sag taraf)\b/.test(normalized)) {
        break;
      }
      throw new ExamResultsRequestError(
        'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.',
        400,
      );
    }

    // Non-score line: could be identity, average (ignored), or continuation.
    if (identity) {
      // If a previous identity never received a score row, that's ambiguous/unreliable.
      if (pendingIdentity) {
        throw new ExamResultsRequestError(
          'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.',
          400,
        );
      }
      pendingIdentity = identity;
      pendingNameParts = [];
      continue;
    }

    const normalized = normalizeText(lineText(line));
    if (/^(?:ortalama|genel ortalama|sinif ortalamasi|okul ortalamasi)(?:\b|$)/.test(normalized)) {
      continue;
    }
    if (pendingIdentity && continuation) {
      pendingNameParts.push(continuation);
    }
  }

  if (pendingIdentity) {
    throw new ExamResultsRequestError(
      'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.',
      400,
    );
  }

  if (!rows.length) {
    throw new ExamResultsRequestError('OKULİSTİK HBS tablosunda öğrenci numarası ve adı okunamadı.', 400);
  }

  return rows;
}

function parseHbsResultsPage(
  lines: ExamPdfLine[],
  header: HbsTableHeader,
  options?: {questionCounts?: Partial<Record<HbsSubjectKey, number>>},
): ParsedExamPdfRow[] {
  const firstSubjectLeft = Math.min(...header.columns.map((column) => column.left));
  const students = lines.flatMap((line, lineIndex) => {
    if (lineIndex <= header.lineIndex) return [];
    const identity = parseHbsStudentIdentity(line, firstSubjectLeft);
    return identity ? [{lineIndex, ...identity}] : [];
  });
  if (!students.length) {
    throw new ExamResultsRequestError('OKULİSTİK HBS tablosunda öğrenci numarası ve adı okunamadı.', 400);
  }

  return students.map((student, studentIndex) => {
    const endLineIndex = students[studentIndex + 1]?.lineIndex ?? lines.length;
    const block = lines.slice(student.lineIndex, endLineIndex);
    const lineScores = block.map((line) => hbsScorePairs(line, header.columns, options));
    const resolvedScoreRows = lineScores.flatMap((scores, blockIndex) =>
      scores ? [{blockIndex, scores}] : []);
    const hasAmbiguousScoreRow = lineScores.some((scores) => scores === null);

    if (resolvedScoreRows.length !== 1 || hasAmbiguousScoreRow) {
      throw new ExamResultsRequestError(
        hasAmbiguousScoreRow
          ? 'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.'
          : 'OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi.',
        400,
      );
    }

    const scoreRow = resolvedScoreRows[0];
    const nameParts = [student.studentName];
    for (const line of block.slice(1, scoreRow.blockIndex + 1)) {
      const continuation = hbsNameContinuation(line, firstSubjectLeft);
      if (continuation) nameParts.push(continuation);
    }
    const studentName = nameParts.join(' ').replace(/\s+/g, ' ').trim();
    if (!studentName) {
      throw new ExamResultsRequestError('OKULİSTİK HBS tablosunda öğrenci adı güvenilir biçimde okunamadı.', 400);
    }
    return {
      studentLabel: `${student.studentNumber} ${studentName}`,
      studentName,
      studentNumber: student.studentNumber,
      subjects: scoreRow.scores,
    };
  });
}

type PuanAnaDersColumn = {
  subject: ExamPdfSubject;
  questionCount: number;
  x: number;
};

function parsePuanAnaDersStudentIdentity(text: string): {studentNumber: string; studentName?: string} | null {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  const stripped = cleaned
    .replace(/\s+\d+(?:[.,]\d+)?(?:\s+\d+(?:[.,]\d+)?)*$/g, '')
    .replace(/^(?:\d{1,3}\s+)?(?:\d+\s*[/.-]\s*[A-Za-zÇĞİÖŞÜçğıöşüı]+|[A-Za-zÇĞİÖŞÜçğıöşüı]{1,3}\/[A-Za-zÇĞİÖŞÜçğıöşüı0-9]+)\s+/u, '')
    .trim();
  const candidates = [stripped, cleaned];
  for (const candidate of candidates) {
    if (!candidate) continue;
    // Prefer "123-Name Surname" or "123 Name Surname" (school/student number with name)
    const numberedName = candidate.match(/\b(\d{2,})\s*[-–.)]\s*([A-Za-zÇĞİÖŞÜçğıöşüı][A-Za-zÇĞİÖŞÜçğıöşüı\s'.-]{1,})/u);
    if (numberedName) {
      const name = numberedName[2]
        .replace(/\s+\d+(?:[.,]\d+)?(?:\s+\d+(?:[.,]\d+)?)*$/g, '')
        .trim();
      if (name) return {studentNumber: numberedName[1], studentName: name};
    }
    const compact = candidate.match(/^(\d{2,})[\s._-]+([A-Za-zÇĞİÖŞÜçğıöşüı].*)$/u);
    if (compact) {
      const name = compact[2]
        .replace(/^(?:\d+\s*[/.-]\s*[A-Za-zÇĞİÖŞÜçğıöşüı]+|\d+\s*[A-Za-zÇĞİÖŞÜçğıöşüı]+|[A-Za-zÇĞİÖŞÜçğıöşüı]{1,3}\/[A-Za-zÇĞİÖŞÜçğıöşüı0-9]+)\s+/u, '')
        .replace(/^[^A-Za-zÇĞİÖŞÜçğıöşüı]+/u, '')
        .replace(/\s+\d+(?:[.,]\d+)?(?:\s+\d+(?:[.,]\d+)?)*$/g, '')
        .trim();
      if (name) return {studentNumber: compact[1], studentName: name};
    }
  }
  return null;
}
const PUAN_ANA_DERS_NUMBER_RE = /(?<!\d)[+-]?\d+(?:[.,]\d+)?(?!\d)/gu;

function parsePuanAnaDersDyTokens(line: ExamPdfLine): Array<{value: number; x: number; order: number}> {
  return line.items
    .flatMap((item, itemIndex) =>
      Array.from(item.text.matchAll(PUAN_ANA_DERS_NUMBER_RE)).map((match) => {
        const raw = match[0];
        return {
          value: Number(raw),
          x: item.x + item.width * ((match.index ?? 0) + raw.length / 2) / Math.max(item.text.length, 1),
          order: itemIndex * 100 + (match.index ?? 0),
        };
      }),
    ).sort((left, right) => left.x - right.x || left.order - right.order);
}

function parsePuanAnaDersPage(lines: ExamPdfLine[], subjects: ExamPdfSubject[]): ParsedExamPdfRow[] | undefined {
  const joined = normalizeText(lines.map(lineText).join('\n'));
  if (!joined.includes('puan ana ders listesi')) return undefined;

  const expectedCounts = [90, 50, 40, 20, 10, 10, 10, 20, 20];
  const parenCountItems = lines
    .flatMap((line) =>
      line.items.flatMap((item) =>
        Array.from(item.text.matchAll(/\(\s*(\d+)\s*\)/g)).map((match) => ({
          value: Number(match[1]),
          x: item.x + item.width * ((match.index ?? 0) + (match[0].length / 2)) / Math.max(item.text.length, 1),
          y: item.y,
        })),
      ),
    );
  const headerBandItems = parenCountItems
    .filter((item) => item.y >= 700) // header region, above student rows
    .sort((left, right) => left.x - right.x);
  let headerCountItems: Array<{value: number; x: number; y: number}> | undefined;
  let headerY = 0;
  if (headerBandItems.length >= 9) {
    for (let start = 0; start <= headerBandItems.length - 9; start += 1) {
      const window = headerBandItems.slice(start, start + 9);
      if (window.some((item, index) => item.value !== expectedCounts[index])) continue;
      headerCountItems = window;
      headerY = Math.max(...window.map((item) => item.y));
      break;
    }
  }
  if (!headerCountItems) return undefined;

  const columns = headerCountItems.slice(3).map((item, index): PuanAnaDersColumn | null => {
    const subjectKey = HBS_SUBJECT_ORDER[index] as HbsSubjectKey | undefined;
    if (!subjectKey) return null;
    const subject = subjects.find((candidate) => hbsSubjectKey(candidate) === subjectKey);
    if (!subject) return null;
    return {subject, questionCount: item.value, x: item.x};
  }).filter((column): column is PuanAnaDersColumn => Boolean(column));
  if (columns.length !== 6) return undefined;

  const rows: ParsedExamPdfRow[] = [];
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (line.y > headerY - 0.5) continue;

    const dyTokens = parsePuanAnaDersDyTokens(line);
    if (dyTokens.length !== 18) continue;

    let identity: {studentNumber: string; studentName?: string} | null = null;
    for (let lookback = 1; lookback <= 4 && lineIndex - lookback >= 0; lookback += 1) {
      const candidate = lines[lineIndex - lookback];
      const delta = candidate.y - line.y;
      if (delta < 0.5 || delta > 14) continue;
      const candidateText = lineText(candidate);
      if (!candidateText) continue;
      const normalizedCandidate = normalizeText(candidateText);
      if (normalizedCandidate.includes('ortalama')) continue;
      const parsedIdentity = parsePuanAnaDersStudentIdentity(candidateText);
      if (!parsedIdentity) continue;
      identity = parsedIdentity;
      // Prefer a richer identity from nearby lines sharing the same number or containing the name
      for (let other = 1; other <= 4 && lineIndex - other >= 0; other += 1) {
        const otherLine = lines[lineIndex - other];
        const otherDelta = otherLine.y - line.y;
        if (otherDelta < 0.5 || otherDelta > 14) continue;
        const otherClean = lineText(otherLine).replace(/\s+\d+(?:[.,]\d+)?(?:\s+\d+(?:[.,]\d+)?)*$/g, '').trim();
        const otherIdentity = parsePuanAnaDersStudentIdentity(otherClean);
        if (otherIdentity?.studentName && (!identity.studentName || otherIdentity.studentNumber === identity.studentNumber)) {
          identity = {studentNumber: otherIdentity.studentNumber || identity.studentNumber, studentName: otherIdentity.studentName};
        }
      }
      break;
    }
    // Recover split name tail from the DY line's non-numeric text if still missing
    if (identity && !identity.studentName) {
      const nameFragment = line.items
        .map((item) => String(item.text || '').trim())
        .filter((text) => text && !/^[+-]?\d+(?:[.,]\d+)?$/.test(text))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (/[A-Za-zÇĞİÖŞÜçğıöşüı]{2,}/u.test(nameFragment)) {
        identity = {...identity, studentName: nameFragment};
      }
    }
    if (!identity) continue;

    const pairScores = columns.map((column, index) => {
      const base = (index + 3) * 2; // skip LGS, Sözel, Sayısal totals
      const correct = dyTokens[base]?.value;
      const incorrect = dyTokens[base + 1]?.value;
      if (!Number.isInteger(correct) || !Number.isInteger(incorrect) || correct < 0 || incorrect < 0) return undefined;
      if (correct + incorrect > column.questionCount) return null;
      return {correct, incorrect};
    });
    if (pairScores.some((score) => score === undefined)) continue;
    if (pairScores.some((score) => score === null)) {
      throw new ExamResultsRequestError(
        'PDF ayrıştırma sonucu ders soru sınırını aşıyor; dosya belirsiz olduğu için kaydedilemez veya önizlenemez.',
        400,
      );
    }

    rows.push({
      studentLabel: `${identity.studentNumber} ${identity.studentName ?? ''}`.trim(),
      studentName: identity.studentName,
      studentNumber: identity.studentNumber,
      subjects: columns.map((column, index) => ({
        subjectId: column.subject.id,
        subjectName: column.subject.name,
        correct: (pairScores[index] as {correct: number; incorrect: number}).correct,
        incorrect: (pairScores[index] as {correct: number; incorrect: number}).incorrect,
      })),
    });
  }

  return rows.length ? rows : undefined;
}
export function parseExamResultsPdfPages(
  pages: ExamPdfPage[],
  subjects: ExamPdfSubject[],
): ParsedExamPdfDocument {
  if (!subjects.length) {
    throw new ExamResultsRequestError('Kurumda etkin ders bulunamadı.', 400);
  }
  const metadata = detectPdfMetadata(pages);
  const crystalPages = pages.flatMap((page) => {
    const lines = groupItemsByLine(page.items);
    const header = findCrystalHeader(lines);
    return header ? [{page, lines, header}] : [];
  });
  if (crystalPages.length) {
    return {
      rows: crystalPages.map(({page, lines, header}) =>
        parseCrystalReportPage(page, lines, header, subjects)),
      ...metadata,
    };
  }
  const puanAnaDersPages = pages.flatMap((page) => {
    const lines = groupItemsByLine(page.items);
    const parsed = parsePuanAnaDersPage(lines, subjects);
    return parsed ? [parsed] : [];
  });
  if (puanAnaDersPages.length) {
    return {
      rows: puanAnaDersPages.flat(),
      ...metadata,
    };
  }
  const hbsPages = pages.flatMap((page) => {
    const lines = groupItemsByLine(page.items);
    const header = findHbsTableHeader(lines, subjects);
    return header ? [{lines, header}] : [];
  });
  if (hbsPages.length) {
    const normalizedName = normalizeText(metadata.detectedExamName || '');
    const strictQuestionCounts = metadata.detectedExamDate === '2026-09-16'
      || (normalizedName.includes('okulistik') && normalizedName.includes('hbs'))
      ? DEFAULT_HBS_SUBJECT_QUESTION_COUNTS
      : undefined;
    return {
      rows: hbsPages.flatMap(({lines, header}) =>
        parseHbsResultsPage(lines, header, strictQuestionCounts ? {questionCounts: strictQuestionCounts} : undefined)),
      ...metadata,
    };
  }

  const compactHbsPages = pages.flatMap((page) => {
    const lines = groupItemsByLine(page.items);
    const layout = findCompactHbsTableLayout(lines, subjects);
    return layout ? [{lines, layout}] : [];
  });
  if (compactHbsPages.length) {
    const normalizedName = normalizeText(metadata.detectedExamName || '');
    const strictQuestionCounts = metadata.detectedExamDate === '2026-09-16'
      || (normalizedName.includes('okulistik') && normalizedName.includes('hbs'))
      ? DEFAULT_HBS_SUBJECT_QUESTION_COUNTS
      : undefined;
    return {
      rows: compactHbsPages.flatMap(({lines, layout}) =>
        parseCompactHbsResultsPage(lines, layout, strictQuestionCounts ? {questionCounts: strictQuestionCounts} : undefined)),
      ...metadata,
    };
  }
  return {
    rows: parseExamResultsText(pages.map((page) =>
      groupItemsByLine(page.items).map(lineText).join('\n')).join('\n'), subjects),
    ...metadata,
  };
}

export function matchExamStudent(
  row: Pick<ParsedExamPdfRow, 'studentName' | 'studentNumber'>,
  students: ExamStudentMatchCandidate[],
): string | undefined {
  const normalizedName = normalizeMatchTokens(row.studentName);
  if (row.studentNumber) {
    const normalizedNumber = normalizeText(row.studentNumber);
    const numberMatches = students.filter((student) => student.studentNumber
      && normalizeText(student.studentNumber) === normalizedNumber);
    const numberMatch = numberMatches.length === 1 ? numberMatches[0] : undefined;
    if (!numberMatch || normalizeMatchTokens(numberMatch.fullName) !== normalizedName) return undefined;
    return numberMatch.id;
  }

  const nameMatches = students.filter((student) =>
    normalizeMatchTokens(student.fullName) === normalizedName && normalizedName.length > 2);
  return nameMatches.length === 1 ? nameMatches[0].id : undefined;
}

function isTextItem(item: unknown): item is TextItem {
  return Boolean(item)
    && typeof item === 'object'
    && 'str' in item
    && typeof item.str === 'string'
    && 'transform' in item
    && Array.isArray(item.transform)
    && typeof item.transform[4] === 'number'
    && typeof item.transform[5] === 'number'
    && 'width' in item
    && typeof item.width === 'number';
}

function safeErrorName(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) ? name : 'UnknownError';
}

export async function extractExamPdfPages(pdfBytes: Uint8Array): Promise<ExamPdfPage[]> {
  let document: PDFDocumentProxy | undefined;
  let stage = 'open-document';
  let pageNumber: number | undefined;
  try {
    const loadingTask = getDocument({
      data: pdfBytes.slice(),
      useSystemFonts: true,
      isEvalSupported: false,
      verbosity: 0,
    });
    document = await loadingTask.promise;
    if (document.numPages === 0 || document.numPages > 100) {
      throw new ExamResultsRequestError('PDF sayfa sayısı sınırı aşıyor.', 400);
    }
    const pages: ExamPdfPage[] = [];
    let textLength = 0;
    for (pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      stage = 'load-page';
      const page = await document.getPage(pageNumber);
      stage = 'extract-text';
      const content = await page.getTextContent();
      const items = content.items.flatMap((item): ExamPdfTextItem[] => {
        if (!isTextItem(item) || !item.str.trim()) return [];
        return [{
          text: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
        }];
      });
      textLength += items.reduce((total, item) => total + item.text.length, 0);
      if (textLength > 5_000_000) {
        throw new ExamResultsRequestError('PDF metin içeriği işlenemeyecek kadar büyük.', 400);
      }
      pages.push({items});
    }
    if (!pages.some((page) => page.items.length > 0)) {
      throw new ExamResultsRequestError(
        'PDF’de seçilebilir metin yok; taranmış PDF’ler OCR olmadan işlenemez.',
        400,
      );
    }
    return pages;
  } catch (error) {
    if (error instanceof ExamResultsRequestError) throw error;
    const errorName = safeErrorName(error);
    console.error('EXAM_RESULTS_PDF_READ_FAILED', {
      stage,
      pageNumber: pageNumber ?? null,
      byteLength: pdfBytes.byteLength,
      errorName,
    });
    if (errorName === 'PasswordException') {
      throw new ExamResultsRequestError('Parola korumalı PDF dosyaları desteklenmiyor.', 400);
    }
    if (errorName === 'InvalidPDFException' || errorName === 'MissingPDFException') {
      throw new ExamResultsRequestError('Yüklenen dosya geçerli veya okunabilir bir PDF değil.', 400);
    }
    throw new ExamResultsRequestError(
      'PDF sunucuda açılamadı. Lütfen daha sonra tekrar deneyin veya yöneticinizle iletişime geçin.',
      502,
    );
  } finally {
    await document?.destroy();
  }
}

export async function extractExamPdfText(pdfBytes: Uint8Array): Promise<string> {
  const pages = await extractExamPdfPages(pdfBytes);
  return pages.map((page) =>
    groupItemsByLine(page.items).map(lineText).join('\n')).join('\n');
}



