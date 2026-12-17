import {describe,expect,it} from 'vitest';
import {examNet,examRecordedNet,parseExamSnapshot,parseExamRoster,parseYksCreate,parseYksCreateResult,parseYksPastedRows} from '../utils/teacherSchoolExams';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const requestId='12345678-1234-4234-8234-123456789012';
const students=[{id:'s1',name:'İpek Yılmaz',studentNumber:'001',className:'11-A'},{id:'s2',name:'Ali Yılmaz',studentNumber:'002',className:'12-A'}];
const create={requestId,examType:'AYT',title:'Deneme',examDate:'2026-12-16',rows:[{studentId:'s1',expectedName:students[0].name,expectedNumber:'001',scores:[{section:'MATH',correct:20,incorrect:4}]}]};
const snapshot={educationLevel:H,studentId:'s1',resultCount:1,results:[{id:'r1',examType:'AYT',title:'Deneme',examDate:'2026-12-16',scores:[{section:'MATH',correct:20,incorrect:4,questionCount:40}]}]};
describe('school-specific exam results',()=>{
 it('uses three wrongs for LGS and four for YKS; partial AYT counts recorded tests only',()=>{
  expect(examNet('LGS',20,4)).toBe(18.67);expect(examNet('TYT',20,4)).toBe(19);
  expect(examRecordedNet(parseExamSnapshot(snapshot,H,'s1').results[0])).toBe(19);
 });
 it('rejects cross-level, cross-student, incorrect question counts and totals',()=>{
  expect(()=>parseExamSnapshot(snapshot,M,'s1')).toThrow();expect(()=>parseExamSnapshot(snapshot,H,'s2')).toThrow();
  expect(()=>parseExamSnapshot({...snapshot,resultCount:2},H,'s1')).toThrow();
  expect(()=>parseExamSnapshot({...snapshot,results:[{...snapshot.results[0],scores:[{...snapshot.results[0].scores[0],questionCount:20}]}]},H,'s1')).toThrow();
 });
 it('preserves LGS scores and only infers known valid question limits for missing legacy counts',()=>{
  const old={...snapshot,educationLevel:M,results:[{...snapshot.results[0],examType:'LGS',scores:[{section:'Matematik',correct:10,incorrect:3,questionCount:null},{section:'Other',correct:4,incorrect:2,questionCount:null}]}]};
  expect(parseExamSnapshot(old,M,'s1').results[0].scores.map(s=>s.questionCount)).toEqual([20,null]);
  expect(()=>parseExamSnapshot(old,H,'s1')).toThrow();
 });
 it('allows only explicit valid exam formats, complete TYT and no duplicate/bad sections',()=>{
  expect(parseYksCreate(create)).toEqual(create);
  expect(()=>parseYksCreate({...create,examType:'TYT'})).toThrow();
  expect(()=>parseYksCreate({...create,examType:'LGS'})).toThrow();
  const row=create.rows[0];
  expect(()=>parseYksCreate({...create,rows:[{...row,scores:[...row.scores,...row.scores]}]})).toThrow();
  expect(()=>parseYksCreate({...create,rows:[{...row,scores:[{section:'MATH',correct:40,incorrect:1}]}]})).toThrow();
  expect(()=>parseYksCreate({...create,rows:[row,row]})).toThrow();
  expect(()=>parseYksCreate({...create,examDate:'2026-02-31'})).toThrow();
  expect(()=>parseYksCreate({...create,actorId:'forged'})).toThrow();
 });
 it('matches both name and exact number, never guesses and preserves leading zeroes',()=>{
  const pasted='001\tİpek Yılmaz\t\t\t\t\t20\t4\t\t';
  expect(parseYksPastedRows(pasted,'AYT',students)).toEqual(create.rows);
  expect(()=>parseYksPastedRows(pasted.replace('001','1'),'AYT',students)).toThrow();
  expect(()=>parseYksPastedRows(pasted.replace('İpek','Ali'),'AYT',students)).toThrow();
  expect(()=>parseYksPastedRows(pasted+'\n'+pasted,'AYT',students)).toThrow();
  expect(()=>parseYksPastedRows(pasted,'AYT',[...students,{...students[0],id:'s3'}])).toThrow();
 });
 it('requires a matching roster and exact write response',()=>{
  expect(parseExamRoster({educationLevel:H,studentCount:2,students}).students).toEqual(students);
  expect(()=>parseExamRoster({educationLevel:M,studentCount:2,students})).toThrow();
  const result={educationLevel:H,requestId,createdCount:1,replayed:true};
  expect(parseYksCreateResult(result,parseYksCreate(create))).toEqual(result);
  expect(()=>parseYksCreateResult({...result,createdCount:2},parseYksCreate(create))).toThrow();
 });
});

it('accepts a UTF-8 CSV header and quoted fields while preserving student numbers',()=>{
 const roster=[{id:'s1',name:'İpek Kaya',studentNumber:'001',className:'12-A'}];
 expect(parseYksPastedRows('\uFEFFNo,Ad Soyad,Yabancı Dil D,Yabancı Dil Y\r\n001,"İpek Kaya",70,5','YDT',roster)).toEqual([{studentId:'s1',expectedName:'İpek Kaya',expectedNumber:'001',scores:[{section:'LANGUAGE',correct:70,incorrect:5}]}]);
 expect(()=>parseYksPastedRows('1,"İpek Kaya",70,5','YDT',roster)).toThrow();
});
