import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {buildExamStudentOptions,maskExamSchoolNumber,parseExamStudentOptions,selectableExamStudent,type ExamStudentIdentity} from '../utils/examStudentOptions';
import {ExamStudentSelectOptions} from '../components/admin/ExamStudentSelectOptions';

const base={name:'Deneme Adaş',gradeLevel:8,className:'8-A'};
const options=(students:ExamStudentIdentity[])=>new Map(buildExamStudentOptions(students).map(x=>[x.id,x]));

describe('227 scoped student labels and manual choice',()=>{
 it('separates names by verified class and branch without showing numbers unnecessarily',()=>{
  const map=options([{...base,id:'a',studentNumber:'9001'},{...base,id:'b',className:'8-B',studentNumber:'9002'}]);
  expect(map.get('a')).toEqual({id:'a',name:'Deneme Adaş',label:'Deneme Adaş · 8. sınıf · 8-A',ambiguous:false});
  expect(map.get('b')?.label).toBe('Deneme Adaş · 8. sınıf · 8-B');
 });
 it('masks only when needed, leaves original IDs intact, and normalizes Turkish same names',()=>{
  const map=options([{...base,id:'a',name:'Işık İnce',studentNumber:'9011'},{...base,id:'b',name:'IŞIK İNCE',studentNumber:'9022'}]);
  expect(map.get('a')?.label).toContain('Okul no: ••11');
  expect(map.get('b')?.label).toContain('Okul no: ••22');
  expect(map.get('a')?.ambiguous).toBe(false);expect(map.get('b')?.ambiguous).toBe(false);
  expect(maskExamSchoolNumber('12')).toBe('••2');
  expect(maskExamSchoolNumber('7')).toBeUndefined();expect(maskExamSchoolNumber('')).toBeUndefined();
  expect(JSON.stringify([...map.values()])).not.toMatch(/9011|9022/);
 });
 it('disables unresolved identical suffixes and missing numbers instead of inventing identities',()=>{
  const rows=[{...base,id:'a',studentNumber:'9011'},{...base,id:'b',studentNumber:'8011'},
   {...base,id:'c',studentNumber:null},{...base,id:'d',className:'8-C',studentNumber:'9012'}];
  const students=buildExamStudentOptions(rows);
  expect(students.filter(x=>x.ambiguous).map(x=>x.id).sort()).toEqual(['a','b','c']);
  expect(selectableExamStudent(students,'a')).toBeUndefined();
  expect(selectableExamStudent(students,'missing')).toBeUndefined();
  expect(selectableExamStudent(students,'d')?.id).toBe('d');
  const html=renderToStaticMarkup(<select><ExamStudentSelectOptions students={students}/></select>);
  expect(html.match(/disabled=""/g)).toHaveLength(3);
  expect(html).toContain('8-C');expect(html).toContain('Ayrıştırılamadı');
 });
 it('does not invent a class context and requires a differentiator for a name with unknown class',()=>{
  const map=options([{...base,id:'a'},{id:'b',name:base.name,studentNumber:'7'},{id:'c',name:'Tek aday'}]);
  expect(map.get('b')?.label).toContain('Sınıf/şube doğrulanamadı');
  expect(map.get('b')?.ambiguous).toBe(true);
  expect(map.get('c')?.ambiguous).toBe(false);
 });
 it('rejects incomplete and duplicate API candidate options',()=>{
  const valid=buildExamStudentOptions([{...base,id:'a'}]);
  expect(parseExamStudentOptions(valid)).toEqual(valid);
  expect(()=>parseExamStudentOptions([...valid,...valid])).toThrow();
  expect(()=>parseExamStudentOptions([{id:'a',name:'Sentetik'}])).toThrow();
  expect(()=>parseExamStudentOptions(null)).toThrow();
 });
});
