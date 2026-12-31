import {expect,it} from 'vitest';
import {compareGroups,parseExamAnalyticsSnapshot,sittingBreakdown,type ExamAnalyticsRow} from '../utils/schoolExamAnalytics';

const classes=[
  {id:'a',name:'Mavi',gradeLevel:8,studentCount:4},
  {id:'b',name:'Yeşil',gradeLevel:8,studentCount:2},
  {id:'c',name:'Yıldız',gradeLevel:7,studentCount:2},
  {id:null,name:'Bireysel',studentCount:1},
];
function entry(id:string,classId:string|null,net:number):ExamAnalyticsRow{
  return {studentId:id,name:id,classId,className:classId?classes.find(c=>c.id===classId)!.name:null,
    result:{id,title:'A',examType:'LGS',examDate:'2026-12-01',scores:[
      {section:'Matematik',correct:Math.max(0,net),incorrect:Math.max(0,-3*net),questionCount:20},
    ]}};
}
const filter={examType:'LGS',from:'2026-12-01',to:'2026-12-31',classId:null,privateOnly:false} as const;
const rows=[entry('a1','a',12),entry('a2','a',0),entry('b1','b',12),entry('c1','c',16),entry('p',null,-1)];
const snapshot={filter,educationLevel:'MIDDLE_SCHOOL',classCount:4,classes,cohortCount:9,resultCount:5,rows};
const compare=(items:ExamAnalyticsRow[])=>compareGroups(items).groups[0].rows;

it('198 counts five participants rather than nine enrolled, including zero and negative nets',()=>{
  const parsed=parseExamAnalyticsSnapshot(snapshot,'MIDDLE_SCHOOL',filter);
  const api=parseExamAnalyticsSnapshot(parsed,'MIDDLE_SCHOOL',filter,'api');
  const data=sittingBreakdown(compare(api.rows),api.classes);
  expect(data.total).toEqual({participants:5,averageNet:7.8});
  expect(data.grades).toEqual([{grade:7,participants:1,averageNet:16},{grade:8,participants:3,averageNet:8}]);
  expect(data.sections.find(c=>c.id==='a')).toMatchObject({participants:2,averageNet:6});
  expect(data.ranking.map(r=>[r.row.studentId,r.rank,r.gradeRank,r.sectionRank])).toEqual([
    ['c1',1,1,1],['a1',2,1,1],['b1',2,1,1],['a2',4,3,2],['p',5,null,null],
  ]);
});

it('198 excludes all ambiguous attempts and invalid rows from every sitting denominator',()=>{
  const data=sittingBreakdown(compare([...rows,entry('b1','b',7),entry('a3','a',21)]),classes);
  expect(data.total).toEqual({participants:4,averageNet:6.75});
  expect(data.sections.some(c=>c.id==='b')).toBe(false);
  expect(data.grades.find(g=>g.grade===8)?.averageNet).toBe(6);
  expect(sittingBreakdown([],classes).total).toEqual({participants:0,averageNet:null});
});

it('198 keeps the filtered population isolated and does not guess missing grades',()=>{
  const data=sittingBreakdown(compare(rows.slice(0,2)),classes);
  expect(data.total.averageNet).toBe(6);
  expect(data.ranking.map(r=>r.rank)).toEqual([1,2]);
  const partial=sittingBreakdown(compare(rows),classes.slice(1));
  expect(partial.missingGrade).toBe(true);
  expect(partial.grades).toEqual([]);
  expect(partial.ranking.every(r=>r.gradeRank===null)).toBe(true);
  expect(partial.sections).toHaveLength(3);
  expect(()=>parseExamAnalyticsSnapshot({...snapshot,classes:classes.map(c=>({...c,gradeLevel:11}))},'MIDDLE_SCHOOL',filter)).toThrow();
});
