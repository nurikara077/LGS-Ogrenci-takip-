import {describe,expect,it} from 'vitest';
import {studentStudyPeriods} from '../utils/studentStudyPeriods';

const row=(id:string,date:string,questions:number)=>({
  id,date,questions,minutes:10,startPage:null,endPage:null,subjectName:null,resourceName:null,
});
function totals(today:string,study:ReturnType<typeof row>[]){
  const p=studentStudyPeriods({today,study,studyCount:study.length});
  return [p.day,p.week,p.month,p.schoolYear].map(w=>w.questions);
}

describe('167 school calendar question totals',()=>{
  it('keeps August in the calendar week but outside the new school year',()=>{
    const rows=[row('f','2026-09-02',100),row('a','2026-09-01',4),row('b','2026-08-31',7),row('c','2026-08-30',8)];
    expect(totals('2026-09-01',rows)).toEqual([4,11,4,4]);
    expect(totals('2026-08-31',rows)).toEqual([7,7,15,15]);
  });
  it('does not reset the week or school year on January 1',()=>{
    const rows=[row('a','2027-01-01',2),row('b','2026-12-31',3),row('c','2026-12-28',5),row('d','2026-12-27',7),row('e','2026-09-01',11)];
    expect(totals('2027-01-01',rows)).toEqual([2,10,2,28]);
    expect(totals('2027-01-03',rows)).toEqual([0,10,2,28]);
    expect(totals('2027-01-04',rows)).toEqual([0,0,2,28]);
  });
  it('counts leap day once and keeps distinct equal records',()=>{
    const a=row('a','2028-02-29',6),b=row('b','2028-02-29',6);
    expect(totals('2028-02-29',[a,a,b])).toEqual([12,12,12,12]);
    expect(totals('2028-03-01',[a,a,b])).toEqual([0,12,0,12]);
  });
  it('reports partial windows when the cutoff touches their first day',()=>{
    const study=[row('a','2026-12-29',6),row('b','2026-12-28',7)];
    const p=studentStudyPeriods({today:'2026-12-29',study,studyCount:301});
    expect([p.day,p.week,p.month,p.schoolYear].map(w=>w.partial)).toEqual([false,true,true,true]);
    expect(p.dailyLabel).toBe('Bugün · 1 çalışma · 10 dk · 6 soru');
  });
  it('keeps empty windows at zero',()=>{
    expect(totals('2027-01-01',[])).toEqual([0,0,0,0]);
  });
});
