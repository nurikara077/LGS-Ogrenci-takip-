import {describe,expect,it} from 'vitest';
import {parseHomeworkPackageInput,parseHomeworkPackages,parseHomeworkPackageResult,parsePackageApproval,parsePackageApprovalResult} from '../utils/homeworkPackage';
import {parseAssignmentOptions} from '../utils/teacherSchoolAssignment';
const H='HIGH_SCHOOL' as const;
const key='12345678-1234-4234-8234-123456789012';
const target={recipientType:'CLASS',recipientId:'class',teacherId:'teacher',subjectId:'subject'};
const page={kind:'PAGE',resourceId:'book',startPage:1,endPage:5};
const topic={kind:'TOPIC',resourceId:'book',topicId:'topic',startPage:10,endPage:15};
const test={kind:'TEST',resourceId:'book',testSelections:[{resourceTestId:key,expectedRevision:1}]};
const p={requestId:key,target,studentIds:['s1','s2'],selectionMode:'SELECTED',title:'Weekly',taskDate:'2026-12-17',dueDate:'2026-12-24',parts:[page,topic,test,{kind:'QUESTIONS',amount:20},{kind:'MINUTES',amount:30},{kind:'FREE',instruction:'Read'}]};
const group={id:key,studentId:'s1',studentName:'Student',title:'Weekly',taskDate:p.taskDate,dueDate:p.dueDate,percent:75,completed:false,verified:false,canApprove:false,
 parts:[{taskId:'a',label:'Pages',position:1,percent:50,completed:false,verified:false},{taskId:'b',label:'Test',position:2,percent:100,completed:true,verified:false}]};
describe('advanced homework package contracts',()=>{
 it('validates and preserves all part kinds and sorts the current student roster',()=>{
  expect(parseHomeworkPackageInput({...p,studentIds:['s2','s1']})).toEqual(p);
  expect(parseHomeworkPackageInput({...p,target:{...target,recipientType:'STUDENT',recipientId:'s1'},selectionMode:'ALL',studentIds:['s1']}).parts).toHaveLength(6);
 });
 it('refuses overlap, repeated tests, duplicates, invalid dates, bounds and forged keys',()=>{
  for(const bad of [
   {...p,parts:[page,{...topic,startPage:5}]},{...p,parts:[page,page]},{...p,parts:[test,{...test,resourceId:'other'}]},
   {...p,parts:[{...page,endPage:0}]},{...p,parts:[{...test,testSelections:[]}]},{...p,parts:[{kind:'MINUTES',amount:1441}]},
   {...p,parts:[{kind:'TOPIC',resourceId:'book',startPage:1,endPage:2}]},{...p,studentIds:['s1','s1']},{...p,dueDate:'2026-02-30'},
   {...p,organizationId:'forged'},{...p,target:{...target,recipientType:'STUDENT',recipientId:'s1'}},{...p,parts:[]},
   {...p,studentIds:Array.from({length:100},(_,i)=>'s'+i)},
  ])expect(()=>parseHomeworkPackageInput(bad)).toThrow();
 });
 it('requires exact result counts and level',()=>{
  const parsed=parseHomeworkPackageInput(p),result={educationLevel:H,requestId:key,studentCount:2,partCount:6,createdCount:12,replayed:false};
  expect(parseHomeworkPackageResult(result,H,parsed)).toEqual(result);
  expect(()=>parseHomeworkPackageResult({...result,createdCount:11},H,parsed)).toThrow();
  expect(()=>parseHomeworkPackageResult({...result,educationLevel:'MIDDLE_SCHOOL'},H,parsed)).toThrow();
 });
 it('checks topic options against the selected book and page bounds',()=>{
  const options={educationLevel:H,recipients:[{id:'s1',name:'Student'}],books:[{id:'book',name:'Book',startPage:1,endPage:20}],tests:[],topics:[{id:'topic',name:'Topic',startPage:10,endPage:15}]};
  expect(parseAssignmentOptions(options,H,parseHomeworkPackageInput(p).target,'book')).toEqual(options);
  expect(()=>parseAssignmentOptions({...options,topics:[{...options.topics[0],endPage:21}]},H,parseHomeworkPackageInput(p).target,'book')).toThrow();
  expect(()=>parseAssignmentOptions(options,H,parseHomeworkPackageInput(p).target,null)).toThrow();
 });
 it('requires consistent percentages, progress, ownership, ordering and no duplicated child',()=>{
  const data={packageCount:1,packages:[group]};
  expect(parseHomeworkPackages(data,'s1')).toEqual(data);
  for(const changed of [{...group,percent:76},{...group,verified:true},{...group,canApprove:true},{...group,studentId:'other'},
   {...group,parts:[group.parts[0],{...group.parts[1],taskId:'a'}]},{...group,parts:[{...group.parts[0],percent:100},group.parts[1]]},
   {...group,parts:[group.parts[1],group.parts[0]]}])expect(()=>parseHomeworkPackages({packageCount:1,packages:[changed]},'s1')).toThrow();
  expect(()=>parseHomeworkPackages({...data,packageCount:2})).toThrow();
  const verified={...group,percent:100,completed:true,verified:true,parts:group.parts.map(x=>({...x,percent:100,completed:true,verified:true}))};
  expect(parseHomeworkPackages({packageCount:1,packages:[verified]}).packages[0].verified).toBe(true);
 });
 it('requires approval identity and valid approved counts',()=>{
  const req=parsePackageApproval({packageId:key,studentId:'s1'});
  expect(parsePackageApprovalResult({educationLevel:H,...req,partCount:2,approvedCount:2},H,req).approvedCount).toBe(2);
  expect(()=>parsePackageApproval({...req,approved:true})).toThrow();
  expect(()=>parsePackageApprovalResult({educationLevel:H,...req,partCount:2,approvedCount:3},H,req)).toThrow();
  expect(()=>parsePackageApprovalResult({educationLevel:H,...req,studentId:'other',partCount:2,approvedCount:2},H,req)).toThrow();
 });
});
