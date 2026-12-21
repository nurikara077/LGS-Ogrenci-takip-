import {describe,it,expect} from 'vitest';
import {compareGroups,comparableResult,parseExamAnalyticsFilter,parseExamAnalyticsSnapshot,summarizeComparison,type ExamAnalyticsRow} from '../utils/schoolExamAnalytics';
import type {ExamResult} from '../utils/teacherSchoolExams';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const filter={examType:'AYT',from:'2026-11-01',to:'2026-12-31',classId:null,privateOnly:false} as const;
const result=(id:string,scores:ExamResult['scores'],examType:ExamResult['examType']='AYT'):ExamResult=>({id,examType,title:'Deneme',examDate:'2026-12-01',scores});
const math={section:'MATH',correct:20,incorrect:4,questionCount:40},science={section:'SCIENCE',correct:5,incorrect:4,questionCount:40};
const row=(id:string,studentId:string,scores:ExamResult['scores'],classId='c'):ExamAnalyticsRow=>({studentId,name:studentId,classId,className:classId,result:result(id,scores)});
const data={educationLevel:H,filter,classCount:1,classes:[{id:'c',name:'c',studentCount:2}],cohortCount:2,resultCount:1,rows:[row('r','p',[math])]};
describe('YKS document points through SQL, API and report',()=>{
 function report(examType:'TYT'|'AYT'|'YDT',points:unknown){
  const f={...filter,examType};
  const scores=examType==='AYT'?[math]:examType==='YDT'?[{...math,section:'LANGUAGE',questionCount:80}]:
   [math,{...science,questionCount:20},{...science,section:'SOCIAL',questionCount:20},{...math,section:'TURKISH'}];
  const input={...data,filter:f,rows:[{...data.rows[0],result:{...result('r',scores,examType),points,revision:'rev'}}]};
  const api=parseExamAnalyticsSnapshot(input,H,f);
  const output=parseExamAnalyticsSnapshot(JSON.parse(JSON.stringify(api)),H,f,'api');
  expect(output).toEqual(api);
  expect(output.invalidCount).toBe(0);
  expect(output.rows[0].revision).toBe('rev');
  expect(compareGroups(output.rows).groups[0].rows[0].metrics.net).toBe(examType==='TYT'?46:19);
  return output.rows[0];
 }
 for(const [type,key] of [['TYT','TYT'],['AYT','SAY'],['AYT','EA'],['AYT','SÖZ'],['YDT','DİL']] as const){
  it(key+' retains valid points and revision',()=>{
   for(const v of [0,0.00001,321.12345,499.99999,500]){
    const r=report(type,{[key]:v});
    expect(r.points).toEqual({[key]:v});
    expect(r.invalidPoints).toBeUndefined();
   }
  });
  it(key+' isolates malformed values without losing nets',()=>{
   for(const v of [-1,500.00001,321.123456,0.000001,'123',null,NaN,Infinity]){
    expect(report(type,{[key]:v})).toMatchObject({invalidPoints:true,points:{}});
   }
   expect(report(type,{[key]:0,LGS:300,[type==='AYT'?'TYT':'EA']:300})).toMatchObject({invalidPoints:true,points:{[key]:0}});
  });
 }
 it('preserves AYT siblings and handles malformed containers',()=>{
  expect(report('AYT',{SAY:0,EA:1.123456,SÖZ:500})).toMatchObject({invalidPoints:true,points:{SAY:0,SÖZ:500}});
  for(const p of [null,[],42])expect(report('AYT',p)).toMatchObject({invalidPoints:true,points:{}});
  expect(report('AYT',{}).invalidPoints).toBeUndefined();
 });
});
describe('school exam analytics',()=>{
 it('validates exact type, date span and selected filters',()=>{
  expect(parseExamAnalyticsFilter(filter,H)).toEqual(filter);
  expect(()=>parseExamAnalyticsFilter(filter,M)).toThrow();
  expect(()=>parseExamAnalyticsFilter({...filter,from:'2024-01-01'},H)).toThrow();
  expect(()=>parseExamAnalyticsFilter({...filter,actorId:'forged'},H)).toThrow();
  expect(()=>parseExamAnalyticsFilter({...filter,classId:'c',privateOnly:true},H)).toThrow();
 });
 it('checks response echo, class scope and complete bounded results',()=>{
  expect(parseExamAnalyticsSnapshot(data,H,filter).rows).toHaveLength(1);
  expect(()=>parseExamAnalyticsSnapshot({...data,educationLevel:M},H,filter)).toThrow();
  expect(()=>parseExamAnalyticsSnapshot({...data,rows:[row('r','p',[math],'foreign')]},H,filter)).toThrow();
  expect(()=>parseExamAnalyticsSnapshot({...data,resultCount:2},H,filter)).toThrow();
  expect(parseExamAnalyticsSnapshot({...data,resultCount:2001,rows:[]},H,filter).rows).toEqual([]);
 });
 it('preserves invalid legacy score exclusions across server/client parsing',()=>{
  const broken={...data,rows:[row('r','p',[{...math,correct:99}])]};
  const parsed=parseExamAnalyticsSnapshot(broken,H,filter);expect(parsed.invalidCount).toBe(1);expect(parsed.rows).toEqual([]);
  expect(parseExamAnalyticsSnapshot(parsed,H,filter)).toEqual(parsed);
 });
 it('separates AYT participation sets and does not zero-fill missing tests',()=>{
  const {groups}=compareGroups([row('1','p1',[math]),row('2','p2',[science,math]),row('3','p1',[{...math,correct:10}])]);
  expect(groups).toHaveLength(2);const g=groups.find(g=>g.questions===40)!;expect(g.rows).toHaveLength(2);
  const summary=summarizeComparison(g.rows);expect(summary.total).toEqual({attempts:2,students:1,averageNet:14});
  expect(summary.subjects[0]).toMatchObject({questions:40,averageNet:14,averageCorrect:15,averageIncorrect:4,averageBlank:21});
 });
 it('uses the LGS divisor, separates different question counts and refuses duplicate aliases',()=>{
  const s={section:'Matematik',correct:12,incorrect:3,questionCount:20};
  expect(comparableResult(result('1',[s],'LGS'))?.net).toBe(11);
  expect(comparableResult(result('2',[{...s,questionCount:15}],'LGS'))?.signature).not.toBe(comparableResult(result('1',[s],'LGS'))?.signature);
  expect(comparableResult(result('3',[s,{...s,section:'Math'}],'LGS'))).toBeNull();
  expect(comparableResult(result('4',[{...s,questionCount:null}],'LGS'))).toBeNull();
 });
});
