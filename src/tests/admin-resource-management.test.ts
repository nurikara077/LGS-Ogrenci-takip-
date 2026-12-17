import {describe,expect,it} from 'vitest';
import {parseResourceMutation,parseResourceDetail,parseResourceDetailInput} from '../utils/adminResourceManagement';
import {parseAdminMutation} from '../utils/adminSchoolManagement';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL',requestId='12345678-1234-4234-8234-123456789012',version='a'.repeat(64);
const book={requestId,operation:'CREATE_RESOURCE',name:'  Book  ',publisher:' Press ',gradeLevel:9,subjectId:'subject',totalPages:120,startPage:5,endPage:100};
const base={requestId,resourceId:'book',expectedVersion:version};
const tid='12345678-1234-4234-8234-123456789013';
const model={educationLevel:H,resourceId:'book',name:'Book',publisher:null,gradeLevel:9,subjectId:'subject',totalPages:100,startPage:5,endPage:100,version,
 units:[],unitCount:0,topics:[{id:'topic',name:'Topic',unitId:null,startPage:5,endPage:10}],topicCount:1,tests:[{id:tid,topicId:'topic',number:1,questions:10,startPage:5,endPage:6,state:'PUBLISHED',revision:1,evidence:'Verified source'}],testCount:1,
 targets:[{kind:'STUDENT',id:'student',name:'Student'}],targetCount:1,assignments:[],assignmentCount:0};
describe('school resource management',()=>{
 it('validates grade and bounded book pages and rejects extra keys',()=>{
  expect(parseAdminMutation(book)).toEqual({...book,name:'Book',publisher:'Press'});
  expect(()=>parseResourceMutation({...book,endPage:121})).toThrow();
  expect(()=>parseResourceMutation({...book,startPage:0})).toThrow();
  expect(()=>parseResourceMutation({...book,gradeLevel:13})).toThrow();
  expect(()=>parseResourceMutation({...book,organizationId:'fake'})).toThrow();
 });
 it('validates test revisions, paired pages and evidence before publishing',()=>{
  const test={...base,operation:'SAVE_RESOURCE_TEST',testId:null,expectedRevision:null,topicId:'topic',number:1,questions:10,startPage:null,endPage:null,state:'DRAFT',evidence:null};
  expect(parseResourceMutation(test)).toEqual(test);
  expect(()=>parseResourceMutation({...test,state:'PUBLISHED'})).toThrow();
  expect(()=>parseResourceMutation({...test,startPage:5})).toThrow();
  expect(()=>parseResourceMutation({...test,testId:tid})).toThrow();
  expect(parseResourceMutation({...test,testId:tid,expectedRevision:1,state:'PUBLISHED',evidence:'Source'}).operation).toBe('SAVE_RESOURCE_TEST');
 });
 it('validates scoped detail, unique targets and evidence',()=>{
  expect(parseResourceDetail(model,H,'book')).toEqual(model);
  expect(()=>parseResourceDetail(model,M,'book')).toThrow();
  expect(()=>parseResourceDetail({...model,gradeLevel:8},H,'book')).toThrow();
  expect(()=>parseResourceDetail({...model,tests:[{...model.tests[0],evidence:null}]},H,'book')).toThrow();
  expect(()=>parseResourceDetail({...model,targets:[model.targets[0],model.targets[0]],targetCount:2},H,'book')).toThrow();
  expect(()=>parseResourceDetailInput({resourceId:'book',actorId:'forged'})).toThrow();
 });
 it('requires exact resource version and assignment identity',()=>{
  expect(parseResourceMutation({...base,operation:'ASSIGN_RESOURCE',kind:'CLASS',targetId:'class'}).operation).toBe('ASSIGN_RESOURCE');
  expect(()=>parseResourceMutation({...base,expectedVersion:'old',operation:'ASSIGN_RESOURCE',kind:'CLASS',targetId:'class'})).toThrow();
  expect(()=>parseResourceMutation({...base,operation:'REVOKE_RESOURCE',kind:'CLASS',targetId:'class'})).toThrow();
 });
});
