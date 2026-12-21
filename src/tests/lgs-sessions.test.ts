import {describe,expect,it} from 'vitest';
import {examBreakdown,examRecordedNet,lgsSessionNets,type ExamResult} from '../utils/teacherSchoolExams';
import {individualExamGroups,rankSitting,summarizeComparison} from '../utils/schoolExamAnalytics';

const scores=['Türkçe','Sosyal Bilgiler','Din Kültürü ve Ahlak Bilgisi','İngilizce','Matematik','Fen Bilimleri']
  .map((section,i)=>({section,correct:[15,8,9,6,14,12][i],incorrect:[4,1,0,3,5,4][i],questionCount:[20,10,10,10,20,20][i]}));
const result:ExamResult={id:'a',examType:'LGS',examDate:'2026-12-21',title:'Deneme',scores};

describe('LGS sessions in detail and school reports',()=>{
  it('maps aliases by subject regardless of order',()=>{
    expect(lgsSessionNets([[...scores].reverse()])).toEqual({verbal:35.33,numeric:23,total:58.33,verbalQuestions:50,numericQuestions:40});
  });
  it('computes total from all answers before rounding sessions',()=>{
    const rows=scores.map((s,i)=>({...s,incorrect:i===4||i===0?1:0}));
    const item={...result,scores:rows};
    expect(lgsSessionNets([rows])).toMatchObject({verbal:37.67,numeric:25.67,total:63.33});
    expect(examRecordedNet(item)).toBe(63.33);
    expect(examBreakdown('LGS',rows).net).toBe(63.33);
    const group=individualExamGroups([item]).groups[0];
    expect(rankSitting(group.rows)[0].net).toBe(63.33);
    expect(summarizeComparison(group.rows).total.averageNet).toBe(63.33);
  });
  it('averages raw thirds across attempts',()=>{
    const one=[{...scores[0],correct:1,incorrect:1}];
    const two=[{...scores[0],correct:0,incorrect:0}];
    expect(lgsSessionNets([one,two])).toMatchObject({verbal:0.33,total:0.33,numeric:null});
  });
  it('distinguishes missing, zero and negative sessions on short tests',()=>{
    const math={...scores[4],questionCount:10,correct:0,incorrect:0};
    expect(lgsSessionNets([[math]])).toMatchObject({verbal:null,numeric:0,numericQuestions:10,total:0});
    expect(lgsSessionNets([[{...math,incorrect:1}]])?.numeric).toBe(-0.33);
  });
  it('preserves inferred bounds for legacy rows and never invents a bad net',()=>{
    expect(lgsSessionNets([scores.map(s=>({...s,questionCount:null}))])?.total).toBe(58.33);
    expect(lgsSessionNets([[{...scores[0],correct:21}]])).toBeNull();
    expect(lgsSessionNets([[scores[0],scores[0]]])).toBeNull();
    expect(lgsSessionNets([])).toBeNull();
  });
});
