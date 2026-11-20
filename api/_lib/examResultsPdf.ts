import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {PDFDocumentProxy, TextItem} from 'pdfjs-dist/types/src/display/api.js';
import type {StudentExamResultSubject} from '../../src/types.js';
import {ExamResultsRequestError} from './examResultsErrors.js';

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

export type ExamStudentMatchCandidate = {
  id: string;
  fullName: string;
  studentNumber?: string;
};

type ExamPdfLine = {
  y: number;
  items: ExamPdfTextItem[];
};

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ');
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
    'PDF’de tanınan ders başlıkları ile Doğru/Yanlış sütunları bulunamadı.',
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
    let line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= 1.5);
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

export function parseExamResultsPdfPages(
  pages: ExamPdfPage[],
  subjects: ExamPdfSubject[],
): ParsedExamPdfRow[] {
  if (!subjects.length) {
    throw new ExamResultsRequestError('Kurumda etkin ders bulunamadı.', 400);
  }
  const crystalPages = pages.flatMap((page) => {
    const lines = groupItemsByLine(page.items);
    const header = findCrystalHeader(lines);
    return header ? [{page, lines, header}] : [];
  });
  if (crystalPages.length) {
    return crystalPages.map(({page, lines, header}) =>
      parseCrystalReportPage(page, lines, header, subjects));
  }
  return parseExamResultsText(pages.map((page) =>
    groupItemsByLine(page.items).map(lineText).join('\n')).join('\n'), subjects);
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
      'PDF sunucuda güvenli biçimde işlenemedi. Dosyanın geçerli olduğunu kontrol edip yeniden deneyin.',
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
