import {existsSync, readdirSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect, it} from 'vitest';
import {dailyExamProgress, individualExamGroups} from '../utils/schoolExamAnalytics';
import type {ExamResult} from '../utils/teacherSchoolExams';

function exam(id:string, day:string, math:number, science?:number, incorrect=0):ExamResult {
  const scores = [{section:'Matematik', correct:math, incorrect, questionCount:20}];
  if (science !== undefined) scores.push({section:'Fen Bilimleri', correct:science, incorrect:0, questionCount:20});
  return {id, title:id, examType:'LGS', examDate:'2026-12-'+day, scores};
}
const results = [
  exam('last','28',10,5), exam('missing','24',0), exam('first','01',6,6),
  exam('invalid','26',21,4), exam('second','15',8,8),
  {...exam('same-day','15',10,6), scores:exam('same-day','15',10,6).scores.reverse()},
];

it('compares the two latest eligible dates and preserves the first day',()=>{
  const {groups, excluded}=individualExamGroups(results);
  expect(excluded).toBe(1);
  expect(groups).toHaveLength(2);
  const {days,fromFirst,fromPrevious}=dailyExamProgress(groups[0].rows);
  expect(days.map(d=>[d.date,d.net])).toEqual([['2026-12-01',12],['2026-12-15',16],['2026-12-28',15]]);
  expect(days.map(d=>d.scores.map(s=>s.net))).toEqual([[6,6],[9,7],[10,5]]);
  expect([fromFirst,fromPrevious]).toEqual([3,-1]);
  const single=dailyExamProgress(groups[1].rows);
  expect(single.days[0].net).toBe(0);
  expect(single.fromPrevious).toBeNull();
  expect(single.fromFirst).toBeNull();
});

it('rounds after subtraction and keeps negative values',()=>{
  const group=individualExamGroups([exam('a','01',0,0,2),exam('b','02',0,0,1)]).groups[0];
  expect(dailyExamProgress(group.rows).fromPrevious).toBe(0.33);
});

it('does not mix question counts, types or invalid results',()=>{
  const short=exam('short','23',4);
  short.scores[0].questionCount=10;
  const ayt:ExamResult={...exam('ayt','26',1),examType:'AYT',
    scores:[{section:'MATH',correct:1,incorrect:0,questionCount:40}]};
  expect(individualExamGroups([...results,short,ayt]).groups).toHaveLength(4);
  expect(individualExamGroups([exam('bad','20',25)]).groups).toHaveLength(0);
});

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
it.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('switches chart subjects and resets comparison on group change',async()=>{
  const bundle=await build({stdin:{contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {ExamProgress} from './src/components/common/ExamProgress';
    createRoot(document.getElementById('root')).render(<ExamProgress results={${JSON.stringify(results)}}/>);
  `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'}});
  const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
  try {
    const page=await browser.newPage();
    const errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.abort());
    await page.setContent('<!doctype html><html lang="tr"><body><div id="root"></div></body></html>');
    if(process.env.EXAM_CSS_197){
      for(const name of readdirSync('dist/assets').filter(n=>n.endsWith('.css')))
        await page.addStyleTag({path:'dist/assets/'+name});
    }
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.getByText('15.12.2026 → 28.12.2026').waitFor();
    expect(await page.locator('strong').allTextContents()).toEqual(['15','+3','-1']);
    await page.locator('summary').click();
    const values=()=>page.locator('details tbody td:last-child').allTextContents();
    expect(await values()).toEqual(['12','16','15']);
    for(const [key,expected] of [['science',['6','7','5']],['math',['6','9','10']]] as const){
      await page.getByLabel('Grafikte göster').selectOption(key);
      expect(await values()).toEqual(expected);
    }
    if(process.env.EXAM_CSS_197){
      expect(await page.locator('section').evaluate(el=>getComputedStyle(el).paddingTop)).toBe('16px');
      for(const width of [320,390,768,1440]){
        await page.setViewportSize({width,height:900});
        await page.waitForFunction(()=>{
          const area=document.querySelector('[role="img"]');
          const svg=area?.querySelector('svg');
          return area && svg && Math.abs(area.clientWidth-svg.clientWidth)<2
            && document.querySelectorAll('.recharts-line-dot').length===3;
        });
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(await page.locator('table').first().evaluate(t=>t.scrollWidth<=t.parentElement!.clientWidth)).toBe(true);
        await page.screenshot({path:'../exam197-'+width+'.png',fullPage:true});
      }
    }
    await page.getByLabel('Karşılaştırma').selectOption({index:1});
    expect(await page.getByLabel('Grafikte göster').inputValue()).toBe('');
    expect(await values()).toEqual(['0']);
    expect(await page.locator('strong').allTextContents()).toEqual(['0','—','—']);
    expect(errors).toEqual([]);
  } finally {await browser.close();}
},40000);
