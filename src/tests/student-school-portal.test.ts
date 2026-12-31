import {describe,it,expect} from 'vitest';
import {parseStudentPortalSnapshot,parseStudentPortalWrite,parseStudentWriteResult} from '../utils/studentSchoolPortal';
const id='11111111-1111-4111-8111-111111111111';
const snapshot={educationLevel:'HIGH_SCHOOL',studentId:'pupil',userId:'account',name:'Student',className:'9-A',today:'2026-12-17',taskCount:0,resourceCount:0,studyCount:0,tasks:[],resources:[],study:[],exams:{educationLevel:'HIGH_SCHOOL',studentId:'pupil',resultCount:0,results:[]}};
const input={requestId:id,operation:'TASK',taskId:'task',resourceId:null,questions:10,minutes:20,startPage:null,endPage:null,entry:null,notes:''};
describe('student school portal',()=>{
 it('automatically accepts a verified high school scope',()=>expect(parseStudentPortalSnapshot(snapshot,'account').educationLevel).toBe('HIGH_SCHOOL'));
 it('refuses another account or wrong level',()=>{expect(()=>parseStudentPortalSnapshot(snapshot,'other')).toThrow();expect(()=>parseStudentPortalSnapshot(snapshot,'account','MIDDLE_SCHOOL')).toThrow();});
 it('checks counts, nested exam scope, and locked task state',()=>{
  expect(()=>parseStudentPortalSnapshot({...snapshot,taskCount:1},'account')).toThrow();
  expect(()=>parseStudentPortalSnapshot({...snapshot,exams:{...snapshot.exams,studentId:'other'}},'account')).toThrow();
  expect(()=>parseStudentPortalSnapshot({...snapshot,taskCount:1,tasks:[{id:'t',title:null,subjectName:'Math',resourceName:null,kind:'FREE_TASK',taskDate:snapshot.today,dueDate:snapshot.today,status:'COMPLETED',verificationStatus:'VERIFIED',completed:true,canSubmit:true,startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,tests:[]}]},'account')).toThrow();
 });
 it('validates strict write input, identity cannot be supplied',()=>{
  expect(parseStudentPortalWrite(input).taskId).toBe('task');
  expect(()=>parseStudentPortalWrite({...input,studentId:'other'})).toThrow();
  expect(()=>parseStudentPortalWrite({...input,questions:-1})).toThrow();
  expect(()=>parseStudentPortalWrite({...input,minutes:1441})).toThrow();
  expect(()=>parseStudentPortalWrite({...input,startPage:2,endPage:1})).toThrow();
  expect(()=>parseStudentPortalWrite({...input,operation:'STUDY',taskId:null,resourceId:'book',questions:0,minutes:0})).toThrow();
 });
 it('only accepts explicit test score fields and matched receipts',()=>{
  const p=parseStudentPortalWrite({...input,operation:'TEST',questions:0,entry:{taskTestId:id,expectedRevision:0,correct:5,incorrect:2,blank:3}});
  expect(p.entry?.correct).toBe(5);
  expect(()=>parseStudentPortalWrite({...p,entry:{...p.entry,withdraw:true}})).toThrow();
  expect(parseStudentWriteResult({educationLevel:'HIGH_SCHOOL',requestId:id,taskId:'task',completed:true,replayed:false},'HIGH_SCHOOL',p).completed).toBe(true);
  expect(()=>parseStudentWriteResult({educationLevel:'MIDDLE_SCHOOL',requestId:id,taskId:'task',completed:true,replayed:false},'HIGH_SCHOOL',p)).toThrow();
 });
});

describe('student TYT isolation',()=>{
 const math={section:'MATH',correct:30,incorrect:8,questionCount:40};
 const partial={id:'bad',examType:'TYT',title:'Partial',examDate:'2026-12-30',scores:[math]};
 const full={...partial,id:'ok',scores:[math,{...math,section:'TURKISH'},...['SOCIAL','SCIENCE'].map(section=>({...math,section,correct:10,incorrect:2,questionCount:20}))]};
 const parse=(results:unknown[],resultCount=results.length)=>parseStudentPortalSnapshot({...snapshot,exams:{...snapshot.exams,resultCount,results}},'account');
 it('keeps complete results across server and browser parsing',()=>{
  const data=parse([partial,full,{...partial,id:'ayt',examType:'AYT'}]);
  expect(data.exams.results.map(x=>x.id)).toEqual(['ok','ayt']);
  expect(data.exams).toMatchObject({resultCount:3,incompleteTytCount:1});
  expect(parseStudentPortalSnapshot(data,'account')).toEqual(data);
 });
 it('does not turn missing sections into zero scores',()=>{
  expect(parse([partial]).exams.results).toEqual([]);
  expect(parse([{...partial,scores:[]}]).exams.results).toEqual([]);
 });
 it('still validates counts, duplicate ids, section values and other exam types',()=>{
  expect(()=>parse([partial],2)).toThrow();
  expect(()=>parse([partial,partial])).toThrow();
  expect(()=>parse([{...partial,scores:[{...math,correct:50}]}])).toThrow();
  expect(()=>parse([{...partial,examType:'YDT'}])).toThrow();
 });
});
