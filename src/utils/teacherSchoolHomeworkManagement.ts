import type {SchoolLevel} from './schoolLevelScope.js';

export type ManagedTest={id:string;topicName:string;testNumber:number;questionCount:number;completed:boolean;correct:number|null;incorrect:number|null;blank:number|null};
export type HomeworkManagement={educationLevel:SchoolLevel;id:string;token:string|null;groupCount:number;isClass:boolean;className:string|null;
 canEdit:boolean;canDelete:boolean;lockReason:string|null;title:string|null;taskType:string;taskDate:string;dueDate:string;targetQuestions:number|null;
 targetMinutes:number|null;startPage:number|null;endPage:number|null;studyCount:number;studyQuestions:number;studyMinutes:number;tests:ManagedTest[]};
export type ManagementEdit={taskId:string;token:string;operation:'EDIT';title:string|null;taskDate:string;dueDate:string;targetQuestions:number|null;targetMinutes:number|null;startPage:number|null;endPage:number|null};
export type ManagementDelete={taskId:string;token:string;operation:'DELETE'};
export type ManagementInput=ManagementEdit|ManagementDelete;
const fail=()=>{throw new Error('Invalid homework management');};
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown):string{if(typeof v!=='string'||!v.trim()||v.length>1000)return fail();return v;}
function nullableStr(v:unknown){return v===null?null:str(v);}
function number(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function nullableNumber(v:unknown){return v===null?null:number(v);}
function bool(v:unknown){if(typeof v!=='boolean')return fail();return v;}
function date(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)return fail();return s;}
function token(v:unknown){const s=str(v);if(!/^[0-9a-f]{32}$/.test(s))return fail();return s;}
function keys(r:Record<string,unknown>,expected:string[]){if(Object.keys(r).length!==expected.length||Object.keys(r).some(k=>!expected.includes(k)))return fail();}
export function parseManagementDetailInput(v:unknown){const r=record(v);keys(r,['taskId']);return {taskId:str(r.taskId)};}
export function parseHomeworkManagement(raw:unknown,level:SchoolLevel,expectedId:string):HomeworkManagement{
 const r=record(raw);
 if(r.educationLevel!==level||r.id!==expectedId)return fail();
 const groupCount=number(r.groupCount),canEdit=bool(r.canEdit),canDelete=bool(r.canDelete),isClass=bool(r.isClass);
 const revision=r.token===null?null:token(r.token);
 const taskDate=date(r.taskDate),dueDate=date(r.dueDate);
 if(groupCount>200||(!isClass&&groupCount>1)||(groupCount===0)!==(revision===null)||((canEdit||canDelete)&&groupCount<1)||canEdit&&!canDelete||dueDate<taskDate)return fail();
 if(!Array.isArray(r.tests)||r.tests.length>100)return fail();
 const tests=r.tests.map((raw):ManagedTest=>{
  const t=record(raw),questionCount=number(t.questionCount),correct=nullableNumber(t.correct),incorrect=nullableNumber(t.incorrect),blank=nullableNumber(t.blank);
  const completed=bool(t.completed),testNumber=number(t.testNumber);
  if(questionCount<1||testNumber<1||(!completed&&(correct!==null||incorrect!==null||blank!==null))
   ||([correct,incorrect,blank].some(n=>n!==null)&&(correct===null||incorrect===null||blank===null||correct+incorrect+blank!==questionCount)))return fail();
  return {id:str(t.id),topicName:str(t.topicName),testNumber,questionCount,completed,correct,incorrect,blank};
 });
 if(new Set(tests.map(t=>t.id)).size!==tests.length)return fail();
 return {educationLevel:level,id:expectedId,token:revision,groupCount,isClass,className:nullableStr(r.className),canEdit,canDelete,lockReason:nullableStr(r.lockReason),
  title:r.title===''?null:nullableStr(r.title),taskType:str(r.taskType),taskDate,dueDate,targetQuestions:nullableNumber(r.targetQuestions),targetMinutes:nullableNumber(r.targetMinutes),
  startPage:nullableNumber(r.startPage),endPage:nullableNumber(r.endPage),studyCount:number(r.studyCount),studyQuestions:number(r.studyQuestions),studyMinutes:number(r.studyMinutes),tests};
}
export function parseManagementInput(raw:unknown):ManagementInput{
 const r=record(raw);const base={taskId:str(r.taskId),token:token(r.token)};
 if(r.operation==='DELETE'){keys(r,['taskId','token','operation']);return {...base,operation:'DELETE'};}
 if(r.operation!=='EDIT')return fail();
 keys(r,['taskId','token','operation','title','taskDate','dueDate','targetQuestions','targetMinutes','startPage','endPage']);
 const title=r.title===null?null:str(r.title).trim(),taskDate=date(r.taskDate),dueDate=date(r.dueDate);
 const targetQuestions=nullableNumber(r.targetQuestions),targetMinutes=nullableNumber(r.targetMinutes),startPage=nullableNumber(r.startPage),endPage=nullableNumber(r.endPage);
 if((title?.length??0)>500||dueDate<taskDate||(startPage!==null&&endPage!==null&&endPage<startPage))return fail();
 return {...base,operation:'EDIT',title,taskDate,dueDate,targetQuestions,targetMinutes,startPage,endPage};
}
export function parseManagementResult(raw:unknown,level:SchoolLevel,input:ManagementInput){
 const r=record(raw),affectedCount=number(r.affectedCount);
 if(r.educationLevel!==level||r.id!==input.taskId||r.operation!==input.operation||affectedCount<1||affectedCount>200)return fail();
 return {educationLevel:level,id:input.taskId,operation:input.operation,affectedCount};
}
