import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {ExamScoreTable} from '../components/common/ExamScoreTable';
import {examRecordedNet, examBreakdown, lgsSessionNets, parseExamSnapshot, type ExamResult, type ExamType} from '../utils/teacherSchoolExams';
import {compareGroups, rankSitting, rankDocumentPoints} from '../utils/schoolExamAnalytics';

const score = (section:string, correct:number, incorrect:number, questionCount:number) =>
  ({section,correct,incorrect,questionCount});
const cases: [ExamType, ExamResult['scores'], number, number, string][] = [
  ['LGS',[score('Türkçe',15,4,20),score('Matematik',12,4,20)],24.33,5,'LGS'],
  ['TYT',[score('TURKISH',32,4,40),score('SOCIAL',15,3,20),score('MATH',30,8,40),score('SCIENCE',14,5,20)],86,9,'TYT'],
  ['AYT',[score('MATH',30,6,40),score('SCIENCE',24,4,40)],51.5,16,'EA'],
  ['YDT',[score('LANGUAGE',58,15,80)],54.25,7,'DİL'],
];

for (const [examType,scores,net,blank,key] of cases) describe('199 '+examType,()=>{
  const result:ExamResult={id:'r',title:'Deneme',examDate:'2026-12-01',examType,scores};
  const row={studentId:'s',name:'S',classId:null,className:null,result};
  const level=examType==='LGS'?'MIDDLE_SCHOOL':'HIGH_SCHOOL';
  it('keeps document points separate in the snapshot, score table and ranking',()=>{
    const parse=(point:number)=>parseExamSnapshot({educationLevel:level,studentId:'s',resultCount:1,
      results:[{...result,lgsPoint:point,yksPoints:{[key]:point}}]},level,'s').results[0];
    for(const point of [0,412.34567,501]){
      const parsed=parse(point);
      expect(examRecordedNet(parsed)).toBe(net);
      expect(examBreakdown(examType,parsed.scores)).toMatchObject({net,blank});
      expect(examType==='LGS'?parsed.lgsPoint:parsed.yksPoints?.[key]).toBe(point>500?undefined:point);
      const html=renderToStaticMarkup(<ExamScoreTable type={examType} {...parsed}/>);
      expect(html).toContain(key+' belge puanı');
      expect(html).toContain('Netten hesaplanmaz');
      expect(html).not.toContain('501</dd>');
      const group=compareGroups([{...row,points:{[key]:point}}]).groups[0];
      const ranking=rankSitting(group.rows);
      expect(ranking[0].net).toBe(net);
      expect(rankDocumentPoints(ranking,key).map(r=>r.points)).toEqual(point>500?[]:[point]);
    }
  });
  it('excludes malformed scores from net, graph, document points and ranking',()=>{
    for(const bad of [[],[...scores,scores[0]],...[{correct:-1},{incorrect:1.5},{correct:100},{section:'UNKNOWN'}]
      .map(change=>[{...scores[0],...change},...scores.slice(1)])]){
      const invalid={...result,id:'bad',scores:bad};
      expect(examRecordedNet(invalid)).toBeNull();
      expect(examBreakdown(examType,bad).net).toBeNull();
      const html=renderToStaticMarkup(<ExamScoreTable type={examType} scores={bad} lgsPoint={412} yksPoints={{[key]:412}}/>);
      expect(html).toContain('Geçersiz '+examType+' sonucu');
      expect(html).not.toContain('belge puanı');
      const grouped=compareGroups([row,{...row,result:invalid,points:{[key]:412}}]);
      expect(grouped.excluded).toBe(1);
      expect(rankSitting(grouped.groups[0].rows).map(r=>r.net)).toEqual([net]);
    }
  });
});
it('199 preserves LGS thirds until the total and distinguishes missing TYT from optional AYT sections',()=>{
  expect(lgsSessionNets([cases[0][1]])).toMatchObject({verbal:13.67,numeric:10.67,total:24.33});
  expect(examBreakdown('TYT',cases[1][1].slice(1)).net).toBeNull();
  expect(examBreakdown('AYT',[score('MATH',0,4,40)])).toMatchObject({net:-1,blank:36});
  expect(examBreakdown('YDT',[score('LANGUAGE',0,0,40)]).net).toBeNull();
});
