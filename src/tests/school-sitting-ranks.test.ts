import {describe,expect,it} from 'vitest';
import {compareGroups,rankDocumentPoints,rankSitting,type ExamAnalyticsRow} from '../utils/schoolExamAnalytics';

const row=(studentId:string,correct:number,incorrect=0):ExamAnalyticsRow=>({
 studentId,name:studentId,classId:null,className:null,
 result:{id:studentId,examType:'AYT',title:'A',examDate:'2026-12-01',scores:[{section:'MATH',questionCount:40,correct,incorrect}]}
});
describe('document standings',()=>{
 const eligible=(...rows:ExamAnalyticsRow[])=>rankSitting(compareGroups(rows).groups[0].rows);
 const pupil=(id:string,net:number,points?:Record<string,number>)=>({...row(id,net),points});
 for(const [type,key] of [['LGS','LGS'],['TYT','TYT'],['AYT','SAY'],['AYT','EA'],['AYT','SÖZ'],['YDT','DİL']] as const){
  it(key+' ranks exact points independently of nets',()=>{
   const pupils=[480,460,460,440].map((value,i)=>{
    const r=pupil(String(i),[10,13,14,16][i],{[key]:value});
    r.result.examType=type;
    const score=r.result.scores[0];
    if(type==='TYT')r.result.scores.push(
      {section:'TURKISH',questionCount:40,correct:0,incorrect:0},
      {section:'SOCIAL',questionCount:20,correct:0,incorrect:0},
      {section:'SCIENCE',questionCount:20,correct:0,incorrect:0}
    );
    if(type==='YDT')Object.assign(score,{section:'LANGUAGE',questionCount:80});
    if(type==='LGS')Object.assign(score,{section:'Matematik',questionCount:20});
    return r;
   });
   const net=eligible(...pupils);
   expect(rankDocumentPoints(net,key).map(x=>[x.row.studentId,x.rank])).toEqual([['0',1],['1',2],['2',2],['3',4]]);
   expect(net.map(x=>[x.row.studentId,x.rank])).toEqual([['3',1],['2',2],['1',3],['0',4]]);
  });
 }
 it('preserves net ties and ranks AYT tracks independently, including zero',()=>{
  const net=eligible(pupil('a',20,{EA:0,SAY:450}),pupil('b',20,{EA:500,SAY:449.99999}),pupil('c',17,{SÖZ:450}),pupil('d',15));
  expect(net.map(x=>x.rank)).toEqual([1,1,3,4]);
  const order=(key:string)=>rankDocumentPoints(net,key).map(x=>[x.row.studentId,x.rank]);
  expect(order('EA')).toEqual([['b',1],['a',2]]);
  expect(order('SAY')).toEqual([['a',1],['b',2]]);
  expect(order('SÖZ')).toEqual([['c',1]]);
  expect(order('TYT')).toEqual([]);
 });
 it('excludes a math-only TYT result even when document points exist',()=>{
  const incomplete=pupil('incomplete',16,{TYT:480});
  incomplete.result.examType='TYT';
  const comparison=compareGroups([incomplete]);
  expect(comparison.groups).toHaveLength(0);
  expect(comparison.excluded).toBe(1);
 });
 it('omits invalid points and duplicate attempts from point ranks',()=>{
  const net=eligible(pupil('a',13,{EA:460}),pupil('a',14,{EA:460}),pupil('b',20,{EA:501}),pupil('c',10,{EA:1.123456}),pupil('d',9,{EA:400}));
  expect(rankDocumentPoints(net,'EA').map(x=>[x.row.studentId,x.rank])).toEqual([['d',1]]);
  expect(net).toHaveLength(3);
 });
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
