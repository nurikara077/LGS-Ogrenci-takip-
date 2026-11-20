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
      .toThrow('PDF’de tanınan ders başlıkları ile Doğru/Yanlış sütunları bulunamadı.');
    expect(() => parseExamResultsText('Türkçe D Y Matematik D Y\nSonuç yok', subjects))
      .toThrow('PDF’de sonuç satırı bulunamadı.');
  });
});
