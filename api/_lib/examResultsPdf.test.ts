import {describe, expect, it} from 'vitest';
import {
  detectPdfMetadata,
  matchExamStudent,
  parseExamResultsPdfPages,
  parseExamResultsText,
  type ExamPdfPage,
  type ExamPdfSubject,
  type ExamStudentMatchCandidate,
} from './examResultsPdf.js';

const subjects: ExamPdfSubject[] = [
  {id: 'turkish', name: 'Türkçe', code: 'TUR'},
  {id: 'math', name: 'Matematik', code: 'MAT'},
  {id: 'religion', name: 'Din Kültürü ve Ahlak Bilgisi', code: 'DIN'},
  {id: 'science', name: 'Fen Bilimleri', code: 'FEN'},
];

const hbsSubjects: ExamPdfSubject[] = [
  {id: 'turkish', name: 'Türkçe', code: 'TUR'},
  {id: 'social', name: 'Sosyal Bilgiler', code: 'SOS'},
  {id: 'religion', name: 'Din Kültürü', code: 'DIN'},
  {id: 'english', name: 'İngilizce', code: 'ING'},
  {id: 'math', name: 'Matematik', code: 'MAT'},
  {id: 'science', name: 'Fen Bilimleri', code: 'FEN'},
];

function crystalReportPage(): ExamPdfPage {
  return {
    items: [
      {text: 'Öğrenci No', x: 88, y: 779.5, width: 42},
      {text: '1001', x: 162, y: 780, width: 20},
      {text: 'Adı Soyadı', x: 88, y: 751, width: 40},
      {text: 'Deneme Öğrencisi', x: 162, y: 751, width: 86},
      {text: '01.D', x: 160, y: 723, width: 18},
      {text: '02.Y', x: 185, y: 723, width: 18},
      {text: 'Türkçe', x: 38, y: 699, width: 32},
      {text: '20', x: 167, y: 700, width: 10},
      {text: '2', x: 190, y: 700, width: 5},
      {text: 'D İ N K. VE AHLAK B.', x: 38, y: 687, width: 82},
      {text: '14', x: 167, y: 688, width: 10},
      {text: '5', x: 190, y: 688, width: 5},
      {text: 'Matematik', x: 38, y: 675, width: 50},
      {text: '15', x: 167, y: 676, width: 10},
      {text: '3', x: 190, y: 676, width: 5},
      {text: 'Fen Bilimleri', x: 38, y: 663, width: 58},
      {text: '16', x: 167, y: 664, width: 10},
      {text: '4', x: 190, y: 664, width: 5},
    ],
  };
}

function hbsResultsPage(includeAllScorePairs = true): ExamPdfPage {
  const items: ExamPdfPage['items'] = [
    {text: 'Sira', x: 20, y: 700, width: 18},
    {text: 'Sinif', x: 60, y: 700, width: 23},
    {text: 'Ogrenci', x: 115, y: 700, width: 38},
    {text: 'Turkce', x: 220, y: 700, width: 30},
    {text: 'Sosyal Bilgiler', x: 300, y: 700, width: 66},
    {text: 'Din Kulturu', x: 400, y: 700, width: 50},
    {text: 'Ingilizce', x: 510, y: 700, width: 42},
    {text: 'Matematik', x: 600, y: 700, width: 54},
    {text: 'Fen Bilimleri', x: 700, y: 700, width: 60},
    {text: 'HBS 78', x: 790, y: 700, width: 32},
    {text: 'Puan', x: 850, y: 700, width: 25},
  ];
  const addStudent = (
    number: string,
    firstName: string,
    surname: string,
    topY: number,
    counts: number[][],
  ) => {
    items.push(
      {text: '8-A', x: 60, y: topY, width: 18},
      {text: `${number}-${firstName}`, x: 115, y: topY, width: 64},
    );
    const netValues = ['16.67', '7.33', '7.33', '8.67', '14.67', '15.33'];
    const valueXs = [215, 305, 400, 500, 600, 700];
    for (let index = 0; index < netValues.length; index += 1) {
      items.push({text: netValues[index], x: valueXs[index], y: topY, width: 24});
    }
    items.push(
      {text: '78', x: 790, y: topY, width: 12},
      {text: '456', x: 850, y: topY, width: 18},
      {text: surname, x: 115, y: topY - 12, width: 42},
    );
    const pairXs = [[215, 255], [305, 350], [400, 450], [500, 550], [600, 650], [700, 750]];
    for (let subjectIndex = 0; subjectIndex < counts.length; subjectIndex += 1) {
      const [correctX, incorrectX] = pairXs[subjectIndex];
      items.push({text: String(counts[subjectIndex][0]), x: correctX, y: topY - 12, width: 10});
      if (includeAllScorePairs || subjectIndex < counts.length - 1) {
        items.push({text: String(counts[subjectIndex][1]), x: incorrectX, y: topY - 12, width: 8});
      }
    }
    items.push(
      {text: '78', x: 790, y: topY - 12, width: 12},
      {text: '456', x: 850, y: topY - 12, width: 18},
    );
  };
  addStudent('517', 'Aras', 'Tutuk', 660, [[18, 2], [8, 2], [8, 2], [9, 1], [15, 3], [17, 2]]);
  addStudent('518', 'Defne', 'Yilmaz', 610, [[17, 3], [7, 3], [9, 1], [8, 2], [14, 4], [16, 3]]);
  return {items};
}

describe('exam results PDF text parsing', () => {
  it('parses the Crystal Reports coordinate-based student and D/Y rows', () => {
    const parsed = parseExamResultsPdfPages([
      crystalReportPage(),
      {items: [{text: 'Türkçe', x: 38, y: 699, width: 32}]},
    ], subjects);

    expect(parsed.rows).toEqual([{
      studentLabel: '1001 Deneme Öğrencisi',
      studentName: 'Deneme Öğrencisi',
      studentNumber: '1001',
      subjects: [
        {subjectId: 'turkish', subjectName: 'Türkçe', correct: 20, incorrect: 2},
        {subjectId: 'religion', subjectName: 'Din Kültürü ve Ahlak Bilgisi', correct: 14, incorrect: 5},
        {subjectId: 'math', subjectName: 'Matematik', correct: 15, incorrect: 3},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 16, incorrect: 4},
      ],
    }]);
    expect(matchExamStudent(parsed.rows[0], [
      {id: 'student-1', fullName: 'Deneme Öğrencisi', studentNumber: '1001'},
    ])).toBe('student-1');
  });

  it('rejects Crystal rows when either D/Y count is missing', () => {
    const page = crystalReportPage();
    page.items = page.items.filter((item) => !(item.text === '2' && item.y === 700));

    expect(() => parseExamResultsPdfPages([page], subjects))
      .toThrow('PDF’de doğru/yanlış sayıları güvenilir biçimde eşleştirilemedi.');
  });

  it('parses OKULİSTİK HBS score rows, ignores net/overall columns and joins wrapped names', () => {
    const parsed = parseExamResultsPdfPages([hbsResultsPage()], hbsSubjects);

    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual({
      studentLabel: '517 Aras Tutuk',
      studentName: 'Aras Tutuk',
      studentNumber: '517',
      subjects: [
        {subjectId: 'turkish', subjectName: 'Türkçe', correct: 18, incorrect: 2},
        {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 8, incorrect: 2},
        {subjectId: 'religion', subjectName: 'Din Kültürü', correct: 8, incorrect: 2},
        {subjectId: 'english', subjectName: 'İngilizce', correct: 9, incorrect: 1},
        {subjectId: 'math', subjectName: 'Matematik', correct: 15, incorrect: 3},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 17, incorrect: 2},
      ],
    });
    expect(parsed.rows[1]).toMatchObject({
      studentLabel: '518 Defne Yilmaz',
      studentName: 'Defne Yilmaz',
      studentNumber: '518',
    });
  });

  it('does not guess when an HBS subject is missing a correct/incorrect score', () => {
    expect(() => parseExamResultsPdfPages([hbsResultsPage(false)], hbsSubjects))
      .toThrow('OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.');
  });

  it('parses a table header and correct/incorrect counts without calculating net', () => {
    const parsed = parseExamResultsText([
      'Öğrenci No Adı Soyadı Türkçe D Y Matematik D Y Fen Bilimleri D Y',
      '1001 Ayşe Yılmaz 20 2 15 3 16 4',
      '1002 Mehmet Demir 18 4 17 1 14 6',
    ].join('\n'), subjects);

    expect(parsed).toEqual([
      {
        studentLabel: '1001 Ayşe Yılmaz',
        studentName: 'Ayşe Yılmaz',
        studentNumber: '1001',
        subjects: [
          {subjectId: 'turkish', subjectName: 'Türkçe', correct: 20, incorrect: 2},
          {subjectId: 'math', subjectName: 'Matematik', correct: 15, incorrect: 3},
          {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 16, incorrect: 4},
        ],
      },
      {
        studentLabel: '1002 Mehmet Demir',
        studentName: 'Mehmet Demir',
        studentNumber: '1002',
        subjects: [
          {subjectId: 'turkish', subjectName: 'Türkçe', correct: 18, incorrect: 4},
          {subjectId: 'math', subjectName: 'Matematik', correct: 17, incorrect: 1},
          {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 14, incorrect: 6},
        ],
      },
    ]);
  });

  it('handles multi-line score headings', () => {
    const parsed = parseExamResultsText([
      'Öğrenci No Adı Soyadı Türkçe Matematik Fen Bilimleri',
      'D Y D Y D Y',
      '1001 Ayşe Yılmaz 20 2 15 3 16 4',
    ].join('\n'), subjects);

    expect(parsed[0].subjects.map(({correct, incorrect}) => [correct, incorrect]))
      .toEqual([[20, 2], [15, 3], [16, 4]]);
  });

  it('preserves leading zeroes in text school numbers', () => {
    const parsed = parseExamResultsText([
      'Öğrenci No Adı Soyadı Türkçe D Y Matematik D Y',
      '0012 Ayşe Yılmaz 20 2 15 3',
    ].join('\n'), subjects);

    expect(parsed[0]).toMatchObject({
      studentLabel: '0012 Ayşe Yılmaz',
      studentName: 'Ayşe Yılmaz',
      studentNumber: '0012',
    });
    expect(matchExamStudent(parsed[0], [
      {id: 'student-leading-zero', fullName: 'Ayşe Yılmaz', studentNumber: '0012'},
    ])).toBe('student-leading-zero');
    expect(matchExamStudent({studentName: 'Ayşe Yılmaz', studentNumber: '12'}, [
      {id: 'student-leading-zero', fullName: 'Ayşe Yılmaz', studentNumber: '0012'},
    ])).toBeUndefined();
  });

  it('matches exact school number only when the parsed name agrees', () => {
    const students: ExamStudentMatchCandidate[] = [
      {id: 'student-1', fullName: 'Ayşe Yılmaz', studentNumber: '1001'},
      {id: 'student-2', fullName: 'Ayşe Yılmaz', studentNumber: '1002'},
      {id: 'student-3', fullName: 'Mehmet Demir'},
      {id: 'student-4', fullName: 'Fatma Kaya', studentNumber: '0100'},
    ];

    expect(matchExamStudent({studentName: 'Ayşe Yılmaz', studentNumber: '1001'}, students)).toBe('student-1');
    expect(matchExamStudent({studentName: 'Mehmet Demir'}, students)).toBe('student-3');
    expect(matchExamStudent({studentName: 'Tanımsız Öğrenci'}, students)).toBeUndefined();
    expect(matchExamStudent({studentName: 'Ayşe Yılmaz', studentNumber: '9999'}, students)).toBeUndefined();
    expect(matchExamStudent({studentName: 'Ayşe Yılmaz', studentNumber: '1003'}, students)).toBeUndefined();
    expect(matchExamStudent({studentName: 'Ayşe Yılmaz', studentNumber: '0100'}, students)).toBeUndefined();
    expect(matchExamStudent({studentName: 'Ayşe Yılmaz'}, students)).toBeUndefined();
    expect(matchExamStudent({studentName: 'Alinur Demir'}, [
      {id: 'student-5', fullName: 'Ali'},
    ])).toBeUndefined();
  });

  it('rejects PDFs with an unrecognized header or no result rows', () => {
    expect(() => parseExamResultsText('Başarı sırası puan', subjects))
      .toThrow('PDF tablosunun biçimi desteklenmiyor.');
    expect(() => parseExamResultsText('Türkçe D Y Matematik D Y\nSonuç yok', subjects))
      .toThrow('PDF’de sonuç satırı bulunamadı.');
  });

  it('parses the 2026-27 OKULİSTİK HBS toplu sonuç layout with header metadata and coordinate-safe D/Y rows', () => {
    const headerY = 700;
    const columns = [
      {key: 'turkish', id: 'turkish', name: 'Türkçe', center: 220},
      {key: 'social', id: 'social', name: 'Sosyal Bilgiler', center: 300},
      {key: 'religion', id: 'religion', name: 'Din Kültürü', center: 380},
      {key: 'english', id: 'english', name: 'İngilizce', center: 460},
      {key: 'math', id: 'math', name: 'Matematik', center: 540},
      {key: 'science', id: 'science', name: 'Fen Bilimleri', center: 620},
    ] as const;
    const summaryCenters = [700, 760, 820];
    const items: ExamPdfPage['items'] = [
      {text: '26-27 OKULİSTİK HBS HBS 7-8', x: 40, y: 760, width: 180},
      {text: 'Sınav Tarihi: 16.09.2026', x: 40, y: 745, width: 120},
      {text: 'Sınıf: 8/A', x: 40, y: 730, width: 60},
      {text: 'Sıra', x: 20, y: headerY, width: 20},
      {text: 'Sınıf', x: 55, y: headerY, width: 22},
      {text: 'Öğrenci No Adı Soyadı', x: 90, y: headerY, width: 90},
      ...columns.map((column) => ({text: column.name, x: column.center - 18, y: headerY, width: 36})),
      {text: 'Sıra', x: summaryCenters[0] - 10, y: headerY, width: 20},
      {text: 'Toplam', x: summaryCenters[1] - 16, y: headerY, width: 32},
      {text: 'Puan', x: summaryCenters[2] - 12, y: headerY, width: 24},
    ];

    const questionCounts = [15, 10, 10, 10, 15, 15];
    const makeStudent = (
      index: number,
      number: string,
      name: string,
      scores: Array<[number, number]>,
      opts?: {splitName?: [string, string]},
    ) => {
      const topY = 660 - index * 34;
      const dyY = topY - 12;
      const totalCorrect = scores.reduce((sum, [correct]) => sum + correct, 0);
      const totalIncorrect = scores.reduce((sum, [, incorrect]) => sum + incorrect, 0);
      const displayName = opts?.splitName ? opts.splitName[0] : name;
      items.push(
        {text: String(index + 1), x: 20, y: topY, width: 10},
        {text: '8/A', x: 55, y: topY, width: 18},
        {text: `${number} ${displayName}`, x: 90, y: topY, width: 70},
      );
      // Net row (must be ignored)
      columns.forEach((column, subjectIndex) => {
        const [correct, incorrect] = scores[subjectIndex];
        const net = (correct - incorrect / 3).toFixed(2).replace('.', ',');
        items.push({text: net, x: column.center - 8, y: topY, width: 22});
      });
      items.push(
        {text: String(index + 1), x: summaryCenters[0] - 4, y: topY, width: 10},
        {text: String(totalCorrect), x: summaryCenters[1] - 6, y: topY, width: 12},
        {text: String(300 + totalCorrect), x: summaryCenters[2] - 8, y: topY, width: 16},
      );
      if (opts?.splitName) {
        items.push({text: opts.splitName[1], x: 90, y: dyY, width: 45});
      }
      // D/Y row (left=correct, right=incorrect)
      columns.forEach((column, subjectIndex) => {
        const [correct, incorrect] = scores[subjectIndex];
        items.push(
          {text: String(correct), x: column.center - 12, y: dyY, width: 8},
          {text: String(incorrect), x: column.center + 6, y: dyY, width: 8},
        );
      });
      items.push(
        {text: String(index + 1), x: summaryCenters[0] - 4, y: dyY, width: 10},
        {text: String(totalCorrect), x: summaryCenters[1] - 6, y: dyY, width: 12},
        {text: String(300 + totalCorrect), x: summaryCenters[2] - 8, y: dyY, width: 16},
      );
    };

    const baseScores: Array<Array<[number, number]>> = [
      [[8, 7], [6, 4], [9, 1], [5, 5], [6, 2], [4, 7]], // reference pattern totals 38D/26Y
      [[10, 5], [7, 3], [8, 2], [6, 4], [9, 6], [8, 7]],
      [[12, 3], [5, 5], [7, 3], [8, 2], [10, 5], [9, 6]],
      [[9, 6], [8, 2], [6, 4], [7, 3], [11, 4], [10, 5]],
      [[11, 4], [6, 4], [9, 1], [5, 5], [8, 7], [11, 4]],
      [[7, 8], [9, 1], [5, 5], [8, 2], [12, 3], [7, 8]],
      [[13, 2], [4, 6], [8, 2], [9, 1], [7, 8], [12, 3]],
      [[6, 9], [7, 3], [10, 0], [4, 6], [13, 2], [9, 6]],
      [[14, 1], [5, 5], [7, 3], [6, 4], [9, 6], [8, 7]],
      [[8, 7], [10, 0], [6, 4], [7, 3], [11, 4], [10, 5]],
      [[9, 6], [6, 4], [8, 2], [9, 1], [10, 5], [11, 4]],
      [[10, 5], [8, 2], [7, 3], [5, 5], [12, 3], [6, 9]],
      [[11, 4], [7, 3], [9, 1], [8, 2], [8, 7], [13, 2]],
      [[12, 3], [6, 4], [5, 5], [7, 3], [14, 1], [9, 6]],
      [[7, 8], [8, 2], [10, 0], [6, 4], [9, 6], [12, 3]],
      [[13, 2], [9, 1], [6, 4], [5, 5], [10, 5], [8, 7]],
      [[9, 6], [7, 3], [8, 2], [10, 0], [11, 4], [7, 8]],
    ];
    baseScores.forEach((scores, index) => {
      const number = String(517 + index);
      const isSplit = index === 4;
      makeStudent(
        index,
        number,
        isSplit ? 'Ogrenci Bes' : `Ogrenci ${String(index + 1).padStart(2, '0')}`,
        scores,
        isSplit ? {splitName: ['Ogrenci', 'Bes Uzun']} : undefined,
      );
    });

    // Average row must be excluded.
    const avgY = 660 - 17 * 34;
    items.push(
      {text: 'Ortalama', x: 90, y: avgY, width: 40},
      ...columns.map((column) => ({text: '7,50', x: column.center - 8, y: avgY, width: 22})),
    );

    const parsed = parseExamResultsPdfPages([{items}], hbsSubjects);

    expect(parsed.detectedExamName).toBe('26-27 OKULİSTİK HBS HBS 7-8');
    expect(parsed.detectedExamDate).toBe('2026-09-16');
    expect(parsed.rows).toHaveLength(17);

    const reference = parsed.rows.find((row) => row.studentNumber === '517');
    expect(reference).toMatchObject({
      studentNumber: '517',
      studentName: expect.stringContaining('Ogrenci'),
      subjects: [
        {subjectId: 'turkish', subjectName: 'Türkçe', correct: 8, incorrect: 7},
        {subjectId: 'social', subjectName: 'Sosyal Bilgiler', correct: 6, incorrect: 4},
        {subjectId: 'religion', subjectName: 'Din Kültürü', correct: 9, incorrect: 1},
        {subjectId: 'english', subjectName: 'İngilizce', correct: 5, incorrect: 5},
        {subjectId: 'math', subjectName: 'Matematik', correct: 6, incorrect: 2},
        {subjectId: 'science', subjectName: 'Fen Bilimleri', correct: 4, incorrect: 7},
      ],
    });
    expect(reference?.subjects.reduce((sum, subject) => sum + subject.correct, 0)).toBe(38);
    expect(reference?.subjects.reduce((sum, subject) => sum + subject.incorrect, 0)).toBe(26);

    const splitNameRow = parsed.rows.find((row) => row.studentNumber === '521');
    expect(splitNameRow?.studentName).toBe('Ogrenci Bes Uzun');

    parsed.rows.forEach((row, rowIndex) => {
      expect(row.studentNumber).toBe(String(517 + rowIndex));
      expect(row.subjects).toHaveLength(6);
      row.subjects.forEach((subject, subjectIndex) => {
        const [correct, incorrect] = baseScores[rowIndex][subjectIndex];
        expect(subject).toMatchObject({correct, incorrect});
        expect(correct + incorrect).toBeLessThanOrEqual(questionCounts[subjectIndex]);
      });
    });
  });

  it('rejects HBS D/Y rows when correct+incorrect exceeds the subject question count', () => {
    const items: ExamPdfPage['items'] = [
      {text: '26-27 OKULİSTİK HBS HBS 7-8', x: 220, y: 760, width: 220},
      {text: '16.09.2026', x: 600, y: 760, width: 60},
      {text: 'Sıra', x: 20, y: 700, width: 20},
      {text: 'Sınıf', x: 55, y: 700, width: 22},
      {text: 'Öğrenci', x: 90, y: 700, width: 40},
      {text: 'Türkçe', x: 202, y: 700, width: 36},
      {text: 'Sosyal Bilgiler', x: 282, y: 700, width: 36},
      {text: 'Din Kültürü', x: 362, y: 700, width: 36},
      {text: 'İngilizce', x: 442, y: 700, width: 36},
      {text: 'Matematik', x: 522, y: 700, width: 36},
      {text: 'Fen Bilimleri', x: 602, y: 700, width: 36},
      {text: 'Toplam', x: 700, y: 700, width: 32},
      {text: '8/A', x: 55, y: 660, width: 18},
      {text: '517 Ogrenci Test', x: 90, y: 660, width: 70},
      {text: '16', x: 208, y: 648, width: 8}, // 16+0 > 15 for Türkçe
      {text: '0', x: 226, y: 648, width: 8},
      {text: '5', x: 288, y: 648, width: 8},
      {text: '5', x: 306, y: 648, width: 8},
      {text: '5', x: 368, y: 648, width: 8},
      {text: '5', x: 386, y: 648, width: 8},
      {text: '5', x: 448, y: 648, width: 8},
      {text: '5', x: 466, y: 648, width: 8},
      {text: '7', x: 528, y: 648, width: 8},
      {text: '8', x: 546, y: 648, width: 8},
      {text: '7', x: 608, y: 648, width: 8},
      {text: '8', x: 626, y: 648, width: 8},
    ];

    expect(() => parseExamResultsPdfPages([{items}], hbsSubjects))
      .toThrow('OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi veya manuel inceleme gerekiyor.');
  });
});

describe('PDF metadata detection', () => {
  it('strips date and trailing institution from a detected OKULİSTİK HBS exam title line', () => {
    const metadata = detectPdfMetadata([{
      items: [{
        text: '26-27 OKULİSTİK HBS HBS 7-8 16.09.2026 ÖZEL BAŞAKŞEHİR TARHAN ORTAOKULU',
        x: 40,
        y: 760,
        width: 420,
      }],
    }]);

    expect(metadata.detectedExamName).toBe('26-27 OKULİSTİK HBS HBS 7-8');
    expect(metadata.detectedExamDate).toBe('2026-09-16');
  });

  it('keeps a detected exam name unchanged when the date is on a different line', () => {
    const metadata = detectPdfMetadata([{
      items: [
        {text: '26-27 OKULİSTİK HBS HBS 7-8', x: 40, y: 760, width: 220},
        {text: 'Sınav Tarihi: 16.09.2026', x: 40, y: 744, width: 140},
      ],
    }]);

    expect(metadata.detectedExamName).toBe('26-27 OKULİSTİK HBS HBS 7-8');
    expect(metadata.detectedExamDate).toBe('2026-09-16');
  });

  it('does not trim non-institution exam titles that do not contain a date', () => {
    const metadata = detectPdfMetadata([{
      items: [{text: 'OKULİSTİK HBS Deneme Sınavı 3', x: 40, y: 760, width: 220}],
    }]);

    expect(metadata.detectedExamName).toBe('OKULİSTİK HBS Deneme Sınavı 3');
    expect(metadata.detectedExamDate).toBeUndefined();
  });
});
