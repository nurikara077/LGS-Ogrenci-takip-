import {parseAssignmentTarget,type AssignmentTarget} from './teacherSchoolAssignment.js';
import type {SchoolLevel} from './schoolLevelScope.js';
export type HomeworkPart=
 {kind:'PAGE';resourceId:string;startPage:number;endPage:number}|
 {kind:'TOPIC';resourceId:string;topicId:string;startPage:number;endPage:number}|
 {kind:'TEST';resourceId:string;testSelections:{resourceTestId:string;expectedRevision:number}[]}|
 {kind:'QUESTIONS'|'MINUTES';amount:number}|
 {kind:'FREE';instruction:string};
export type HomeworkPackageInput={requestId:string;target:AssignmentTarget;studentIds:string[];selectionMode?:'ALL'|'SELECTED';title:string;taskDate:string;dueDate:string;parts:HomeworkPart[]};
export type HomeworkPackagePart={taskId:string;label:string;position:number;percent:number;completed:boolean;verified:boolean};
export type HomeworkPackage={id:string;studentId:string;studentName:string;title:string;taskDate:string;dueDate:string;percent:number;completed:boolean;verified:boolean;canApprove:boolean;parts:HomeworkPackagePart[]};
export type HomeworkPackageList={packageCount:number;packages:HomeworkPackage[]};
export type PackageApproval={packageId:string;studentId:string};
const fail=():never=>{throw Error('Invalid homework package');};
function obj(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown,max=512){if(typeof v!=='string'||!v.trim()||v.length>max)return fail();return v;}
function int(v:unknown,min:number,max:number){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)return fail();return v;}
function bool(v:unknown){if(typeof v!=='boolean')return fail();return v;}
function uuid(v:unknown){const s=str(v,36).toLowerCase();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s))return fail();return s;}
function date(v:unknown){const s=str(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)return fail();return s;}
function exact(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))fail();}
function arr<T>(v:unknown,min:number,max:number,parse:(x:unknown)=>T,key:(x:T)=>string):T[]{
 if(!Array.isArray(v)||v.length<min||v.length>max)return fail();const a=v.map(parse);if(new Set(a.map(key)).size!==a.length)return fail();return a;
}
export function parseHomeworkPart(v:unknown):HomeworkPart{
 const r=obj(v),kind=r.kind;
 if(kind==='PAGE'||kind==='TOPIC'){
  exact(r,['kind','resourceId','startPage','endPage',...(kind==='TOPIC'?['topicId']:[])]);
  const resourceId=str(r.resourceId),startPage=int(r.startPage,1,100000),endPage=int(r.endPage,startPage,100000);
  return kind==='TOPIC'?{kind,resourceId,startPage,endPage,topicId:str(r.topicId)}:{kind,resourceId,startPage,endPage};
 }
 if(kind==='TEST'){
  exact(r,['kind','resourceId','testSelections']);
  const testSelections=arr(r.testSelections,1,100,x=>{const t=obj(x);exact(t,['resourceTestId','expectedRevision']);return {resourceTestId:uuid(t.resourceTestId),expectedRevision:int(t.expectedRevision,1,2147483647)};},x=>x.resourceTestId).sort((a,b)=>a.resourceTestId.localeCompare(b.resourceTestId));
  return {kind,resourceId:str(r.resourceId),testSelections};
 }
 if(kind==='QUESTIONS'||kind==='MINUTES'){exact(r,['kind','amount']);return {kind,amount:int(r.amount,1,kind==='QUESTIONS'?10000:1440)};}
 if(kind==='FREE'){exact(r,['kind','instruction']);return {kind,instruction:str(r.instruction,350).trim()};}
 return fail();
}
export function parseHomeworkPackageInput(v:unknown):HomeworkPackageInput{
 const r=obj(v);exact(r,['requestId','target','studentIds','title','taskDate','dueDate','parts',...(Object.hasOwn(r,'selectionMode')?['selectionMode']:[])]);
 const target=parseAssignmentTarget(r.target),studentIds=arr(r.studentIds,1,100,x=>str(x),x=>x).sort(),parts=arr(r.parts,1,10,parseHomeworkPart,x=>JSON.stringify(x));
 const mode=r.selectionMode;if(Object.hasOwn(r,'selectionMode')&&(mode!=='ALL'&&mode!=='SELECTED'||mode==='SELECTED'&&target.recipientType!=='CLASS'))return fail();
 if(target.recipientType==='STUDENT'&&(studentIds.length!==1||studentIds[0]!==target.recipientId)||parts.length*studentIds.length>500)return fail();
 const ranges=parts.filter((x):x is Extract<HomeworkPart,{kind:'PAGE'|'TOPIC'}>=>x.kind==='PAGE'||x.kind==='TOPIC');
 if(ranges.some((p,i)=>ranges.slice(i+1).some(q=>p.resourceId===q.resourceId&&p.startPage<=q.endPage&&q.startPage<=p.endPage)))return fail();
 const tests=parts.flatMap(x=>x.kind==='TEST'?x.testSelections.map(t=>t.resourceTestId):[]);
 if(new Set(tests).size!==tests.length)return fail();
 const taskDate=date(r.taskDate),dueDate=date(r.dueDate);if(dueDate<taskDate)return fail();
 return {requestId:uuid(r.requestId),target,studentIds,...(mode===undefined?{}:{selectionMode:mode as 'ALL'|'SELECTED'}),title:str(r.title,120).trim(),taskDate,dueDate,parts};
}
export function parseHomeworkPackageResult(v:unknown,l:SchoolLevel,p:HomeworkPackageInput){
 const r=obj(v);if(r.educationLevel!==l||r.requestId!==p.requestId||r.studentCount!==p.studentIds.length||r.partCount!==p.parts.length||r.createdCount!==p.parts.length*p.studentIds.length)return fail();
 return {educationLevel:l,requestId:p.requestId,studentCount:p.studentIds.length,partCount:p.parts.length,createdCount:r.createdCount as number,replayed:bool(r.replayed)};
}
export function parsePackageApproval(v:unknown):PackageApproval{const r=obj(v);exact(r,['packageId','studentId']);return {packageId:uuid(r.packageId),studentId:str(r.studentId)};}
export function parsePackageApprovalResult(v:unknown,l:SchoolLevel,p:PackageApproval){const r=obj(v);if(r.educationLevel!==l||r.packageId!==p.packageId||r.studentId!==p.studentId)return fail();const partCount=int(r.partCount,1,10);return {educationLevel:l,...p,partCount,approvedCount:int(r.approvedCount,0,partCount)};}
export function parseHomeworkPackages(v:unknown,expectedStudent?:string):HomeworkPackageList{
 const r=obj(v),packageCount=int(r.packageCount,0,Number.MAX_SAFE_INTEGER);
 const packages=arr(r.packages,Math.min(packageCount,200),Math.min(packageCount,200),x=>{
  const p=obj(x),id=uuid(p.id),studentId=str(p.studentId),percent=int(p.percent,0,100),completed=bool(p.completed),verified=bool(p.verified),canApprove=bool(p.canApprove);
  if(expectedStudent!==undefined&&(studentId!==expectedStudent||canApprove))return fail();
  const parts=arr(p.parts,1,10,x=>{
   const t=obj(x),n=int(t.percent,0,100),done=bool(t.completed),approved=bool(t.verified);
   if((n===100)!==done||approved&&!done)return fail();
   return {taskId:str(t.taskId),label:str(t.label,350),position:int(t.position,1,10),percent:n,completed:done,verified:approved};
  },t=>t.taskId);
  const taskDate=date(p.taskDate),dueDate=date(p.dueDate);
  if(parts.some((t,i)=>t.position!==i+1)||percent!==Math.floor(parts.reduce((a,t)=>a+t.percent,0)/parts.length)||completed!==parts.every(t=>t.completed)||verified!==parts.every(t=>t.verified)||canApprove&&(!completed||verified)||dueDate<taskDate)return fail();
  return {id,studentId,studentName:str(p.studentName),title:str(p.title,120),taskDate,dueDate,percent,completed,verified,canApprove,parts};
 },p=>p.id+':'+p.studentId);
 const allTaskIds=packages.flatMap(p=>p.parts.map(t=>t.taskId));if(new Set(allTaskIds).size!==allTaskIds.length)return fail();
 return {packageCount,packages};
}
