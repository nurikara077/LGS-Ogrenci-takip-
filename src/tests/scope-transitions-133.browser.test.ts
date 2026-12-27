import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {test,expect} from 'vitest';
import {chromium, type Page, type Route} from 'playwright';

const M='MIDDLE_SCHOOL',H='HIGH_SCHOOL';
const levels=[M,H];
const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
const origin='http://localhost';
const day='2026-12-27';
const makeDirectory=(level:string,kind:string)=>{
 const grade=level===M?8:11, prefix=level===M?'Orta':'Lise';
 const classes=[{id:prefix+'A',name:grade+'-A',gradeLevel:grade,academicYear:'2026-2027'},{id:prefix+'B',name:grade+'-B',gradeLevel:grade,academicYear:'2026-2027'},{id:prefix+'C',name:(grade-1)+'-A',gradeLevel:grade-1,academicYear:'2026-2027'}];
 const students:import('../utils/adminSchoolManagement').SchoolStudent[]=classes.map((c,i)=>({id:prefix+i,name:prefix+' Öğrenci '+i,studentNumber:String(i),classId:c.id,className:c.name,gradeLevel:c.gradeLevel,edit:{email:'student'+i+'@example.invalid',version:'a'.repeat(64),singleSchool:true,canMove:true,notes:null,phone:null,parentPhone:null}}));
 students.push({id:prefix+'private',name:prefix+' Bireysel',studentNumber:'9',classId:null,className:null,gradeLevel:null,edit:{email:'private@example.invalid',version:'a'.repeat(64),singleSchool:true,canMove:true,notes:null,phone:null,parentPhone:null}});
 const subjects=[{id:prefix+'math',name:prefix+' Matematik',code:'MAT'}];
 const resources=classes.map((c,i)=>({id:prefix+'book'+i,name:prefix+' Kitap '+i,gradeLevel:c.gradeLevel,subjectId:subjects[0].id,subjectName:subjects[0].name,totalPages:100}));
 return {allowedLevels:levels,educationLevel:level,kind,classes:kind==='RESOURCES'?[]:classes,classCount:kind==='RESOURCES'?0:classes.length,students:kind==='STUDENTS'?students:[],studentCount:kind==='STUDENTS'?students.length:0,subjects:kind==='RESOURCES'?subjects:[],subjectCount:kind==='RESOURCES'?subjects.length:0,resources:kind==='RESOURCES'?resources:[],resourceCount:kind==='RESOURCES'?resources.length:0,teachers:[],teacherCount:0};
};
async function setup(kind:string){
 const bundle=await build({stdin:{contents:`
 import React from 'react';import {createRoot} from 'react-dom/client';
 import {AdminSchoolWorkspace} from './src/components/admin/AdminSchoolWorkspace';
 import {TeacherSchoolPortalPreview} from './src/components/teacher/TeacherSchoolPortalPreview';
 import {StudentSchoolPortal} from './src/components/student/StudentSchoolPortal';
 const kind=location.hash.slice(1);
 createRoot(document.getElementById('root')).render(kind==='TEACHER'?<TeacherSchoolPortalPreview/>:kind==='STUDENT'?<StudentSchoolPortal/>:<AdminSchoolWorkspace kind={kind}/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"'},plugins:[{name:'mock-context',setup(b){
 b.onResolve({filter:/AppContext$/},args=>({path:args.path,namespace:'mock-context'}));
 b.onLoad({filter:/.*/,namespace:'mock-context'},()=>({contents:`export const useApp=()=>({currentUser:{id:'account',role:location.hash==='#TEACHER'?'TEACHER':'STUDENT',fullName:'Sentetik'},notifications:[],logout:()=>{},isLoggingOut:false})`}));
 }}]});
 const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 const writes:string[]=[],errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 const ok=(route:Route,data:unknown)=>route.fulfill({json:{success:true,data}});
 let delayed=false, release:()=>void=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/*',async route=>{
  const req=route.request();
  if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
  if(req.url()!==origin+'/api/data')return route.abort();
  const {action,educationLevel,data}=req.postDataJSON();
  const l=educationLevel??M,prefix=l===M?'Orta':'Lise',grade=l===M?8:11;
  if(action==='admin-school-management-access')return ok(route,{allowedLevels:levels});
  if(action==='admin-school-directory'){
   if(l===M&&delayed){await gate;}
   return ok(route,makeDirectory(l,data.kind)).catch(()=>{});
  }
  if(action==='admin-school-resource-detail'){
   const item=makeDirectory(l,'RESOURCES').resources.find(r=>r.id===data.resourceId)!;
   return ok(route,{educationLevel:l,resourceId:item.id,name:item.name,publisher:null,gradeLevel:item.gradeLevel,subjectId:item.subjectId,totalPages:100,startPage:1,endPage:100,version:'a'.repeat(64),units:[],unitCount:0,topics:[],topicCount:0,tests:[],testCount:0,targets:[],targetCount:0,assignments:[],assignmentCount:0});
  }
  if(action==='teacher-school-portal-preview')return ok(route,{access:{assignedLevels:levels,grantedLevels:levels,allowedLevels:levels,defaultLevel:M,status:'READY'},educationLevel:l,studentCount:1,students:[{id:prefix+'pupil',name:prefix+' Öğrenci',className:grade+'-A',gradeLevel:grade,individuallyAssigned:false}]});
  if(action==='teacher-school-homework-preview')return ok(route,{educationLevel:l,taskCount:1,activeCount:1,overdueCount:0,pendingCount:0,targetCount:0,tasks:[{id:prefix+'task',studentId:prefix+'pupil',studentName:prefix+' Öğrenci',subjectName:'Matematik',resourceName:null,title:prefix+' Ödev',taskType:'FREE_TASK',taskDate:day,dueDate:day,status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,batchId:prefix+'batch',batchClassName:grade+'-A'}],targets:[]});
  if(action==='teacher-school-homework-management')return ok(route,{educationLevel:l,id:data.taskId,token:'a'.repeat(32),groupCount:1,isClass:true,className:grade+'-A',canEdit:true,canDelete:true,lockReason:null,title:prefix+' Ödev',taskType:'FREE_TASK',taskDate:day,dueDate:day,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,studyCount:0,studyQuestions:0,studyMinutes:0,tests:[]});
  if(action==='teacher-school-assignment-options'){
   const choices=['A','B'].map(c=>({recipientType:'CLASS',recipientId:prefix+c,teacherId:prefix+'teacher',subjectId:prefix+'math',name:grade+'-'+c,subjectName:prefix+' Matematik'}));
   if(!data.target)return ok(route,{educationLevel:l,targets:choices});
   return ok(route,{educationLevel:l,recipients:[{id:data.target.recipientId+'pupil',name:data.target.recipientId+' Öğrenci'}],books:[{id:data.target.recipientId+'book',name:data.target.recipientId+' Kitap',startPage:1,endPage:100}],tests:[]});
  }
  if(action==='student-school-levels')return ok(route,levels);
  if(action==='student-school-portal')return ok(route,{educationLevel:l,studentId:prefix+'pupil',userId:'account',name:prefix+' Öğrenci',className:grade+'-A',today:day,taskCount:1,resourceCount:0,studyCount:0,tasks:[{id:prefix+'task',title:prefix+' Ödev',subjectName:'Matematik',resourceName:null,kind:'FREE_TASK',taskDate:day,dueDate:day,status:'PENDING',verificationStatus:'PENDING',completed:false,canSubmit:true,startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,tests:[]}],resources:[],study:[],exams:{educationLevel:l,studentId:prefix+'pupil',resultCount:0,results:[]}});
  if(/mutate|write|create|manage$|approval|delete|save/i.test(action))writes.push(action);
  return route.fulfill({status:403,body:'blocked synthetic request'});
 });
 await page.goto(origin+'/#'+kind);
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 return {page,writes,errors,delayMiddle:()=>{delayed=true;},release,close:()=>browser.close()};
}
const browserTest=test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS);
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
const absent=async(locator:ReturnType<Page['locator']>)=>{await locator.waitFor({state:'detached'});};
browserTest('133 admin student branch, cancelled draft and delayed level transition',async()=>{
 const s=await setup('STUDENTS'), p=s.page;
 try{
  const branch=p.getByRole('combobox').first(),editor=p.getByRole('heading',{name:'Öğrenci bilgileri'});
  await branch.selectOption('OrtaA');await p.getByText('Orta Öğrenci 0',{exact:true}).click();await editor.waitFor();
  await p.getByLabel('Not',{exact:true}).fill('sentetik taslak');
  p.once('dialog',d=>d.dismiss());await branch.selectOption('OrtaB');
  expect(await branch.inputValue()).toBe('OrtaA');expect(await p.getByLabel('Not',{exact:true}).inputValue()).toBe('sentetik taslak');
  p.once('dialog',d=>d.accept());await branch.selectOption('OrtaB');await absent(editor);
  await p.getByText('Orta Öğrenci 1',{exact:true}).waitFor();expect(await p.getByText('Orta Öğrenci 0',{exact:true}).count()).toBe(0);
  await p.getByText('Orta Öğrenci 1',{exact:true}).click();await editor.waitFor();await branch.selectOption('ALL');await absent(editor);
  await branch.selectOption('PRIVATE');await p.getByText('Orta Bireysel',{exact:true}).click();await editor.waitFor();
  await button(p,'Lise').click();await p.getByText('Lise Öğrenci 0',{exact:true}).waitFor();await absent(editor);
  expect(await branch.inputValue()).toBe('ALL');expect(await p.getByText('Orta Bireysel',{exact:true}).count()).toBe(0);
  s.delayMiddle();const pending=p.waitForRequest(req=>req.url()===origin+'/api/data'&&req.postDataJSON()?.action==='admin-school-directory'&&req.postDataJSON()?.educationLevel===M);await button(p,'Ortaokul').click();await pending;await p.getByText('Okul kayıtları doğrulanıyor…').waitFor();
  expect(await p.getByText('Lise Öğrenci 0',{exact:true}).count()).toBe(0);
  await button(p,'Lise').click();await p.getByText('Lise Öğrenci 0',{exact:true}).waitFor();s.release();await p.waitForTimeout(150);
  expect(await p.getByText('Orta Öğrenci 0',{exact:true}).count()).toBe(0);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{s.release();await s.close();}
},30000);
browserTest('133 class grade filter closes rename form permanently',async()=>{
 const s=await setup('CLASSES'),p=s.page;
 try{
  const grade=p.getByRole('combobox').first(), rename=p.getByLabel('Yeni sınıf adı');
  await grade.selectOption('8');await button(p,'Adı düzenle').first().click();await rename.fill('SINIF TASLAK');
  await grade.selectOption('7');await absent(rename);await p.getByText('7-A',{exact:true}).waitFor();
  await grade.selectOption('8');await p.getByText('8-A',{exact:true}).waitFor();await absent(rename);
  await button(p,'Adı düzenle').first().click();expect(await rename.inputValue()).toBe('8-A');
  await button(p,'Lise').click();await p.getByText('11-A',{exact:true}).waitFor();await absent(rename);
  expect(await grade.inputValue()).toBe('ALL');expect(await p.getByText('8-A',{exact:true}).count()).toBe(0);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);
browserTest('133 resource grade filter closes old book data and edit draft',async()=>{
 const s=await setup('RESOURCES'),p=s.page;
 try{
  const grade=p.getByRole('combobox').first();
  await grade.selectOption('8');await p.getByText('Orta Kitap 0',{exact:true}).click();await button(p,'Kitap bilgisi').click();
  const edit=p.getByLabel('Kitap adı',{exact:true});await edit.fill('KITAP TASLAK');
  await grade.selectOption('7');await absent(edit);await p.getByText('Orta Kitap 2',{exact:true}).waitFor();
  expect(await p.getByText('Orta Kitap 0',{exact:true}).count()).toBe(0);
  await grade.selectOption('8');await p.getByText('Orta Kitap 0',{exact:true}).waitFor();await absent(edit);
  await p.getByText('Orta Kitap 0',{exact:true}).click();await button(p,'Kitap bilgisi').click();expect(await edit.inputValue()).toBe('Orta Kitap 0');
  await button(p,'Lise').click();await p.getByText('Lise Kitap 0',{exact:true}).waitFor();await absent(edit);expect(await grade.inputValue()).toBe('ALL');
  expect(await p.getByText('Orta Kitap 0',{exact:true}).count()).toBe(0);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);
browserTest('133 teacher class assignment and level change reset recipient and book',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  const level=p.getByLabel('Okul kademesi');
  await p.getByText('Ödev Ver',{exact:true}).click();
  const target=p.getByLabel('Sınıf ve ders');
  const opt=(a:string)=>JSON.stringify(['CLASS','Orta'+a,'Ortateacher','Ortamath']);
  await target.selectOption(opt('A'));const scope=p.getByLabel(/^Öğrenci kapsamı/);await scope.selectOption('SELECTED');await p.getByLabel('OrtaA Öğrenci',{exact:true}).check();const book=p.getByLabel(/^Kitap/);await book.selectOption('OrtaAbook');
  await target.selectOption(opt('B'));await book.waitFor();expect(await book.inputValue()).toBe('');expect(await scope.inputValue()).toBe('ALL');expect(await p.getByLabel('OrtaA Öğrenci',{exact:true}).count()).toBe(0);
  expect(await book.locator('option[value="OrtaAbook"]').count()).toBe(0);
  await level.selectOption(H);await p.getByText('Lise Öğretmen Portalı',{exact:true}).waitFor();
  await absent(target);await p.getByText('Ödev Ver',{exact:true}).click();await target.waitFor();
  expect(await target.inputValue()).toBe('');expect(await target.getByRole('option',{name:'8-A · Orta Matematik'}).count()).toBe(0);
  await button(p,'Ödevleri Düzenle').click();await button(p,'Düzenle / sil').click();await button(p,'Düzenle').click();
  const title=p.getByRole('region',{name:'Ödev kontrolü ve yönetimi'}).locator('textarea');await title.fill('ÖĞRETMEN TASLAK');
  await level.selectOption(M);await p.getByText('Ortaokul Öğretmen Portalı',{exact:true}).waitFor();await absent(target);await absent(title);
  await p.getByText('Ödev Ver',{exact:true}).click();await button(p,'Ödevleri Düzenle').click();await button(p,'Düzenle / sil').click();await button(p,'Düzenle').click();expect(await title.inputValue()).toBe('Orta Ödev');
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);
browserTest('133 student profile switch discards open study form and task filter',async()=>{
 const s=await setup('STUDENT'),p=s.page;
 try{
  await button(p,'Ortaokul').click();await p.getByText('Merhaba, Orta Öğrenci',{exact:true}).waitFor();
  await button(p,'Ödevler').click();await button(p,'Tümü').click();
  await button(p,'Teslim et').click();
  const note=p.getByLabel('Not (isteğe bağlı)');await note.fill('ÖĞRENCİ TASLAK');
  await button(p,'Kademe değiştir').click();await absent(note);await button(p,'Lise').click();
  await p.getByText('Merhaba, Lise Öğrenci',{exact:true}).waitFor();expect(await p.getByText('Orta Ödev',{exact:true}).count()).toBe(0);
  await button(p,'Kademe değiştir').click();await button(p,'Ortaokul').click();await p.getByText('Merhaba, Orta Öğrenci',{exact:true}).waitFor();
  await absent(note);expect(await button(p,'Tümü').count()).toBe(0);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);
