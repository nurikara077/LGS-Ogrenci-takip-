import {parseHomeworkPackages,type HomeworkPackageList} from './homeworkPackage.js';
import {isSchoolLevel} from './teacherSchoolPortal.js';
import type {SchoolLevel} from './schoolLevelScope.js';

export const SIMPLE_HOMEWORK_TYPES = ['FREE_TASK','QUESTION_TARGET','DURATION_TARGET'] as const;
export type SimpleHomeworkType = typeof SIMPLE_HOMEWORK_TYPES[number];
export type ApprovalStatus = 'PENDING'|'VERIFIED'|'REJECTED';
export type HomeworkTarget = {studentId:string;studentName:string;teacherId:string;subjectId:string;subjectName:string};
export type HomeworkRow = {
  batchId?:string;batchClassName?:string;
  id:string;studentId:string;studentName:string;subjectName:string;resourceName:string|null;title:string|null;
  taskType:string;taskDate:string;dueDate:string;controlDate?:string;status:string;verificationStatus:ApprovalStatus;isCompleted:boolean;canApprove:boolean;
  targetQuestions:number|null;targetMinutes:number|null;startPage:number|null;endPage:number|null;
};
export type HomeworkSnapshot = {
  educationLevel:SchoolLevel;taskCount:number;activeCount:number;overdueCount:number;pendingCount:number;
  targetCount:number;tasks:HomeworkRow[];targets:HomeworkTarget[];packageCount?:HomeworkPackageList['packageCount'];packages?:HomeworkPackageList['packages'];
};
export type CreateHomeworkInput = {
  priorWork?:true;resourceId?:string|null;startPage?:number|null;endPage?:number|null;
  requestId:string;studentId:string;teacherId:string;subjectId:string;taskType:SimpleHomeworkType;
  title:string|null;taskDate:string;dueDate:string;targetQuestions:number|null;targetMinutes:number|null;
};
export type ApprovalInput = {taskId:string;expected:ApprovalStatus;approved:boolean};

function record(v:unknown):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid homework payload');
  return v as Record<string,unknown>;
}
function text(v:unknown):string{if(typeof v!=='string'||!v.trim())throw new Error('Invalid homework text');return v;}
function nullableText(v:unknown):string|null{if(v===null||typeof v==='string')return v as string|null;throw new Error('Invalid homework text');}
function integer(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)throw new Error('Invalid homework count');return v;}
function nullableInteger(v:unknown):number|null{return v===null?null:integer(v);}
function bool(v:unknown):boolean{if(typeof v!=='boolean')throw new Error('Invalid homework flag');return v;}
export function isSimpleHomeworkType(v:unknown):v is SimpleHomeworkType{return SIMPLE_HOMEWORK_TYPES.some(t=>t===v);}
function status(v:unknown):ApprovalStatus{if(v==='PENDING'||v==='VERIFIED'||v==='REJECTED')return v;throw new Error('Invalid approval status');}
function date(v:unknown):string{
  const s=text(v);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new Error('Invalid homework date');
  const d=new Date(s+'T00:00:00.000Z');
  if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)throw new Error('Invalid homework date');
  return s;
}
function exactKeys(v:Record<string,unknown>,keys:readonly string[]){
  if(Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))throw new Error('Invalid homework fields');
}
function unique<T>(rows:T[],id:(r:T)=>string):T[]{
  if(new Set(rows.map(id)).size!==rows.length)throw new Error('Duplicate homework rows');return rows;
}
export function parseHomeworkSnapshot(raw:unknown,level:SchoolLevel):HomeworkSnapshot{
  const r=record(raw);
  if(r.educationLevel!==level||!isSchoolLevel(level))throw new Error('Incorrect homework level');
  const taskCount=integer(r.taskCount),targetCount=integer(r.targetCount),activeCount=integer(r.activeCount),
    overdueCount=integer(r.overdueCount),pendingCount=integer(r.pendingCount);
  if(activeCount+overdueCount+pendingCount>taskCount||!Array.isArray(r.tasks)||!Array.isArray(r.targets)
    ||r.tasks.length!==Math.min(taskCount,500)||r.targets.length!==Math.min(targetCount,1000))throw new Error('Incorrect homework counts');
  const tasks=unique(r.tasks.map((raw):HomeworkRow=>{
    const t=record(raw);const taskDate=date(t.taskDate),dueDate=date(t.dueDate);
    const taskType=text(t.taskType),isCompleted=bool(t.isCompleted),canApprove=bool(t.canApprove),resourceName=nullableText(t.resourceName);
    if(dueDate<taskDate||!['FREE_TASK','QUESTION_TARGET','PAGE_TARGET','DURATION_TARGET','PERCENT_TARGET','TOPIC_TARGET','TEST_TARGET'].includes(taskType)
      ||(canApprove&&((!isCompleted&&(t.verificationStatus!=='PENDING'||!['PLANNED','IN_PROGRESS','OVERDUE','INCOMPLETE'].includes(String(t.status))))||(taskType==='TEST_TARGET'&&t.verificationStatus==='REJECTED')))
      ||!['PLANNED','IN_PROGRESS','COMPLETED','LATE_COMPLETED','INCOMPLETE','OVERDUE'].includes(String(t.status)))throw new Error('Incorrect homework row');
    return {id:text(t.id),studentId:text(t.studentId),studentName:text(t.studentName),
      ...(t.batchId&&t.batchClassName?{batchId:text(t.batchId),batchClassName:text(t.batchClassName)}:{}),subjectName:text(t.subjectName),
      resourceName,title:nullableText(t.title),taskType,taskDate,dueDate,...(t.controlDate==null?{}:{controlDate:date(t.controlDate)}),status:text(t.status),verificationStatus:status(t.verificationStatus),
      isCompleted,canApprove,targetQuestions:nullableInteger(t.targetQuestions),targetMinutes:nullableInteger(t.targetMinutes),
      startPage:nullableInteger(t.startPage),endPage:nullableInteger(t.endPage)};
  }),t=>t.id);
  const targets=unique(r.targets.map(raw=>{const t=record(raw);return {studentId:text(t.studentId),studentName:text(t.studentName),
    teacherId:text(t.teacherId),subjectId:text(t.subjectId),subjectName:text(t.subjectName)};}),t=>JSON.stringify([t.studentId,t.teacherId,t.subjectId]));
  return {educationLevel:level,taskCount,activeCount,overdueCount,pendingCount,targetCount,tasks,targets,...(r.packages===undefined&&r.packageCount===undefined?{}:parseHomeworkPackages(r))};
}
export function parseCreateHomeworkInput(raw:unknown):CreateHomeworkInput{
  const r=record(raw);
  const prior=r.priorWork===true;
  exactKeys(r,[...(prior?['priorWork','resourceId','startPage','endPage']:[]),'requestId','studentId','teacherId','subjectId','taskType','title','taskDate','dueDate','targetQuestions','targetMinutes']);
  const requestId=text(r.requestId);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)||!isSimpleHomeworkType(r.taskType))throw new Error('Invalid homework request');
  const title=nullableText(r.title)?.trim()||null;
  const taskDate=date(r.taskDate),dueDate=date(r.dueDate),targetQuestions=nullableInteger(r.targetQuestions),targetMinutes=nullableInteger(r.targetMinutes);
  if(prior){
    const resourceId=nullableText(r.resourceId),startPage=nullableInteger(r.startPage),endPage=nullableInteger(r.endPage);
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
    if(r.taskType!=='FREE_TASK'||targetQuestions!==null||targetMinutes!==null||taskDate!==dueDate||taskDate>today
      ||(title?.length??0)>500||(resourceId===null?(!title||startPage!==null||endPage!==null)
        :(!startPage||!endPage||endPage<startPage)))throw new Error('Invalid prior work');
    return {requestId,studentId:text(r.studentId),teacherId:text(r.teacherId),subjectId:text(r.subjectId),
      taskType:'FREE_TASK',title,taskDate,dueDate,targetQuestions:null,targetMinutes:null,priorWork:true,resourceId,startPage,endPage};
  }
  const valid=r.taskType==='FREE_TASK'?Boolean(title)&&targetQuestions===null&&targetMinutes===null:
    r.taskType==='QUESTION_TARGET'?targetQuestions>=1&&targetQuestions<=10000&&targetMinutes===null:
      targetMinutes>=1&&targetMinutes<=1440&&targetQuestions===null;
  if(!valid||dueDate<taskDate||(title?.length??0)>500)throw new Error('Invalid homework fields');
  return {requestId,studentId:text(r.studentId),teacherId:text(r.teacherId),subjectId:text(r.subjectId),
    taskType:r.taskType,title,taskDate,dueDate,targetQuestions,targetMinutes};
}
export function parseApprovalInput(raw:unknown):ApprovalInput{
  const r=record(raw);exactKeys(r,['taskId','expected','approved']);
  const expected=status(r.expected),approved=bool(r.approved);
  if((approved&&expected==='VERIFIED')||(!approved&&expected!=='VERIFIED'))throw new Error('Invalid approval transition');
  return {taskId:text(r.taskId),expected,approved};
}
export function parseHomeworkMutation(raw:unknown,level:SchoolLevel,expectedId:string,verification?:ApprovalStatus){
  const r=record(raw);
  if(r.educationLevel!==level||r.id!==expectedId|| (verification===undefined?typeof r.replayed!=='boolean':r.verificationStatus!==verification))throw new Error('Incorrect homework mutation result');
  return {educationLevel:level,id:expectedId,...(verification===undefined?{replayed:r.replayed as boolean}:{verificationStatus:verification})};
}
