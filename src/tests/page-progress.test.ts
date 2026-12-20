import {it,expect} from 'vitest';
import {remainingRanges} from '../utils/pageProgress';
import {isHomeworkCompleted} from '../utils/homeworkSchedule';
import type {DailyTask, StudyRecord} from '../types';
const task = {id:'t',startPage:67,endPage:83} as DailyTask;
const row = (a:number,b:number) => ({dailyTaskId:'t',completedStartPage:a,completedEndPage:b} as StudyRecord);
it('counts unique pages and waits for the last gap',()=>{
  const records=[row(67,70),row(67,70),row(69,70)];
  expect(remainingRanges('t',67,83,records)).toEqual([[71,83]]);
  expect(isHomeworkCompleted(task,records)).toBe(false);
  expect(isHomeworkCompleted(task,[...records,row(71,83)])).toBe(true);
});
it('ignores deleted and unrelated rows, clips daily ranges',()=>{
  expect(remainingRanges('t',70,77,[row(67,70),row(74,75),{...row(71,72),isDeleted:true},
    {...row(76,77),dailyTaskId:'other'}])).toEqual([[71,73],[76,77]]);
});
