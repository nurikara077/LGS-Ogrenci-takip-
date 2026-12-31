import {weekOffset} from './weekPages.js';
import type {SchoolLevel} from './schoolLevelScope.js';
import {parseHomeworkSnapshot,type HomeworkRow} from './teacherSchoolHomework.js';
const fail=()=>{throw new Error('Invalid teacher learning preview');};
function rec(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>2000)return fail();return v;}
function optional(v:unknown){if(v===null||v==='')return null;return str(v);}
function num(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function date(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)return fail();return s;}
function keys(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))return fail();}
function array<T extends {id:string}>(v:unknown,max:number,fn:(r:Record<string,unknown>)=>T){if(!Array.isArray(v)||v.length>max)return fail();const result=v.map(x=>fn(rec(x)));if(new Set(result.map(x=>x.id)).size!==result.length)return fail();return result;}
export function addCalendarDays(s:string,n:number){const d=new Date(date(s)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function schoolMonday(s:string){const d=new Date(date(s)+'T00:00:00Z');return addCalendarDays(s,-((d.getUTCDay()+6)%7));}
export type WeekInput={studentId:string;weekStart:string;offset?:number};
export type DailyStudy={date:string;questions:number;minutes:number;studyCount:number;missingMinutes:number};
export type WeekSnapshot={dailyStudy?:DailyStudy[];educationLevel:SchoolLevel;studentId:string;weekStart:string;weekEnd:string;taskCount:number;tasks:HomeworkRow[]};
export function parseWeekInput(v:unknown):WeekInput{const r=rec(v);keys(r,r.offset===undefined?['studentId','weekStart']:['studentId','weekStart','offset']);const weekStart=date(r.weekStart);if(weekStart!==schoolMonday(weekStart)||weekStart<'2000-01-01'||weekStart>'2100-01-01')return fail();return {studentId:str(r.studentId),weekStart,...(r.offset===undefined?{}:{offset:weekOffset(r.offset)})};}
export function parseWeekSnapshot(v:unknown,level:SchoolLevel,p:WeekInput):WeekSnapshot{
 const r=rec(v),weekEnd=addCalendarDays(p.weekStart,6);
 if(r.educationLevel!==level||r.studentId!==p.studentId||r.weekStart!==p.weekStart||r.weekEnd!==weekEnd)return fail();
 const total=num(r.taskCount);
 const parsed=parseHomeworkSnapshot({educationLevel:level,taskCount:num(total-(p.offset??0)),tasks:r.tasks,targets:[],targetCount:0,activeCount:0,overdueCount:0,pendingCount:0},level);
 if(parsed.tasks.some(t=>t.studentId!==p.studentId||t.taskDate>weekEnd||
   (t.taskDate<p.weekStart &&
    !(t.dueDate>=p.weekStart && t.dueDate<=weekEnd) &&
    !(t.controlDate && t.controlDate>=p.weekStart && t.controlDate<=weekEnd) &&
    !(t.startPage && t.endPage && t.dueDate>=p.weekStart &&
      (!t.controlDate || t.controlDate<t.taskDate || t.controlDate>=p.weekStart)))))return fail();
 let dailyStudy:DailyStudy[]|undefined;
 if(r.dailyStudy!==undefined){
  if(!Array.isArray(r.dailyStudy)||r.dailyStudy.length!==7)return fail();
  dailyStudy=r.dailyStudy.map((row,i)=>{
   const d=rec(row),day=date(d.date),questions=num(d.questions),minutes=num(d.minutes),studyCount=num(d.studyCount),missingMinutes=num(d.missingMinutes);
   if(day!==addCalendarDays(p.weekStart,i)||missingMinutes>studyCount||(!studyCount&&questions)||(missingMinutes===studyCount&&minutes))return fail();
   return {date:day,questions,minutes,studyCount,missingMinutes};
  });
 }
 return {educationLevel:level,studentId:p.studentId,weekStart:p.weekStart,weekEnd,taskCount:total,tasks:parsed.tasks,...(dailyStudy?{dailyStudy}:{})};
}
export type ReportPeriod='DAILY'|'WEEKLY'|'MONTHLY';
export type ReportInput={period:ReportPeriod;classId:string|null;studentId:string|null};
export type ReportMetrics={missingMinutes?:number;tasks:number;completed:number;overdue:number;targetQuestions:number;targetMinutes:number;studyCount:number;questions:number;minutes:number};
export type ReportStudent=ReportMetrics&{id:string;name:string;classId:string|null;className:string|null};
export type ReportStudy={minutesMissing?:boolean;id:string;date:string;subjectName:string|null;resourceName:string|null;questions:number;minutes:number;startPage:number|null;endPage:number|null};
export type ReportOverdue={id:string;title:string|null;subjectName:string;resourceName:string|null;dueDate:string};
export type CompletionCounts={today:string;total:number;approved:number;review:number;rejected:number;open:number};
export type ReportSnapshot={completionToDate?:CompletionCounts;durationToDate?:{today:string;minutes:number;targetMinutes:number;missingMinutes:number;studyCount:number};educationLevel:SchoolLevel;period:ReportPeriod;classId:string|null;studentId:string|null;startDate:string;endDate:string;studentCount:number;classes:{id:string;name:string}[];totals:ReportMetrics;students:ReportStudent[];studyRecords:ReportStudy[];overdueTasks:ReportOverdue[]};
export function parseReportInput(v:unknown):ReportInput{
 const r=rec(v);keys(r,['period','classId','studentId']);if(r.period!=='DAILY'&&r.period!=='WEEKLY'&&r.period!=='MONTHLY')return fail();
 return {period:r.period,classId:r.classId===null?null:str(r.classId),studentId:r.studentId===null?null:str(r.studentId)};
}
function metrics(r:Record<string,unknown>):ReportMetrics{
 const m={...(r.missingMinutes===undefined?{}:{missingMinutes:num(r.missingMinutes)}),tasks:num(r.tasks),completed:num(r.completed),overdue:num(r.overdue),targetQuestions:num(r.targetQuestions),targetMinutes:num(r.targetMinutes),studyCount:num(r.studyCount),questions:num(r.questions),minutes:num(r.minutes)};
 if((m.missingMinutes??0)>m.studyCount||m.completed>m.tasks)return fail();return m;
}
export function parseReportSnapshot(v:unknown,level:SchoolLevel,p:ReportInput):ReportSnapshot{
 const r=rec(v);if(r.educationLevel!==level||r.period!==p.period||r.classId!==p.classId||r.studentId!==p.studentId)return fail();
 const startDate=date(r.startDate),endDate=date(r.endDate);
 if(endDate<startDate||(p.period==='DAILY'&&endDate!==startDate)||(p.period==='WEEKLY'&&(schoolMonday(startDate)!==startDate||endDate!==addCalendarDays(startDate,6)))
   ||(p.period==='MONTHLY'&&(startDate.slice(-2)!=='01'||endDate.slice(0,7)!==startDate.slice(0,7)||addCalendarDays(endDate,1).slice(-2)!=='01')))return fail();
 const studentCount=num(r.studentCount),totals=metrics(rec(r.totals));
 const classes=array(r.classes,500,x=>({id:str(x.id),name:str(x.name)}));
 const students=array(r.students,500,x=>({id:str(x.id),name:str(x.name),classId:optional(x.classId),className:optional(x.className),...metrics(x)}));
 if(students.length!==Math.min(studentCount,500)||students.some(s=>(p.classId&&s.classId!==p.classId)||(p.studentId&&s.id!==p.studentId))||(p.studentId&&studentCount!==1))return fail();
 for(const k of Object.keys(totals) as (keyof ReportMetrics)[]){const sum=students.reduce((n,s)=>n+(s[k]??0),0);if(sum>(totals[k]??0)||(studentCount===students.length&&sum!==(totals[k]??0)))return fail();}
 const studyRecords=array(r.studyRecords,300,x=>({id:str(x.id),date:date(x.date),subjectName:optional(x.subjectName),resourceName:optional(x.resourceName),questions:num(x.questions),minutes:num(x.minutes??0),...(x.minutes==null||x.minutesMissing===true?{minutesMissing:true}:{}),startPage:x.startPage===null?null:num(x.startPage),endPage:x.endPage===null?null:num(x.endPage)}));
 const overdueTasks=array(r.overdueTasks,300,x=>({id:str(x.id),title:optional(x.title),subjectName:str(x.subjectName),resourceName:optional(x.resourceName),dueDate:date(x.dueDate)}));
 if(p.studentId?(studyRecords.length!==Math.min(totals.studyCount,300)||overdueTasks.length!==Math.min(totals.overdue,300)):(studyRecords.length!==0||overdueTasks.length!==0))return fail();
 if(studyRecords.some(s=>s.date<startDate||s.date>endDate))return fail();
 let durationToDate:ReportSnapshot['durationToDate'];
 if(r.durationToDate!=null){
  const d=rec(r.durationToDate);
  durationToDate={today:date(d.today),minutes:num(d.minutes),targetMinutes:num(d.targetMinutes),studyCount:num(d.studyCount),missingMinutes:num(d.missingMinutes)};
  if(p.period!=='WEEKLY'||!p.studentId||durationToDate.today<startDate||durationToDate.today>endDate||
    durationToDate.minutes>totals.minutes||durationToDate.targetMinutes>totals.targetMinutes||
    durationToDate.studyCount>totals.studyCount||durationToDate.missingMinutes>durationToDate.studyCount)return fail();
 }
 let completionToDate:CompletionCounts|undefined;
 if(r.completionToDate!=null){
  const c=rec(r.completionToDate);
  const counts={today:date(c.today),total:num(c.total),approved:num(c.approved),review:num(c.review),rejected:num(c.rejected),open:num(c.open)};
  if(p.period!=='WEEKLY'||!p.studentId||counts.today<startDate||counts.today>endDate||
    (durationToDate&&durationToDate.today!==counts.today)||counts.total>totals.tasks||
    counts.approved+counts.review+counts.rejected+counts.open!==counts.total)return fail();
  completionToDate=counts;
 }
 return {...(completionToDate?{completionToDate}:{}),...(durationToDate?{durationToDate}:{}),educationLevel:level,...p,startDate,endDate,studentCount,classes,totals,students,studyRecords,overdueTasks};
}

export function parseDayInput(value:unknown){
 const r=rec(value);
 keys(r,['studentId','date']);
 const day=date(r.date);
 if(day<'2000-01-03'||day>'2100-01-01')return fail();
 return {studentId:str(r.studentId),date:day};
}
export function parseDayStudy(value:unknown,level:SchoolLevel,input:ReturnType<typeof parseDayInput>){
 const r=rec(value);
 if(r.educationLevel!==level||r.studentId!==input.studentId||r.date!==input.date)return fail();
 const studyCount=num(r.studyCount);
 const records=array(r.records,300,x=>{
  if(x.date!==input.date||(!x.taskId&&x.taskTitle!=null))return fail();
  return {id:str(x.id),date:input.date,taskId:optional(x.taskId),taskTitle:optional(x.taskTitle),
    subjectName:optional(x.subjectName),resourceName:optional(x.resourceName),questions:num(x.questions),
    minutes:x.minutes===null?null:num(x.minutes),startPage:x.startPage===null?null:num(x.startPage),endPage:x.endPage===null?null:num(x.endPage)};
 });
 if(records.length!==Math.min(studyCount,300))return fail();
 return {educationLevel:level,...input,studyCount,records};
}

export function parseSubjectInput(value:unknown){
 const r=rec(value);
 keys(r,['studentId']);
 return {studentId:str(r.studentId)};
}
export function parseSubjectDistribution(value:unknown,level:SchoolLevel,studentId:string){
 const r=rec(value);
 if(r.studentId!==studentId||r.educationLevel!==level)return fail();
 const subjects=array(r.subjects,500,x=>{
  if(!Array.isArray(x.resources)||x.resources.length>500)return fail();
  const studyCount=num(x.studyCount),missingMinutes=num(x.missingMinutes);
  if(missingMinutes>studyCount)return fail();
  return {id:str(x.id),name:str(x.name),tasks:num(x.tasks),target:num(x.target),questions:num(x.questions),
   studyCount,minutes:num(x.minutes),missingMinutes,resources:x.resources.map(str)};
 });
 return {studentId,educationLevel:level,today:date(r.today),subjects};
}

export const historyLabels={
 PRIOR_WORK:'Geçmiş çalışma onaylı eklendi',DIRECT_APPROVAL:'Doğrudan onaylandı',
 TASK_VERIFIED:'Teslim onaylandı',TASK_APPROVAL_REVOKED:'Onay geri alındı',
 TASK_REJECTED:'Teslim reddedildi',TASK_UPDATED:'Görev güncellendi',
 TASK_REVISED:'Görev düzenlendi',TASK_COPIED:'Görev kopyalandı',
} as const;

export function parseTeacherHistory(value:unknown,level:SchoolLevel,studentId:string){
 const r=rec(value);
 if(r.studentId!==studentId||r.educationLevel!==level||typeof r.more!=='boolean')return fail();
 const events=array(r.events,100,x=>{
  const action=str(x.action),at=str(x.at);
  if(!Object.prototype.hasOwnProperty.call(historyLabels,action)||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(at)||!Number.isFinite(Date.parse(at)))return fail();
  return {id:str(x.id),at,action:action as keyof typeof historyLabels,subject:str(x.subject),title:optional(x.title),taskDate:date(x.taskDate)};
 });
 if(r.more&&events.length!==100)return fail();
 return {studentId,educationLevel:level,more:r.more,events};
}
