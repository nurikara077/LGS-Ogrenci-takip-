import {describe,expect,it,vi,afterEach} from 'vitest';
import {parseAdminSchoolAccess,parseDirectoryInput,parseAdminDirectory,parseAdminMutation,parseAdminMutationResult,adminSchoolRequest} from '../utils/adminSchoolManagement';
const M='MIDDLE_SCHOOL',H='HIGH_SCHOOL';
const requestId='12345678-1234-4234-8234-123456789012';
const base={requestId,teacherUserId:'u',expectedProfileId:'p',expectedBranchId:'s'};
const teacher={id:'u',name:'Teacher',email:'teacher@example.invalid',profileId:'p',branchId:'s',branchEditable:false,assignedLevels:[M,H],assignmentCount:1,assignments:[{id:'r',kind:'CLASS',targetId:'c',name:'9-A',subjectId:'s',subjectName:'Math'}]};
const model={educationLevel:H,kind:'TEACHERS',allowedLevels:[M,H],teachers:[teacher],teacherCount:1,classes:[{id:'c',name:'9-A',gradeLevel:9}],classCount:1,students:[{id:'pupil',name:'Pupil',studentNumber:null,classId:null,className:null,gradeLevel:null}],studentCount:1,subjects:[{id:'s',name:'Math',code:'MAT'}],subjectCount:1,resources:[],resourceCount:0};
afterEach(()=>vi.unstubAllGlobals());
describe('admin school directory',()=>{
 it('accepts one account with separate verified assignment levels and no classroom guess for private pupil',()=>{
  expect(parseAdminSchoolAccess({allowedLevels:[M,H]}).allowedLevels).toEqual([M,H]);
  expect(parseAdminDirectory(model,H,'TEACHERS')).toEqual(model);
  expect(()=>parseAdminSchoolAccess({allowedLevels:[H,M]})).toThrow();
  expect(()=>parseAdminDirectory(model,M,'TEACHERS')).toThrow();
 });
 it('rejects wrong school grades, duplicate accounts, absent profile with active assignment and wrong kind',()=>{
  for(const bad of [{...model,classes:[{...model.classes[0],gradeLevel:8}]},{...model,teacherCount:2,teachers:[teacher,teacher]},{...model,teachers:[{...teacher,profileId:null}]},{...model,allowedLevels:[M]},{...model,kind:'CLASSES'}])expect(()=>parseAdminDirectory(bad,H,'TEACHERS')).toThrow();
  expect(()=>parseDirectoryInput({kind:'TEACHERS',organizationId:'forged'})).toThrow();
 });
 it('checks intended operations, profile identity, exact payload keys and idempotent result',()=>{
  const assign={...base,operation:'ASSIGN',kind:'PRIVATE_STUDENT',targetId:'pupil'};
  expect(parseAdminMutation(assign)).toEqual(assign);
  expect(()=>parseAdminMutation({...assign,expectedProfileId:null})).toThrow();
  expect(()=>parseAdminMutation({...assign,kind:'INSTITUTIONAL_STUDENT'})).toThrow();
  expect(()=>parseAdminMutation({...assign,educationLevel:H})).toThrow();
  expect(parseAdminMutation({requestId,operation:'CREATE_SUBJECT',name:' Fizik ',code:'fiz'})).toEqual({requestId,operation:'CREATE_SUBJECT',name:'Fizik',code:'FIZ'});
  const r={educationLevel:H,requestId,operation:'ASSIGN',entityId:'r',changed:true,replayed:false};
  expect(parseAdminMutationResult(r,H,parseAdminMutation(assign))).toEqual(r);
  expect(()=>parseAdminMutationResult(r,M,parseAdminMutation(assign))).toThrow();
 });
 it('uses verified session and no browser cache',async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({success:true,data:model})});vi.stubGlobal('fetch',fetch);
  await expect(adminSchoolRequest('admin-school-directory',H,{kind:'TEACHERS'},new AbortController().signal)).resolves.toEqual(model);
  expect(fetch).toHaveBeenCalledWith('/api/data',expect.objectContaining({cache:'no-store',credentials:'same-origin',body:JSON.stringify({action:'admin-school-directory',educationLevel:H,data:{kind:'TEACHERS'}})}));
 });
});

describe('account and class changes',()=>{
 it('requires an individual strong temporary credential and exact fields',()=>{
  const account={requestId,operation:'CREATE_TEACHER',name:'  Sample Teacher ',email:' SAMPLE@example.invalid ',temporaryPassword:'Example!Strong987'};
  expect(parseAdminMutation(account)).toEqual({...account,name:'Sample Teacher',email:'sample@example.invalid'});
  expect(()=>parseAdminMutation({...account,temporaryPassword:'12345'})).toThrow();
  expect(()=>parseAdminMutation({...account,role:'ADMIN'})).toThrow();
  expect(()=>parseAdminMutation({...account,organizationId:'other'})).toThrow();
 });
 it('validates class grades, year and stale comparison fields',()=>{
  const input={requestId,operation:'CREATE_CLASS',name:'9-A',gradeLevel:9,academicYear:'2026-2027'};
  expect(parseAdminMutation(input)).toEqual(input);
  expect(()=>parseAdminMutation({...input,gradeLevel:13})).toThrow();
  expect(()=>parseAdminMutation({...input,academicYear:'2026-2028'})).toThrow();
  expect(parseAdminMutation({requestId,operation:'RENAME_CLASS',classId:'c',expectedName:'9-A',expectedGradeLevel:9,name:'9-B'}).operation).toBe('RENAME_CLASS');
  expect(()=>parseAdminMutation({requestId,operation:'DEACTIVATE_TEACHER',teacherUserId:'t'})).toThrow();
 });
});

describe('school students',()=>{
 const edit={email:'pupil@example.invalid',phone:null,parentPhone:null,notes:null,version:'a'.repeat(64),singleSchool:true,canMove:true};
 const scoped={...model,kind:'STUDENTS',teachers:[],teacherCount:0,subjects:[],subjectCount:0,classes:[{...model.classes[0],academicYear:'2026-2027'}],students:[{...model.students[0],edit}]};
 it('exposes editable profile and empty classes only in student directory with school verification',()=>{
  expect(parseAdminDirectory(scoped,H,'STUDENTS')).toEqual(scoped);
  expect(()=>parseAdminDirectory({...scoped,students:model.students},H,'STUDENTS')).toThrow();
  expect(()=>parseAdminDirectory({...scoped,classes:[{...scoped.classes[0],gradeLevel:8}]},H,'STUDENTS')).toThrow();
  const teacherDirectory=parseAdminDirectory({...model,students:[{...model.students[0],edit}]},H,'TEACHERS');
  expect(teacherDirectory.students[0].edit).toBeUndefined();
 });
 it('requires explicit class choice, credentials and profile version for safe edits',()=>{
  const fields={name:'Synthetic Pupil',classId:null,studentNumber:' 101 ',phone:null,parentPhone:' ',notes:null};
  const create={requestId,operation:'CREATE_STUDENT',...fields,email:'pupil@example.invalid',temporaryPassword:'Example!Strong987'};
  expect(parseAdminMutation(create)).toEqual({...create,studentNumber:'101',parentPhone:null});
  expect(()=>parseAdminMutation({...create,temporaryPassword:'12345'})).toThrow();
  expect(()=>parseAdminMutation({...create,classId:undefined})).toThrow();
  const update={requestId,operation:'UPDATE_STUDENT',studentId:'pupil',expectedVersion:edit.version,...fields};
  expect(parseAdminMutation(update)).toEqual({...update,studentNumber:'101',parentPhone:null});
  expect(()=>parseAdminMutation({...update,expectedVersion:'bad'})).toThrow();
  expect(()=>parseAdminMutation({...update,educationLevel:H})).toThrow();
  expect(parseAdminMutation({requestId,operation:'DEACTIVATE_STUDENT',studentId:'pupil',expectedVersion:edit.version}).operation).toBe('DEACTIVATE_STUDENT');
 });
});
