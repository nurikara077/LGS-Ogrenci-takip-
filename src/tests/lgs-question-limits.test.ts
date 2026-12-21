import {describe,expect,it} from 'vitest';
import {examBreakdown,examRecordedNet,parseExamSnapshot,type ExamResult} from '../utils/teacherSchoolExams';
import {comparableResult,individualExamGroups,summarizeComparison} from '../utils/schoolExamAnalytics';

const level='MIDDLE_SCHOOL';
const make=(section:string,correct:number,incorrect:number,questionCount:number|null):ExamResult=>({
  id:'sample',examType:'LGS',title:'Deneme',examDate:'2026-12-21',scores:[{section,correct,incorrect,questionCount}],
});

describe('LGS question limits across school panels',()=>{
  it.each([['Türkçe',20],['Sosyal Bilgiler',10],['Din Kültürü ve Ahlak Bilgisi',10],
    ['İngilizce',10],['Matematik',20],['Fen Bilimleri',20]] as const)('checks %s at and beyond its limit',(section,max)=>{
    const valid=make(section,max-1,1,null);
    expect(examBreakdown('LGS',valid.scores).blank).toBe(0);
    expect(examRecordedNet(valid)).not.toBeNull();
    for(const count of [null,max,max+1]){
      const bad=make(section,max,1,count);
      expect(examRecordedNet(bad)).toBeNull();
      expect(examBreakdown('LGS',bad.scores)).toMatchObject({net:null,blank:null,rows:[]});
      expect(comparableResult(bad)).toBeNull();
    }
  });
  it('isolates invalid records without hiding valid neighbours or changing the source',()=>{
    const results=[make('Türkçe',15,4,null),make('Türkçe',15,4,12),make('Türkçe',12,2,25),
      make('Türkçe',20,1,null),make('Türkçe',0,0,0)].map((r,i)=>({...r,id:String(i)}));
    const snapshot={educationLevel:level,studentId:'s',resultCount:results.length,results};
    const parsed=parseExamSnapshot(parseExamSnapshot(snapshot,level,'s'),level,'s');
    expect(parsed.results.map(examRecordedNet)).toEqual([13.67,null,null,null,null]);
    expect(results[0].scores[0].questionCount).toBeNull();
    const {groups,excluded}=individualExamGroups(parsed.results);
    expect(excluded).toBe(4);
    expect(groups).toHaveLength(1);
    expect(summarizeComparison(groups[0].rows).total).toMatchObject({attempts:1,averageNet:13.67});
  });
  it('allows a shorter test and rejects duplicate aliases or unknown subjects',()=>{
    const short=make('Matematik',12,3,15);
    expect(examRecordedNet(short)).toBe(11);
    expect(comparableResult(short)?.questions).toBe(15);
    expect(examRecordedNet({...short,scores:[...short.scores,...make('Math',2,0,20).scores]})).toBeNull();
    expect(examRecordedNet(make('Other',5,0,null))).toBeNull();
  });
});
