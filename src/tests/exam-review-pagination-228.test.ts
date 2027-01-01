import {describe,it,expect} from 'vitest';
import {examReviewPage,paginateExamItems,searchExamCandidates} from '../utils/examReviewPagination';

describe('228 review pages preserve global row identity',()=>{
 const rows=Array.from({length:500},(_,i)=>({id:i,matchedStudentId:i%5===0?'s'+i:undefined,excluded:i%10===9,correct:1,correctionReason:''}));
 it('pages all 500 source rows without double counting or losing identity',()=>{
  const first=examReviewPage(rows,'all',0,true);
  expect(first.counts).toEqual({matched:100,unmatched:350,excluded:50});
  expect(first.total).toBe(500);expect(first.pageCount).toBe(20);expect(first.items).toHaveLength(25);
  const indices=Array.from({length:20},(_,i)=>examReviewPage(rows,'all',i,true).items.map(x=>x.rowIndex)).flat();
  expect([...indices].sort((a,b)=>a-b)).toEqual(rows.map(x=>x.id));
 });
 it('keeps source corrections across filter/page changes and clamps empty or shrinking pages',()=>{
  const row=examReviewPage(rows,'unmatched',1,true).items[0];
  const corrected=rows.map((r,i)=>i===row.rowIndex?{...r,correct:12,correctionReason:'Sentetik',matchedStudentId:'new'}:r);
  expect(examReviewPage(corrected,'unmatched',1,true).items.some(x=>x.row.id===row.row.id)).toBe(false);
  const matched=Array.from({length:5},(_,p)=>examReviewPage(corrected,'matched',p,true).items).flat().find(x=>x.row.id===row.row.id);
  expect(matched?.row).toMatchObject({correct:12,correctionReason:'Sentetik',matchedStudentId:'new'});
  expect(examReviewPage(corrected,'excluded',999).page).toBe(1);
  expect(examReviewPage([],'matched',4)).toMatchObject({total:0,start:0,end:0,page:0,pageCount:1});
  expect(paginateExamItems(rows,19).items[24].id).toBe(499);
 });
 it('shows at most 25 of 1,000 candidate options, matches Turkish spelling, and retains IDs',()=>{
  const candidates=Array.from({length:1000},(_,i)=>({id:'s'+i,label:'Aday '+String(i).padStart(4,'0')+' · 8-A'}));
  candidates[999].label='Işık İnce · 8-B';
  expect(searchExamCandidates(candidates,'',0)).toMatchObject({total:1000,pageCount:40,start:1,end:25});
  expect(searchExamCandidates(candidates,'',39).items).toHaveLength(25);
  expect(searchExamCandidates(candidates,'ISIK ince 8-b',0).items.map(x=>x.id)).toEqual(['s999']);
  expect(searchExamCandidates(candidates,'bulunmuyor',0).total).toBe(0);
 });
});
