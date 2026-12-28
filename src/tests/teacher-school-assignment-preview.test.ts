import {describe,expect,it} from 'vitest';
import {forSelectedStudents,getAssignableTopicTests,MAX_ASSIGNMENT_TESTS,parseAssignmentInput,parseAssignmentOptionsInput,parseAssignmentOptions,parseAssignmentChoices,parseAssignmentResult} from '../utils/teacherSchoolAssignment';
const H='HIGH_SCHOOL' as const;
const target={recipientType:'CLASS' as const,recipientId:'class',teacherId:'teacher',subjectId:'subject'};
const student={...target,recipientType:'STUDENT' as const,recipientId:'s1'};
const key='12345678-1234-4234-8234-123456789012';
const input={target,studentIds:['s1','s2'],requestId:key,resourceId:'book',taskType:'PAGE_TARGET' as const,title:null,
 taskDate:'2026-12-16',dueDate:'2027-01-01',targetQuestions:null,targetMinutes:null,startPage:1,endPage:5,testSelections:[]};
const options={educationLevel:H,recipients:[{id:'s1',name:'Pupil 1'},{id:'s2',name:'Pupil 2'}],
 books:[{id:'book',name:'Assigned book',startPage:1,endPage:30}],tests:[{id:key,topicName:'Unit',number:1,questions:12,revision:1}]};
describe('scoped class and resource homework contracts',()=>{
 it('limits book history to authorized recipients and keeps the publisher',()=>{
  const book={...options.books[0],publisher:'Press',assignedStudentIds:['s1']};
  const parse=(b:typeof book)=>parseAssignmentOptions({...options,books:[b]},H,target,'book').books;
  expect(parse(book)).toEqual([book]);
  expect(()=>parse({...book,assignedStudentIds:['outside']})).toThrow();
 });
 it('validates class and individual page assignments and sorts the roster',()=>{
  expect(parseAssignmentInput({...input,studentIds:['s2','s1']})).toEqual(input);
  expect(parseAssignmentInput({...input,target:student,studentIds:['s1']}).studentIds).toEqual(['s1']);
 });
 it('requires an explicit class-only selected student mode',()=>{
  expect(parseAssignmentInput({...input,studentIds:['s2'],selectionMode:'SELECTED'})).toEqual({...input,studentIds:['s2'],selectionMode:'SELECTED'});
  expect(parseAssignmentInput({...input,selectionMode:'ALL'}).selectionMode).toBe('ALL');
  for(const bad of [{...input,selectionMode:'UNKNOWN'},{...input,selectionMode:null},{...input,selectionMode:'SELECTED',studentIds:[]},
    {...input,selectionMode:'SELECTED',studentIds:['s2','s2']},{...input,selectionMode:'SELECTED',target:student,studentIds:['s1']}])
    expect(()=>parseAssignmentInput(bad)).toThrow();
 });
 it('rejects duplicates, invalid student targets, mixed modes, and invalid dates/pages',()=>{
  for(const bad of [{...input,studentIds:['s1','s1']},{...input,target:student},{...input,resourceId:null},
    {...input,startPage:6},{...input,startPage:0},{...input,dueDate:'2026-02-30'},{...input,organizationId:'forged'},
    {...input,testSelections:[{resourceTestId:key,expectedRevision:1}]}])expect(()=>parseAssignmentInput(bad)).toThrow();
 });
 it('accepts published test revision selections but not duplicates or mixed page fields',()=>{
  const test={...input,taskType:'TEST_TARGET',startPage:null,endPage:null,testSelections:[{resourceTestId:key,expectedRevision:1}]};
  expect(parseAssignmentInput(test).testSelections).toEqual(test.testSelections);
  expect(()=>parseAssignmentInput({...test,testSelections:[]})).toThrow();
  expect(()=>parseAssignmentInput({...test,testSelections:[...test.testSelections,...test.testSelections]})).toThrow();
  expect(()=>parseAssignmentInput({...test,startPage:1})).toThrow();
 });
 it('uses only the selected topic and prevents assigning closed or oversized topics',()=>{
  const twoTests=[...options.tests,{...options.tests[0],id:'12345678-1234-4234-8234-123456789013',number:2}];
  const classTopics=[
   {id:'topic-1',name:'Unit',unitName:'First unit',assigned:false,tests:twoTests},
   {id:'topic-2',name:'Unit',unitName:'Second unit',assigned:true,tests:options.tests},
   {id:'topic-3',name:'Empty unit',unitName:null,assigned:false,tests:[]},
  ];
  const result=parseAssignmentOptions({...options,classTopics},H,target,'book');
  expect(result.classTopics).toEqual(classTopics);
  expect(getAssignableTopicTests(result.classTopics?.[0])).toEqual(twoTests);
  expect(getAssignableTopicTests(result.classTopics?.[1])).toEqual([]);
  expect(getAssignableTopicTests(result.classTopics?.[2])).toEqual([]);
  expect(getAssignableTopicTests({...classTopics[0],tests:Array(MAX_ASSIGNMENT_TESTS+1).fill(twoTests[0])})).toHaveLength(MAX_ASSIGNMENT_TESTS+1);
  expect(getAssignableTopicTests({...classTopics[0],tests:[{...twoTests[0],remaining:0},{...twoTests[1],remaining:1}]})).toEqual([{...twoTests[1],remaining:1}]);
  expect(()=>parseAssignmentOptions({...options,tests:[],classTopics},H,target,null)).toThrow();
  expect(parseAssignmentOptions({...options,recipients:[options.recipients[0]],classTopics},H,student,'book').classTopics).toEqual(classTopics);
 });
 it('accepts a topic for a class or one authorized pupil and validates control dates',()=>{
  const payload={...input,topicId:'topic-1',taskType:'TEST_TARGET',startPage:null,endPage:null,
   testSelections:[{resourceTestId:key,expectedRevision:1}]};
  expect(parseAssignmentInput(payload)).toEqual(payload);
  expect(parseAssignmentInput({...payload,selectionMode:'SELECTED',studentIds:['s2']}).studentIds).toEqual(['s2']);
  expect(()=>parseAssignmentInput({...payload,target:student,selectionMode:'SELECTED',studentIds:['s1']})).toThrow();
  const single={...payload,target:student,studentIds:['s1'],controlDate:'2027-01-03'};
  expect(parseAssignmentInput(single).controlDate).toBe('2027-01-03');
  expect(()=>parseAssignmentInput({...single,studentIds:['s2']})).toThrow();
  expect(()=>parseAssignmentInput({...single,controlDate:'2026-12-30'})).toThrow();
  expect(()=>parseAssignmentInput({...input,controlDate:'2027-01-03'})).toThrow();
  expect(()=>parseAssignmentInput({...input,topicId:'topic-1'})).toThrow();
 });
 it('only accepts simple tasks through class creation',()=>{
  const free={...input,taskType:'FREE_TASK',resourceId:null,startPage:null,endPage:null,title:'Review'};
  expect(parseAssignmentInput(free).taskType).toBe('FREE_TASK');
  expect(()=>parseAssignmentInput({...free,target:student,studentIds:['s1']})).toThrow();
 });
 it('rejects wrong level, forged option targets, and inconsistent books',()=>{
  expect(parseAssignmentOptions(options,H,target,'book')).toEqual(options);
  expect(()=>parseAssignmentOptions(options,'MIDDLE_SCHOOL',target,'book')).toThrow();
  expect(()=>parseAssignmentOptions(options,H,student,'book')).toThrow();
  expect(()=>parseAssignmentOptions(options,H,target,'other')).toThrow();
  expect(()=>parseAssignmentOptions(options,H,target,null)).toThrow();
  expect(()=>parseAssignmentOptionsInput({target:{...target,actor:'forged'},resourceId:null})).toThrow();
  expect(parseAssignmentChoices({educationLevel:H,targets:[{...target,name:'9-A',subjectName:'Math'}]},H)).toHaveLength(1);
 });
 it('reports only students who still needed a selected topic test',()=>{
  const part={educationLevel:H,requestId:key,studentCount:1,createdCount:1,replayed:false};
  const topic=parseAssignmentInput({...input,topicId:'unit',taskType:'TEST_TARGET',startPage:null,endPage:null,testSelections:[{resourceTestId:key,expectedRevision:1}]});
  expect(parseAssignmentResult(part,H,topic)).toEqual(part);
  expect(()=>parseAssignmentResult(part,H,input)).toThrow();
  for(const n of [0,3])expect(()=>parseAssignmentResult({...part,createdCount:n,studentCount:n},H,topic)).toThrow();
 });
 it('never acknowledges partial or wrong-school writes',()=>{
  const result={educationLevel:H,requestId:key,studentCount:2,createdCount:2,replayed:false};
  expect(parseAssignmentResult(result,H,input)).toEqual(result);
  expect(()=>parseAssignmentResult({...result,createdCount:1},H,input)).toThrow();
  expect(()=>parseAssignmentResult({...result,educationLevel:'MIDDLE_SCHOOL'},H,input)).toThrow();
 });
});

it('locks covered topics and counts only missing tests for selected recipients',()=>{
 const topic={id:'u',name:'Unit',unitName:null,assigned:false,
  tests:[{...options.tests[0],remaining:1,missingStudentIds:['s2']}]};
 const catalogue=parseAssignmentOptions({...options,classTopics:[topic]},H,target,'book').classTopics!;
 expect(forSelectedStudents(catalogue,['s1'])[0].assigned).toBe(true);
 expect(forSelectedStudents(catalogue,['s2'])[0].tests[0].remaining).toBe(1);
 expect(forSelectedStudents(catalogue,['s1','s2'])[0].tests[0].remaining).toBe(1);
 expect(forSelectedStudents(catalogue,[])[0].assigned).toBe(true);
 expect(forSelectedStudents([{...topic,tests:[{...topic.tests[0],missingStudentIds:[],remaining:0}]}],['s2'])[0].assigned).toBe(true);
 for(const ids of [['unknown'],['s2','s2'],[]]){
  const invalid={...topic,tests:[{...topic.tests[0],missingStudentIds:ids}]};
  expect(()=>parseAssignmentOptions({...options,classTopics:[invalid]},H,target,'book')).toThrow();
 }
});
