import {randomBytes} from 'node:crypto';
import {existsSync,readdirSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect,it} from 'vitest';

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
it.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('203 connects account editors to scoped one-time resets',async()=>{
 const bundle=await build({stdin:{contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {AdminSchoolWorkspace} from './src/components/admin/AdminSchoolWorkspace';
  createRoot(document.getElementById('root')).render(<AdminSchoolWorkspace kind={location.hash.slice(1)}/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"'}});
 const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
 try{
  for(const kind of ['STUDENTS','TEACHERS']){
   const p=await browser.newPage({viewport:{width:kind==='STUDENTS'?390:1280,height:860}});
   p.setDefaultTimeout(5000);
   const isStudent=kind==='STUDENTS',operation=isStudent?'RESET_STUDENT_PASSWORD':'RESET_TEACHER_PASSWORD';
   const allowedLevels=['MIDDLE_SCHOOL','HIGH_SCHOOL'];
   const version='b'.repeat(64),temp=randomBytes(18).toString('base64url');
   const errors:string[]=[],writes:Record<string,unknown>[]=[];
   const accounts=['Ada Test','Efe Test'].map((name,i)=>({id:kind+i,name}));
   let permitted=false;
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',async r=>{
    const req=r.request();
    if(req.resourceType()==='document')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="tr"><body><div id="root"></div></body></html>'});
    if(req.url()!=='http://localhost/api/data')return r.abort();
    const {action,educationLevel,data}=req.postDataJSON();
    const ok=(data:unknown)=>r.fulfill({json:{success:true,data}});
    if(action==='admin-school-management-access')return ok({allowedLevels});
    if(action==='admin-school-directory'){
     const students=isStudent?accounts.map(a=>({...a,studentNumber:'00'+a.id.slice(-1),classId:null,className:null,gradeLevel:null,
      edit:{email:a.id+'@example.invalid',phone:null,parentPhone:null,notes:null,singleSchool:true,canMove:true,version}})):[];
     const teachers=isStudent?[]:accounts.map(a=>({...a,email:a.id+'@example.invalid',profileId:'profile-'+a.id,branchId:null,
      branchEditable:true,assignedLevels:allowedLevels,assignmentCount:0,assignments:[]}));
     return ok({educationLevel,kind,allowedLevels,students,studentCount:students.length,teachers,teacherCount:teachers.length,
      classes:[],classCount:0,resources:[],resourceCount:0,subjects:[],subjectCount:0});
    }
    if(action==='admin-lifecycle-directory'){
     const entries=[...accounts].reverse().map(a=>({...a,version,active:true,accountActive:true,classId:null,
      studentNumber:isStudent?'00'+a.id.slice(-1):null,info:isStudent?'Bireysel':a.id+'@example.invalid',
      operations:permitted?[operation]:[]}));
     return ok({educationLevel,kind,allowedLevels,entries,entryCount:entries.length,destinations:[],destinationCount:0});
    }
    if(action==='admin-lifecycle-mutate'){
     writes.push(data);
     return ok({educationLevel,entityId:data.entityId,requestId:data.requestId,operation:data.operation,
        newStudentId:null,replayed:false,temporaryPassword:temp});
    }
    errors.push(action);return r.abort();
   });
   await p.goto('http://localhost/#'+kind);
   if(process.env.ADMIN_CSS_203)for(const file of readdirSync('dist/assets').filter(f=>f.endsWith('.css')))await p.addStyleTag({path:'dist/assets/'+file});
   await p.addScriptTag({content:bundle.outputFiles[0].text});
   const button=(name:string)=>p.getByRole('button',{name,exact:true});
   const reset=button((isStudent?'Öğrenci':'Öğretmen')+' şifresini sıfırla');
   await p.getByRole('button',{name:/Ada Test/}).first().click();
   await reset.click();
   await p.getByText(/şifre sıfırlama izni doğrulanamadı/).waitFor();
   expect(await button('İşlemi kontrol et').count()).toBe(0);
   await button('Hesaba dön').click();
   permitted=true;
   await reset.click();
   await button('İşlemi kontrol et').click();
   await p.getByRole('button',{name:/Efe Test/}).first().click();
   expect(await button('Onayla ve kaydet').count()).toBe(0);
   await reset.click();
   await button('İşlemi kontrol et').click();
   await p.getByText(/Efe Test · Geçici şifre oluştur/).waitFor();
   expect(writes).toHaveLength(0);
   if(process.env.ADMIN_CSS_203)await p.getByRole('heading',{name:/Şifre sıfırlama/}).locator('..').locator('..').screenshot({path:'../reset203-'+kind+'.png'});
   await button('Onayla ve kaydet').click();
   await p.getByRole('dialog').waitFor();
   expect(writes).toEqual([{operation,expectedVersion:version,entityId:kind+'1',requestId:expect.any(String)}]);
   expect((await p.locator('dialog code').textContent())===temp).toBe(true);
   await button('Şifreyi gizle ve kapat').click();
   await p.getByText(/Geçici şifre oluşturuldu. İlk girişte/).waitFor();
   expect(await p.evaluate(secret=>[document.body.innerHTML,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]
     .some(value=>value.includes(secret)),temp)).toBe(false);
   expect(errors).toEqual([]);
   await p.close();
  }
 }finally{await browser.close();}
},45000);
