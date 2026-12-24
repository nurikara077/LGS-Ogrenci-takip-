import {SCHOOL_LEVELS,schoolLevelForGrade,type SchoolLevel} from './schoolLevelScope.js';
import {parseAdminSchoolAccess} from './adminSchoolManagement.js';
export const lifecycleOps=['RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER','RESET_STUDENT_PASSWORD','REACTIVATE_STUDENT','TRANSFER_STUDENT','RESOLVE_STUDENT_LEVEL','ARCHIVE_CLASS','RESTORE_CLASS'] as const;
export type LifecycleOp=typeof lifecycleOps[number];
export type LifecycleKind='TEACHERS'|'STUDENTS'|'CLASSES';
export type LifecycleEntry={id:string;name:string;info:string;active:boolean;accountActive:boolean;version:string;classId:string|null;studentNumber:string|null;operations:LifecycleOp[]};
export type LifecycleDestination={id:string;name:string;educationLevel:SchoolLevel;gradeLevel:number;academicYear:string};
export type LifecycleDirectory={educationLevel:SchoolLevel;kind:LifecycleKind;allowedLevels:SchoolLevel[];entryCount:number;entries:LifecycleEntry[];destinationCount:number;destinations:LifecycleDestination[]};
type Common={requestId:string;entityId:string;expectedVersion:string};
export type ResetOp='RESET_TEACHER_PASSWORD'|'RESET_STUDENT_PASSWORD';
export function isPasswordReset(op:LifecycleOp):op is ResetOp {
 return op==='RESET_TEACHER_PASSWORD'||op==='RESET_STUDENT_PASSWORD';
}
export type LifecycleMutation=(Common&{operation:ResetOp})|(Common&{operation:'REACTIVATE_TEACHER';temporaryPassword:string})|(Common&{operation:'REACTIVATE_STUDENT';temporaryPassword:string;targetLevel:SchoolLevel;targetClassId:string|null;studentNumber:string|null})|(Common&{operation:'TRANSFER_STUDENT';targetLevel:SchoolLevel;targetClassId:string|null;studentNumber:string|null})|(Common&{operation:'RESOLVE_STUDENT_LEVEL'|'ARCHIVE_CLASS'|'RESTORE_CLASS'});
const fail=():never=>{throw Error('Invalid lifecycle operation');};
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail();
const str=(v:unknown,max=1000)=>typeof v==='string'&&v.trim()&&v.length<=max?v:fail();
const opt=(v:unknown,max=1000)=>v===null?null:str(v,max);
const bool=(v:unknown)=>typeof v==='boolean'?v:fail();
const int=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:fail();
const hash=(v:unknown)=>{const s=str(v,64);return /^[0-9a-f]{64}$/.test(s)?s:fail();};
const level=(v:unknown):SchoolLevel=>v==='MIDDLE_SCHOOL'||v==='HIGH_SCHOOL'?v:fail();
const exact=(r:Record<string,unknown>,keys:string[])=>{if(Object.keys(r).length!==keys.length||Object.keys(r).some(k=>!keys.includes(k)))fail();};
function items<T extends {id:string}>(v:unknown,count:number,parse:(x:Record<string,unknown>)=>T){if(!Array.isArray(v)||v.length!==Math.min(1000,count))return fail();const r=v.map(x=>parse(obj(x)));if(new Set(r.map(x=>x.id)).size!==r.length)return fail();return r;}
export function parseLifecycleKind(v:unknown):LifecycleKind{return v==='TEACHERS'||v==='STUDENTS'||v==='CLASSES'?v:fail();}
export function parseLifecycleDirectoryInput(v:unknown){const r=obj(v);exact(r,['kind']);return {kind:parseLifecycleKind(r.kind)};}
export function parseLifecycleDirectory(v:unknown,l:SchoolLevel,k:LifecycleKind):LifecycleDirectory{
 const r=obj(v),{allowedLevels}=parseAdminSchoolAccess(r);if(r.educationLevel!==l||r.kind!==k||!allowedLevels.includes(l))return fail();
 const entryCount=int(r.entryCount),destinationCount=int(r.destinationCount),hasBoth=allowedLevels.length===2;
 if(k!=='STUDENTS'&&destinationCount>0||k==='TEACHERS'&&!hasBoth&&entryCount>0)return fail();
 const entries=items(r.entries,entryCount,x=>{
  const active=bool(x.active),accountActive=bool(x.accountActive);
  if(!Array.isArray(x.operations)||x.operations.some(op=>!lifecycleOps.includes(op))||new Set(x.operations).size!==x.operations.length)return fail();
  const operations=x.operations as LifecycleOp[];
  const valid= k==='TEACHERS'?(active?['RESET_TEACHER_PASSWORD']:['REACTIVATE_TEACHER']):k==='CLASSES'?(active?['ARCHIVE_CLASS']:['RESTORE_CLASS']):active&&accountActive?['RESET_STUDENT_PASSWORD','TRANSFER_STUDENT','RESOLVE_STUDENT_LEVEL']:!active&&!accountActive?['REACTIVATE_STUDENT']:[];
  if(operations.some(op=>!valid.includes(op)||(!hasBoth&&['TRANSFER_STUDENT','RESOLVE_STUDENT_LEVEL','RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER'].includes(op))))return fail();
  return {id:str(x.id),name:str(x.name),info:str(x.info),active,accountActive,version:hash(x.version),classId:opt(x.classId),studentNumber:x.studentNumber===null?null:typeof x.studentNumber==='string'&&x.studentNumber.length<=1000?x.studentNumber:fail(),operations};
 });
 const destinations=items(r.destinations,destinationCount,x=>{const educationLevel=level(x.educationLevel),gradeLevel=int(x.gradeLevel);if(!allowedLevels.includes(educationLevel)||schoolLevelForGrade(gradeLevel)!==educationLevel)return fail();return {id:str(x.id),name:str(x.name),educationLevel,gradeLevel,academicYear:str(x.academicYear,30)};});
 return {educationLevel:l,kind:k,allowedLevels,entryCount,entries,destinationCount,destinations};
}
export function passwordForLifecycle(v:unknown){const p=str(v,128);if(p.length<16||!/[A-Z]/.test(p)||!/[a-z]/.test(p)||!/[0-9]/.test(p)||!/[!@#$%^&*_.+-]/.test(p)||/\s/.test(p))return fail();return p;}
export function parseLifecycleMutation(v:unknown,l:SchoolLevel):LifecycleMutation{
 const r=obj(v),requestId=str(r.requestId,36).toLowerCase();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(requestId))return fail();
 const common={requestId,entityId:str(r.entityId),expectedVersion:hash(r.expectedVersion)},base=['requestId','entityId','expectedVersion','operation'];const operation=r.operation;
 if(operation==='RESET_TEACHER_PASSWORD'||operation==='RESET_STUDENT_PASSWORD'){
  exact(r,base);
  return {...common,operation};
 }
 if(operation==='REACTIVATE_TEACHER'){exact(r,[...base,'temporaryPassword']);return {...common,operation,temporaryPassword:passwordForLifecycle(r.temporaryPassword)};}
 if(operation==='TRANSFER_STUDENT'||operation==='REACTIVATE_STUDENT'){
  exact(r,[...base,'targetLevel','targetClassId','studentNumber',...(operation==='REACTIVATE_STUDENT'?['temporaryPassword']:[])]);
  const targetLevel=level(r.targetLevel);if((operation==='TRANSFER_STUDENT')===(targetLevel===l))return fail();
  const targetClassId=opt(r.targetClassId),studentNumber=r.studentNumber===null?null:typeof r.studentNumber==='string'&&r.studentNumber.length<=50?r.studentNumber.trim()||null:fail();
  const destination={targetLevel,targetClassId,studentNumber};
  return operation==='REACTIVATE_STUDENT'?{...common,...destination,operation,temporaryPassword:passwordForLifecycle(r.temporaryPassword)}:{...common,...destination,operation};
 }
 if(operation==='RESOLVE_STUDENT_LEVEL'||operation==='ARCHIVE_CLASS'||operation==='RESTORE_CLASS'){exact(r,base);return {...common,operation};}
 return fail();
}
export function parseLifecycleResult(v:unknown,l:SchoolLevel,p:LifecycleMutation){const r=obj(v);
 if(r.educationLevel!==l||r.requestId!==p.requestId||r.operation!==p.operation||r.entityId!==p.entityId)return fail();
 const newStudentId=opt(r.newStudentId);if(p.operation==='TRANSFER_STUDENT'&&(!newStudentId||newStudentId===p.entityId)||p.operation==='REACTIVATE_STUDENT'&&newStudentId!==p.entityId||(!['TRANSFER_STUDENT','REACTIVATE_STUDENT'].includes(p.operation)&&newStudentId!==null))return fail();
 return {educationLevel:l,requestId:p.requestId,operation:p.operation,entityId:p.entityId,newStudentId,replayed:bool(r.replayed)};
}
