import {describe,expect,it} from 'vitest';
import {compareGroups,rankSitting,type ExamAnalyticsRow} from '../utils/schoolExamAnalytics';

const row=(studentId:string,correct:number,incorrect=0):ExamAnalyticsRow=>({
 studentId,name:studentId,classId:null,className:null,
 result:{id:studentId,examType:'AYT',title:'A',examDate:'2026-12-01',scores:[{section:'MATH',questionCount:40,correct,incorrect}]}
});
describe('same-sitting standings',()=>{
 it('uses exact ties, competition ranking and unclamped net percentages',()=>{
  const group=compareGroups([row('b',21,4),row('a',20),row('c',0,4)]).groups[0];
  expect(rankSitting(group.rows).map(x=>[x.row.studentId,x.rank,x.net,x.rate])).toEqual([['a',1,20,50],['b',1,20,50],['c',3,-1,-2.5]]);
 });
 it('does not count both attempts by a pupil',()=>{
  const group=compareGroups([row('a',18),row('a',25),row('b',17)]).groups[0];
  expect(rankSitting(group.rows).map(x=>x.row.studentId)).toEqual(['b']);
 });
 it('separates different test sets',()=>{
  const science=row('b',25);science.result.scores[0].section='SCIENCE';
  expect(compareGroups([row('a',20),science]).groups).toHaveLength(2);
 });
});
