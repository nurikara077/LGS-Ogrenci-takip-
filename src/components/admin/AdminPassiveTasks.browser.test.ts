import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {test,expect} from 'vitest';

const chrome=process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome';
test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('admin tasks distinguish inactive, active and missing profiles across levels',async()=>{
 const {chromium}=await import('playwright');
 const bundle=await build({
  stdin:{contents:`
   import React from 'react';
   import {createRoot} from 'react-dom/client';
   import {AdminTasksView} from './src/components/admin/AdminTasksView';
   createRoot(document.getElementById('root')).render(<AdminTasksView/>);
  `,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"'},
  plugins:[{name:'context',setup(b){
   b.onResolve({filter:/AppContext$/},args=>({path:args.path,namespace:'mock'}));
   b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
    export const useApp=()=>({
     currentUser:{role:'INSTITUTE_ADMIN',id:'admin',organizationId:'school'},adminSchoolPortalPreview:true,
     users:[{id:'user',fullName:'Aktif Örnek'}],classes:[],teacherProfiles:[],resources:[],
     studentProfiles:[{id:'active',userId:'user'}],getTaskRealization:()=>({}),
     dailyTasks:['active','inactive','missing','high','deleted','foreign'].map(id=>({
      id,studentId:id,taskDate:'2026-12-01',organizationId:id==='foreign'?'other':'school',isDeleted:id==='deleted'
     }))
    })
   `}));
  }}]
 });
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>{
   const req=route.request();
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
   if(req.url()!=='http://localhost/api/data')return route.abort();
   const {action,educationLevel}=req.postDataJSON();
   const high=educationLevel==='HIGH_SCHOOL';
   const data=action==='admin-school-management-access'?{allowedLevels:['MIDDLE_SCHOOL','HIGH_SCHOOL']}:
    {educationLevel,ids:high?['high']:['active','inactive','missing','foreign','deleted'],
     passiveStudents:[high?{studentId:'high',name:'Lise Örnek'}:{studentId:'inactive',name:'Geçmiş Örnek'}]};
   return route.fulfill({json:{success:true,data}});
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const rows=page.locator('tbody tr');
  await rows.filter({hasText:'Geçmiş Örnek'}).waitFor();
  expect(await rows.count()).toBe(3);
  expect(await rows.filter({hasText:'Geçmiş Örnek'}).innerText()).toContain('Pasif öğrenci');
  expect(await rows.filter({hasText:'Aktif Örnek'}).innerText()).not.toContain('Pasif öğrenci');
  expect(await rows.filter({hasText:'Öğrenci kaydı bulunamadı'}).count()).toBe(1);
  const search=page.getByLabel('Ödevlerde ara');
  await search.fill('geçmiş');
  expect(await rows.count()).toBe(1);
  await search.fill('');
  await page.getByLabel('Öğrenci filtresi').selectOption({label:'Geçmiş Örnek · Pasif öğrenci'});
  expect(await rows.count()).toBe(1);
  await page.getByRole('button',{name:'Lise',exact:true}).click();
  await rows.filter({hasText:'Lise Örnek'}).waitFor();
  expect(await rows.innerText()).toContain('Pasif öğrenci');
  expect(await page.getByText('Geçmiş Örnek',{exact:false}).count()).toBe(0);
 }finally{await browser.close();}
},30000);
