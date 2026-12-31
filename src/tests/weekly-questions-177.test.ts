import {expect,it} from 'vitest';
import {weeklyQuestions,teacherWeeklyQuestions,studentWeeklyQuestions} from '../utils/weeklyQuestions';
import type {ReportSnapshot} from '../utils/teacherSchoolLearning';

it('177 hides missing and incomplete targets, preserves excess questions',()=>{
 expect(weeklyQuestions(0,32).percent).toBeNull();
 expect(weeklyQuestions(40,0).percent).toBe(0);
 expect(weeklyQuestions(3,2).percent).toBe(66);
 expect(weeklyQuestions(40,51)).toMatchObject({actual:51,percent:100});
 expect(weeklyQuestions(40,20,true).percent).toBeNull();
 expect(weeklyQuestions(40,20,false,true).percent).toBeNull();
});
it('177 counts each task once across the calendar year and flags incomplete weeks',()=>{
 const tasks=['2027-01-04','2027-01-03','2026-12-28','2026-12-28','2026-12-27'].map(taskDate=>({id:taskDate,taskDate,targetQuestions:20}));
 const week={start:'2026-12-28',questions:30,partial:false,minutes:0,records:[]};
 expect(studentWeeklyQuestions({tasks,taskCount:501},week)).toMatchObject({target:40,percent:75});
 expect(studentWeeklyQuestions({tasks:tasks.slice(0,3),taskCount:501},week).percent).toBeNull();
});
it('177 rejects stale weeks and avoids guessing if future rows fill the report',()=>{
 const r={period:'WEEKLY',startDate:'2026-12-28',studentId:'p',totals:{studyCount:301,questions:400,targetQuestions:90},studyRecords:Array.from({length:300},()=>({date:'2027-01-01',questions:1}))} as ReportSnapshot;
 expect(()=>teacherWeeklyQuestions(r,'2027-01-04')).toThrow();
 expect(teacherWeeklyQuestions(r,'2026-12-30').percent).toBeNull();
 expect(teacherWeeklyQuestions(r,'2027-01-03')).toMatchObject({actual:400,percent:100});
});
