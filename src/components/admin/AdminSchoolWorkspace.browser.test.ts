import {existsSync} from 'node:fs';
import {test,expect} from 'vitest';
import {build} from 'esbuild';

const chrome=process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome';
test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('admin student, teacher and resource forms validate and submit in Chrome',async()=>{
 const {chromium}=await import('playwright');
 const bundle=await build({stdin:{contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {AdminSchoolWorkspace} from './src/components/admin/AdminSchoolWorkspace';
  createRoot(document.getElementById('root')).render(<AdminSchoolWorkspace kind={location.hash.slice(1)||"STUDENTS"}/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'}});
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors:string[]=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  const allowedLevels=['MIDDLE_SCHOOL','HIGH_SCHOOL'];
  const writes:string[]=[];
  await page.route('**/*',async route=>{
   if(route.request().url()==='http://localhost/')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
   if(route.request().url()!=='http://localhost/api/data')return route.abort();
   const {action,educationLevel,data}=route.request().postDataJSON();
   const ok=(result:unknown)=>route.fulfill({json:{success:true,data:result}});
   if(action==='admin-school-management-access')return ok({allowedLevels});
   if(action==='admin-school-directory'&&data.kind!=='STUDENTS')return ok({allowedLevels,educationLevel,kind:data.kind,teachers:[],teacherCount:0,subjects:[{id:'math',name:'Matematik',code:'MAT'}],subjectCount:1,resources:[],resourceCount:0,students:[],studentCount:0,classCount:0,classes:[]});
   if(action==='admin-school-directory'){
    const gradeLevel=educationLevel===allowedLevels[0]?8:11;
    const classes=['A','B','C'].map((name,i)=>({id:'class'+(i+1),name,academicYear:'2026',gradeLevel}));
    const students=['Ada','Ece','Can'].map((name,i)=>{
     const group=i===2?null:classes[i];
     return {id:'student'+i,name,studentNumber:null,classId:group?.id??null,className:group?.name??null,gradeLevel:group?.gradeLevel??null,
      edit:{email:'test'+i+'@example.invalid',version:'a'.repeat(64),singleSchool:true,canMove:true,notes:null,phone:null,parentPhone:null}};
    });
    return ok({allowedLevels,educationLevel,kind:'STUDENTS',teachers:[],teacherCount:0,subjects:[],subjectCount:0,resources:[],resourceCount:0,students,studentCount:students.length,classes,classCount:classes.length});
   }
   if(action!=='admin-school-mutate')return route.abort();
   writes.push(educationLevel+':'+data.operation+':'+data.classId);
   return ok({educationLevel,operation:data.operation,requestId:data.requestId,entityId:'example',changed:true,replayed:false});
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const branch=page.getByRole('combobox').first();
  const editor=page.getByRole('heading',{name:'Öğrenci bilgileri'});
  const selectAda=async()=>{
   await branch.selectOption('class1');
   await page.getByText('Ada',{exact:true}).click();
   await editor.waitFor();
  };
  for(const next of ['class2','class3','PRIVATE']){
   await selectAda();
   await branch.selectOption(next);
   expect(await editor.count()).toBe(0);
   expect(await page.getByText('Öğrenciyi pasifleştir').count()).toBe(0);
   await branch.selectOption('ALL');
   expect(await editor.count()).toBe(0);
  }
  await selectAda();
  await page.getByLabel('Not',{exact:true}).fill('Taslak');
  page.once('dialog',dialog=>dialog.dismiss());
  await branch.selectOption('class2');
  expect(await branch.inputValue()).toBe('class1');
  expect(await page.getByLabel('Not',{exact:true}).inputValue()).toBe('Taslak');
  await page.getByText('Değişiklikleri kontrol et').click();
  await page.getByText('Onayla ve kaydet').waitFor();
  expect(await branch.isDisabled()).toBe(true);
  await page.getByText('Vazgeç',{exact:true}).click();
  page.once('dialog',dialog=>dialog.accept());
  await branch.selectOption('class2');
  expect(await editor.count()).toBe(0);
  await page.getByText('Ece',{exact:true}).click();
  expect(await page.getByLabel('Ad soyad').inputValue()).toBe('Ece');
  await page.getByPlaceholder('Ad veya numara').fill('yok');
  expect(await editor.count()).toBe(0);
  await page.getByPlaceholder('Ad veya numara').fill('');
  expect(writes).toEqual([]);
  await branch.selectOption('ALL');
  for(const label of ['Ortaokul','Lise']){
   await page.getByRole('button',{name:label,exact:true}).click();
   await page.getByText('Yeni öğrenci',{exact:true}).click();
   const save=page.getByRole('button',{name:'Öğrenciyi kaydet'});
   await save.click();
   await page.getByRole('alert').waitFor();
   await page.getByLabel('Ad soyad').fill('Deneme Öğrenci');
   await page.getByLabel('E-posta').fill('sample@invalid.example');
   if(label==='Ortaokul')await page.getByText('Güçlü şifre üret').click();
   await page.locator('form select').selectOption('class1');
   await page.getByLabel('Okul numarası').fill('123');
   if(label==='Lise'){
    // A password manager can populate the visible DOM without an input event.
    await page.locator('input[type=password]').evaluate((input:HTMLInputElement)=>{
     input.value='SyntheticSample42!';
    });
   }
   await save.click();
   await page.getByText('Öğrenci hesabı oluşturuldu.').or(page.getByRole('alert').first()).first().waitFor();
   expect(await page.getByRole('alert').allTextContents()).toEqual([]);
   await page.getByText('Öğrenci hesabı oluşturuldu.').waitFor();
  }
  expect(writes).toEqual(allowedLevels.map(l=>l+':CREATE_STUDENT:class1'));
  for(const kind of ['TEACHERS','RESOURCES']){
   await page.goto('about:blank');
   await page.goto('http://localhost/#'+kind);
   await page.addScriptTag({content:bundle.outputFiles[0].text});
   if(kind==='TEACHERS'){
    await page.getByText('Yeni öğretmen hesabı',{exact:true}).click();
    await page.getByLabel('Ad soyad').fill('Deneme Öğretmen');
    await page.getByLabel('E-posta').fill('teacher@invalid.example');
    await page.locator('input[type=password]').evaluate((el:HTMLInputElement)=>{el.value='SyntheticSample42!';});
    await page.getByText('Hesabı kontrol et').click();
    await page.getByText('Onayla ve kaydet').click();
    await page.getByText(/Öğretmen hesabı oluşturuldu/).waitFor();
   }else{
    await page.getByText('Yeni kaynak',{exact:true}).click();
    await page.getByLabel('Kaynak adı',{exact:true}).fill('Örnek kitap');
    await page.locator('section').filter({has:page.getByRole('heading',{name:'Yeni kitap / kaynak'})}).last().getByRole('combobox').last().selectOption('math');
    await page.getByLabel('Toplam sayfa').fill('100');
    await page.getByLabel('Son çalışma sayfası').fill('101');
    const check=page.getByText('Kaynağı kontrol et');
    expect(await check.isDisabled()).toBe(true);
    await page.getByText(/toplam sayfa sayısını aşamaz/).waitFor();
    await page.getByLabel('Son çalışma sayfası').fill('100');
    await check.click();
    await page.getByText('Onayla ve kaydet').click();
    await page.getByText('İşlem kaydedildi.').waitFor();
   }
  }
  expect(writes.slice(2)).toEqual(['MIDDLE_SCHOOL:CREATE_TEACHER:undefined','MIDDLE_SCHOOL:CREATE_RESOURCE:undefined']);
  expect(errors).toEqual([]);
 }finally{await browser.close();}
},60000);
