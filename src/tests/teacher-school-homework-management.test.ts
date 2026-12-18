import {describe,expect,it} from 'vitest';
import {parseHomeworkManagement,parseManagementInput,parseManagementDetailInput,parseManagementResult} from '../utils/teacherSchoolHomeworkManagement';
const H='HIGH_SCHOOL' as const;
const token='1'.repeat(32);
const base={educationLevel:H,id:'task-1',token,groupCount:2,isClass:true,className:'9-A',canEdit:true,canDelete:true,lockReason:null,title:'Review',taskType:'TEST_TARGET',
 taskDate:'2026-12-16',dueDate:'2026-12-20',targetQuestions:12,targetMinutes:null,startPage:null,endPage:null,studyCount:0,studyQuestions:0,studyMinutes:0,
 tests:[{id:'test-1',topicName:'Unit',testNumber:1,questionCount:12,completed:false,correct:null,incorrect:null,blank:null}]};
const edit={taskId:base.id,token,operation:'EDIT' as const,title:'Updated',taskDate:base.taskDate,dueDate:base.dueDate,targetQuestions:12,targetMinutes:null,startPage:null,endPage:null};
describe('scoped homework management contracts',()=>{
 it('parses a current class and completed test progress without modifying results',()=>{
  expect(parseHomeworkManagement(base,H,base.id)).toEqual(base);
  const done={...base,canDelete:false,canEdit:false,lockReason:'Locked',studyCount:1,studyQuestions:12,studyMinutes:15,
   tests:[{...base.tests[0],completed:true,correct:9,incorrect:2,blank:1}]};
  expect(parseHomeworkManagement(done,H,base.id)).toEqual(done);
  const unknown={...base,token:null,groupCount:0,canEdit:false,canDelete:false,lockReason:'Incomplete group'};
  expect(parseHomeworkManagement(unknown,H,base.id)).toEqual(unknown);
 });
 it('rejects wrong school, stale identity, inconsistent permissions or impossible results',()=>{
  expect(()=>parseHomeworkManagement(base,'MIDDLE_SCHOOL',base.id)).toThrow();
  expect(()=>parseHomeworkManagement(base,H,'wrong')).toThrow();
  for(const bad of [{...base,token:null},{...base,groupCount:0},{...base,isClass:false},{...base,canDelete:false},
    {...base,tests:[...base.tests,...base.tests]},{...base,tests:[{...base.tests[0],correct:12}]},
    {...base,tests:[{...base.tests[0],completed:true,correct:9,incorrect:0,blank:1}]}])
    expect(()=>parseHomeworkManagement(bad,H,base.id)).toThrow();
 });
 it('accepts only the exact editable fields and valid dates and revision token',()=>{
  expect(parseManagementDetailInput({taskId:base.id})).toEqual({taskId:base.id});
  expect(parseManagementInput(edit)).toEqual(edit);
  const del={taskId:base.id,token,operation:'DELETE' as const};
  expect(parseManagementInput(del)).toEqual(del);
  for(const bad of [{...edit,studentId:'forged'},{...edit,token:'bad'},{...edit,dueDate:'2026-12-15'},{...edit,taskDate:'2026-02-30'},
    {...edit,startPage:8,endPage:1},{...del,teacherId:'other'},{...edit,operation:'APPROVE'}])expect(()=>parseManagementInput(bad)).toThrow();
  expect(()=>parseManagementDetailInput({taskId:base.id,organizationId:'forged'})).toThrow();
 });
 it('checks exact mutation identity, level and operation',()=>{
  const result={educationLevel:H,id:base.id,operation:'EDIT',affectedCount:2};
  expect(parseManagementResult(result,H,edit)).toEqual(result);
  for(const bad of [{...result,id:'other'},{...result,educationLevel:'MIDDLE_SCHOOL'},{...result,operation:'DELETE'},{...result,affectedCount:0}])
    expect(()=>parseManagementResult(bad,H,edit)).toThrow();
 });
});
