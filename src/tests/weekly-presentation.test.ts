import {dayScheduleLabel,weeklyPlan} from '../utils/homeworkSchedule';
import {parseWeekSnapshot} from '../utils/teacherSchoolLearning';
import {describe,expect,it} from 'vitest';
import {dayTargets,weeklyStatus,weeklyTargets} from '../utils/weeklyPresentation';

const today='2026-12-23';
const task={startPage:84,endPage:100,targetQuestions:12,targetMinutes:15,dueDate:today};
describe('weekly teacher and student cards',()=>{
  it('labels whole-task totals without dropping mixed targets',()=>{
    const row={...task,completed:false,status:'PLANNED',verificationStatus:'PENDING'};
    expect(weeklyTargets(row)).toBe('Toplam · Sayfa 84–100 · 12 soru · 15 dakika');
    expect(weeklyTargets({...row,targetQuestions:0,targetMinutes:0})).toBe('Toplam · Sayfa 84–100');
    expect(weeklyTargets({...row,startPage:null,endPage:null,targetQuestions:0,targetMinutes:null})).toBe('');
  });
  it.each([
    ['PLANNED','PENDING',false,today,'Bekliyor'],
    ['PLANNED','PENDING',false,'2026-12-22','Gecikmiş'],
    ['IN_PROGRESS','PENDING',false,today,'Devam ediyor'],
    ['OVERDUE','PENDING',false,today,'Gecikmiş'],
    ['INCOMPLETE','PENDING',false,today,'Eksik'],
    ['COMPLETED','PENDING',true,'2026-12-22','Teslim edildi · Onay bekliyor'],
    ['COMPLETED','VERIFIED',true,'2026-12-22','Onaylandı'],
    ['LATE_COMPLETED','VERIFIED',true,'2026-12-22','Geç tamamlandı · Onaylandı'],
    ['LATE_COMPLETED','PENDING',true,'2026-12-22','Geç tamamlandı · Teslim edildi · Onay bekliyor'],
    ['COMPLETED','REJECTED',true,today,'Reddedildi'],
    ['PLANNED','REJECTED',false,'2026-12-22','Gecikmiş · Reddedildi'],
  ] as const)('matches both roles for %s %s %s %s',(status,verificationStatus,done,dueDate,label)=>{
    const row={...task,status,verificationStatus,dueDate};
    expect(weeklyStatus({...row,isCompleted:done},today)).toBe(label);
    expect(weeklyStatus({...row,completed:done},today)).toBe(label);
  });
});

it('193 counts original targets once and validates daily study rows',()=>{
 const tasks=[{taskDate:today,targetQuestions:40,targetMinutes:15},{taskDate:today,targetQuestions:null,targetMinutes:20}];
 expect(dayTargets(tasks,today)).toBe('40 soru · 35 dk');
 expect(dayTargets(tasks,'2026-12-24')).toBe('Belirlenmedi');
 const input={studentId:'s',weekStart:'2026-12-21'};
 const days=Array.from({length:7},(_,i)=>({date:'2026-12-'+(21+i),questions:0,minutes:0,missingMinutes:0,studyCount:0}));
 const parse=(dailyStudy:unknown)=>parseWeekSnapshot({...input,weekEnd:'2026-12-27',educationLevel:'MIDDLE_SCHOOL',taskCount:0,tasks:[],dailyStudy},'MIDDLE_SCHOOL',input);
 expect(parse(days).dailyStudy).toEqual(days);
 expect(()=>parse(days.slice(1))).toThrow();
 expect(()=>parse([days[1],...days.slice(1)])).toThrow();
 expect(()=>parse([{...days[0],minutes:10},...days.slice(1)])).toThrow();
});

it('194 counts a delivery and control once each without creating extra work',()=>{
 const monday='2027-01-04',prior='2027-01-03',later='2027-01-05';
 const base={taskDate:prior,dueDate:monday,startPage:null,endPage:null};
 const label=(row:typeof base&{controlDate?:string},d=monday)=>dayScheduleLabel(weeklyPlan([row],monday).get(d)!,d);
 expect(label(base)).toBe('0 görev · 1 teslim · Yalnızca hatırlatma');
 expect(label({...base,controlDate:monday})).toBe('0 görev · 1 teslim · 1 kontrol · Yalnızca hatırlatma');
 expect(label({...base,taskDate:monday,controlDate:monday})).toBe('1 görev · 1 teslim · 1 kontrol');
 const pages={...base,startPage:1,endPage:10,controlDate:later};
 const plan=weeklyPlan([pages],monday);
 expect(plan.get(monday)).toHaveLength(1);
 expect(plan.get(monday)?.[0].allocation?.startPage).toBe(6);
 expect(dayScheduleLabel(plan.get(monday)!,monday)).toBe('1 görev · 1 teslim');
 expect(dayScheduleLabel(plan.get(later)!,later)).toBe('0 görev · 1 kontrol · Yalnızca hatırlatma');
});
