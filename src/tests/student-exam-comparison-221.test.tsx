import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {ExamProgress} from '../components/common/ExamProgress';
import type {ExamResult} from '../utils/teacherSchoolExams';

function lgs(title:string,day:number,math:number,science?:number,incorrect=0):ExamResult{
 const scores=[{section:'Matematik',correct:math,incorrect,questionCount:20}];
 if(science!==undefined)scores.push({section:'Fen Bilimleri',correct:science,incorrect:0,questionCount:20});
 return {id:title,title,examDate:'2026-12-'+day,examType:'LGS',scores};
}
function compare(...results:ExamResult[]){
 const html=renderToStaticMarkup(<ExamProgress results={results} studentComparison/>);
 return html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
}
it('221 shows a single result without inventing a prior score',()=>{
 const text=compare(lgs('İlk deneme',12,7));
 expect(text).toContain('İlk deneme');
 expect(text).toContain('Bu grupta tek sınav var');
 expect(text).not.toContain('Fark ');
});
it('221 keeps missing lessons and changed question counts out of the pair',()=>{
 const short=lgs('Kısa',29,3,4);
 short.scores[0].questionCount=10;
 const newer=lgs('Yeni',25,10,4);
 newer.scores.reverse();
 const text=compare(newer,lgs('Eksik',28,15),short,lgs('Eski',20,8,6),lgs('En eski',10,3,1));
 expect(text).toContain('Eski');
 expect(text).toContain('Yeni');
 expect(text).not.toMatch(/Eksik|Kısa|En eski/);
 expect(text).toContain('1 derste artış · 1 derste düşüş');
 expect(text).toContain('Matematik 8 10 +2');
 expect(text).toContain('Fen Bilimleri 6 4 -2');
});
it('221 preserves zero, negative nets and rounds only after subtraction',()=>{
 expect(compare(lgs('A',20,0,0,2),lgs('B',21,0,0,1))).toContain('Matematik -0,67 -0,33 +0,33');
 const text=compare(lgs('C',20,0,4),lgs('D',21,0,0));
 expect(text).toContain('Matematik 0 0 0');
 expect(text).toContain('Fen Bilimleri 4 0 -4');
});
it('221 compares two individual records on the same day without inferring their times',()=>{
 const text=compare(lgs('Mavi',21,5),lgs('Sarı',21,9));
 expect(text).toContain('Mavi');
 expect(text).toContain('Sarı');
 expect(text).toContain('saat bilgisi');
 expect(text).not.toMatch(/derste artış|derste düşüş/);
 expect(text).toContain('Matematik 9 5 -4');
});
it('221 selects the most recent pair by type, not the most numerous group',()=>{
 const exam=(type:'AYT'|'TYT',day:number,net:number):ExamResult=>({
  id:type+day,title:type+' Deneme '+day,examType:type,examDate:'2026-12-'+day,
  scores:(type==='TYT'?['TURKISH','SOCIAL','MATH','SCIENCE']:['MATH']).map(section=>({
   section,correct:net,incorrect:0,questionCount:['SOCIAL','SCIENCE'].includes(section)?20:40
  }))
 });
 const text=compare(exam('TYT',25,6),exam('AYT',21,10),exam('TYT',18,8),exam('AYT',26,12),exam('TYT',17,4));
 expect(text).toContain('AYT Deneme 21');
 expect(text).toContain('AYT Deneme 26');
 expect(text).not.toContain('TYT Deneme');
 expect(text).toContain('Matematik 10 12 +2');
});

it('221 uses the filtered list order for equal previous dates and keeps daily averages separate',()=>{
 const text=compare(lgs('Son',25,10),lgs('Listede ilk',21,6),lgs('Listede ikinci',21,2));
 expect(text).toContain('listedeki sıra');
 expect(text).toContain('Matematik 6 10 +4');
 expect(text).toContain('Matematik 4 10 +6');
});
