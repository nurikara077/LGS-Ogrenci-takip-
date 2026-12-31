import type {SchoolLevel} from './schoolLevelScope.js';

export type AssignmentTarget={recipientType:'STUDENT'|'CLASS';recipientId:string;teacherId:string;subjectId:string};
export const testBranchNotice='Bu ders ana branşınızla eşleşmediği için test ödevi veremezsiniz. Ders veya branş bilgisi hatalıysa yöneticinizle görüşün.';
export type AssignmentChoice=AssignmentTarget&{canAssignTests?:boolean;name:string;subjectName:string};
export type AssignmentBook={publisher?:string|null;assignedStudentIds?:string[];id:string;name:string;startPage:number|null;endPage:number|null};
export type AssignmentTest={id:string;topicName:string;number:number;questions:number;remaining?:number;missingStudentIds?:string[];revision:number};
export type AssignmentTopic={id:string;name:string;startPage:number;endPage:number};
export type ClassAssignmentTopic={id:string;name:string;unitName:string|null;assigned:boolean;tests:AssignmentTest[]};
export type AssignmentOptions={educationLevel:SchoolLevel;recipients:{id:string;name:string}[];books:AssignmentBook[];tests:AssignmentTest[];topics?:AssignmentTopic[];classTopics?:ClassAssignmentTopic[]};
export type AssignmentKind='FREE_TASK'|'QUESTION_TARGET'|'DURATION_TARGET'|'PAGE_TARGET'|'TEST_TARGET';
export type AssignmentInput={target:AssignmentTarget;studentIds:string[];selectionMode?:'ALL'|'SELECTED';requestId:string;resourceId:string|null;taskType:AssignmentKind;
 title:string|null;taskDate:string;dueDate:string;targetQuestions:number|null;targetMinutes:number|null;startPage:number|null;endPage:number|null;
 testSelections:{resourceTestId:string;expectedRevision:number}[];topicId?:string;controlDate?:string};
export const MAX_ASSIGNMENT_TESTS=100;

const fail=()=>{throw new Error('Invalid assignment');};
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown):string{if(typeof v!=='string'||!v.trim()||v.length>512)return fail();return v;}
function int(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1)return fail();return v;}
function nullableInt(v:unknown){return v===null?null:int(v);}
function nullableStr(v:unknown){return v===null?null:str(v);}
function uuid(v:unknown){const s=str(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))return fail();return s.toLowerCase();}
function date(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)return fail();return s;}
function keys(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))fail();}
function array<T>(v:unknown,max:number,parse:(item:unknown)=>T,id:(t:T)=>string):T[]{
 if(!Array.isArray(v)||v.length>max)return fail();const result=v.map(parse);if(new Set(result.map(id)).size!==result.length)return fail();return result;
}
function parseTests(value:unknown):AssignmentTest[]{
 return array(value,2000,x=>{const t=object(x);return {id:uuid(t.id),topicName:str(t.topicName),number:int(t.number),questions:int(t.questions),...(t.remaining===undefined?{}:{remaining:t.remaining===0?0:int(t.remaining)}),...(t.missingStudentIds===undefined?{}:{missingStudentIds:array(t.missingStudentIds,1000,str,id=>id)}),revision:int(t.revision)};},t=>t.id);
}
export function getAssignableTopicTests(topic:ClassAssignmentTopic|undefined):AssignmentTest[]{
 if(!topic||topic.assigned)return [];
 return topic.tests.filter(t=>t.remaining!==0);
}
export function assignmentTargetKey(t:AssignmentTarget){return JSON.stringify([t.recipientType,t.recipientId,t.teacherId,t.subjectId]);}
export function parseAssignmentTarget(v:unknown):AssignmentTarget{
 const r=object(v);keys(r,['recipientType','recipientId','teacherId','subjectId']);
 if(r.recipientType!=='CLASS'&&r.recipientType!=='STUDENT')return fail();
 return {recipientType:r.recipientType,recipientId:str(r.recipientId),teacherId:str(r.teacherId),subjectId:str(r.subjectId)};
}
export function parseAssignmentOptionsInput(v:unknown):{target:AssignmentTarget|null;resourceId:string|null}{
 const r=object(v);keys(r,['target','resourceId']);const target=r.target===null?null:parseAssignmentTarget(r.target);const resourceId=nullableStr(r.resourceId);if(!target&&resourceId!==null)return fail();return {target,resourceId};
}
export function parseAssignmentChoices(v:unknown,level:SchoolLevel){
 const r=object(v);if(r.educationLevel!==level)return fail();
 return array<AssignmentChoice>(r.targets,1500,x=>{const t=object(x);if(t.canAssignTests!==undefined&&typeof t.canAssignTests!=='boolean')return fail();
  return {...(typeof t.canAssignTests==='boolean'?{canAssignTests:t.canAssignTests}:{}),...parseAssignmentTarget({recipientType:t.recipientType,recipientId:t.recipientId,teacherId:t.teacherId,subjectId:t.subjectId}),name:str(t.name),subjectName:str(t.subjectName)};},assignmentTargetKey);
}
export function parseAssignmentOptions(v:unknown,level:SchoolLevel,target:AssignmentTarget,resourceId:string|null):AssignmentOptions{
 const r=object(v);if(r.educationLevel!==level)return fail();
 const recipients=array(r.recipients,100,x=>{const t=object(x);return {id:str(t.id),name:str(t.name)};},t=>t.id);
 if(!recipients.length||(target.recipientType==='STUDENT'&&(recipients.length!==1||recipients[0].id!==target.recipientId)))return fail();
 const roster=new Set(recipients.map(r=>r.id));
 const books=array(r.books,500,x=>{
  const t=object(x);
  const assignedStudentIds=t.assignedStudentIds===undefined?undefined:array(t.assignedStudentIds,100,str,id=>id);
  if(assignedStudentIds?.some(id=>!roster.has(id)))return fail();
  return {id:str(t.id),name:str(t.name),startPage:nullableInt(t.startPage),endPage:nullableInt(t.endPage),
   publisher:t.publisher===undefined?undefined:nullableStr(t.publisher),assignedStudentIds};
 },t=>t.id);
 const tests=parseTests(r.tests);
 const topics=r.topics===undefined?undefined:array(r.topics,1000,x=>{const t=object(x),startPage=int(t.startPage),endPage=int(t.endPage);const book=books.find(b=>b.id===resourceId);if(!book||book.startPage===null||book.endPage===null||startPage<book.startPage||endPage>book.endPage||endPage<startPage)return fail();return {id:str(t.id),name:str(t.name),startPage,endPage};},t=>t.id);
 const classTopics=r.classTopics===undefined?undefined:array(r.classTopics,1000,x=>{
  const t=object(x);
  if(typeof t.assigned!=='boolean')return fail();
  return {id:str(t.id),name:str(t.name),unitName:nullableStr(t.unitName),assigned:t.assigned,tests:parseTests(t.tests)};
 },t=>t.id);
 if((resourceId===null&&tests.length)||(resourceId!==null&&!books.some(b=>b.id===resourceId)))return fail();
 if(classTopics&&(resourceId===null||classTopics.some(t=>t.tests.some(test=>test.remaining!==undefined&&test.remaining>recipients.length))))return fail();
 const allowed=new Set(recipients.map(r=>r.id));
 if(classTopics?.some(topic=>topic.tests.some(test=>test.missingStudentIds!==undefined&&
   (test.remaining!==test.missingStudentIds.length||test.missingStudentIds.some(id=>!allowed.has(id))))))return fail();
 return {educationLevel:level,recipients,books,tests,...(topics===undefined?{}:{topics}),...(classTopics===undefined?{}:{classTopics})};
}
export function parseAssignmentInput(v:unknown):AssignmentInput{
 const r=object(v);keys(r,['target','studentIds','requestId','resourceId','taskType','title','taskDate','dueDate','targetQuestions','targetMinutes','startPage','endPage','testSelections',...(Object.hasOwn(r,'selectionMode')?['selectionMode']:[]),...(Object.hasOwn(r,'controlDate')?['controlDate']:[]),...(Object.hasOwn(r,'topicId')?['topicId']:[])]);
 const target=parseAssignmentTarget(r.target),studentIds=array(r.studentIds,100,str,x=>x).sort();
 if(Object.hasOwn(r,'selectionMode')&&(r.selectionMode!=='ALL'&&r.selectionMode!=='SELECTED'||r.selectionMode==='SELECTED'&&target.recipientType!=='CLASS'))return fail();
 if(!studentIds.length||(target.recipientType==='STUDENT'&&(studentIds.length!==1||studentIds[0]!==target.recipientId)))return fail();
 const resourceId=nullableStr(r.resourceId),title=r.title===null?null:str(r.title).trim(),taskDate=date(r.taskDate),dueDate=date(r.dueDate);
 const targetQuestions=nullableInt(r.targetQuestions),targetMinutes=nullableInt(r.targetMinutes),startPage=nullableInt(r.startPage),endPage=nullableInt(r.endPage);
 const testSelections=array(r.testSelections,MAX_ASSIGNMENT_TESTS,x=>{const t=object(x);keys(t,['resourceTestId','expectedRevision']);return {resourceTestId:uuid(t.resourceTestId),expectedRevision:int(t.expectedRevision)};},t=>t.resourceTestId).sort((a,b)=>a.resourceTestId.localeCompare(b.resourceTestId));
 const simple=target.recipientType==='CLASS'&&resourceId===null&&startPage===null&&endPage===null&&!testSelections.length;
 const kind=r.taskType;
 const topicId=Object.hasOwn(r,'topicId')?str(r.topicId):undefined;
 const controlDate=Object.hasOwn(r,'controlDate')?date(r.controlDate):undefined;
 if(controlDate!==undefined&&(!topicId||controlDate<dueDate))return fail();
 if(topicId!==undefined&&kind!=='TEST_TARGET')return fail();
 const valid=kind==='FREE_TASK'?simple&&Boolean(title)&&targetQuestions===null&&targetMinutes===null:
  kind==='QUESTION_TARGET'?simple&&targetQuestions!==null&&targetQuestions<=10000&&targetMinutes===null:
  kind==='DURATION_TARGET'?simple&&targetMinutes!==null&&targetMinutes<=1440&&targetQuestions===null:
  kind==='PAGE_TARGET'?resourceId!==null&&startPage!==null&&endPage!==null&&endPage>=startPage&&targetQuestions===null&&targetMinutes===null&&!testSelections.length:
  kind==='TEST_TARGET'?resourceId!==null&&startPage===null&&endPage===null&&targetQuestions===null&&targetMinutes===null&&testSelections.length>0:false;
 if(!valid||dueDate<taskDate||(title?.length??0)>500)return fail();
 return {target,studentIds,...(Object.hasOwn(r,'selectionMode')?{selectionMode:r.selectionMode as 'ALL'|'SELECTED'}:{}),requestId:uuid(r.requestId),resourceId,taskType:kind as AssignmentKind,title,taskDate,dueDate,targetQuestions,targetMinutes,startPage,endPage,testSelections,...(controlDate?{controlDate}:{}),...(topicId===undefined?{}:{topicId})};
}
export function parseAssignmentResult(v:unknown,level:SchoolLevel,input:AssignmentInput){
 const r=object(v);if(r.educationLevel!==level||r.requestId!==input.requestId||r.createdCount!==r.studentCount||int(r.studentCount)>input.studentIds.length||(!input.topicId&&r.studentCount!==input.studentIds.length)||typeof r.replayed!=='boolean')return fail();
 return {educationLevel:level,requestId:input.requestId,studentCount:int(r.studentCount),createdCount:int(r.createdCount),replayed:r.replayed};
}

// Without per-student coverage a partial class count cannot identify recipients.
export function forSelectedStudents(topics:ClassAssignmentTopic[], ids:string[]){
 const selected=new Set(ids);
 return topics.map(topic=>{
  const tests=topic.tests.map(test=>({...test,
   remaining:test.missingStudentIds?.filter(id=>selected.has(id)).length??0
  }));
  return {...topic,tests,assigned:topic.assigned||tests.every(test=>test.remaining===0)};
 });
}

// Package parts share one roster. Topic assignments can distribute tests individually.
export function packageTestCoverage(catalog:AssignmentOptions){
 const roster=catalog.recipients.map(r=>r.id);
 const coverage=new Map<string,string[]>();
 for(const topic of catalog.classTopics??[]){
  for(const test of topic.tests){
   if(topic.assigned||test.remaining===0)coverage.set(test.id,[]);
   else if(test.missingStudentIds)coverage.set(test.id,test.missingStudentIds);
   else if(test.remaining!==undefined)coverage.set(test.id,test.remaining===roster.length?roster:[]);
  }
 }
 return coverage;
}
