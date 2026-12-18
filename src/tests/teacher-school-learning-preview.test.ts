import {describe,expect,it} from 'vitest';
import {parseWeekInput,parseWeekSnapshot,parseReportInput,parseReportSnapshot,schoolMonday,addCalendarDays} from '../utils/teacherSchoolLearning';
const H='HIGH_SCHOOL' as const;
const week={studentId:'s',weekStart:'2026-12-14'};
const task={id:'task',studentId:'s',studentName:'Pupil',subjectName:'Math',resourceName:null,title:'Review',taskType:'FREE_TASK',taskDate:'2026-12-16',dueDate:'2026-12-16',status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null};
const weekData={educationLevel:H,...week,weekEnd:'2026-12-20',taskCount:1,tasks:[task]};
const input={period:'DAILY' as const,classId:null,studentId:'s'};
const metrics={tasks:1,completed:0,overdue:1,targetQuestions:15,targetMinutes:0,studyCount:1,questions:9,minutes:12};
const data={educationLevel:H,...input,startDate:'2026-12-16',endDate:'2026-12-16',studentCount:1,classes:[{id:'class',name:'9-A'}],totals:metrics,
 students:[{id:'s',name:'Pupil',classId:'class',className:'9-A',...metrics}],
 studyRecords:[{id:'r',date:'2026-12-16',subjectName:'Math',resourceName:null,questions:9,minutes:12,startPage:null,endPage:null}],
 overdueTasks:[{id:'old-task',title:null,subjectName:'Math',resourceName:null,dueDate:'2026-12-01'}]};
describe('teacher learning calendar and report contracts',()=>{
 it('uses Monday through Sunday and checks both task scope and date',()=>{
  expect(schoolMonday('2026-12-16')).toBe(week.weekStart);
  expect(addCalendarDays(week.weekStart,6)).toBe(weekData.weekEnd);
  expect(parseWeekInput(week)).toEqual(week);
  expect(parseWeekSnapshot(weekData,H,week)).toEqual(weekData);
  expect(()=>parseWeekInput({...week,weekStart:'2026-12-15'})).toThrow();
  for(const bad of [{...weekData,educationLevel:'MIDDLE_SCHOOL'},{...weekData,tasks:[{...task,studentId:'other'}]},
    {...weekData,tasks:[{...task,taskDate:'2026-12-01'}]}])expect(()=>parseWeekSnapshot(bad,H,week)).toThrow();
 });
 it('accepts scoped study and historical overdue records, verifies totals',()=>{
  expect(parseReportInput(input)).toEqual(input);
  expect(parseReportSnapshot(data,H,input)).toEqual(data);
  for(const bad of [{...data,educationLevel:'MIDDLE_SCHOOL'},{...data,studentCount:2},{...data,totals:{...metrics,questions:8}},
    {...data,studyRecords:[]},{...data,studyRecords:[{...data.studyRecords[0],date:'2026-12-15'}]},{...data,students:[{...data.students[0],id:'another'}]}])
   expect(()=>parseReportSnapshot(bad,H,input)).toThrow();
 });
 it('does not allow arbitrary actor, date or period filters',()=>{
  expect(()=>parseReportInput({...input,actorId:'forged'})).toThrow();
  expect(()=>parseReportInput({...input,period:'UNKNOWN'})).toThrow();
  expect(()=>parseWeekInput({...week,weekStart:'2026-02-30'})).toThrow();
 });
});
