import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {ExamScoreTable} from '../components/common/ExamScoreTable';
import {parseExamSnapshot} from '../utils/teacherSchoolExams';

const level='MIDDLE_SCHOOL';
function render(lgsPoint:unknown, correct=12) {
  const exam={id:'e',title:'LGS',examDate:'2026-12-01',examType:'LGS',lgsPoint,
    scores:[{section:'Matematik',questionCount:20,correct,incorrect:3}]};
  const parse=(raw:unknown)=>parseExamSnapshot(raw,level,'student');
  const result=parse(parse({educationLevel:level,studentId:'student',resultCount:1,results:[exam]})).results[0];
  return renderToStaticMarkup(<ExamScoreTable type={result.examType} scores={result.scores} lgsPoint={result.lgsPoint}/>);
}

describe('individual LGS document point',()=>{
  it.each([[0,'0'],[412.34567,'412,34567'],[500,'500']] as const)('shows %s with Turkish formatting',(value,text)=>{
    expect(render(value)).toContain('>'+text+'</dd>');
  });
  it.each([undefined,null,'400',-1,501,123.456789])('leaves %s blank and preserves net',value=>{
    const html=render(value);
    expect(html).toContain('LGS belge puanı');
    expect(html).toMatch(/<dd[^>]*><\/dd>/);
    expect(html).toContain('>11</td>');
  });
  it('does not show a point for invalid scores',()=>{
    expect(render(412.34567,21)).not.toContain('LGS belge puanı');
  });
});
