import {describe,expect,it} from 'vitest';
import {parseWeekInput,parseWeekSnapshot,parseReportInput,parseReportSnapshot,schoolMonday,addCalendarDays} from '../utils/teacherSchoolLearning';
import {weeklyPlan} from '../utils/homeworkSchedule';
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
describe('weekly portal plans',()=>{
 const page={...task,taskType:'PAGE_TARGET',taskDate:'2026-12-13',dueDate:'2026-12-16',startPage:31,endPage:39};
 it('continues after Sunday and reserves the default review day',()=>{
   const row=parseWeekSnapshot({...weekData,tasks:[page]},H,week).tasks[0];
   const plan=weeklyPlan([row],week.weekStart);
   expect(plan.get('2026-12-14')?.[0].allocation?.startPage).toBe(34);
   expect(plan.get('2026-12-15')?.[0].allocation?.endPage).toBe(39);
   expect(plan.get('2026-12-16')).toEqual([{task:row,controlDate:page.dueDate,reminder:true}]);
 });
 it('distinguishes a later review from delivery across years',()=>{
   const row={...page,taskDate:'2026-12-31',dueDate:'2027-01-01',controlDate:'2027-01-04'};
   const plan=weeklyPlan([row],'2026-12-28');
   expect(plan.get(row.dueDate)?.[0].allocation?.endPage).toBe(39);
   expect(weeklyPlan([row],row.controlDate).get(row.controlDate)?.[0].reminder).toBe(true);
 });
 it('preserves all pages, including short last and same-day targets',()=>{
   const row={...page,taskDate:'2026-12-21',dueDate:'2026-12-27',startPage:84,endPage:100};
   const work=[...weeklyPlan([row],row.taskDate).values()].flat().filter(e=>!e.reminder);
   expect(work.map(e=>[e.allocation?.startPage,e.allocation?.endPage])).toEqual([[84,86],[87,89],[90,92],[93,95],[96,98],[99,100]]);
   const single={...row,dueDate:row.taskDate,controlDate:row.taskDate};
   expect([...weeklyPlan([single],row.taskDate).values()].flat().map(e=>e.allocation?.pageCount)).toEqual([17]);
 });
 it('accepts only relevant controls and rejects invalid dates',()=>{
   const review={...task,taskDate:'2026-12-02',dueDate:'2026-12-03',controlDate:week.weekStart};
   const parse=(controlDate:string)=>parseWeekSnapshot({...weekData,tasks:[{...review,controlDate}]},H,week);
   expect(parse(review.controlDate).tasks[0]).toEqual(review);
   expect(()=>parse('2026-12-21')).toThrow();
   expect(()=>parse('2026-12-32')).toThrow();
 });
});

describe('teacher learning calendar and report contracts',()=>{
 it('uses Monday through Sunday and checks both task scope and date',()=>{
  expect(schoolMonday('2026-12-16')).toBe(week.weekStart);
  expect(addCalendarDays(week.weekStart,6)).toBe(weekData.weekEnd);
  expect(parseWeekInput(week)).toEqual(week);
  expect(parseWeekSnapshot(weekData,H,week)).toEqual(weekData);
  expect(()=>parseWeekInput({...week,weekStart:'2026-12-15'})).toThrow();
  const carry={...task,taskDate:'2026-12-01'};
  const {tasks}=parseWeekSnapshot({...weekData,tasks:[carry]},H,week);
  expect(weeklyPlan(tasks,week.weekStart).get(task.dueDate)).toMatchObject([{reminder:true,deliveryOnly:true}]);
  for(const bad of [{...weekData,educationLevel:'MIDDLE_SCHOOL'},{...weekData,tasks:[{...task,studentId:'other'}]},
    {...weekData,tasks:[{...carry,dueDate:'2026-12-13'}]},{...weekData,tasks:[{...carry,dueDate:'2026-12-21'}]}])expect(()=>parseWeekSnapshot(bad,H,week)).toThrow();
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

it('179 validates weekly completion scope and mutually exclusive counts',()=>{
 const p={...input,period:'WEEKLY' as const};
 const counts={today:'2026-12-16',total:1,approved:0,review:1,open:0,rejected:0};
 const report={...data,...p,startDate:'2026-12-14',endDate:'2026-12-20',completionToDate:counts};
 expect(parseReportSnapshot(report,H,p).completionToDate).toEqual(counts);
 for(const bad of [{approved:1},{review:-1},{review:1.5},{today:'2026-12-21'},{total:2,review:2}]){
  expect(()=>parseReportSnapshot({...report,completionToDate:{...counts,...bad}},H,p)).toThrow();
 }
 expect(()=>parseReportSnapshot({...data,completionToDate:counts},H,input)).toThrow();
});
