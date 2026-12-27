import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {test,expect} from 'vitest';

const chrome=process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome';
test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('admin lists distinguish errors, empty results and retry without resubmitting',async()=>{
 const {chromium}=await import('playwright');
 const bundle=await build({
  stdin:{contents:`
   import React from 'react';
   import {createRoot} from 'react-dom/client';
   import {AdminStudentMembershipsView} from './src/components/admin/AdminStudentMembershipsView';
   import {AdminYksResultsSection} from './src/components/admin/AdminYksResultsSection';
   createRoot(document.getElementById('root')).render(location.hash==='#members'
    ? <AdminStudentMembershipsView/> : <AdminYksResultsSection embedded={location.hash==='#embedded'}/>);
  `,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"'},
  plugins:[{name:'context',setup(b){
   b.onResolve({filter:/AppContext$/},args=>({path:args.path,namespace:'mock'}));
   b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:"export const useApp=()=>({currentUser:{role:'INSTITUTE_ADMIN',id:'admin'},users:[],classes:[],studentProfiles:[]})"}));
  }}]
 });
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const members of [true,false]){
   const page=await browser.newPage();
   page.setDefaultTimeout(5000);
   const calls:string[]=[];
   const read=members?'list':'admin-school-yks-students';
   const empty=members?'Doğrulama bekleyen üyelik kaydı yok.':'Sonuç girilebilecek lise öğrencisi bulunamadı.';
   const ready=members?'Tarihi doğrula':'Lise sonucu gir';
   const button=(name:string)=>page.getByRole('button',{name,exact:true});
   let mode='failed';
   await page.route('**/*',async route=>{
    const req=route.request();
    if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
    if(!['http://localhost/api/data','http://localhost/api/admin-student-class-memberships'].includes(req.url()))return route.abort();
    const {action}=req.postDataJSON();
    calls.push(action);
    if(action==='verify'&&members){mode='failed';return route.fulfill({json:{success:true}})}
    if(action!==read)return route.abort();
    if(mode==='failed'||mode==='denied')return route.fulfill({status:mode==='failed'?503:403,body:'temporary'});
    if(mode==='invalid')return route.fulfill({json:{success:true,data:{}}});
    const list=mode==='empty'?[]:members
     ?[{id:'r',student_id:'s',class_id:'c',left_at:null,verification_status:'NEEDS_REVIEW',evidence:null}]
     :[{id:'s',name:'Demo',studentNumber:'001',className:'11-A'}];
    return route.fulfill({json:{success:true,data:members?list:{educationLevel:'HIGH_SCHOOL',studentCount:list.length,students:list}}});
   });
   const start=async(hash:string)=>{
    await page.goto('http://localhost/?case='+calls.length+'#'+hash);
    await page.addScriptTag({content:bundle.outputFiles[0].text});
   };
   const hash=members?'members':'yks';
   await start(hash);
   await button('Tekrar dene').waitFor();
   expect(await page.getByRole('alert').innerText()).toContain(members?'Katılım kayıtları yüklenemedi':'Lise öğrenci listesi alınamadı');
   expect(await page.getByText(empty).count()).toBe(0);
   expect(await button(ready).count()).toBe(0);
   mode='empty';
   await button('Tekrar dene').click();
   await page.getByText(empty).waitFor();
   expect(await page.getByRole('alert').count()).toBe(0);
   expect(await button(ready).count()).toBe(0);
   if(!members){
    mode='failed';
    await button('Listeyi yenile').click();
   }else{
    mode='invalid';
    await start(hash);
   }
   await button('Tekrar dene').waitFor();
   mode='full';
   await button('Tekrar dene').click();
   await button(ready).waitFor();
   expect(calls).toEqual([read,read,read,read]);
   if(members){
    await page.locator('input[type=date]').fill('2026-09-10');
    await page.locator('input[type=text]').fill('Sentetik belge');
    await button(ready).click();
    await button('Tekrar dene').waitFor();
    expect(await button(ready).count()).toBe(0);
    mode='empty';
    await button('Tekrar dene').click();
    await page.getByText(empty).waitFor();
    expect(calls.slice(4)).toEqual(['verify','list','list']);
   }else{
    await button(ready).click();
    await page.locator('option').filter({hasText:'Demo'}).first().waitFor({state:'attached'});
    expect(calls).toHaveLength(4);
   }
   mode='denied';
   await start(hash);
   await page.getByRole('alert').waitFor();
   expect(await button(ready).count()).toBe(0);
   expect(await page.getByText(empty).count()).toBe(0);
   await page.close();
  }
 }finally{await browser.close()}
},60000);
