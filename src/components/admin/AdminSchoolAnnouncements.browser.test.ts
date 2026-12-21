import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {expect,test} from 'vitest';

const chrome=process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome';

test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('announcement recipients are checked only on demand for an allowed level',async()=>{
  const {chromium}=await import('playwright');
  const bundle=await build({
    stdin:{contents:`
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {AdminSchoolAnnouncements} from './src/components/admin/AdminSchoolAnnouncements';
      createRoot(document.getElementById('root')).render(<AdminSchoolAnnouncements/>);
    `,resolveDir:process.cwd(),loader:'tsx'},
    bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'},
  });
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const allowedLevels of [['HIGH_SCHOOL'],['MIDDLE_SCHOOL','HIGH_SCHOOL'],[]]){
      const page=await browser.newPage();
      page.setDefaultTimeout(5000);
      const calls:string[]=[];
      await page.route('**/*',async route=>{
        const req=route.request();
        if(req.url()==='http://localhost/')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
        if(req.url()!=='http://localhost/api/data')return route.abort();
        const {action,educationLevel,data}=req.postDataJSON();
        calls.push(action);
        if(action==='admin-school-management-access')return route.fulfill({json:{success:true,data:{allowedLevels}}});
        if(action==='admin-school-announcement-preview'&&allowedLevels.includes(educationLevel)){
          return route.fulfill({json:{success:true,data:{educationLevel,audience:data.audience,recipientCount:2,rosterToken:'a'.repeat(64)}}});
        }
        return route.fulfill({status:403});
      });
      await page.goto('http://localhost/');
      const response=page.waitForResponse(r=>r.url().endsWith('/api/data'));
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      await (await response).finished();
      const open=page.getByText('Duyuru oluştur');
      if(allowedLevels.length){
        await open.click();
        const level=page.locator('select').first();
        expect(await level.locator('option').evaluateAll(opts=>opts.map(o=>(o as HTMLOptionElement).value))).toEqual(allowedLevels);
        await level.selectOption('HIGH_SCHOOL');
        await page.locator('input').fill('Test');
        await page.locator('textarea').fill('Test');
        expect(calls).toEqual(['admin-school-management-access']);
        await page.getByText('Alıcıları kontrol et').click();
        const send=page.getByText('Doğrulanan alıcılara gönder');
        await send.waitFor();
        await page.locator('select').last().selectOption('STUDENT');
        await send.waitFor({state:'detached'});
        expect(calls).toEqual(['admin-school-management-access','admin-school-announcement-preview']);
      }else{
        await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
        expect(await open.count()).toBe(0);
        expect(calls).toEqual(['admin-school-management-access']);
      }
      await page.close();
    }
  }finally{await browser.close();}
},45000);
