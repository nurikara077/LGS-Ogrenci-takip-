import {expect,it} from 'vitest';
import {subjectBreakdown} from '../components/student/StudentSubjectBreakdown';

const row=(id:string,subjectName:string|null,questions:number,minutes:number,score:string|null)=>({
  id,subjectName,questions,minutes,score,date:'2026-12-29',resourceName:null,startPage:null,endPage:null,
});

it('169 reconciles every subject against study rows and weights scores by test length',()=>{
  const records=[
    row('a','Fen',8,10,'Test 1 · D 7 · Y 1 · B 2'),
    row('b','Fen',20,25,'Test 2 · D 10 · Y 10 · B 0'),
    row('c','Fen',4,2,null),row('d','Türkçe',3,8,'Test 5 · D 0 · Y 3 · B 1'),
    row('e',null,0,7,null),
  ];
  const groups=subjectBreakdown(records);
  expect(groups[0]).toMatchObject({name:'Fen',questions:32,minutes:37,correct:17,measured:30});
  expect(groups[1]).toMatchObject({correct:0,measured:4});
  expect(groups[2]).toMatchObject({name:'Ders belirtilmemiş',minutes:7,measured:0});
  for(const key of ['questions','minutes'] as const){
    expect(groups.reduce((n,g)=>n+g[key],0)).toBe(records.reduce((n,r)=>n+r[key],0));
  }
  expect(groups.flatMap(g=>g.details.map(x=>x.record.id)).sort()).toEqual(['a','b','c','d','e']);
});

it('169 retains work with malformed or inconsistent scores without inventing accuracy',()=>{
  expect(subjectBreakdown([])).toEqual([]);
  expect(subjectBreakdown([row('a','Fen',12,7,'Test 2 · D 5 · Y 2 · B 5'),row('b','Fen',4,2,'D 4')])[0])
    .toMatchObject({questions:16,minutes:9,measured:0});
});
