import {existsSync,readdirSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect,it} from 'vitest';
import {parseClassDetail} from '../utils/adminSchoolManagement';

const M='MIDDLE_SCHOOL',H='HIGH_SCHOOL';
function detail(id:string){
 return {educationLevel:M,classId:id,
  students:[{id:'s'+id,name:'Öğrenci '+id,number:'001'}],
  teachers:[{id:'t'+id,name:'Öğretmen '+id,subject:'Matematik'}],
  resources:[{id:'r'+id,name:'Kitap '+id,subject:'Matematik',archived:id==='B'}]};
}
it('202 rejects the wrong level, branch and duplicate membership',()=>{
 const a=detail('A');
 expect(()=>parseClassDetail(a,H,'A')).toThrow();
 expect(()=>parseClassDetail(a,M,'B')).toThrow();
 expect(()=>parseClassDetail({...a,students:[...a.students,...a.students]},M,'A')).toThrow();
});

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
it.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('202 clears edit and stale branch responses on switch',async()=>{
 const bundle=await build({stdin:{contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {AdminSchoolWorkspace} from './src/components/admin/AdminSchoolWorkspace';
  createRoot(document.getElementById('root')).render(<AdminSchoolWorkspace kind="CLASSES"/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"'}});
 const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(5000);
  const errors:string[]=[];
  p.on('pageerror',e=>errors.push(e.message));
  let block=false, denied=true;
  let release!:()=>void;
  const waiting=new Promise<void>(resolve=>{release=resolve;});
  await p.route('**/*',async r=>{
   const req=r.request();
   if(req.resourceType()==='document')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="tr"><body><div id="root"></div></body></html>'});
   if(req.method()!=='POST')return r.abort();
   const {action,data,educationLevel}=req.postDataJSON();
   const ok=(data:unknown)=>r.fulfill({json:{success:true,data}});
   const allowedLevels=[M,H];
   if(action==='admin-school-management-access')return ok({allowedLevels});
   const gradeLevel=educationLevel===M?8:11;
   if(action==='admin-school-directory')return ok({allowedLevels,educationLevel,kind:'CLASSES',
    classes:['A','B','C'].map(id=>({id,name:gradeLevel+'-'+id,gradeLevel})),classCount:3,
    teachers:[],teacherCount:0,students:[],studentCount:0,subjects:[],subjectCount:0,resources:[],resourceCount:0});
   if(action==='admin-school-class-detail'&&educationLevel===M){
    if(data.classId==='A'&&block)await waiting;
    if(data.classId==='C'){
     if(denied){denied=false;return r.fulfill({status:403,json:{success:false}});}
     return ok({educationLevel,classId:'C',students:[],teachers:[],resources:[]});
    }
    return ok(detail(data.classId));
   }
   errors.push(action);return r.abort();
  });
  await p.goto('http://localhost/');
  if(process.env.ADMIN_CSS_202)for(const f of readdirSync('dist/assets').filter(f=>f.endsWith('.css')))await p.addStyleTag({path:'dist/assets/'+f});
  await p.addScriptTag({content:bundle.outputFiles[0].text});
  const button=(name:string)=>p.getByRole('button',{name,exact:true});
  await button('Adı düzenle').first().click();
  await p.getByLabel('Yeni sınıf adı').fill('Eski düzenleme');
  await button('8-A şube detayı').click();
  const panel=p.getByRole('region',{name:'Şube detayı'});
  const choose=(id:string)=>p.getByLabel('Şube seç').selectOption(id);
  for(const name of ['Öğrenci A','Öğretmen A','Kitap A'])await panel.getByText(name).waitFor();
  await choose('B');
  await panel.getByText('Kitap B').waitFor();
  expect(await panel.innerText()).not.toMatch(/Öğrenci A|Öğretmen A|Kitap A/);
  expect(await panel.innerText()).toContain('Arşivde');
  block=true;
  await choose('A');
  await panel.getByRole('status').waitFor();
  expect(await panel.innerText()).not.toContain('Kitap B');
  await choose('B');
  await panel.getByText('Öğrenci B').waitFor();
  release();
  if(process.env.ADMIN_CSS_202)for(const width of [390,1440]){
    await p.setViewportSize({width,height:850});
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await p.screenshot({path:'../branch202-'+width+'.png',fullPage:true});
  }
  expect(await panel.innerText()).toContain('Öğretmen B');
  await choose('C');
  await button('Yeniden dene').click();
  await expect.poll(()=>panel.getByText('Kayıt yok.').count()).toBe(3);
  await button('Sınıf listesine dön').click();
  expect(await p.getByLabel('Yeni sınıf adı').count()).toBe(0);
  await button('Adı düzenle').first().click();
  expect(await p.getByLabel('Yeni sınıf adı').inputValue()).toBe('8-A');
  await button('8-B şube detayı').click();
  await panel.getByText('Kitap B').waitFor();
  await button('Lise').click();
  await button('11-A şube detayı').waitFor();
  expect(await panel.count()).toBe(0);
  expect(errors).toEqual([]);
 }finally{await browser.close();}
},45000);
