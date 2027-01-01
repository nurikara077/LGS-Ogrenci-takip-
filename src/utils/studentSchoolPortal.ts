import {parseHomeworkPackages,type HomeworkPackageList} from './homeworkPackage.js';
import {SchoolAccessDenied,type SchoolLevel} from './schoolLevelScope.js';
import {isSchoolLevel} from './teacherSchoolPortal.js';
import {parseExamSnapshot,type ExamSnapshot} from './teacherSchoolExams.js';
const fail=():never=>{throw Error('Invalid student portal response or input');};
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail();
const str=(v:unknown,max=1000):string=>typeof v==='string'&&v.length>0&&v.length<=max?v:fail();
const nullable=(v:unknown)=>v===null?null:typeof v==='string'&&v.length<=1000?v:fail();
const int=(v:unknown,max=Number.MAX_SAFE_INTEGER):number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max?v:fail();
const ni=(v:unknown)=>v===null?null:int(v);
const bool=(v:unknown):boolean=>typeof v==='boolean'?v:fail();
const date=(v:unknown)=>{const s=str(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)return fail();return s;};
const list=<T extends {id:string}>(v:unknown,max:number,parse:(x:Record<string,unknown>)=>T)=>{if(!Array.isArray(v)||v.length>max)return fail();const r=v.map(x=>parse(obj(x)));if(new Set(r.map(x=>x.id)).size!==r.length)return fail();return r;};
const exact=(r:Record<string,unknown>,keys:string[])=>{if(Object.keys(r).length!==keys.length||Object.keys(r).some(k=>!keys.includes(k)))fail();};
const uuid=(v:unknown)=>{const s=str(v,36).toLowerCase();if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))return fail();return s;};
export type StudentTaskTest={id:string;label:string;questions:number;revision:number;submitted:boolean;correct:number|null;incorrect:number|null;blank:number|null};
export function remainingPageRanges(raw:unknown,start:unknown,end:unknown):[number,number][]|undefined {
 if(raw==null)return undefined;
 if(!Array.isArray(raw))return fail();
 let previous=int(start)-1;
 const last=int(end);
 return raw.map(pair=>{
   if(!Array.isArray(pair)||pair.length!==2)return fail();
   const lo=int(pair[0]),hi=int(pair[1]);
   if(lo<=previous||hi<lo||hi>last)return fail();
   previous=hi;
   return [lo,hi] as [number,number];
 });
}
export type StudentPortalTask={rejectionReason?:string;remainingPages?:[number,number][];id:string;title:string|null;subjectName:string;resourceName:string|null;kind:string;taskDate:string;dueDate:string;controlDate?:string;status:string;verificationStatus:string;completed:boolean;canSubmit:boolean;startPage:number|null;endPage:number|null;targetQuestions:number|null;targetMinutes:number|null;tests:StudentTaskTest[]};
export type StudentPortalBook={publisher?:string|null;id:string;name:string;subjectName:string;startPage:number;endPage:number;completedPages:number;tests:{id:string;revision?:number;topic:string;number:number;questions:number;completed:boolean}[]};
export type StudentPortalStudy={minutesMissing?:boolean;score?:string|null;id:string;date:string;subjectName:string|null;resourceName:string|null;questions:number;minutes:number;startPage:number|null;endPage:number|null};
function parseBooks(value:unknown,max:number){
 const resources=list(value,max,x=>({id:str(x.id),name:str(x.name),...(x.publisher===undefined?{}:{publisher:nullable(x.publisher)}),subjectName:str(x.subjectName),startPage:int(x.startPage),endPage:int(x.endPage),completedPages:int(x.completedPages),tests:list(x.tests,1000,t=>({id:uuid(t.id),revision:t.revision===undefined?undefined:int(t.revision),topic:str(t.topic),number:int(t.number),questions:int(t.questions),completed:bool(t.completed)}))}));
 if(resources.some(b=>b.startPage<1||b.endPage<b.startPage||b.completedPages>b.endPage-b.startPage+1))return fail();
 return resources;
}
export type BookSearch={term:string;subject:string|null;page:number};
export function parseBookSearch(input:unknown):BookSearch{
 const v=obj(input);
 if(Object.keys(v).some(k=>!['term','subject','page'].includes(k))||
    typeof v.term!=='string'||v.term.length>100||v.term.includes('\0'))return fail();
 return {term:v.term.trim(),subject:v.subject===null?null:str(v.subject),page:int(v.page,100000)};
}
export function parseBookResults(input:unknown,userId:string,level:SchoolLevel,page:number){
 const r=obj(input);
 if(r.userId!==userId||r.educationLevel!==level)return fail();
 const total=int(r.total),subjects=list(r.subjects,10000,x=>({id:str(x.id),name:str(x.name)}));
 const resources=parseBooks(r.resources,24);
 if(resources.length!==Math.min(24,Math.max(0,total-page*24)))return fail();
 return {userId,educationLevel:level,total,subjects,resources};
}
export type ProgressCounts={total:number;approved:number;review:number;open:number;overdue:number};
export type StudentProgressSummary={weekly:ProgressCounts;overall:ProgressCounts};

export function parseStudentProgress(value:unknown,taskCount:number):StudentProgressSummary{
 const data=obj(value);
 const counts=(input:unknown):ProgressCounts=>{
  const r=obj(input);
  const total=int(r.total,taskCount),approved=int(r.approved,total),review=int(r.review,total);
  const open=int(r.open,total),overdue=int(r.overdue,total);
  if(approved+review+open+overdue!==total)return fail();
  return {total,approved,review,open,overdue};
 };
 const weekly=counts(data.weekly),overall=counts(data.overall);
 for(const key of ['total','approved','review','open','overdue'] as const){
  if(weekly[key]>overall[key])return fail();
 }
 return {weekly,overall};
}
export type StudentPortalSnapshot={progress?:StudentProgressSummary;educationLevel:SchoolLevel;studentId:string;userId:string;name:string;className:string|null;today:string;taskCount:number;resourceCount:number;studyCount:number;tasks:StudentPortalTask[];resources:StudentPortalBook[];study:StudentPortalStudy[];exams:ExamSnapshot;packageCount?:HomeworkPackageList['packageCount'];packages?:HomeworkPackageList['packages'];};
function rejectionInfo(x:Record<string,unknown>){
 if(x.verificationStatus!=='REJECTED'||typeof x.rejectionReason!=='string')return {};
 const reason=x.rejectionReason.trim();
 return reason&&!reason.startsWith('DIRECT_074:')&&reason!=='SELF_REPORTED_TEST_HOMEWORK'
   ?{rejectionReason:reason}:{};
}
function parseTasks(r:Record<string,unknown>){
 const tasks=list(r.tasks,500,x=>({id:str(x.id),title:nullable(x.title),subjectName:str(x.subjectName),resourceName:nullable(x.resourceName),kind:str(x.kind),taskDate:date(x.taskDate),dueDate:date(x.dueDate),...(x.controlDate==null?{}:{controlDate:date(x.controlDate)}),status:str(x.status),verificationStatus:str(x.verificationStatus),...rejectionInfo(x),completed:bool(x.completed),canSubmit:bool(x.canSubmit),remainingPages:remainingPageRanges(x.remainingPages,x.startPage,x.endPage),startPage:ni(x.startPage),endPage:ni(x.endPage),targetQuestions:ni(x.targetQuestions),targetMinutes:ni(x.targetMinutes),tests:list(x.tests,1000,t=>({id:uuid(t.id),label:str(t.label),questions:int(t.questions),revision:int(t.revision),submitted:bool(t.submitted),correct:ni(t.correct),incorrect:ni(t.incorrect),blank:ni(t.blank)}))}));
 if(tasks.some(t=>t.canSubmit&&t.verificationStatus==='VERIFIED'||t.tests.some(x=>x.questions<1||(x.correct!==null&&x.incorrect!==null&&x.blank!==null&&x.correct+x.incorrect+x.blank!==x.questions))))return fail();
 return tasks;
}
export type StudentWeekQuery={weekStart:string;offset:number};
export function parseStudentWeek(value:unknown,userId:string,level:SchoolLevel,query:StudentWeekQuery){
 const r=obj(value);
 if(r.educationLevel!==level||r.userId!==userId||r.weekStart!==query.weekStart)return fail();
 const tasks=parseTasks(r),taskCount=int(r.taskCount);
 if(tasks.length!==Math.min(500,taskCount-query.offset))return fail();
 return {tasks,taskCount,studentId:str(r.studentId),userId,educationLevel:level,weekStart:query.weekStart};
}
export function parseStudentPortalSnapshot(v:unknown,userId:string,requested:SchoolLevel|null=null):StudentPortalSnapshot{
 const r=obj(v);if(!isSchoolLevel(r.educationLevel)||r.userId!==userId||(requested!==null&&requested!==r.educationLevel))return fail();
 const tasks=parseTasks(r);
 const resources=parseBooks(r.resources,300);
 const study=list(r.study,300,x=>({id:str(x.id),date:date(x.date),score:nullable(x.score??null),subjectName:nullable(x.subjectName),resourceName:nullable(x.resourceName),questions:int(x.questions),minutes:int(x.minutes??0),...((x.minutes==null||x.minutesMissing===true)?{minutesMissing:true}:{}),startPage:ni(x.startPage),endPage:ni(x.endPage)}));
 const taskCount=int(r.taskCount),resourceCount=int(r.resourceCount),studyCount=int(r.studyCount),studentId=str(r.studentId);
 if(tasks.length!==Math.min(taskCount,500)||resources.length!==Math.min(resourceCount,300)||study.length!==Math.min(studyCount,300))return fail();
 return {...(r.progress===undefined?{}:{progress:parseStudentProgress(r.progress,taskCount)}),educationLevel:r.educationLevel,studentId,userId,name:str(r.name),className:nullable(r.className),today:date(r.today),taskCount,resourceCount,studyCount,tasks,resources,study,exams:parseExamSnapshot(r.exams,r.educationLevel,studentId,true),...(r.packages===undefined&&r.packageCount===undefined?{}:parseHomeworkPackages(r,studentId))};
}
export type StudentPortalWrite={requestId:string;operation:'TASK'|'TEST'|'STUDY';taskId:string|null;resourceId:string|null;questions:number;minutes:number;startPage:number|null;endPage:number|null;notes:string;entry:{taskTestId:string;expectedRevision:number;correct:number;incorrect:number;blank:number}|null};
export function parseStudentPortalWrite(v:unknown):StudentPortalWrite{
 const r=obj(v);exact(r,['requestId','operation','taskId','resourceId','questions','minutes','startPage','endPage','notes','entry']);
 const operation=r.operation;if(operation!=='TASK'&&operation!=='TEST'&&operation!=='STUDY')return fail();
 const taskId=r.taskId===null?null:str(r.taskId),resourceId=r.resourceId===null?null:str(r.resourceId),questions=int(r.questions,10000),minutes=int(r.minutes,1440),startPage=ni(r.startPage),endPage=ni(r.endPage);
 if(typeof r.notes!=='string'||r.notes.length>1000||(startPage===null)!==(endPage===null)||(startPage!==null&&(startPage<1||endPage!<startPage||endPage!>100000)))return fail();
 let entry:StudentPortalWrite['entry']=null;
 if(operation==='TEST'||(operation==='STUDY'&&r.entry!==null)){const e=obj(r.entry);exact(e,['taskTestId','expectedRevision','correct','incorrect','blank']);entry={taskTestId:uuid(e.taskTestId),expectedRevision:int(e.expectedRevision),correct:int(e.correct,10000),incorrect:int(e.incorrect,10000),blank:int(e.blank,10000)};}
 if((operation==='STUDY'&&(!resourceId||taskId||(!questions&&!minutes&&startPage===null)))||(operation!=='STUDY'&&(!taskId||resourceId))||(operation==='TASK'&&r.entry!==null)||(operation==='TEST'&&(questions!==0||startPage!==null)))return fail();
 if(operation==='STUDY'&&entry&&(startPage!==null||!questions||entry.correct+entry.incorrect!==questions))return fail();
 return {requestId:uuid(r.requestId),operation,taskId,resourceId,questions,minutes,startPage,endPage,notes:r.notes,entry};
}
export function parseStudentWriteResult(v:unknown,level:SchoolLevel,p:StudentPortalWrite){const r=obj(v);if(r.educationLevel!==level||r.requestId!==p.requestId||r.taskId!==p.taskId)return fail();return {completed:bool(r.completed),replayed:bool(r.replayed)};}
export class StudentWriteRejected extends Error {}
export async function studentPortalRequest(action:'student-school-levels'|'student-school-portal'|'student-school-write'|'student-book-search',level:SchoolLevel|null,data:StudentPortalWrite|BookSearch|StudentWeekQuery|undefined,signal?:AbortSignal){
 const response=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,educationLevel:level,data}),signal});
 if(action==='student-school-write'&&[400,401,403,409].includes(response.status)){
   throw new StudentWriteRejected(response.status===409?'Kayıt değişti veya öğretmen tarafından onaylandı.':'Öğrenci işlemi doğrulanamadı.');
 }
 if(response.status===403 && action!=='student-school-write')throw new SchoolAccessDenied();
 const payload=await response.json();if(!response.ok||payload.success!==true)throw Error(response.status===409?'Kayıt değişti veya öğretmen tarafından onaylandı.':'Öğrenci işlemi doğrulanamadı.');return payload.data as unknown;
}
