import {existsSync} from 'node:fs';
import {test,expect} from 'vitest';
import {build} from 'esbuild';

const chrome=process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome';
test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('student book search filters together and resets on level change',async()=>{
 const {chromium}=await import('playwright');
 const bundle=await build({stdin:{contents:`
   import React from 'react';
   import {createRoot} from 'react-dom/client';
   import {StudentBookSearch} from './src/components/student/StudentBookSearch';
   const root=createRoot(document.getElementById('root'));
   function render(level){
     root.render(<StudentBookSearch key={level} level={level} userId="me">{b=><article key={b.id}>{b.name} {b.publisher}</article>}</StudentBookSearch>);
   }
   render('MIDDLE_SCHOOL');
   window.switchLevel=()=>render('HIGH_SCHOOL');
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const browser=await chromium.launch({channel:'chrome'});
 try{
   const page=await browser.newPage({viewport:{width:375,height:800}});
   page.setDefaultTimeout(5000);
   const subjects=[{id:'m',name:'Matematik'},{id:'f',name:'Fen'}];
   const books=Array.from({length:26},(_,i)=>({id:String(i),name:'Kitap '+i,publisher:i<2?'Işık':null,
     subjectName:subjects[i%2].name,startPage:1,endPage:10,completedPages:3,tests:[]}));
   let retryOnce=true;
   await page.route('**/*',async route=>{
     if(route.request().resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><div id="root"></div>'});
     if(!route.request().url().endsWith('/api/data'))return route.abort();
     const {data:{term,subject,page},educationLevel}=route.request().postDataJSON();
     if(term==='kitap 25'&&subject==='f'&&retryOnce){
       retryOnce=false;
       return route.fulfill({status:503,json:{success:false}});
     }
     if(term==='hata')return route.fulfill({status:502,json:{success:false}});
     if(term==='eski')await new Promise(resolve=>setTimeout(resolve,700));
     const rows=books.filter(b=>(!subject||subjects.find(s=>s.id===subject)?.name===b.subjectName)
       && (b.name+' '+(b.publisher??'')).toLocaleLowerCase('tr').includes(term));
     await route.fulfill({json:{success:true,data:{userId:'me',educationLevel,subjects,total:rows.length,
       resources:rows.slice(page*24,page*24+24)}}});
   });
   await page.goto('https://student.invalid/');
   await page.addScriptTag({content:bundle.outputFiles[0].text});
   const search=page.getByRole('searchbox'),select=page.getByRole('combobox');
   await page.getByText('Sonraki').click();
   await page.getByText('Kitap 25',{exact:true}).waitFor();
   await search.fill('ışık');
   await page.getByText('2 kitap',{exact:true}).waitFor();
   await select.selectOption('f');
   await page.getByText('1 kitap',{exact:true}).waitFor();
   expect(await page.locator('article').allTextContents()).toEqual(['Kitap 1 Işık']);
   await search.fill('bulunmaz');
   await page.getByText('Filtrelere uygun kitap bulunamadı.').waitFor();
   await page.getByText('Filtreleri temizle').click();
   await page.getByText('26 kitap',{exact:false}).waitFor();
   const pending=page.waitForRequest(r=>r.postData()?.includes('eski')===true);
   await search.fill('eski');await pending;
   await search.fill('kitap 25');
   await page.getByText('Kitap 25',{exact:true}).waitFor();
   await page.waitForTimeout(800);
   expect(await page.locator('article').count()).toBe(1);
   await select.selectOption('f');
   await page.getByRole('alert').waitFor();
   expect(await page.locator('article').count()).toBe(0);
   await page.getByRole('button',{name:'Tekrar dene'}).click();
   await page.getByText('Kitap 25',{exact:true}).waitFor();
   expect(await search.inputValue()).toBe('kitap 25');
   expect(await select.inputValue()).toBe('f');
   await search.fill('hata');
   await page.getByRole('alert').waitFor();
   await page.evaluate(()=>Reflect.get(window,'switchLevel')());
   await page.getByText('26 kitap',{exact:false}).waitFor();
   expect(await search.inputValue()).toBe('');
   expect(await select.inputValue()).toBe('');
 }finally{await browser.close();}
},30000);
