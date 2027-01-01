import {describe,expect,it} from 'vitest';
import type {HomeworkRow,HomeworkSnapshot} from '../utils/teacherSchoolHomework';
import {countHomeworkRows,homeworkListScope,homeworkState,homeworkStatusLabel,HOMEWORK_FILTERS} from '../utils/teacherSchoolHomeworkStatus';

const today='2027-01-01',past='2026-12-31',future='2027-01-02';
const row=(id:string,patch:Partial<HomeworkRow>={}):HomeworkRow=>({
 id,studentId:'a',studentName:'Işıl',subjectName:'Matematik',resourceName:null,title:id,taskType:'FREE_TASK',
 taskDate:past,dueDate:today,status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,
 targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,...patch
});
const tasks=[
 row('approved',{isCompleted:true,status:'COMPLETED',verificationStatus:'VERIFIED'}),
 row('direct-approved',{verificationStatus:'VERIFIED',dueDate:past}),
 row('review',{isCompleted:true,status:'COMPLETED'}),
 row('late-review',{status:'LATE_COMPLETED',dueDate:past}),
 row('legacy-review',{status:'COMPLETED'}),
 row('rejected-past',{isCompleted:true,status:'COMPLETED',verificationStatus:'REJECTED',dueDate:past}),
 row('rejected-today',{verificationStatus:'REJECTED'}),
 row('today'),row('overdue',{dueDate:past}),row('future',{dueDate:future,studentId:'b',studentName:'Can'})
];
const snapshot=(rows:HomeworkRow[]=tasks):HomeworkSnapshot=>({educationLevel:'MIDDLE_SCHOOL',tasks:rows,taskCount:rows.length,
 activeCount:0,overdueCount:0,pendingCount:0,targetCount:0,targets:[],packageCount:1,packages:[{
  id:'12345678-1234-4234-8234-123456789012',studentId:'a',studentName:'Işıl',title:'İleri paket',taskDate:past,dueDate:today,
  percent:66,completed:false,verified:false,canApprove:false,parts:[
   {taskId:'review',label:'A',position:1,percent:100,completed:true,verified:false},
   {taskId:'rejected-past',label:'B',position:2,percent:100,completed:true,verified:false},
   {taskId:'today',label:'C',position:3,percent:0,completed:false,verified:false}
  ]
 }]});

describe('225 scoped homework status reconciliation',()=>{
 it('matches the weekly student detail buckets, with rejected submissions not counted as accepted',()=>{
  expect(tasks.map(homeworkState)).toEqual(['VERIFIED','VERIFIED','PENDING','PENDING','PENDING','REJECTED','REJECTED','OPEN','OPEN','OPEN']);
  expect(countHomeworkRows(tasks,today)).toEqual({ALL:10,WAITING:5,ACTIVE:3,OVERDUE:2,DELIVERED:5,PENDING:3,VERIFIED:2,REJECTED:2});
 });
 it('uses the identical predicate for the counter and list, keeping the response order',()=>{
  for(const filter of HOMEWORK_FILTERS){
   const {counts,rows}=homeworkListScope(snapshot(),'IŞIL',filter,today);
   expect(rows).toHaveLength(counts[filter]);
   expect(rows.map(t=>tasks.indexOf(t))).toEqual(rows.map(t=>tasks.indexOf(t)).sort((a,b)=>a-b));
   expect(rows.every(t=>t.studentId==='a')).toBe(true);
   expect(counts.DELIVERED).toBe(counts.PENDING+counts.VERIFIED);
   expect(counts.WAITING).toBe(counts.ACTIVE+counts.OVERDUE);
  }
 });
 it('recognizes today, late delivery, rejected and direct approval without mixing them',()=>{
  expect(homeworkStatusLabel(tasks[1],today)).toBe('Onaylandı');
  expect(homeworkStatusLabel(tasks[3],today)).toBe('Kontrol bekliyor');
  expect(homeworkStatusLabel(tasks[5],today)).toBe('Reddedildi · Gecikti');
  expect(homeworkStatusLabel(tasks[6],today)).toBe('Reddedildi · Yeniden teslim bekliyor');
  expect(homeworkStatusLabel(tasks[7],today)).toBe('Aktif');
 });
 it('shows a mixed package for the matching part in each status without counting it again',()=>{
  for(const filter of ['PENDING','REJECTED','ACTIVE','OVERDUE','DELIVERED'] as const){
   const scope=homeworkListScope(snapshot(),'İLERİ PAKET',filter,today);
   expect(scope.packageRows).toHaveLength(1);
   expect(scope.rows).toHaveLength(scope.counts[filter]);
   expect(scope.counts.ALL).toBe(3);
  }
  expect(homeworkListScope(snapshot(),'İLERİ PAKET','VERIFIED',today).packageRows).toEqual([]);
 });
 it('retains accessible package management in All even when a part is beyond the row limit',()=>{
  const limited=snapshot([row('other')]);limited.taskCount=501;
  expect(homeworkListScope(limited,'','ALL',today).counts.ALL).toBe(1);
  expect(homeworkListScope(limited,'','ALL',today).packageRows).toHaveLength(1);
  expect(homeworkListScope(limited,'','PENDING',today).packageRows).toEqual([]);
 });
 it('reports a real zero for an empty verified result or search',()=>{
  expect(homeworkListScope(null,'','ALL',today).counts.ALL).toBe(0);
  const scope=homeworkListScope(snapshot(),'missing','ALL',today);
  expect(scope.rows).toEqual([]);expect(scope.packageRows).toEqual([]);
  expect(Object.values(scope.counts).every(n=>n===0)).toBe(true);
 });
});
