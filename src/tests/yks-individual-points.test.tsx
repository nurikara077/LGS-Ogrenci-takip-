import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {ExamScoreTable} from '../components/common/ExamScoreTable';
import {parseExamSnapshot,YKS_SECTIONS,type YksType} from '../utils/teacherSchoolExams';

function render(examType:YksType,yksPoints:unknown){
 const scores=YKS_SECTIONS[examType].map(({key,questions})=>({section:key,questionCount:questions,correct:12,incorrect:4}));
 const exam={id:'e',title:'Deneme',examDate:'2026-12-01',examType,yksPoints,scores};
 const parse=(raw:unknown)=>parseExamSnapshot(raw,'HIGH_SCHOOL','student');
 const result=parse(parse({educationLevel:'HIGH_SCHOOL',studentId:'student',resultCount:1,results:[exam]})).results[0];
 return renderToStaticMarkup(<ExamScoreTable type={examType} scores={result.scores} yksPoints={result.yksPoints}/>);
}

it.each([['TYT','TYT'],['AYT','SAY'],['AYT','EA'],['AYT','SÖZ'],['YDT','DİL']] as const)('%s shows only its own %s point',(type,key)=>{
 const html=render(type,{[key]:412.34567,LGS:333});
 expect(html).toContain(key+' belge puanı</dt><dd class="tabular-nums">412,34567</dd>');
 expect(html).not.toContain('333');
});
it.each([null,undefined,[],{EA:501},{EA:-1},{EA:'420'},{EA:300.123456},{TYT:425}])('leaves missing or invalid AYT points blank (%j)',raw=>{
 const html=render('AYT',raw);
 expect(html.match(/<dd[^>]*><\/dd>/g)).toHaveLength(3);
 expect(html).toContain('>44</td>');
});
it('preserves zero, maximum and net alongside an invalid point',()=>{
 const html=render('AYT',{SAY:0,EA:501,SÖZ:500});
 expect(html).toContain('>0</dd>');
 expect(html).toContain('>500</dd>');
 expect(html).toMatch(/EA belge puanı<\/dt><dd[^>]*><\/dd>/);
 expect(html).toContain('>44</td>');
});
