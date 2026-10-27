import {homeworkDailyAdherence} from '../utils/homeworkSchedule';
import {describe, expect, it} from 'vitest';
import {completedHomeworkPages, distributeHomework, isHomeworkCompleted} from '../utils/homeworkSchedule';
import type {DailyTask, StudyRecord} from '../types';

const task = (overrides: Partial<DailyTask> = {}): DailyTask => ({
  id: 'homework', studentId: 'student', teacherId: 'teacher', subjectId: 'subject',
  taskType: 'HOMEWORK' as DailyTask['taskType'], taskDate: '2026-10-05', dueDate: '2026-10-12',
  startPage: 10, endPage: 30, isCompleted: false, createdAt: '', ...overrides,
});
const record = (start: number, end: number, overrides: Partial<StudyRecord> = {}): StudyRecord => ({
  id: 'record', dailyTaskId: 'homework', studentId: 'student', recordDate: '2026-10-05',
  actualQuestionCount: 0, actualDurationMinutes: 0, createdAt: '',
  completedStartPage: start, completedEndPage: end, ...overrides,
});

describe('homework daily page distribution', () => {
  it('assigns 21 pages to seven days starting on assignment day and excluding control day', () => {
    const schedule = distributeHomework(task());
    expect(schedule.map(day => day.pageCount)).toEqual([3,3,3,3,3,3,3]);
    expect(schedule[0]).toEqual({date: '2026-10-05', startPage: 10, endPage: 12, pageCount: 3});
    expect(schedule.at(-1)).toEqual({date: '2026-10-11', startPage: 28, endPage: 30, pageCount: 3});
  });
  it('finishes seven pages in 3 + 3 + 1 rather than stretching them across a week', () => {
    expect(distributeHomework(task({startPage: 1, endPage: 7})).map(day => [day.date,day.pageCount]))
      .toEqual([['2026-10-05',3],['2026-10-06',3],['2026-10-07',1]]);
  });
  it('puts the remainder of forty pages on the last of seven days', () => {
    expect(distributeHomework(task({startPage:1,endPage:40})).map(day => day.pageCount)).toEqual([6,6,6,6,6,6,4]);
  });
  it('raises the daily target enough to finish before a close control date', () => {
    const schedule = distributeHomework(task({endPage: 31, dueDate: '2026-10-08'}));
    expect(schedule.map(day => day.pageCount)).toEqual([8,8,6]);
    expect(schedule.at(-1)?.endPage).toBe(31);
  });
  it('crosses month and year boundaries without duplicating or skipping pages', () => {
    const schedule = distributeHomework(task({startDate:'2026-12-30',dueDate:'2027-01-03',startPage:1,endPage:11}));
    expect(schedule.map(day => day.date)).toEqual(['2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
    expect(schedule.reduce((sum,day)=>sum+day.pageCount,0)).toBe(11);
  });
  it('does not schedule on an explicit same-day or earlier control date', () => {
    expect(distributeHomework(task({dueDate:'2026-10-05'}))).toEqual([
      {date:'2026-10-05',startPage:10,endPage:30,pageCount:21},
    ]);
    expect(distributeHomework(task({dueDate:'2026-10-04'}))).toEqual([]);
  });
  it('retains undated single-day homework and handles less than three pages', () => {
    expect(distributeHomework(task({dueDate:undefined,startPage:1,endPage:2})))
      .toEqual([{date:'2026-10-05',startPage:1,endPage:2,pageCount:2}]);
  });
  it('does not invent work for deleted, invalid, or non-page tasks', () => {
    for (const overrides of [{isDeleted:true},{startPage:undefined},{startPage:0},{dueDate:'2026-02-30'}]) {
      expect(distributeHomework(task(overrides))).toEqual([]);
    }
  });
});

describe('partial homework completion', () => {
  it('allows the student to explicitly finish non-page homework even before recording its question target', () => {
    expect(isHomeworkCompleted(task({startPage:undefined,endPage:undefined,targetQuestionCount:40}), [], true)).toBe(true);
  });
  it('keeps the full homework open after a partial daily record and closes it after all pages', () => {
    expect(isHomeworkCompleted(task(), [record(10,12)])).toBe(false);
    expect(isHomeworkCompleted(task(), [record(10,30)])).toBe(true);
  });

  it('counts a daily portion without completing the entire assignment', () => {
    expect(completedHomeworkPages(task(),[record(10,12)])).toBe(3);
  });
  it('deduplicates overlaps and excludes deleted records and another homework', () => {
    expect(completedHomeworkPages(task(),[
      record(10,15), record(13,20), record(21,30,{isDeleted:true}),
      record(21,30,{dailyTaskId:'another'}),
    ])).toBe(11);
  });
  it('covers the full assignment only after every daily portion is completed', () => {
    expect(completedHomeworkPages(task(), distributeHomework(task()).map(day=>record(day.startPage,day.endPage)))).toBe(21);
  });
});

describe('daily adherence evidence', () => {
  it('distinguishes daily work on its scheduled date from late work and direct whole submissions', () => {
    const homework = task();
    const records = distributeHomework(homework).map(day => record(day.startPage, day.endPage, {recordDate: day.date}));
    expect(homeworkDailyAdherence(homework, records).onTimeDays).toBe(7);
    records[1].recordDate = '2026-10-08';
    const result = homeworkDailyAdherence(homework, records);
    expect(result.completedDays).toBe(7);
    expect(result.onTimeDays).toBe(6);
    expect(homeworkDailyAdherence(homework, [record(10,30,{recordDate:'2026-10-05'})]).onTimeDays).toBe(0);
    expect(isHomeworkCompleted(homework, records)).toBe(true);
  });
});
