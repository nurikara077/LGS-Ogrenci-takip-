import {describe,it,expect} from 'vitest';
import {filterAssignmentBooks,foldAssignmentBookSearch} from '../utils/assignmentBookSearch';
import type {AssignmentBook} from '../utils/teacherSchoolAssignment';

const base={startPage:1,endPage:80};
const books:AssignmentBook[]=[
 {...base,id:'a',name:'Işık Matematik 8',publisher:'İz Yayınları',assignedStudentIds:['s1']},
 {...base,id:'b',name:'Işık Matematik 8 Plus',publisher:'Örnek Yayınları'},
 {...base,id:'c',name:'İleri Geometri',publisher:'Işın Akademi'},
 {...base,id:'d',name:'Çözüm Fen',publisher:null},
 {...base,id:'e',name:'Geometri',publisher:'İz Yayınları'},
];
const ids=(q:string,allowed=books)=>filterAssignmentBooks(allowed,q).map(b=>b.id);

describe('226 scoped assignment book search',()=>{
 it('allows Turkish upper/lower and plain keyboard variants',()=>{
  for(const q of ['IŞIK','ışık','işik','İŞIK','ISIK','isik','  Işık '])expect(ids(q)).toEqual(['a','b']);
  expect(ids('İLERİ')).toEqual(['c']);expect(ids('ileri')).toEqual(['c']);
  expect(foldAssignmentBookSearch('I\u0307Z')).toBe('iz');
  expect(ids('cozum')).toEqual(['d']);
 });
 it('searches publishers and matches words across title and publisher',()=>{
  expect(ids('iz yayınları')).toEqual(['a','e']);
  expect(ids('matematik    örnek')).toEqual(['b']);
  expect(ids('ISIN akademi')).toEqual(['c']);
  expect(ids('ışık iz')).toEqual(['a']);
 });
 it('retains IDs, original order, history and similar but distinct editions',()=>{
  expect(ids('Matematik 8')).toEqual(['a','b']);
  expect(ids('Plus')).toEqual(['b']);
  expect(filterAssignmentBooks(books,'iz ışık')[0]).toBe(books[0]);
  expect(books[0].assignedStudentIds).toEqual(['s1']);
 });
 it('returns only supplied authorized choices, clearing restores those choices alone',()=>{
  const scoped=books.filter(b=>b.id==='b'||b.id==='d');
  expect(ids('iz',scoped)).toEqual([]);
  expect(ids('ıŞIK',scoped)).toEqual(['b']);
  expect(ids('',scoped)).toEqual(['b','d']);
  expect(ids('  ',scoped)).toEqual(['b','d']);
  expect(ids('yayınevi belirtilmemiş')).toEqual([]);
  expect(ids('not found')).toEqual([]);
  expect(ids('ışık',[])).toEqual([]);
 });
});
