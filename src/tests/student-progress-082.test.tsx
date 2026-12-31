import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {parseStudentProgress} from '../utils/studentSchoolPortal';
import {StudentProgress} from '../components/student/StudentProgress';

const empty={total:0,approved:0,open:0,overdue:0,review:0};
const weekly={total:4,approved:1,review:1,open:1,overdue:1};
const overall={total:600,approved:360,review:10,open:200,overdue:30};
const html=(week=weekly,all=overall)=>renderToStaticMarkup(
  <StudentProgress today="2027-01-01" progress={parseStudentProgress({weekly:week,overall:all},610)}/>
);

describe('weekly and overall student progress',()=>{
 it('counts only approvals and keeps the year-crossing week separate',()=>{
  const view=html();
  expect(view).toContain('28 Ara – 3 Oca');
  expect(view).toContain('1 / 4 ödev onaylandı');
  expect(view).toContain('360 / 600 ödev onaylandı');
  expect(view).toContain('%25');
  expect(view).toContain('%60');
  expect(view).toContain('Onay bekliyor <b>10</b>');
  expect(view).toContain('Geciken <b>30</b>');
  expect(view).toContain('Bekleyen <b>200</b>');
  expect(view.match(/role="progressbar"/g)).toHaveLength(2);
 });
 it('never substitutes the overall percentage for an empty week',()=>{
  expect(html(empty)).toContain('Bu dönemde ödev yok.');
  expect(html(empty).match(/role="progressbar"/g)).toHaveLength(1);
  expect(html(empty,empty)).not.toContain('progressbar');
  expect(html({...empty,total:1,review:1})).toContain('%0');
  expect(html({...empty,total:1,approved:1})).toContain('%100');
 });
 it('162 shows both parts of the legacy bar and names the approval rule',()=>{
  const view=html();
  expect(view).toContain('Yalnızca öğretmenin onayladığı ödevler ilerlemeye dahildir.');
  expect(view).toContain('arena-student-progress-complete" style="width:25%"');
  expect(view).toContain('arena-student-progress-incomplete" style="width:75%"');
  expect(view).toContain('aria-valuetext="360 / 600 · %60"');
  expect(view).toContain('Onaylanmayan <strong>240 · %40</strong>');
 });
 it('162 distinguishes no assignments from submissions awaiting approval',()=>{
  const none=html(empty,empty);
  expect(none.match(/Bu dönemde ödev yok/g)).toHaveLength(2);
  expect(none).not.toContain('%');
  const pending={...empty,total:2,review:2};
  const view=html(pending,pending);
  expect(view).not.toContain('Bu dönemde ödev yok');
  expect(view.match(/aria-valuetext="0 \/ 2 · %0"/g)).toHaveLength(2);
 });
 it('rejects double counting, impossible subsets and invalid totals',()=>{
  for(const bad of [{...weekly,total:3},{...weekly,open:-1},{...weekly,total:14,review:11}]){
   expect(()=>parseStudentProgress({weekly:bad,overall},610)).toThrow();
  }
  expect(()=>parseStudentProgress({weekly,overall},500)).toThrow();
 });
});
