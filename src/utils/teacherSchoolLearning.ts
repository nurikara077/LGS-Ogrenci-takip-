import {weekPageSize} from './weeklyPages.js';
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
export type WeekInput={studentId:string;weekStart:string;page?:number};
export type WeekSnapshot={educationLevel:SchoolLevel;studentId:string;weekStart:string;weekEnd:string;taskCount:number;tasks:HomeworkRow[]};
export function parseWeekInput(v:unknown):WeekInput{const r=rec(v);const page=r.page===undefined?undefined:num(r.page);if(page!==undefined&&(page<1||page>2147483647))return fail();keys(r,page?['studentId','weekStart','page']:['studentId','weekStart']);const weekStart=date(r.weekStart);if(weekStart!==schoolMonday(weekStart)||weekStart<'2000-01-01'||weekStart>'2100-01-01')return fail();return {studentId:str(r.studentId),weekStart,...(page?{page}:{})};}
export function parseWeekSnapshot(v:unknown,level:SchoolLevel,p:WeekInput):WeekSnapshot{
 const r=rec(v),weekEnd=addCalendarDays(p.weekStart,6);
 if(r.educationLevel!==level||r.studentId!==p.studentId||r.weekStart!==p.weekStart||r.weekEnd!==weekEnd)return fail();
 const taskCount=num(r.taskCount);
 if(r.page!==p.page)return fail();
 const parsed=parseHomeworkSnapshot({educationLevel:level,taskCount:weekPageSize(taskCount,p.page??0),tasks:r.tasks,targets:[],targetCount:0,activeCount:0,overdueCount:0,pendingCount:0},level);
 if(parsed.tasks.some(t=>t.studentId!==p.studentId||t.taskDate>weekEnd||
   (t.taskDate<p.weekStart &&
    !(t.controlDate && t.controlDate>=p.weekStart && t.controlDate<=weekEnd) &&
    !(t.startPage && t.endPage && t.dueDate>=p.weekStart &&
      (!t.controlDate || t.controlDate<t.taskDate || t.controlDate>=p.weekStart)))))return fail();
 return {educationLevel:level,studentId:p.studentId,weekStart:p.weekStart,weekEnd,taskCount,...(p.page?{page:p.page}:{}),tasks:parsed.tasks};
}
export type ReportPeriod='DAILY'|'WEEKLY'|'MONTHLY';
export type ReportInput={period:ReportPeriod;classId:string|null;studentId:string|null};
export type ReportMetrics={tasks:number;completed:number;overdue:number;targetQuestions:number;targetMinutes:number;studyCount:number;questions:number;minutes:number};
export type ReportStudent=ReportMetrics&{id:string;name:string;classId:string|null;className:string|null};
export type ReportStudy={id:string;date:string;subjectName:string|null;resourceName:string|null;questions:number;minutes:number;startPage:number|null;endPage:number|null};
export type ReportOverdue={id:string;title:string|null;subjectName:string;resourceName:string|null;dueDate:string};
export type ReportSnapshot={educationLevel:SchoolLevel;period:ReportPeriod;classId:string|null;studentId:string|null;startDate:string;endDate:string;studentCount:number;classes:{id:string;name:string}[];totals:ReportMetrics;students:ReportStudent[];studyRecords:ReportStudy[];overdueTasks:ReportOverdue[]};
export function parseReportInput(v:unknown):ReportInput{
 const r=rec(v);keys(r,['period','classId','studentId']);if(r.period!=='DAILY'&&r.period!=='WEEKLY'&&r.period!=='MONTHLY')return fail();
 return {period:r.period,classId:r.classId===null?null:str(r.classId),studentId:r.studentId===null?null:str(r.studentId)};
}
function metrics(r:Record<string,unknown>):ReportMetrics{
 const m={tasks:num(r.tasks),completed:num(r.completed),overdue:num(r.overdue),targetQuestions:num(r.targetQuestions),targetMinutes:num(r.targetMinutes),studyCount:num(r.studyCount),questions:num(r.questions),minutes:num(r.minutes)};
 if(m.completed>m.tasks)return fail();return m;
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
 for(const k of Object.keys(totals) as (keyof ReportMetrics)[]){const sum=students.reduce((n,s)=>n+s[k],0);if(sum>totals[k]||(studentCount===students.length&&sum!==totals[k]))return fail();}
 const studyRecords=array(r.studyRecords,300,x=>({id:str(x.id),date:date(x.date),subjectName:optional(x.subjectName),resourceName:optional(x.resourceName),questions:num(x.questions),minutes:num(x.minutes),startPage:x.startPage===null?null:num(x.startPage),endPage:x.endPage===null?null:num(x.endPage)}));
 const overdueTasks=array(r.overdueTasks,300,x=>({id:str(x.id),title:optional(x.title),subjectName:str(x.subjectName),resourceName:optional(x.resourceName),dueDate:date(x.dueDate)}));
 if(p.studentId?(studyRecords.length!==Math.min(totals.studyCount,300)||overdueTasks.length!==Math.min(totals.overdue,300)):(studyRecords.length!==0||overdueTasks.length!==0))return fail();
 if(studyRecords.some(s=>s.date<startDate||s.date>endDate))return fail();
 return {educationLevel:level,...p,startDate,endDate,studentCount,classes,totals,students,studyRecords,overdueTasks};
}
