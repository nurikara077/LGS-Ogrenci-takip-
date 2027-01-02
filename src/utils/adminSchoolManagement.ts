import {isResourceOperation,parseResourceMutation,type ResourceMutation} from './adminResourceManagement.js';
import {SchoolAccessDenied,SCHOOL_LEVELS,schoolLevelForGrade,type SchoolLevel} from './schoolLevelScope.js';
export type DirectoryKind='TEACHERS'|'CLASSES'|'STUDENTS'|'RESOURCES';
export type SchoolClass={id:string;name:string;gradeLevel:number;academicYear?:string};
export type StudentEdit={email:string;phone:string|null;parentPhone:string|null;notes:string|null;version:string;singleSchool:boolean;canMove:boolean};
export type SchoolStudent={id:string;name:string;studentNumber:string|null;classId:string|null;className:string|null;gradeLevel:number|null;edit?:StudentEdit};
export type SchoolSubject={id:string;name:string;code:string};
export type SchoolResource={id:string;name:string;gradeLevel:number;subjectId:string|null;subjectName:string|null;totalPages:number|null;archived?:boolean};
export type RelationKind='CLASS'|'PRIVATE_STUDENT'|'INSTITUTIONAL_STUDENT';
export type TeacherRelation={id:string;kind:RelationKind;targetId:string;name:string;subjectId:string|null;subjectName:string|null};
export type TeacherAccount={id:string;name:string;email:string;profileId:string|null;branchId:string|null;branchEditable:boolean;assignedLevels:SchoolLevel[];assignmentCount:number;assignments:TeacherRelation[]};
export type AdminDirectory={educationLevel:SchoolLevel;kind:DirectoryKind;allowedLevels:SchoolLevel[];teachers:TeacherAccount[];teacherCount:number;classes:SchoolClass[];classCount:number;students:SchoolStudent[];studentCount:number;subjects:SchoolSubject[];subjectCount:number;resources:SchoolResource[];resourceCount:number};
type Common={requestId:string};
type TeacherInput=Common&{teacherUserId:string;expectedProfileId:string|null;expectedBranchId:string|null};
type StudentFields={name:string;classId:string|null;studentNumber:string|null;phone:string|null;parentPhone:string|null;notes:string|null};
type StudentIdentity={studentId:string;expectedVersion:string};
export type StudentMutation=(Common&StudentFields&{operation:'CREATE_STUDENT';email:string;temporaryPassword:string})|
 (Common&StudentFields&StudentIdentity&{operation:'UPDATE_STUDENT'})|
 (Common&StudentIdentity&{operation:'DEACTIVATE_STUDENT'});
export type SchoolRecordMutation=StudentMutation|(Common&{operation:'CREATE_TEACHER';name:string;email:string;temporaryPassword:string})|
 (Common&{operation:'DEACTIVATE_TEACHER';teacherUserId:string;expectedEmail:string})|
 (Common&{operation:'CREATE_CLASS';name:string;gradeLevel:number;academicYear:string})|
 (Common&{operation:'RENAME_CLASS';classId:string;expectedName:string;expectedGradeLevel:number;name:string});
export type AdminSchoolMutation=ResourceMutation|SchoolRecordMutation|(Common&{operation:'CREATE_SUBJECT';name:string;code:string})|
 (TeacherInput&{operation:'SET_BRANCH';branchId:string})|
 (TeacherInput&{operation:'ASSIGN';kind:'CLASS'|'PRIVATE_STUDENT';targetId:string})|
 (TeacherInput&{operation:'REVOKE';kind:RelationKind;targetId:string;relationId:string});
function fail():never{throw Error('Invalid admin school data');}
function rec(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown,max=1000){if(typeof v!=='string'||!v.trim()||v.length>max)return fail();return v;}
function opt(v:unknown){if(v===null)return null;return typeof v==='string'&&v.length<=1000?v:fail();}
function int(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function bool(v:unknown){return typeof v==='boolean'?v:fail();}
function keys(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))fail();}
function levelList(v:unknown):SchoolLevel[]{if(!Array.isArray(v)||v.some(l=>!SCHOOL_LEVELS.includes(l))||new Set(v).size!==v.length||v.some((l,i)=>l!==SCHOOL_LEVELS.filter(s=>v.includes(s))[i]))return fail();return v as SchoolLevel[];}
function grade(v:unknown,l:SchoolLevel){const n=int(v);return schoolLevelForGrade(n)===l?n:fail();}
function arr<T>(v:unknown,count:unknown,cap:number,parse:(r:Record<string,unknown>)=>T,id:(x:T)=>string):T[]{
 if(!Array.isArray(v)||v.length!==Math.min(int(count),cap))return fail();
 const a=v.map(x=>parse(rec(x)));if(new Set(a.map(id)).size!==a.length)return fail();return a;
}
function relationKind(v:unknown):RelationKind{if(v==='CLASS'||v==='PRIVATE_STUDENT'||v==='INSTITUTIONAL_STUDENT')return v;return fail();}
export function parseAdminSchoolAccess(v:unknown){return {allowedLevels:levelList(rec(v).allowedLevels)};}
export function parseDirectoryKind(v:unknown):DirectoryKind{if(v==='TEACHERS'||v==='CLASSES'||v==='STUDENTS'||v==='RESOURCES')return v;return fail();}
export function parseDirectoryInput(v:unknown){const r=rec(v);keys(r,['kind']);return {kind:parseDirectoryKind(r.kind)};}
export function parseAdminDirectory(v:unknown,l:SchoolLevel,k:DirectoryKind):AdminDirectory{
 const r=rec(v),allowedLevels=levelList(r.allowedLevels);
 if(r.educationLevel!==l||r.kind!==k||!allowedLevels.includes(l))return fail();
 const teacherCount=int(r.teacherCount),classCount=int(r.classCount),studentCount=int(r.studentCount),subjectCount=int(r.subjectCount),resourceCount=int(r.resourceCount);
 if((k!=='TEACHERS'&&teacherCount)||(k!=='TEACHERS'&&k!=='CLASSES'&&k!=='STUDENTS'&&classCount)||(k!=='TEACHERS'&&k!=='STUDENTS'&&studentCount)||(k!=='TEACHERS'&&k!=='RESOURCES'&&subjectCount)||(k!=='RESOURCES'&&resourceCount))return fail();
 const teachers=arr(r.teachers,teacherCount,500,x=>{
  const profileId=opt(x.profileId),branchId=opt(x.branchId),assignedLevels=levelList(x.assignedLevels),assignmentCount=int(x.assignmentCount);
  if(assignedLevels.some(s=>!allowedLevels.includes(s))||(!profileId&&(branchId||assignmentCount||assignedLevels.includes(l))))return fail();
  const assignments=arr(x.assignments,assignmentCount,500,y=>({id:str(y.id),kind:relationKind(y.kind),targetId:str(y.targetId),name:str(y.name),subjectId:opt(y.subjectId),subjectName:opt(y.subjectName)}),y=>y.kind+':'+y.id);
  return {id:str(x.id),name:str(x.name),email:str(x.email),profileId,branchId,branchEditable:bool(x.branchEditable),assignedLevels,assignmentCount,assignments};
 },x=>x.id);
 const classes=arr(r.classes,classCount,500,x=>({id:str(x.id),name:str(x.name),gradeLevel:grade(x.gradeLevel,l),...(k==='STUDENTS'?{academicYear:str(x.academicYear,30)}:{})}),x=>x.id);
 const students=arr(r.students,studentCount,1000,x=>{
  const classId=opt(x.classId),className=opt(x.className),gradeLevel=x.gradeLevel===null?null:grade(x.gradeLevel,l);
  if((classId===null)!==(className===null)||(classId===null)!==(gradeLevel===null))return fail();
  let edit:StudentEdit|undefined;
  if(k==='STUDENTS'){
   const e=rec(x.edit),version=str(e.version,64);if(!/^[0-9a-f]{64}$/.test(version))return fail();
   edit={email:str(e.email,254),phone:opt(e.phone),parentPhone:opt(e.parentPhone),notes:opt(e.notes),version,singleSchool:bool(e.singleSchool),canMove:bool(e.canMove)};
  }
  return {id:str(x.id),name:str(x.name),studentNumber:opt(x.studentNumber),classId,className,gradeLevel,...(edit?{edit}:{})};
 },x=>x.id);
 const subjects=arr(r.subjects,subjectCount,500,x=>({id:str(x.id),name:str(x.name),code:typeof x.code==='string'&&x.code.length<=1000?x.code:fail()}),x=>x.id);
 const resources=arr(r.resources,resourceCount,1000,x=>({id:str(x.id),name:str(x.name),gradeLevel:grade(x.gradeLevel,l),subjectId:opt(x.subjectId),subjectName:opt(x.subjectName),totalPages:x.totalPages===null?null:int(x.totalPages),...(x.archived===undefined?{}:{archived:bool(x.archived)})}),x=>x.id);
 return {educationLevel:l,kind:k,allowedLevels,teachers,teacherCount,classes,classCount,students,studentCount,subjects,subjectCount,resources,resourceCount};
}
function optionalField(v:unknown,max:number):string|null{
 if(v===null)return null;if(typeof v!=='string'||v.length>max)return fail();return v.trim()||null;
}
function parseStudentFields(r:Record<string,unknown>):StudentFields{
 const name=str(r.name,120).trim();if(name.length<2)return fail();
 return {name,classId:r.classId===null?null:str(r.classId),studentNumber:optionalField(r.studentNumber,50),phone:optionalField(r.phone,40),parentPhone:optionalField(r.parentPhone,40),notes:optionalField(r.notes,1000)};
}
export function parseAdminMutation(v:unknown):AdminSchoolMutation{
 const r=rec(v),requestId=str(r.requestId,36).toLowerCase(),operation=r.operation;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(requestId))return fail();
 if(isResourceOperation(operation))return parseResourceMutation(v);
 if(operation==='CREATE_TEACHER'||operation==='CREATE_STUDENT'){
  const profileKeys=['classId','studentNumber','phone','parentPhone','notes'];
  keys(r,['requestId','operation','name','email','temporaryPassword',...(operation==='CREATE_STUDENT'?profileKeys:[])]);
  const name=str(r.name,120).trim(),email=str(r.email,254).trim().toLowerCase(),temporaryPassword=str(r.temporaryPassword,128);
  if(name.length<2||!(/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/).test(email)||temporaryPassword.length<16||!/[A-Z]/.test(temporaryPassword)||!/[a-z]/.test(temporaryPassword)||!/[0-9]/.test(temporaryPassword)||!/[!@#$%^&*_.+-]/.test(temporaryPassword)||/\s/.test(temporaryPassword))return fail();
  if(operation==='CREATE_STUDENT')return {requestId,operation,email,temporaryPassword,...parseStudentFields(r)};
  return {requestId,operation,name,email,temporaryPassword};
 }
 if(operation==='UPDATE_STUDENT'||operation==='DEACTIVATE_STUDENT'){
  const base=['requestId','operation','studentId','expectedVersion'];
  const expectedVersion=str(r.expectedVersion,64);if(!/^[0-9a-f]{64}$/.test(expectedVersion))return fail();
  const identity={requestId,studentId:str(r.studentId),expectedVersion};
  if(operation==='DEACTIVATE_STUDENT'){keys(r,base);return {...identity,operation};}
  keys(r,[...base,'name','classId','studentNumber','phone','parentPhone','notes']);return {...identity,operation,...parseStudentFields(r)};
 }
 if(operation==='DEACTIVATE_TEACHER'){keys(r,['requestId','operation','teacherUserId','expectedEmail']);return {requestId,operation,teacherUserId:str(r.teacherUserId),expectedEmail:str(r.expectedEmail,254)};}
 if(operation==='CREATE_CLASS'){
  keys(r,['requestId','operation','name','gradeLevel','academicYear']);const name=str(r.name,60).trim(),gradeLevel=int(r.gradeLevel),academicYear=str(r.academicYear,9);
  if(!schoolLevelForGrade(gradeLevel)||!/^\d{4}-\d{4}$/.test(academicYear)||Number(academicYear.slice(0,4))<2000||Number(academicYear.slice(0,4))>2100||Number(academicYear.slice(5))!==Number(academicYear.slice(0,4))+1)return fail();
  return {requestId,operation,name,gradeLevel,academicYear};
 }
 if(operation==='RENAME_CLASS'){
  keys(r,['requestId','operation','classId','expectedName','expectedGradeLevel','name']);const expectedGradeLevel=int(r.expectedGradeLevel);
  if(!schoolLevelForGrade(expectedGradeLevel))return fail();
  return {requestId,operation,classId:str(r.classId),expectedName:str(r.expectedName),expectedGradeLevel,name:str(r.name,60).trim()};
 }
 if(operation==='CREATE_SUBJECT'){
  keys(r,['requestId','operation','name','code']);const name=str(r.name,100).trim(),code=str(r.code,20).trim().toUpperCase();
  if(!/^[A-Z0-9_-]{1,20}$/.test(code))return fail();return {requestId,operation,name,code};
 }
 const common={requestId,teacherUserId:str(r.teacherUserId),expectedProfileId:r.expectedProfileId===null?null:str(r.expectedProfileId),expectedBranchId:r.expectedBranchId===null?null:str(r.expectedBranchId)};
 const base=['requestId','operation','teacherUserId','expectedProfileId','expectedBranchId'];
 if(operation==='SET_BRANCH'){keys(r,[...base,'branchId']);return {...common,operation,branchId:str(r.branchId)};}
 if(!common.expectedProfileId)return fail();
 if(operation==='ASSIGN'){keys(r,[...base,'kind','targetId']);if(!common.expectedBranchId||(r.kind!=='CLASS'&&r.kind!=='PRIVATE_STUDENT'))return fail();return {...common,operation,kind:r.kind,targetId:str(r.targetId)};}
 if(operation==='REVOKE'){keys(r,[...base,'kind','targetId','relationId']);return {...common,operation,kind:relationKind(r.kind),targetId:str(r.targetId),relationId:str(r.relationId)};}
 return fail();
}
export function parseAdminMutationResult(v:unknown,l:SchoolLevel,p:AdminSchoolMutation){
 const r=rec(v);if(r.educationLevel!==l||r.requestId!==p.requestId||r.operation!==p.operation)return fail();
 return {educationLevel:l,requestId:p.requestId,operation:p.operation,entityId:str(r.entityId),changed:bool(r.changed),replayed:bool(r.replayed)};
}
export class IncompleteReportDirectory extends Error {}
export async function adminSchoolRequest(action:string,level:SchoolLevel|null,data:unknown,signal:AbortSignal){
 const r=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...(level===null?{}:{educationLevel:level}),...(data===undefined?{}:{data})})});
 if(r.status===403 && action==='admin-school-management-access')throw new SchoolAccessDenied();
 if(action==='admin-report-scope' && r.status===502){
  const failure=await r.json().catch(()=>null);
  if(failure?.reason==='INCOMPLETE_DIRECTORY')throw new IncompleteReportDirectory();
 }
 if(!r.ok)throw Error(r.status===409?'Kayıt değişti, zaten var veya geçmiş kayıtlar nedeniyle kilitli. Yeniden kontrol edin.':'Yetki veya işlem doğrulanamadı.');
 const payload=rec(await r.json());if(payload.success!==true)return fail();return payload.data;
}

export function parseClassDetailInput(input:unknown){
 const value=rec(input);
 keys(value,['classId']);
 return str(value.classId);
}

export function parseClassDetail(input:unknown,level:SchoolLevel,classId:string){
 const value=rec(input);
 if(value.educationLevel!==level||value.classId!==classId)return fail();
 function list<T extends {id:string}>(items:unknown,parse:(item:Record<string,unknown>)=>T){
  if(!Array.isArray(items))return fail();
  return arr(items,items.length,items.length,parse,row=>row.id);
 }
 return {educationLevel:level,classId,
  students:list(value.students,x=>({id:str(x.id),name:str(x.name),number:opt(x.number)})),
  teachers:list(value.teachers,x=>({id:str(x.id),name:str(x.name),subject:str(x.subject)})),
  resources:list(value.resources,x=>({id:str(x.id),name:str(x.name),subject:opt(x.subject),archived:bool(x.archived)})),
 };
}
