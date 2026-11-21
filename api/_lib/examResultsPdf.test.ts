import {describe, expect, it} from 'vitest';
import {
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

    expect(parsed).toEqual([{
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
    expect(matchExamStudent(parsed[0], [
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

    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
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
    expect(parsed[1]).toMatchObject({
      studentLabel: '518 Defne Yilmaz',
      studentName: 'Defne Yilmaz',
      studentNumber: '518',
    });
  });

  it('does not guess when an HBS subject is missing a correct/incorrect score', () => {
    expect(() => parseExamResultsPdfPages([hbsResultsPage(false)], hbsSubjects))
      .toThrow('OKULİSTİK HBS tablosunda öğrenci başına Doğru/Yanlış satırı güvenilir biçimde belirlenemedi.');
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
});
