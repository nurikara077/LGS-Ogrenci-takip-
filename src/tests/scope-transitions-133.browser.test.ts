import {existsSync,readdirSync} from 'node:fs';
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
async function setup(kind:string,studentDay?:(level:string)=>{today:string;tasks:Record<string,unknown>[];progress?:unknown;books?:import('../utils/studentSchoolPortal').StudentPortalBook[];study?:import('../utils/studentSchoolPortal').StudentPortalStudy[];packages?:unknown[]},revoked=()=>false,resourceTargets=false,studentLevels=levels){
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
 const studentReads:string[]=[];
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
   return ok(route,{educationLevel:l,resourceId:item.id,name:item.name,publisher:null,gradeLevel:item.gradeLevel,subjectId:item.subjectId,totalPages:100,startPage:1,endPage:100,version:'a'.repeat(64),units:[],unitCount:0,topics:[],topicCount:0,tests:[],testCount:0,targets:resourceTargets&&item.id.endsWith("0")?[{kind:"STUDENT",id:prefix+"0",name:prefix+" Öğrenci 0"}]:[],targetCount:resourceTargets&&item.id.endsWith("0")?1:0,assignments:resourceTargets?[{id:"assigned",kind:"STUDENT",targetId:prefix+"1",name:prefix+" Öğrenci 1"}]:[],assignmentCount:resourceTargets?1:0});
  }
  if(action==='teacher-school-portal-preview')return ok(route,{access:{assignedLevels:levels,grantedLevels:levels,allowedLevels:levels,defaultLevel:M,status:'READY'},educationLevel:l,studentCount:revoked()?0:1,students:revoked()?[]:[{id:prefix+'pupil',name:prefix+' Öğrenci',className:grade+'-A',gradeLevel:grade,individuallyAssigned:false}]});
  if(action==='teacher-school-homework-preview')return ok(route,{educationLevel:l,taskCount:1,activeCount:1,overdueCount:0,pendingCount:0,targetCount:0,tasks:[{id:prefix+'task',studentId:prefix+'pupil',studentName:prefix+' Öğrenci',subjectName:'Matematik',resourceName:null,title:prefix+' Ödev',taskType:'FREE_TASK',taskDate:day,dueDate:day,status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,batchId:prefix+'batch',batchClassName:grade+'-A'}],targets:[]});
  if(action==='teacher-school-homework-management')return ok(route,{educationLevel:l,id:data.taskId,token:'a'.repeat(32),groupCount:1,isClass:true,className:grade+'-A',canEdit:true,canDelete:true,lockReason:null,title:prefix+' Ödev',taskType:'FREE_TASK',taskDate:day,dueDate:day,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,studyCount:0,studyQuestions:0,studyMinutes:0,tests:[]});
  if(action==='teacher-school-assignment-options'){
   const choices=['A','B'].map(c=>({recipientType:'CLASS',recipientId:prefix+c,teacherId:prefix+'teacher',subjectId:prefix+'math',name:grade+'-'+c,subjectName:prefix+' Matematik'}));
   if(!data.target)return ok(route,{educationLevel:l,targets:choices});
   return ok(route,{educationLevel:l,recipients:[{id:data.target.recipientId+'pupil',name:data.target.recipientId+' Öğrenci'}],books:[{id:data.target.recipientId+'book',name:data.target.recipientId+' Kitap',startPage:1,endPage:100}],tests:[]});
  }
  if(action==='student-school-levels'){
    studentReads.push('levels');
    return ok(route,studentLevels);
  }
  if(action==='student-school-portal')studentReads.push(educationLevel);
  if(action==='student-book-search'&&studentDay){
   const matches=(studentDay(l).books??[]).filter(b=>b.name.includes(data.term));
   return ok(route,{educationLevel:l,userId:'account',total:matches.length,subjects:[],resources:matches.slice(data.page*24,data.page*24+24)});
  }
  if(action==='student-school-portal'&&studentDay){
   const {today,tasks,progress,books=[],study=[],packages}=studentDay(l);
   const rows=tasks.map((task,i)=>({id:String(i),title:'Görev '+i,subjectName:'Matematik',resourceName:null,kind:'FREE_TASK',taskDate:today,dueDate:today,status:'PENDING',verificationStatus:'PENDING',completed:false,canSubmit:true,startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,tests:[],...task}));
   const offset=data?.offset??0;
   return ok(route,{educationLevel:l,studentId:'pupil',userId:'account',name:'Deneme',className:'8-A',today,progress,packages,packageCount:packages?.length,weekStart:data?.weekStart,taskCount:rows.length,resourceCount:books.length,studyCount:study.length,tasks:rows.slice(offset,offset+500),resources:books.slice(0,300),study:study.slice(0,300),exams:{educationLevel:l,studentId:'pupil',resultCount:0,results:[]}});
  }
  if(action==='student-school-portal')return ok(route,{educationLevel:l,studentId:prefix+'pupil',userId:'account',name:prefix+' Öğrenci',className:grade+'-A',today:day,taskCount:1,resourceCount:0,studyCount:0,tasks:[{id:prefix+'task',title:prefix+' Ödev',subjectName:'Matematik',resourceName:null,kind:'FREE_TASK',taskDate:day,dueDate:day,status:'PENDING',verificationStatus:'PENDING',completed:false,canSubmit:true,startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,tests:[]}],resources:[],study:[],exams:{educationLevel:l,studentId:prefix+'pupil',resultCount:0,results:[]}});
  if(/mutate|write|create|manage$|approval|delete|save/i.test(action))writes.push(action);
  return route.fulfill({status:403,body:'blocked synthetic request'});
 });
 await page.goto(origin+'/#'+kind);
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 return {page,writes,errors,studentReads,delayMiddle:()=>{delayed=true;},release,close:()=>browser.close()};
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
browserTest('210 single-level student loads once, refresh rechecks access at 320px',async()=>{
 const s=await setup('STUDENT',undefined,undefined,false,[M]),p=s.page;
 try{
  await p.setViewportSize({width:320,height:568});
  const greeting=p.getByText('Merhaba, Orta Öğrenci',{exact:true});
  await greeting.waitFor();
  expect(s.studentReads).toEqual(['levels',M]);
  expect(await button(p,'Kademe değiştir').count()).toBe(0);
  await button(p,'Yenile').first().click();
  await expect.poll(()=>s.studentReads.length).toBe(3);
  await greeting.waitFor();
  expect(s.studentReads).toEqual(['levels',M,M]);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('133 student profile switch discards open study form and task filter',async()=>{
 const s=await setup('STUDENT'),p=s.page;
 try{
  await button(p,'Ortaokul').click();await p.getByText('Merhaba, Orta Öğrenci',{exact:true}).waitFor();
  await button(p,'Ödevler').click();await button(p,'Tümü').click();
  await button(p,'Teslim et').click();
  const note=p.getByLabel('Not (isteğe bağlı)');await note.fill('ÖĞRENCİ TASLAK');
  p.once('dialog',d=>d.dismiss());
  await button(p,'Kademe değiştir').click();
  expect(await note.inputValue()).toBe('ÖĞRENCİ TASLAK');
  p.once('dialog',d=>d.accept());
  await button(p,'Kademe değiştir').click();await absent(note);await button(p,'Lise').click();
  await p.getByText('Merhaba, Lise Öğrenci',{exact:true}).waitFor();expect(await p.getByText('Orta Ödev',{exact:true}).count()).toBe(0);
  await button(p,'Ödevler').click();await button(p,'Teslim et').click();
  expect(await note.inputValue()).toBe('');
  await button(p,'Kademe değiştir').click();await button(p,'Ortaokul').click();await p.getByText('Merhaba, Orta Öğrenci',{exact:true}).waitFor();
  await absent(note);expect(await button(p,'Tümü').count()).toBe(0);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('159 today counter matches scheduled work across school dates and page boundaries',async()=>{
 const tasks=[
  {taskDate:'2026-12-31',dueDate:'2027-01-02',startPage:1,endPage:10},
  {taskDate:'2027-01-01',dueDate:'2027-01-01',completed:true,canSubmit:false},
  {taskDate:'2027-01-02',dueDate:'2027-01-02'},
  {taskDate:'2026-12-31',dueDate:'2027-01-01',controlDate:'2027-01-02',startPage:11,endPage:20},
 ];
 let sample:{today:string;tasks:Record<string,unknown>[]}={today:'2026-12-31',tasks};
 const s=await setup('STUDENT',()=>sample),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  async function check(today:string,ids:number[],rows:Record<string,unknown>[]=tasks){
   sample={today,tasks:rows};
   await button(p,'Yenile').click();
   await button(p,'Bugünkü görevler '+ids.length).click();
   const list=p.getByRole('region',{name:'Bugünkü görevler'});
   await list.getByText('Bugünkü görevler ('+ids.length+')',{exact:false}).waitFor();
   expect(await list.locator('article h3').allTextContents()).toEqual(ids.map(i=>'Görev '+i));
   if(!ids.length)await list.getByText('Bugün için planlanmış görev yok.').waitFor();
   await button(p,'Tümü').click();
   await button(p,'Ana Sayfa').click();
  }
  await check('2026-12-31',[0,3]);
  await check('2027-01-01',[0,1,3]);
  await check('2027-01-02',[2]);
  await check('2027-01-03',[]);
  await check('2027-01-04',[500],[...Array(500).fill({taskDate:'2027-01-05',dueDate:'2027-01-05'}),{}]);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('160 approved card separates pending deliveries and reports truncated details',async()=>{
 const verified={verificationStatus:'VERIFIED',canSubmit:false,completed:true};
 const tasks=[
  verified,{completed:true,canSubmit:false},{status:'LATE_COMPLETED'},
  {completed:true,verificationStatus:'REJECTED'}, {...verified,taskDate:'2026-12-28',dueDate:'2026-12-28'},{}
 ];
 let sample:{today:string;tasks:Record<string,unknown>[];progress?:unknown}={today:day,tasks};
 const s=await setup('STUDENT',()=>sample),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const card=(n:number)=>button(p,'Tamamlanan görevler '+n+' Yalnızca öğretmen onaylı');
  await p.getByText(/teslim edilip onay bekleyen 2 görev/).waitFor();
  await card(1).click();
  const list=p.getByRole('region',{name:'Öğretmen onaylı görevler'});
  await list.waitFor();
  expect(await list.locator('article h3').allTextContents()).toEqual(['Görev 0']);
  await button(p,'Tamamlanan').click();
  await p.getByText('Görev 1',{exact:true}).waitFor();
  await p.getByText('Reddedildi',{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  sample={today:day,tasks:[]};
  await button(p,'Yenile').click();await card(0).click();
  await list.getByText('Henüz öğretmen onaylı görev yok.').waitFor();
  await button(p,'Ana Sayfa').click();
  const counts={total:501,approved:2,review:0,open:499,overdue:0};
  sample={today:day,tasks:[verified,...Array(499).fill({}),verified],progress:{weekly:counts,overall:counts}};
  await button(p,'Yenile').click();await card(2).click();
  await list.getByText('Son 500 ödev içinde 1 onaylı görev gösteriliyor.').waitFor();
  expect(await list.locator('article').count()).toBe(1);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('161 overdue card and warning open only unfinished past-due assignments',async()=>{
 const past={taskDate:'2026-12-24',dueDate:'2026-12-26'};
 const closed=[{...past,completed:true},{...past,status:'COMPLETED'},{...past,status:'LATE_COMPLETED'},
   {...past,verificationStatus:'VERIFIED',canSubmit:false},{...past,completed:true,verificationStatus:'REJECTED'}];
 const current=[{...past,dueDate:day,status:'OVERDUE'},{...past,dueDate:'2026-12-28'}];
 let sample:{today:string;tasks:Record<string,unknown>[];progress?:unknown}={
   today:day,tasks:[past,...closed,...current,{...past,dueDate:'2026-12-25',status:'IN_PROGRESS'}]};
 const s=await setup('STUDENT',()=>sample),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const list=p.getByRole('region',{name:'Geciken ödevler'});
  for(const label of ['Geciken ödevler 2','Gecikenleri göster']){
   await button(p,label).click();
   await list.waitFor();
   expect(await list.locator('article h3').allTextContents()).toEqual(['Görev 8','Görev 0']);
   await button(p,'Ana Sayfa').click();
  }
  sample={today:day,tasks:[...closed,...current]};
  await button(p,'Yenile').click();await button(p,'Geciken ödevler 0').waitFor();
  expect(await button(p,'Gecikenleri göster').count()).toBe(0);
  await button(p,'Ödevler').click();await button(p,'Geciken').click();
  await list.getByText('Geciken ödevin yok.').waitFor();
  await button(p,'Ana Sayfa').click();
  const counts={total:501,approved:0,review:0,open:499,overdue:2};
  sample={today:day,tasks:[past,...Array(499).fill({}),past],progress:{weekly:counts,overall:counts}};
  await button(p,'Yenile').click();await button(p,'Geciken ödevler 2').click();
  await list.getByText('Son 500 ödev içinde 1 geciken ödev gösteriliyor.').waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('163 weekly card matches distinct scheduled tasks, approvals and current week navigation',async()=>{
 const verified={verificationStatus:'VERIFIED',canSubmit:false,completed:true};
 let sample:{today:string;tasks:Record<string,unknown>[]}={today:'2026-12-30',tasks:[
  {...verified,taskDate:'2026-12-28',dueDate:'2026-12-31',startPage:1,endPage:12},
  {taskDate:'2026-12-30',dueDate:'2026-12-30',completed:true,canSubmit:false},
  {...verified,taskDate:'2026-12-27',dueDate:'2026-12-27',controlDate:'2026-12-29'},
  {taskDate:'2027-01-03',dueDate:'2027-01-03'},
  {...verified,taskDate:'2027-01-04',dueDate:'2027-01-04'}
 ]};
 const s=await setup('STUDENT',()=>sample),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const card=button(p,'Haftalık programım');
  const label='3 görev · 1 öğretmen onaylı';
  await card.getByText(label,{exact:true}).waitFor();
  await card.click();
  await p.getByText(label,{exact:true}).waitFor();
  expect(await p.getByRole('heading',{name:'Görev 0',exact:true}).count()).toBe(3);
  expect(await p.getByRole('heading',{name:'Görev 2',exact:true}).count()).toBe(0);
  await p.getByText(/Kontrol günü · Görev 2/).waitFor();
  await button(p,'Sonraki').click();
  await p.getByText('1 görev · 1 öğretmen onaylı',{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();await card.getByText(label).click();
  await p.getByText('28.12.2026 – 03.01.2027',{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  sample={today:day,tasks:[]};
  await button(p,'Yenile').click();await card.getByText('Bu hafta görev yok.').waitFor();
  await card.click();await p.getByText('0 görev · 0 öğretmen onaylı').waitFor();
  await button(p,'Ana Sayfa').click();
  sample={today:day,tasks:[...Array(500).fill({}),verified]};
  await button(p,'Yenile').click();await card.getByText('501 görev · 1 öğretmen onaylı').waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('164 book summary matches assigned ranges across filters and snapshot boundary',async()=>{
 const book=(i:number,pages:number,done:number)=>({id:'b'+i,name:'Kitap '+i,subjectName:'Fen',startPage:11,endPage:10+pages,completedPages:done,tests:[]});
 let books=[book(1,10,10),book(2,30,5),book(3,10,0)];
 const s=await setup('STUDENT',()=>({today:day,tasks:[],books})),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const card=button(p,'Kaynaklarım'),summary='3 kitap · 1 tamamlandı · 15/50 sayfa (%30)';
  await card.getByText(summary).click();
  const list=p.getByRole('region',{name:'Kitaplarım'});
  await list.getByText('3 kitap',{exact:true}).waitFor();
  expect(await list.locator('article').count()).toBe(3);
  expect(await list.getByText('Tamamlandı',{exact:true}).count()).toBe(1);
  await p.getByRole('searchbox').fill('Kitap 2');
  await list.getByText('1 kitap',{exact:true}).waitFor();
  await p.getByText(summary,{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  books=[];await button(p,'Yenile').click();
  await card.getByText('Atanmış kaynak yok.').waitFor();
  books=Array.from({length:301},(_,i)=>book(i,1,i===300?1:0));
  await button(p,'Yenile').click();
  await card.getByText(/301 kitap · 1 tamamlandı · 1\/301 sayfa/).click();
  await list.getByText('301 kitap · Sayfa 1 / 13',{exact:true}).waitFor();
  expect(await list.locator('article').count()).toBe(24);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('165 performance shows approvals and school-day totals without losing study or exam access',async()=>{
 const record=(id:string,date:string,questions:number,minutes:number)=>({id,date,questions,minutes,subjectName:'Fen',resourceName:null,startPage:null,endPage:null});
 let study=[record('a',day,10,20),record('b',day,5,7),record('c','2026-12-26',80,90)];
 const tasks=[{completed:true,canSubmit:false,verificationStatus:'VERIFIED'},{completed:true,canSubmit:false}];
 const s=await setup('STUDENT',()=>({today:day,tasks,study})),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const card=button(p,'Performansım'),label='Bugün · 2 çalışma · 27 dk · 15 soru';
  await card.getByText('1 onaylı görev').waitFor();
  await card.getByText(label).click();
  await p.getByRole('region',{name:'Performansım'}).getByText(label).waitFor();
  await p.getByText('Son 3 çalışma kaydı').waitFor();
  await button(p,'Sınavlar').click();
  await p.getByRole('heading',{name:'Sınavlar',exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  await p.locator('.arena-student-menu').getByRole('button',{name:'Çalışmalarım'}).click();
  await p.getByText('Son 3 çalışma kaydı').waitFor();
  await button(p,'Ana Sayfa').click();
  study=[];await button(p,'Yenile').click();
  await card.getByText('Bugün · 0 çalışma · 0 dk · 0 soru').waitFor();
  study=Array.from({length:301},(_,i)=>record(String(i),day,1,2));
  await button(p,'Yenile').click();
  await card.getByText('Son 300 kayıtta bugün · 300 çalışma · 600 dk · 300 soru').waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('166 performance uses selected profile, merges overlapping pages and retains history links',async()=>{
 const row=(id:string,date:string,questions:number,startPage:number,endPage:number)=>({id,date,questions,minutes:10,subjectName:'Fen',resourceName:'Kitap',startPage,endPage});
 const test={id:'12345678-1234-4234-8234-123456789012',label:'Fen',questions:10,revision:1,submitted:true,correct:7,incorrect:2,blank:1};
 const s=await setup('STUDENT',level=>({today:day,tasks:level===M?[{tests:[test],completed:true,canSubmit:false,verificationStatus:'VERIFIED'}]:[],
   study:level===M?[row('a','2026-10-02',12,1,5),row('b','2026-10-01',10,4,7),row('c','2026-08-31',55,1,6)]:[]})),p=s.page;
 try{
  await button(p,'Ortaokul').click();await button(p,'Performansım').click();
  const panel=p.getByRole('region',{name:'Performansım'});
  await p.getByRole('heading',{name:'Performansım',exact:true}).waitFor();
  await panel.getByText('22 soru',{exact:true}).waitFor();
  expect(await panel.getByLabel('Soru toplamları',{exact:true}).locator('dd').allTextContents()).toEqual(['0 soru','0 soru','0 soru']);
  await panel.getByText(/Ölçülen başarı %70/).waitFor();
  await panel.getByText('7',{exact:true}).waitFor();
  await panel.getByRole('button',{name:/Sınav sonuçlarım/}).click();
  await p.getByRole('heading',{name:'Sınavlar',exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();await button(p,'Performansım').click();
  await panel.getByRole('button',{name:/Çalışmalarım/}).click();
  await p.getByRole('heading',{name:'Çalışmalarım',exact:true}).waitFor();
  await button(p,'Kademe değiştir').click();await button(p,'Lise').click();await button(p,'Performansım').click();
  await panel.locator('[aria-label="Okul yılı soru toplamı"]',{hasText:/^0 soru$/}).waitFor();
  await panel.getByText('Bu dönem için sayfa kaydı yok.').waitFor();
  expect(await panel.getByText(/Ölçülen başarı|22 soru/).count()).toBe(0);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('168 duration panel hides ratios for missing goals and incomplete history',async()=>{
 const record=(id:string,minutes:number)=>({id,date:day,minutes,questions:0,subjectName:'Fen',resourceName:null,startPage:null,endPage:null});
 let tasks:Record<string,unknown>[]=[{targetMinutes:null}],study=[record('a',30)];
 const s=await setup('STUDENT',()=>({today:day,tasks,study})),p=s.page;
 try{
  await button(p,'Ortaokul').click();await button(p,'Performansım').click();
  const duration=p.getByRole('region',{name:'Çalışma süresi',exact:true});
  const daily=duration.getByRole('region',{name:'Bugün çalışma süresi'});
  await daily.getByText('Hedef belirlenmedi').waitFor();
  await daily.getByText('Gerçekleşen 30 dk').waitFor();
  expect(await duration.innerText()).not.toContain('%');
  expect(await duration.locator('progress').count()).toBe(0);
  tasks=[{targetMinutes:60}];await button(p,'Yenile').click();
  await daily.getByText('Tamamlanma %50').waitFor();
  study=[record('a',75)];await button(p,'Yenile').click();
  await daily.getByText('Hedef 15 dk aşıldı.').waitFor();
  study=Array.from({length:301},(_,i)=>record(String(i),1));await button(p,'Yenile').click();
  await daily.getByText('Kayıtlarda görünen 300 dk').waitFor();
  expect(await duration.innerText()).not.toContain('%');
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('169 subject details reconcile with the school year and exclude unscored rows from accuracy',async()=>{
 const row=(id:string,subjectName:string,questions:number,minutes:number,score:string|null)=>({id,subjectName,questions,minutes,score,date:day,resourceName:'Kitap '+id,startPage:null,endPage:null});
 const study=[row('a','Fen',8,15,'Test 1 · D 7 · Y 1 · B 2'),row('b','Fen',4,5,null),row('c','Türkçe',3,6,null),
  {...row('d','Fen',90,90,null),date:'2026-08-31'}];
 const s=await setup('STUDENT',()=>({today:day,tasks:[],study})),p=s.page;
 try{
  await button(p,'Ortaokul').click();await button(p,'Performansım').click();
  const group=p.getByRole('region',{name:'Ders dağılımı'});
  await group.getByText('Başarı %70 (7/10)').waitFor();
  await group.getByText('Başarı verisi yok').waitFor();
  await group.getByText('12 soru · 20 dk').click();
  expect(await group.locator('li:visible').count()).toBe(2);
  await group.getByText('8 soru · 15 dk',{exact:true}).waitFor();
  await group.getByText('4 soru · 5 dk',{exact:true}).waitFor();
  await group.getByText('3 soru · 6 dk',{exact:true}).first().click();
  expect(await group.locator('li:visible').count()).toBe(3);
  expect(await group.getByText(/Kitap d/).count()).toBe(0);
  await p.locator('[aria-label="Okul yılı soru toplamı"]',{hasText:/^15 soru$/}).waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('170 homework chart opens the same grouped, individual and approved rows',async()=>{
 const verified={completed:true,verificationStatus:'VERIFIED',canSubmit:false};
 const pack={id:'12345678-1234-4234-8234-123456789012',studentId:'pupil',studentName:'Deneme',title:'İki bölüm',taskDate:day,dueDate:day,percent:50,completed:false,verified:false,canApprove:false,
  parts:[{taskId:'0',label:'A',position:1,percent:100,completed:true,verified:true},{taskId:'1',label:'B',position:2,percent:0,completed:false,verified:false}]};
 let sample:{today:string;tasks:Record<string,unknown>[];packages?:unknown[]}={today:day,packages:[pack],
   tasks:[verified,{},verified,{completed:true,canSubmit:false},{taskDate:'2026-12-28',dueDate:'2026-12-28'},{}]};
 const s=await setup('STUDENT',()=>sample),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  const chart=p.getByRole('region',{name:'Ödev durumu'});
  for(const [label,n,max] of [['Tamamlanan',2,5],['Bekleyen',3,5],['Öğretmen onaylı',2,5]] as const){
   await button(p,'Performansım').click();
   const bar=chart.getByRole('button',{name:label+' · '+n+' / '+max+' · Listeyi aç',exact:true});
   await chart.waitFor();
   expect(await bar.count()).toBe(1);
   await bar.click();
   await p.locator('button[aria-pressed=true]').filter({hasText:label}).waitFor();
   const rows=label==='Öğretmen onaylı'?p.getByRole('region',{name:'Öğretmen onaylı görevler'}).locator('article'):p.locator('main > article');
   expect(await rows.count()).toBe(n);
   if(label==='Bekleyen')await p.getByText('İki bölüm',{exact:true}).waitFor();
   await button(p,'Ana Sayfa').click();
  }
  sample={today:day,tasks:[]};await button(p,'Yenile').click();await button(p,'Performansım').click();
  await chart.getByText('Gösterilecek ödev yok.').waitFor();
  expect(await chart.locator('button').count()).toBe(0);
  sample={today:day,tasks:[verified,...Array(499).fill({}),verified]};
  await button(p,'Yenile').click();
  await chart.getByText(/Grafikler yalnızca/).waitFor();
  await chart.getByRole('button',{name:'Öğretmen onaylı · 1 / 500 · Listeyi aç'}).click();
  await p.getByText('Son 500 ödev içinde 1 onaylı görev gösteriliyor.').waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('171 combines inclusive dates, subject and resource on both student screens',async()=>{
 const record=(id:string,date:string,subjectName:string|null,resourceName:string|null,questions:number)=>({
  id,date,subjectName,resourceName,questions,minutes:5,startPage:1,endPage:2});
 const study=[record('a',day,'Fen','Kitap A',10),record('b','2026-12-26','Fen','Kitap A',20),
  record('c',day,'Fen','Kitap B',30),record('d',day,'Türkçe','Kitap A',40),record('e',day,null,null,5)];
 const s=await setup('STUDENT',()=>({today:day,tasks:[],study})),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  for(const performance of [true,false]){
   await p.locator('.arena-student-menu').getByRole('button',{name:performance?'Performansım':'Çalışmalarım'}).click();
   const filters=p.getByRole('region',{name:'Çalışma filtreleri'});
   const start=filters.getByLabel('Başlangıç tarihi'),end=filters.getByLabel('Bitiş tarihi');
   const [subject,resource]=[filters.locator('select').nth(0),filters.locator('select').nth(1)];
   const clear=button(p,'Filtreleri temizle');
   const entries=performance?p.getByRole('region',{name:'Ders dağılımı'}).locator('li'):p.locator('main > article');
   await filters.waitFor();expect(await entries.count()).toBe(5);
   await start.fill('2026-12-26');await end.fill(day);
   await subject.selectOption({label:'Fen'});await resource.selectOption({label:'Kitap A'});
   await filters.getByText('2 kayıt · 30 soru · 10 dk').waitFor();
   expect(await entries.count()).toBe(2);
   await start.fill(day);await filters.getByText('1 kayıt · 10 soru · 5 dk').waitFor();
   expect(await entries.count()).toBe(1);
   await start.fill('2026-12-28');
   await filters.getByRole('alert').waitFor();expect(await entries.count()).toBe(0);
   await start.fill('2026-12-25');await end.fill('2026-12-25');
   await filters.getByText('Bu filtrelere uygun çalışma kaydı yok.').waitFor();
   expect(await entries.count()).toBe(0);
   await clear.click();expect(await entries.count()).toBe(5);
   for(const control of [start,end,subject,resource])expect(await control.inputValue()).toBe('');
   await resource.selectOption({label:'Kitap B'});await subject.selectOption({label:'Türkçe'});
   expect(await resource.inputValue()).toBe('');
   await filters.getByText('1 kayıt · 40 soru · 5 dk').waitFor();
   await clear.click();await resource.selectOption({label:'Kaynak belirtilmemiş'});
   await filters.getByText('1 kayıt · 5 soru · 5 dk').waitFor();
   await button(p,'Ana Sayfa').click();
  }
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('172 matches status and rejection messages on home cards, lists and weekly plan',async()=>{
 const reason='Eksik sayfaları tamamla.';
 const tasks=[
  {verificationStatus:'REJECTED',rejectionReason:reason},
  {taskDate:'2026-12-26',dueDate:'2026-12-26'},
  {status:'IN_PROGRESS',rejectionReason:'Gizli'},
  {status:'COMPLETED',completed:true,canSubmit:false},
  {verificationStatus:'VERIFIED',completed:true,canSubmit:false,rejectionReason:'Gizli'},
  {status:'LATE_COMPLETED',completed:true,canSubmit:false},
  {status:'LATE_COMPLETED',verificationStatus:'VERIFIED',completed:true,canSubmit:false},
  {verificationStatus:'REJECTED',rejectionReason:'DIRECT_074:PENDING'},
  {verificationStatus:'REJECTED',rejectionReason:'  '},
 ];
 const expected=['Reddedildi','Gecikmiş','Devam ediyor','Teslim edildi · Onay bekliyor','Onaylandı',
   'Geç tamamlandı · Teslim edildi · Onay bekliyor','Geç tamamlandı · Onaylandı','Reddedildi','Reddedildi'];
 const s=await setup('STUDENT',()=>({today:day,tasks})),p=s.page;
 try{
  await button(p,'Ortaokul').click();
  async function verify(ids:number[]){
   await p.getByText(reason,{exact:false}).waitFor();
   for(const id of ids){
    const row=p.locator('article').filter({has:p.getByRole('heading',{name:'Görev '+id,exact:true})});
    expect(await row.getByText(expected[id],{exact:true}).count()).toBe(1);
   }
   expect(await p.getByText(/Ret açıklaması/).count()).toBe(1);
   expect(await p.getByText(/Gizli|DIRECT_074/).count()).toBe(0);
  }
  await verify([0,1,2,7,8]);
  await button(p,'Ödevler').click();await button(p,'Tümü').click();
  await verify(tasks.map((_,i)=>i));
  await button(p,'Haftalık Plan').click();await verify(tasks.map((_,i)=>i));
  await button(p,'Ödevler').click();await button(p,'Bugün').click();
  await verify([0,2,3,4,5,6,7,8]);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('173 teacher detail rechecks roster, preserves search and clears revoked students',async()=>{
 let revoke=false;
 const s=await setup('TEACHER',undefined,()=>revoke),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  const openList=()=>p.getByText('Öğrencilerim',{exact:true}).click();
  const openDetail=()=>button(p,'Orta Öğrenci öğrenci detayı').click();
  const panel=p.getByRole('region',{name:'Öğrenci detayı'});
  await openList();
  await p.getByLabel('Öğrenci ara').fill('8-A');
  for(const name of ['Çalışma raporu','Sınavlar'])await button(p,name).waitFor();
  await openDetail();
  await panel.getByRole('heading',{name:'Orta Öğrenci'}).waitFor();
  for(const name of ['Çalışma raporu','Sınavlar'])await panel.getByRole('button',{name}).waitFor();
  await button(p,'Öğrencilerime dön').click();
  expect(await p.getByLabel('Öğrenci ara').inputValue()).toBe('8-A');
  revoke=true;
  await openDetail();
  await panel.getByRole('status').waitFor();
  expect(await panel.innerText()).not.toContain('Orta Öğrenci');
  expect(await panel.getByRole('button').count()).toBe(1);
  revoke=false;
  await p.getByLabel('Okul kademesi').selectOption(H);
  await openList();
  await button(p,'Lise Öğrenci öğrenci detayı').click();
  await panel.getByRole('heading',{name:'Lise Öğrenci'}).waitFor();
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},20000);
for(const detail of [true,false])for(const exam of [true,false]){
 browserTest('173 shortcut '+(detail?'detail':'list')+' '+(exam?'exam':'report'),async()=>{
  const s=await setup('TEACHER'),p=s.page;
  try{
   await p.setViewportSize({width:exam?390:1440,height:900});
   await p.getByText('Öğrencilerim',{exact:true}).click();
   if(detail)await button(p,'Orta Öğrenci öğrenci detayı').click();
   const link=button(p,exam?'Sınavlar':'Çalışma raporu');
   await link.waitFor();
   expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   const action=exam?'teacher-school-exam-preview':'teacher-school-reports-preview';
   const request=p.waitForRequest(r=>r.postData()?.includes(action)===true);
   await link.click();
   expect((await request).postDataJSON()).toMatchObject({educationLevel:M,data:{studentId:'Ortapupil'}});
  }finally{await s.close();}
 },20000);
}

browserTest('174 detail clears old profile before next student resolves',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 let release=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 try{
  await p.setViewportSize({width:390,height:844});
  await p.getByText('Öğrencilerim',{exact:true}).waitFor();
  await p.route('**/api/data',async route=>{
   const body=route.request().postDataJSON();
   if(body.action!=='teacher-school-portal-preview')return route.fallback();
   const id=body.detailStudentId;
   if(id==='second')await gate;
   const students=['Ortapupil','second'].map((key,i)=>({id:key,name:i?'İkinci':'İlk',className:'8-A',gradeLevel:8,individuallyAssigned:false}));
   const detail=id==='Ortapupil'?{id,schoolName:'Birinci Kurum',studentNumber:'0017',permittedPhone:'111111',parentPhone:'Gizli'}:
     {id,schoolName:'İkinci Kurum',studentNumber:'0023',permittedParentPhone:'222222',phone:'Gizli'};
   return route.fulfill({json:{success:true,data:{access:{assignedLevels:[M,H],grantedLevels:[M,H],allowedLevels:[M,H],defaultLevel:M,status:'READY'},educationLevel:M,studentCount:2,students,detail}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  const panel=p.getByRole('region',{name:'Öğrenci detayı'});
  await panel.getByText('0017').waitFor();
  for(const value of ['Birinci Kurum','8-A','111111'])expect(await panel.innerText()).toContain(value);
  expect(await panel.innerText()).not.toMatch(/Gizli|Veli telefonu/);
  await button(p,'Öğrencilerime dön').click();
  const pending=p.waitForRequest(r=>r.postData()?.includes('"detailStudentId":"second"')===true);
  await button(p,'İkinci öğrenci detayı').click();
  await pending;
  expect(await p.locator('main').innerText()).not.toMatch(/0017|111111|Birinci Kurum/);
  release();
  await panel.getByText('0023').waitFor();
  expect(await panel.innerText()).toContain('222222');
  expect(await panel.innerText()).not.toMatch(/0017|111111|Birinci Kurum|Gizli|Öğrenci telefonu/);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(s.errors).toEqual([]);
 }finally{release();await s.close();}
},20000);

browserTest('175 admin shortcut checks grade, target and duplicate before confirmation',async()=>{
 const s=await setup('STUDENTS',undefined,undefined,true),p=s.page;
 try{
  await p.getByText('Orta Öğrenci 0',{exact:true}).click();
  await button(p,'Kaynak Ata').click();
  const select=p.getByLabel('Atanacak kaynak');
  await select.waitFor();
  expect(await select.locator('option[value="Ortabook2"]').count()).toBe(0);
  await select.selectOption('Ortabook1');
  await p.getByText(/öğrenci ve kademe eşleşmesi doğrulanamadı/).waitFor();
  await select.selectOption('Ortabook0');
  await button(p,'Kaynağı ata').click();
  const review=p.getByRole('region',{name:'Yönetim işlemi önizlemesi'});
  expect(await review.innerText()).toContain('Orta Kitap 0 → Orta Öğrenci 0');
  expect(s.writes).toEqual([]);
  await button(p,'Vazgeç').click();
  await p.getByText('Orta Öğrenci 1',{exact:true}).click();
  expect(await select.count()).toBe(0);
  await button(p,'Kaynak Ata').click();
  await select.selectOption('Ortabook0');
  await p.getByText('Bu kaynak öğrenciye zaten atanmış.').waitFor();
  await button(p,'Lise').click();
  await p.getByText('Lise Öğrenci 0',{exact:true}).click();
  await button(p,'Kaynak Ata').click();
  await select.selectOption('Lisebook0');
  await button(p,'Kaynağı ata').click();
  const req=p.waitForRequest(r=>r.postData()?.includes('admin-school-mutate')===true);
  await button(p,'Onayla ve kaydet').click();
  expect((await req).postDataJSON()).toMatchObject({educationLevel:H,data:{operation:'ASSIGN_RESOURCE',kind:'STUDENT',targetId:'Lise0',resourceId:'Lisebook0'}});
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('175 teacher shortcut restricts homework to verified pupil, clears on level change',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kaynak Ata').click();
  const target=p.getByLabel('Sınıf ve ders');
  await target.selectOption({index:1});
  await p.getByText(/Öğrenci veya kaynak yetkisi doğrulanamadı/).waitFor();
  expect(await p.getByLabel(/^Kitap/).count()).toBe(0);
  let wrongLevel=true;
  await p.route('**/api/data',async route=>{
   const {action,data}=route.request().postDataJSON();
   if(action!=='teacher-school-assignment-options'||!data.target)return route.fallback();
   return route.fulfill({json:{success:true,data:{educationLevel:wrongLevel?H:M,recipients:[{id:'Ortapupil',name:'Orta Öğrenci'},{id:'other',name:'Başka öğrenci'}],books:[{id:'book',name:'Kitap A',startPage:1,endPage:100}],tests:[]}}});
  });
  await target.selectOption({index:0});await target.selectOption({index:1});
  await p.getByText(/Öğrenci veya kaynak yetkisi doğrulanamadı/).waitFor();
  wrongLevel=false;
  await target.selectOption({index:0});await target.selectOption({index:1});
  await p.getByLabel(/^Kitap/).waitFor();
  expect(await p.getByLabel(/^Öğrenci kapsamı/).count()).toBe(0);
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Sayfa aralığı').click();
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByLabel('İlk sayfa').fill('1');await p.getByLabel('Son sayfa').fill('4');
  expect(s.writes).toEqual([]);
  const req=p.waitForRequest(r=>r.postData()?.includes('teacher-school-assignment-create')===true);
  await button(p,'Ödevi ver').click();
  expect((await req).postDataJSON()).toMatchObject({educationLevel:M,data:{selectionMode:'SELECTED',studentIds:['Ortapupil'],resourceId:'book',taskType:'PAGE_TARGET'}});
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Lise Öğretmen Portalı',{exact:true}).waitFor();
  expect(await target.count()).toBe(0);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);

browserTest('K3 teacher dashboard shortcuts open at the top on mobile',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:320,height:568});
  // Keep both views scrollable so browser clamping cannot hide a stale offset.
  await p.addStyleTag({content:'main { min-height: 1800px }'});
  const menu=p.getByText('Öğretmen menüsü',{exact:true});
  for(const label of ['Öğrencilerim','Kaynaklarım','Haftalık Plan','Raporlar','Deneme Sonuçları']){
   await menu.waitFor();
   const link=p.getByText(label,{exact:true}).first();
   await link.evaluate(el=>{
    window.scrollTo(0,400);
    if(window.scrollY===0)throw Error('Fixture did not scroll');
    (el.closest('button') as HTMLButtonElement).click();
   });
   await menu.waitFor({state:'hidden'});
   await p.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
   expect(await p.evaluate(()=>window.scrollY),label).toBe(0);
   await button(p,'Geri').click();
  }
  await menu.waitFor();
  expect(s.writes).toEqual([]);
 }finally{await s.close();}
},45000);

browserTest('176 student weekly shortcut preserves filtered list position and rejects stale access',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.getByText('Öğrencilerim',{exact:true}).waitFor();
  const weeks:string[]=[];
  let revoked=false;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel:l}=route.request().postDataJSON();
   const ok=(value:unknown)=>route.fulfill({json:{success:true,data:value}});
   if(action==='teacher-school-portal-preview'){
    const grade=l===H?11:8;
    const students=Array.from({length:55},(_,i)=>({id:l+i,name:'Öğrenci '+i,className:grade+'-A',gradeLevel:grade,individuallyAssigned:false})).filter(x=>!revoked||x.id!==l+'40');
    return ok({access:{assignedLevels:[M,H],grantedLevels:[M,H],allowedLevels:[M,H],defaultLevel:M,status:'READY'},educationLevel:l,studentCount:students.length,students});
   }
   if(action==='teacher-school-weekly-preview'){
    weeks.push(data.studentId);
    const end=new Date(data.weekStart);end.setUTCDate(end.getUTCDate()+6);
    return ok({educationLevel:l,studentId:data.studentId,weekStart:data.weekStart,weekEnd:end.toISOString().slice(0,10),taskCount:0,tasks:[]});
   }
   return route.fallback();
  });
  const level=p.getByLabel('Okul kademesi');
  for(const l of [H,M]){
   await p.setViewportSize({width:l===H?390:1440,height:700});
   await level.selectOption(l);
   await p.getByText('Öğrencilerim',{exact:true}).click();
   const filter=p.getByLabel('Öğrenci ara');
   const term=l===H?'11-A':'8-A';
   await filter.fill(term);
   const row=p.getByRole('listitem').filter({hasText:'Öğrenci 40'});
   const shortcut='Haftalık Programını Aç';
   const open=row.getByRole('button',{name:l===H?'Öğrenci 40 öğrenci detayı':shortcut});
   await open.evaluate(el=>el.scrollIntoView({block:'center'}));
   const y=await p.evaluate(()=>scrollY);
   expect(y).toBeGreaterThan(0);
   await open.click();
   if(l===H)await button(p,shortcut).click();
   await p.getByRole('heading',{name:'Pazartesi'}).waitFor();
   expect(await p.getByLabel('Öğrenci',{exact:true}).inputValue()).toBe(l+'40');
   expect(weeks.at(-1)).toBe(l+'40');
   await button(p,'Sonraki hafta').click();
   await p.getByRole('heading',{name:'Pazartesi'}).waitFor();
   expect(weeks.at(-1)).toBe(l+'40');
   await button(p,l===H?'Geri':'Öğrencilerime dön').click();
   await row.waitFor();
   expect(await filter.inputValue()).toBe(term);
   expect(await p.evaluate(()=>scrollY)).toBe(y);
  }
  const before=weeks.length;
  revoked=true;
  await p.getByRole('listitem').filter({hasText:'Öğrenci 40'}).getByRole('button',{name:'Haftalık Programını Aç'}).click();
  await p.getByText('Öğrenci güncel yetki listenizde bulunamadı.').waitFor();
  expect(weeks.length).toBe(before);
  await button(p,'Öğrencilerime dön').click();
  await p.getByLabel('Öğrenci ara').waitFor();
  await button(p,'Geri').click();
  await p.getByText('Haftalık Plan',{exact:true}).click();
  await p.getByRole('heading',{name:'Pazartesi'}).waitFor();
  expect(weeks.at(-1)).toBe(M+'0');
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},40000);

browserTest('177 same week and scope produce matching question cards on both panels',async()=>{
 const today='2026-12-30',startDate='2026-12-28',endDate='2027-01-03';
 const study=[['2027-01-01',50],[today,17],[startDate,23],['2026-12-27',200]].map(([date,questions],i)=>({id:String(i),date:String(date),questions:Number(questions),minutes:10,subjectName:'Fen',resourceName:null,startPage:null,endPage:null}));
 const tasks=[{taskDate:'2027-01-04',targetQuestions:99},{taskDate:endDate,targetQuestions:30},{taskDate:startDate,targetQuestions:50}];
 const card=(p:Page)=>p.getByRole('region',{name:'Haftalık soru hedefi',exact:true});
 const result=async(p:Page)=>{
  const c=card(p);await c.getByText('Tamamlanma %50',{exact:true}).waitFor();
  return c.locator('strong,dd').allInnerTexts();
 };
 const student=await setup('STUDENT',()=>({today,tasks,study}));
 try{
  const p=student.page;
  await button(p,'Ortaokul').click();await button(p,'Performansım').click();
  expect(await result(p)).toEqual(['Tamamlanma %50','80 soru','40 soru']);
  expect(student.errors).toEqual([]);
 }finally{await student.close();}
 const teacher=await setup('TEACHER'),p=teacher.page;
 try{
  await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
  await p.setViewportSize({width:390,height:844});
  let wrong=false;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-reports-preview')return route.fallback();
   const totals={tasks:2,completed:1,overdue:0,targetQuestions:80,targetMinutes:0,studyCount:3,questions:90,minutes:30};
   const id=wrong?'other':'Ortapupil';
   return route.fulfill({json:{success:true,data:{...data,studentId:id,educationLevel,startDate,endDate,studentCount:1,classes:[],totals,students:[{id,name:'Orta Öğrenci',className:'8-A',classId:'a',...totals}],studyRecords:study.slice(0,3),overdueTasks:[]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  const open=()=>button(p,'Orta Öğrenci öğrenci detayı').click();
  await open();expect(await result(p)).toEqual(['Tamamlanma %50','80 soru','40 soru']);
  await button(p,'Öğrencilerime dön').click();wrong=true;await open();
  await p.getByText('Haftalık soru bilgisi doğrulanamadı.').waitFor();
  expect(await card(p).count()).toBe(0);
  expect(teacher.errors).toEqual([]);expect(teacher.writes).toEqual([]);
 }finally{await teacher.close();}
},40000);

browserTest('178 minutes distinguish missing, measured zero and partial work in both views',async()=>{
 const today='2026-12-30';
 const row=(id:string,minutes:number,minutesMissing=false)=>({id,date:today,minutes,minutesMissing,questions:3,subjectName:'Fen',resourceName:null,startPage:null,endPage:null});
 const samples=[
  {study:[row('a',0,true)],text:'Süre girilmedi',rate:null},
  {study:[row('a',0)],text:'0 dk',rate:0},
  {study:[row('a',30),row('b',0,true)],text:'30 dk · 1 kayıtta süre eksik',rate:null},
  {study:[row('a',30)],text:'30 dk',rate:50},
  {study:[],text:'Çalışma kaydı yok',rate:null},
 ];
 let sample=samples[0];
 for(const teacher of [false,true]){
  const s=await setup(teacher?'TEACHER':'STUDENT',()=>({today,tasks:[{targetMinutes:60}],study:sample.study})),p=s.page;
  try{
   await p.setViewportSize({width:390,height:844});
   if(teacher){
    await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
    await p.route('**/api/data',async route=>{
     const {action,data,educationLevel}=route.request().postDataJSON();
     if(action!=='teacher-school-reports-preview')return route.fallback();
     const studyRecords=sample.study;
     const duration={targetMinutes:60,minutes:studyRecords.reduce((n,r)=>n+r.minutes,0),studyCount:studyRecords.length,missingMinutes:studyRecords.filter(r=>r.minutesMissing).length};
     const totals={...duration,tasks:1,completed:0,overdue:0,targetQuestions:0,questions:3*duration.studyCount};
     return route.fulfill({json:{success:true,data:{...data,educationLevel,startDate:'2026-12-28',endDate:'2027-01-03',studentCount:1,classes:[],totals,students:[{id:'Ortapupil',name:'Orta Öğrenci',className:'8-A',classId:'a',...totals}],studyRecords,overdueTasks:[],durationToDate:{today,...duration}}}});
    });
    await p.getByText('Öğrencilerim',{exact:true}).click();
   }else{sample=samples[0];await button(p,'Ortaokul').click();await button(p,'Performansım').click();}
   const card=p.getByRole('region',{name:'Bu hafta çalışma süresi',exact:true});
   for(const item of samples){
    sample=item;
    if(teacher)await button(p,'Orta Öğrenci öğrenci detayı').click();
    else if(item!==samples[0])await button(p,'Yenile').click();
    await card.getByText('Gerçekleşen '+item.text,{exact:true}).waitFor();
    expect(await card.innerText()).toContain('Hedef 60 dk');
    if(item.rate===null)expect(await card.innerText()).not.toContain('%');
    else expect(await card.innerText()).toContain('Tamamlanma %'+item.rate);
    if(teacher)await button(p,'Öğrencilerime dön').click();
   }
   expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
  }finally{await s.close();}
 }
},60000);

browserTest('179 weekly completion separates approved, pending, rejected and open tasks',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  const today='2026-12-30';
  await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
  let counts={total:7,approved:2,review:3,rejected:1,open:1};
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-reports-preview')return route.fallback();
   const totals={tasks:counts.total,completed:counts.review,overdue:0,targetQuestions:0,questions:0,targetMinutes:0,studyCount:0,minutes:0};
   return route.fulfill({json:{success:true,data:{...data,educationLevel,startDate:'2026-12-28',endDate:'2027-01-03',studentCount:1,classes:[],totals,students:[{...totals,id:data.studentId,name:'Test',className:null,classId:null}],studyRecords:[],overdueTasks:[],completionToDate:{today,...counts}}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  const done=p.getByRole('region',{name:'Görev tamamlama',exact:true});
  const verify=p.getByRole('region',{name:'Öğretmen doğrulaması',exact:true});
  const open=()=>button(p,'Orta Öğrenci öğrenci detayı').click();
  const back=()=>button(p,'Öğrencilerime dön').click();
  await p.setViewportSize({width:390,height:844});
  await open();
  await done.getByText('5 / 7 tamamlandı').waitFor();
  expect(await done.innerText()).toContain('Reddedildi · 1');
  expect(await done.innerText()).toContain('Teslim edilmedi · 1');
  expect(await verify.innerText()).toContain('Onaylandı · 2');
  expect(await verify.innerText()).toContain('Onay bekliyor · 3');
  expect(await verify.locator('progress').getAttribute('max')).toBe('5');
  await back();
  counts={total:2,approved:0,review:2,open:0,rejected:0};
  await open();await verify.getByText('Onaylandı · 0').waitFor();
  expect(await verify.innerText()).toContain('Onay bekliyor · 2');
  await back();await p.setViewportSize({width:1440,height:900});
  counts={total:0,approved:0,review:0,open:0,rejected:0};
  await open();await done.getByText('Bu hafta henüz görev verilmedi.').waitFor();
  await verify.getByText('Doğrulanacak teslim yok.').waitFor();
  expect(await verify.locator('progress').count()).toBe(0);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},40000);

browserTest('180 daily tab keeps scoped records, dates and task status separate',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  const today='2026-12-30';
  await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
  let wrong=false;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   const ok=(value:unknown)=>route.fulfill({json:{success:true,data:value}});
   if(action==='teacher-school-weekly-preview'){
    const task={id:'a',studentId:'Ortapupil',studentName:'Orta Öğrenci',subjectName:'Matematik',resourceName:'Kitap A',title:'Kesirler',taskType:'FREE_TASK',taskDate:today,dueDate:today,status:'COMPLETED',verificationStatus:'PENDING',isCompleted:true,canApprove:true,targetQuestions:40,targetMinutes:30,startPage:null,endPage:null};
    return ok({educationLevel,...data,weekEnd:'2027-01-03',taskCount:1,tasks:[task]});
   }
   if(action==='teacher-school-day-study'){
    const r={id:'r',date:today,subjectName:'Matematik',resourceName:'Kitap A',taskId:'a',taskTitle:'Kesirler',questions:10,minutes:0,startPage:4,endPage:6};
    const records=data.date===today?[r,{...r,id:'b',minutes:null},{...r,id:'c',taskId:null,taskTitle:null,minutes:12}]:[];
    return ok({educationLevel,...data,studentId:wrong?'other':data.studentId,records,studyCount:records.length});
   }
   return route.fallback();
  });
  await p.setViewportSize({width:390,height:844});
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Günlük görevler ve çalışma kayıtları').click();
  const tasks=p.getByRole('region',{name:'Günlük görevler',exact:true});
  const rows=p.getByRole('region',{name:'Çalışma kayıtları',exact:true});
  await tasks.getByText('Bu görev için 2 çalışma kaydı').waitFor();
  expect(await tasks.innerText()).toContain('Teslim edildi · Onay bekliyor');
  expect(await tasks.innerText()).toContain('30.12.2026');
  expect(await rows.getByRole('article').count()).toBe(3);
  for(const label of ['Serbest çalışma','Süre girilmedi','0 dk','Sayfa 4–6'])expect(await rows.innerText()).toContain(label);
  await button(p,'Sonraki gün').click();
  await tasks.getByText('Bu gün için planlanmış görev yok.').waitFor();
  await rows.getByText('Bu gün için çalışma kaydı yok.').waitFor();
  expect(await rows.innerText()).not.toContain('Kesirler');
  wrong=true;
  await button(p,'Bugün').click();
  await rows.getByRole('alert').waitFor();
  await tasks.getByText('Kesirler').waitFor();
  expect(await rows.getByRole('article').count()).toBe(0);
  wrong=false;
  await button(p,'Yenile').click();
  await rows.getByText('Serbest çalışma').waitFor();
  await button(p,'Haftalık özet').click();
  expect(await rows.count()).toBe(0);
  await button(p,'Öğrencilerime dön').click();
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Lise Öğrenci öğrenci detayı').click();
  expect(await rows.count()).toBe(0);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},40000);

browserTest('181 authorized subjects isolate scope and clear results after revocation',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let mode='allow';
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-subjects')return route.fallback();
   if(mode==='deny')return route.fulfill({status:403,json:{success:false}});
   const row={id:'math',name:'Matematik',tasks:2,target:80,questions:60,minutes:30,studyCount:2,missingMinutes:1,resources:['Kaynak A']};
   return route.fulfill({json:{success:true,data:{...data,educationLevel,today:'2026-12-30',subjects:mode==='empty'?[]:[row,{...row,id:'science',name:'Fen',target:0,resources:[]}]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  const tab=button(p,'Ders ve branş dağılımı');
  await tab.click();
  const panel=p.getByRole('region',{name:'Ders ve branş dağılımı'});
  await panel.getByText('Matematik').waitFor();
  expect(await panel.getByRole('article').count()).toBe(2);
  expect(await panel.innerText()).toContain('60 soru · %75');
  expect(await panel.innerText()).toContain('1 kayıtta süre eksik');
  expect(await panel.innerText()).toContain('Hedef belirlenmedi');
  mode='deny';await button(p,'Yenile').click();
  await panel.getByRole('alert').waitFor();
  expect(await panel.innerText()).not.toContain('Kaynak A');
  mode='empty';await button(p,'Yenile').click();
  await panel.getByText(/görüntüleyebileceğiniz ders yok/).waitFor();
  await button(p,'Haftalık özet').click();expect(await panel.count()).toBe(0);
  await tab.click();await button(p,'Öğrencilerime dön').click();
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Lise Öğrenci öğrenci detayı').click();
  expect(await tab.getAttribute('aria-pressed')).toBe('false');
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},40000);

browserTest('182 scoped history and prior work return to same student',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let mode='allow';
  const writes:unknown[]=[];
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   const ok=(value:unknown)=>route.fulfill({json:{success:true,data:value}});
   if(action==='teacher-school-history'){
    if(mode==='deny')return route.fulfill({status:403,json:{success:false}});
    const events=mode==='empty'?[]:[{id:'log',at:'2026-12-30T09:00:00Z',action:writes.length?'PRIOR_WORK':'TASK_APPROVAL_REVOKED',subject:'Matematik',taskDate:'2026-12-29',title:'Kesirler',payload:{note:'Gizli'}}];
    return ok({studentId:data.studentId,educationLevel,more:false,events});
   }
   if(action==='teacher-school-homework-preview'){
    const targets=['Ortapupil','other'].map(studentId=>({studentId,studentName:studentId==='other'?'Diğer':'Orta Öğrenci',teacherId:'teacher',subjectId:'math',subjectName:'Matematik'}));
    return ok({educationLevel,tasks:[],taskCount:0,targets,targetCount:2,activeCount:0,pendingCount:0,overdueCount:0});
   }
   if(action==='teacher-school-homework-create'){
    writes.push(data);return ok({educationLevel,id:'task-prior-'+data.requestId,replayed:false});
   }
   return route.fallback();
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'İşlem geçmişi').click();
  const panel=p.getByRole('region',{name:'İşlem geçmişi ve denetim izleri'});
  await panel.getByText('Onay geri alındı').waitFor();
  expect(await panel.innerText()).toContain('12:00');
  expect(await panel.innerText()).not.toContain('Gizli');
  await button(p,'Geçmiş çalışma ekle').click();
  const target=p.getByLabel('Öğrenci ve ders');
  await target.waitFor();
  expect(await target.locator('option').count()).toBe(2);
  await button(p,'Vazgeç').click();
  await panel.waitFor();expect(writes).toEqual([]);
  await button(p,'Geçmiş çalışma ekle').click();
  await target.selectOption({index:1});
  await p.locator('form textarea').fill('Kesirler');
  await button(p,'Onaylı kaydet').click();
  await panel.getByText('Geçmiş çalışma onaylı eklendi').waitFor();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({studentId:'Ortapupil',subjectId:'math',teacherId:'teacher',priorWork:true});
  mode='deny';await panel.getByText('Yenile').click();await panel.getByRole('alert').waitFor();
  expect(await panel.innerText()).not.toContain('Kesirler');
  mode='empty';await panel.getByText('Yenile').click();await panel.getByText('Görüntülenebilir işlem yok.').waitFor();
  await button(p,'Öğrencilerime dön').click();
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Lise Öğrenci öğrenci detayı').click();
  expect(await panel.count()).toBe(0);
  expect(s.errors).toEqual([]);expect(s.writes).toEqual([]);
 }finally{await s.close();}
},40000);

browserTest('183 scoped book progress and library',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let mode='ok';
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:100,startPage:11,endPage:30,studentCount:1,classCount:0,assignedPages:20,finishedPages:5};
   if(data.cardsFor===null)Object.assign(book,{startPage:1,endPage:100,assignedPages:40,finishedPages:10,studentCount:2});
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:mode==='deny'?'other':data.cardsFor,resourceCount:1,resources:[book]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  for(const label of ['Kesirler','Örnek Yayınları','Sayfa 11–30','%25','5/20 sayfa','15 sayfa kaldı'])await p.locator('article').getByText(label,{exact:true}).first().waitFor();
  mode='deny';
  await button(p,'Kitapları yenile').click();
  await p.getByText('Kitaplar doğrulanamadı.').waitFor();
  expect(await p.getByText('Kesirler').count()).toBe(0);
  mode='ok';
  await button(p,'Geri').click();
  await button(p,'Geri').click();
  await p.getByText('Kaynaklarım',{exact:true}).click();
  await p.getByText('10/40 sayfa').waitFor();
  await button(p,'Kesirler kitabını incele').waitFor();
 }finally{await s.close();}
},40000);

browserTest('184 scoped homework charts per book',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let invalid=false;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:100,startPage:11,endPage:30,studentCount:1,classCount:0,assignedPages:20,finishedPages:5};
   const resources=[{...book,homework:{assigned:5,completed:invalid?6:3}},{...book,id:'other',name:'Oran',homework:{assigned:0,completed:0}}];
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:2,resources}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  const chart=p.getByRole('figure',{name:'Kesirler ödev dağılımı'});
  await chart.waitFor();
  expect(await chart.locator('strong').allTextContents()).toEqual(['5','3','2']);
  expect(await chart.locator('[aria-hidden] > div').evaluateAll(nodes=>nodes.map(n=>(n as HTMLElement).style.width))).toEqual(['100%','60%','40%']);
  await p.getByText('Bu kaynaktan ödev atamadınız.').waitFor();
  invalid=true;
  await button(p,'Kitapları yenile').click();
  await p.getByText('Kitaplar doğrulanamadı.').waitFor();
  expect(await chart.count()).toBe(0);
 }finally{await s.close();}
},40000);

browserTest('185 scoped book matrix uses book bounds and keeps assignment separate',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:1200,bookStartPage:993,bookEndPage:1104,startPage:1095,endPage:1102,studentCount:1,classCount:0,assignedPages:8,finishedPages:2,homework:{assigned:5,completed:3}};
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:1,resources:[book]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  await p.getByText('Sayfa matrisi · 993–1104').click();
  const matrix=p.getByRole('group',{name:'Kesirler sayfa numaraları'});
  await matrix.waitFor();
  const cells=matrix.getByRole('img');
  expect(await cells.allTextContents()).toEqual(Array.from({length:100},(_,i)=>String(i+993)));
  await button(p,'Sonraki').click();
  await p.getByText('Sayfa 1093–1104').waitFor();
  expect(await cells.allTextContents()).toEqual(Array.from({length:12},(_,i)=>String(i+1093)));
  expect(await matrix.getByRole('img',{name:/Atama dışında/}).count()).toBe(4);
  expect(await button(p,'Sonraki').isDisabled()).toBe(true);
  await button(p,'Önceki').click();
  await p.getByText('Sayfa 993–1092').waitFor();
 }finally{await s.close();}
},40000);

browserTest('186 scoped page labels and counts across windows',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:1200,bookStartPage:993,bookEndPage:1104,startPage:1095,endPage:1102,studentCount:1,classCount:0,assignedPages:8,finishedPages:2,pageStates:[{start:1095,end:1097,state:"DONE"},{start:1098,end:1099,state:"MISSED"},{start:1101,end:1102,state:"ASSIGNED"}],homework:{assigned:5,completed:3}};
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:1,resources:[book]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  await p.getByText('Sayfa matrisi · 993–1104').click();
  const matrix=p.getByRole('group',{name:'Kesirler sayfa numaraları'});
  await matrix.waitFor();
  const cells=matrix.getByRole('img');
  expect(await cells.count()).toBe(100);
  await button(p,'Sonraki').click();
  await p.getByText('Sayfa 1093–1104').waitFor();
  expect(await cells.count()).toBe(12);
  for(const [label,total,shown] of [['Atanmış',2,2],['Tamamlanmış',3,3],['Yapılmamış',2,2],['Atanmamış',105,5]] as const){
   expect(await matrix.getByRole('img',{name:new RegExp(label+'$')}).count()).toBe(shown);
   expect(await p.locator('li').filter({hasText:label}).locator('strong').textContent()).toBe(String(total));
  }
  expect(await button(p,'Sonraki').isDisabled()).toBe(true);
  await button(p,'Önceki').click();
  await p.getByText('Sayfa 993–1092').waitFor();
 }finally{await s.close();}
},40000);

browserTest('187 scoped catalogue progress keeps legacy page homework',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:1200,bookStartPage:993,bookEndPage:1104,startPage:1095,endPage:1102,studentCount:1,classCount:0,assignedPages:8,finishedPages:2,catalogueTopics:[
    {id:'q',name:'Pay ve payda',unitId:'1',unitName:'Kesirler',total:3,completed:3},
    {id:'r',name:'Sıralama',unitId:'2',unitName:'Karşılaştırma',total:2,completed:1},
    {id:'z',name:'Sayı doğrusu',unitId:'2',unitName:'Karşılaştırma',total:2,completed:2}],pageStates:[{start:1095,end:1097,state:"DONE"},{start:1098,end:1099,state:"MISSED"},{start:1101,end:1102,state:"ASSIGNED"}],homework:{assigned:5,completed:3}};
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:2,resources:[book,{...book,id:'old',name:'Eski kitap',catalogueTopics:[]}]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  const section=p.getByRole('region',{name:'Kesirler katalog ilerlemesi'});
  await section.waitFor();
  expect(await section.locator('strong').allTextContents()).toEqual(['1/2','2/3','6/7','3/3','1/2','2/2']);
  await section.getByText('Konu başına çözülen testler').click();
  await section.getByText('Karşılaştırma · Sıralama').waitFor();
  const legacy=p.locator('article').filter({hasText:'Eski kitap'});
  await legacy.getByText('Bu kapsamda yayımlanmış test yok.').waitFor();
  await legacy.getByText('2/8 sayfa').waitFor();
  expect(await legacy.getByRole('figure').locator('strong').allTextContents()).toEqual(['5','3','2']);
  await legacy.getByText('Sayfa matrisi · 993–1104').click();
  await legacy.getByText('Ödev durumları · 112 sayfa').waitFor();
 }finally{await s.close();}
},40000);

browserTest('188 scoped test results distinguish delivery and approval',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   const book={id:'book',name:'Kesirler',publisher:'Örnek Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:1200,bookStartPage:993,bookEndPage:1104,startPage:1095,endPage:1102,studentCount:1,classCount:0,assignedPages:8,finishedPages:2,catalogueTopics:[
    {id:'q',name:'Pay ve payda',unitId:'1',unitName:'Kesirler',total:5,completed:4,
     tests:['VERIFIED','PENDING','REJECTED','INDEPENDENT',null].map((approval,i)=>({id:'test'+i,number:i+1,questions:10,
      result:approval?{correct:7-i,incorrect:2+i,blank:1,approval}:null}))}],pageStates:[{start:1095,end:1097,state:"DONE"},{start:1098,end:1099,state:"MISSED"},{start:1101,end:1102,state:"ASSIGNED"}],homework:{assigned:5,completed:3}};
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:2,resources:[book,{...book,id:'old',name:'Eski kitap',catalogueTopics:[]}]}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  const section=p.getByRole('region',{name:'Kesirler katalog ilerlemesi'});
  await section.waitFor();
  await section.getByText('Test sonuçları').click();
  for(const label of ['Doğru 7','Yanlış 2','Boş 1','Teslim edildi · Ödev onaylandı','Teslim edildi · Ödev onayı bekliyor','Teslim edildi · Ödev reddedildi','Bağımsız sonuç kaydedildi · Öğretmen onayı uygulanmaz','Geçerli teslim yok'])
   await section.getByText(label,{exact:true}).first().waitFor();
  expect(await section.getByText('Çözülen 9',{exact:true}).count()).toBe(4);
  await section.getByText('4/5',{exact:true}).first().waitFor();
  await section.getByText('Test sonuçları').click();
 }finally{await s.close();}
},40000);

browserTest('189 scoped filters, empty results, retry and reset on both teacher lists',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let fail=false;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-resource-preview')return route.fallback();
   if(fail)return route.fulfill({status:503,json:{success:false}});
   const base={publisher:'İz Yayınları',subjectName:'Matematik',gradeLevel:8,totalPages:100,startPage:11,endPage:30,studentCount:1,classCount:0,assignedPages:20,finishedPages:5,homework:{assigned:0,completed:0},catalogueTopics:[]};
   const resources=[
    {...base,id:'a',name:'Işık Matematik'},
    {...base,id:'b',name:'Işık Fen',subjectName:'Fen',gradeLevel:7,finishedPages:20},
    {...base,id:'c',name:'Geometri',publisher:'Denge',finishedPages:0},
    {...base,id:'d',name:'Doğa',subjectName:'Fen',publisher:null,gradeLevel:7,assignedPages:null,finishedPages:null}
   ];
   return route.fulfill({json:{success:true,data:{educationLevel,studentId:data.cardsFor,resourceCount:4,resources}}});
  });
  await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  await button(p,'Kitaplar').click();
  const fields=['Kaynak','Yayınevi','Ders','Sınıf','Sayfa ilerlemesi'];
  const setField=async(i:number,value:string)=>{
   if(!i)await p.getByLabel('Kitap ara',{exact:true}).fill(value);
   else await p.getByLabel(fields[i]+' filtresi',{exact:true}).selectOption(value);
  };
  const titles=p.locator('article h3');
  const all=['Işık Matematik','Işık Fen','Geometri','Doğa'];
  for(const personal of [true,false]){
   if(!personal){
    await button(p,'Geri').click();
    await button(p,'Geri').click();
    await p.getByText('Kaynaklarım',{exact:true}).click();
   }
   await p.getByText('4 / 4 kitap gösteriliyor').waitFor();
   const values=['ışık','İz Yayınları','Matematik','8','active'];
   for(const [i,value] of values.entries()){
    await setField(i,value);
    expect(await titles.allTextContents()).toEqual(i<2?all.slice(0,2):i<4?[all[0],all[2]]:[all[0]]);
    await button(p,'Filtreleri temizle').click();
    expect(await titles.allTextContents()).toEqual(all);
   }
   for(const [progress,index] of [['done',1],['start',2],['unknown',3]] as const){
    await setField(4,progress);
    expect(await titles.allTextContents()).toEqual([all[index]]);
   }
   for(const [i,value] of values.entries())await setField(i,value);
   expect(await titles.allTextContents()).toEqual([all[0]]);
   await setField(3,'7');
   await p.getByText('Filtrelere uygun kitap bulunamadı.').waitFor();
   expect(await titles.count()).toBe(0);
   await setField(3,'8');
   fail=true;
   await button(p,personal?'Kitapları yenile':'Yenile').click();
   await button(p,'Tekrar dene').waitFor();
   expect(await titles.count()).toBe(0);
   fail=false;
   await button(p,'Tekrar dene').click();
   await p.getByText('1 / 4 kitap gösteriliyor').waitFor();
   expect(await titles.allTextContents()).toEqual([all[0]]);
   expect(await p.getByLabel('Kitap ara',{exact:true}).inputValue()).toBe(values[0]);
   for(const i of [1,2,3,4])expect(await p.getByLabel(fields[i]+' filtresi',{exact:true}).inputValue()).toBe(values[i]);
   await button(p,'Filtreleri temizle').click();
   expect(await titles.allTextContents()).toEqual(all);
  }
 }finally{await s.close();}
},60000);

browserTest('190 scoped shortcuts preserve drafts without bypassing branch checks',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  let writes=0;
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action==='teacher-school-assignment-create'){writes++;return route.abort();}
   if(action!=='teacher-school-assignment-options'||data.target)return route.fallback();
   const targets=['A','B'].map(id=>({recipientType:'CLASS',recipientId:'Orta'+id,teacherId:'Ortateacher',subjectId:'Ortamath',
    name:'8-'+id,subjectName:'Matematik',canAssignTests:id==='A'}));
   return route.fulfill({json:{success:true,data:{educationLevel,targets}}});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  const target=p.getByLabel('Sınıf ve ders');
  await target.selectOption({index:1});
  await button(p,'Sayfa').click();
  await p.getByLabel(/^Kitap/).selectOption('OrtaAbook');
  const first=p.getByLabel('İlk sayfa'),last=p.getByLabel('Son sayfa');
  await first.fill('11');await last.fill('25');
  await p.getByLabel('Açıklama',{exact:true}).fill('Kesirler alıştırmaları');
  await button(p,'Soru').click();
  await p.getByLabel('Soru sayısı').fill('35');
  await button(p,'Süre').click();
  await p.getByLabel('Dakika').fill('20');
  await button(p,'Serbest').click();
  await p.getByLabel('Açıklama',{exact:true}).fill('Tekrar');
  await button(p,'Soru').click();
  expect(await p.getByLabel('Soru sayısı').inputValue()).toBe('35');
  await button(p,'Süre').click();
  expect(await p.getByLabel('Dakika').inputValue()).toBe('20');
  await button(p,'Konu ve test').click();
  await button(p,'Sayfa').click();
  await first.waitFor();
  expect(await first.inputValue()).toBe('11');
  expect(await last.inputValue()).toBe('25');
  expect(await p.locator('form textarea').inputValue()).toBe('Kesirler alıştırmaları');
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Ödev paketi').click();
  await p.getByText('Ödev paketi oluştur').waitFor();
  await button(p,'Kapat').click();
  await first.waitFor();
  expect(await first.inputValue()).toBe('11');
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Kitapsız bireysel ödev').click();
  await p.getByLabel('Öğrenci ve ders').waitFor();
  await button(p,'Vazgeç').click();
  await first.waitFor();
  expect(await last.inputValue()).toBe('25');
  await target.selectOption({index:2});
  await p.getByText(/Bu ders ana branşınızla/).waitFor();
  expect(await button(p,'Konu ve test').isDisabled()).toBe(true);
  expect(await button(p,'Ödevi ver').isDisabled()).toBe(true);
  await button(p,'Soru').click();
  await p.getByLabel('Soru sayısı').waitFor();
  expect(await p.getByLabel('Soru sayısı').inputValue()).toBe('');
  expect(await button(p,'Konu ve testlere dön').isDisabled()).toBe(true);
  expect(writes).toBe(0);
 }finally{await s.close();}
},45000);

browserTest('191 scoped roster checks all, selected, stale and individual recipients',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  const roster=[{id:'p1',name:'Ada Kaya'},{id:'p2',name:'Deniz Arı'},{id:'p3',name:'Ela Can'}];
  const single={id:'private',name:'Ege Yıldız'};
  let changed=false,mismatch=false;
  const writes:{studentIds:string[];selectionMode?:string}[]=[];
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action==='teacher-school-assignment-create'){
    writes.push(data);
    return route.fulfill({json:{success:true,data:{educationLevel,requestId:data.requestId,createdCount:data.studentIds.length,studentCount:data.studentIds.length,replayed:false}}});
   }
   if(action!=='teacher-school-assignment-options')return route.fallback();
   const base={teacherId:'teacher',subjectId:'math',subjectName:'Matematik',canAssignTests:true};
   const targets=[{...base,recipientType:'CLASS',recipientId:'cl',name:'8-A'},{...base,recipientType:'STUDENT',recipientId:single.id,name:single.name}];
   const recipients=data.target?.recipientType==='STUDENT'?[mismatch?roster[0]:single]:changed?roster.slice(1):roster;
   return route.fulfill({json:{success:true,data:data.target?{educationLevel,recipients,books:[{id:'book',name:'Kesirler',startPage:1,endPage:50}],tests:[]}:{educationLevel,targets}}});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  const submit=button(p,'Ödevi ver'),target=p.getByLabel('Sınıf ve ders');
  const send=async(ids:string[])=>{
   await p.getByLabel('İlk sayfa').fill('5');
   await p.getByLabel('Son sayfa').fill('9');
   const count=writes.length;
   await submit.click();
   await p.getByText(ids.length+' öğrenciye ödev verildi.',{exact:true}).waitFor();
   expect(writes.length).toBe(count+1);
   expect(writes[count].studentIds).toEqual(ids);
  };
  await target.selectOption({index:1});
  await button(p,'Sayfa').click();
  await p.getByText('Alıcıları kontrol et (3)').waitFor();
  await p.getByLabel(/^Kitap/).selectOption('book');
  await send(['p1','p2','p3']);
  expect(writes[0].selectionMode).toBeUndefined();
  await target.selectOption({index:1});
  await button(p,'Sayfa').click();
  await p.getByLabel(/^Öğrenci kapsamı/).selectOption('SELECTED');
  expect(await submit.isDisabled()).toBe(true);
  await p.getByLabel('Ada Kaya',{exact:true}).check();
  await p.getByLabel('Deniz Arı',{exact:true}).check();
  changed=true;
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByText(/Alıcı listesi değişti/).waitFor();
  expect(await submit.isDisabled()).toBe(true);
  expect(await p.getByText('Ada Kaya',{exact:true}).count()).toBe(0);
  await button(p,'Seçimi temizle').click();
  await p.getByLabel('Deniz Arı',{exact:true}).check();
  await p.getByText('Alıcıları kontrol et (1)').click();
  await p.locator('details li').getByText('Deniz Arı',{exact:true}).waitFor();
  await send(['p2']);
  expect(writes[1].selectionMode).toBe('SELECTED');
  await p.getByLabel('Özel öğrenci (bireysel)').check();
  const privateTarget=p.getByLabel('Öğrenci ve ders');
  mismatch=true;
  await privateTarget.selectOption({index:1});
  await p.getByText(/Öğrenci veya kaynak yetkisi doğrulanamadı/).waitFor();
  expect(await submit.isDisabled()).toBe(true);
  mismatch=false;
  await button(p,'Tekrar dene').click();
  await p.getByText('Alıcıları kontrol et (1)').waitFor();
  await button(p,'Sayfa').click();
  await p.getByLabel(/^Kitap/).selectOption('book');
  await send(['private']);
  expect(writes).toHaveLength(3);
 }finally{await s.close();}
},45000);

browserTest('192 scoped remaining tests, page overlap and mixed package branch limits',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  const tests=[[],['b'],['a','b']].map((missingStudentIds,i)=>({
   id:'12345678-1234-4234-8234-12345678901'+i,number:i+1,questions:10,topicName:'Kesirler',revision:1,remaining:missingStudentIds.length,missingStudentIds
  }));
  const writes:any[]=[];
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action==='teacher-school-package-create'){
    writes.push(data);
    return route.fulfill({json:{success:true,data:{educationLevel,requestId:data.requestId,studentCount:1,partCount:5,createdCount:5,replayed:false}}});
   }
   if(action!=='teacher-school-assignment-options')return route.fallback();
   const targets=['Matematik','Fen'].map((subjectName,i)=>({recipientType:'CLASS',recipientId:'cl',teacherId:'t',subjectId:'s'+i,name:'8-A',subjectName,canAssignTests:i===0}));
   const options={educationLevel,recipients:[{id:'a',name:'Ada'},{id:'b',name:'Deniz'}],books:[{id:'book',name:'Kitap A',startPage:1,endPage:100}],tests:[],...(data.resourceId?{
    tests,topics:[{id:'q',name:'Kesirler',startPage:10,endPage:15}],classTopics:[{id:'q',name:'Kesirler',unitName:null,assigned:false,tests}]}:{})};
   return route.fulfill({json:{success:true,data:data.target?options:{educationLevel,targets}}});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  await p.getByLabel('Sınıf ve ders').selectOption({index:1});
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByRole('combobox',{name:'Konu',exact:true}).selectOption('q');
  await p.getByText('Seçilen 2 test · 20 soru').waitFor();
  await p.getByText('Öğrenci bazında eksik testler').click();
  await p.getByText('Ada · Test 3',{exact:true}).waitFor();
  await p.getByText('Deniz · Test 2, 3',{exact:true}).waitFor();
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Ödev paketi').click();
  const target=p.getByLabel('Öğrenci / sınıf ve ders'),kind=p.getByLabel(/^Parça türü/),add=button(p,'Pakete ekle'),save=button(p,'Paketi kaydet');
  await target.selectOption({index:2});
  await p.getByText(/Bu ders ana branşınızla/).waitFor();
  expect(await kind.locator('option[value="TEST"]').evaluate(node=>(node as HTMLOptionElement).disabled)).toBe(true);
  await target.selectOption({index:1});
  await p.getByLabel('Paket başlığı').fill('Haftalık çalışma');
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByLabel('İlk sayfa').fill('5');
  await p.getByLabel('Son sayfa').fill('10');
  await add.click();
  await kind.selectOption('TOPIC');
  await p.getByLabel(/^Konu/).selectOption('q');
  await add.click();
  await p.getByText('Aynı kitaptaki sayfa aralıkları çakışıyor.').waitFor();
  await button(p,'Kaldır').click();
  await add.click();
  await kind.selectOption('PAGE');
  await p.getByLabel('İlk sayfa').fill('5');
  await p.getByLabel('Son sayfa').fill('9');
  await add.click();
  await kind.selectOption('QUESTIONS');
  await p.getByLabel('Soru sayısı').fill('35');
  await add.click();
  await kind.selectOption('MINUTES');
  await p.getByLabel('Dakika').fill('20');
  await add.click();
  await kind.selectOption('TEST');
  const testBox=(n:number)=>p.getByRole('checkbox',{name:new RegExp('Kesirler · Test '+n)});
  await testBox(1).waitFor();
  expect(await testBox(1).isDisabled()).toBe(true);
  expect(await testBox(2).isDisabled()).toBe(true);
  expect(await testBox(3).isEnabled()).toBe(true);
  await p.getByLabel(/^Öğrenci kapsamı/).selectOption('SELECTED');
  await p.getByLabel('Deniz',{exact:true}).check();
  await testBox(2).check();
  await add.click();
  await p.getByLabel('Ada',{exact:true}).check();
  await p.getByText(/Paketin testleri bu alıcıların/).waitFor();
  expect(await save.isDisabled()).toBe(true);
  await p.getByLabel('Ada',{exact:true}).uncheck();
  expect(await save.isEnabled()).toBe(true);
  await save.click();
  await p.getByText('1 öğrenciye 5 parçalı ödev paketi verildi.').waitFor();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({studentIds:['b'],parts:[{kind:'TOPIC',startPage:10,endPage:15},{kind:'PAGE',startPage:5,endPage:9},{kind:'QUESTIONS',amount:35},{kind:'MINUTES',amount:20},{kind:'TEST',testSelections:[{resourceTestId:tests[1].id,expectedRevision:1}]}]});
 }finally{await s.close();}
},60000);

browserTest('193 scoped weekly actuals separate legacy test duration from recorded minutes',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.clock.setFixedTime(new Date('2026-12-31T09:00:00Z'));
  await p.setViewportSize({width:390,height:844});
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-weekly-preview')return route.fallback();
   const {studentId,weekStart}=data;
   const day=(i:number)=>new Date(Date.parse(weekStart)+i*86400000).toISOString().slice(0,10);
   const current=weekStart==='2026-12-28';
   const dailyStudy=Array.from({length:7},(_,i)=>({date:day(i),questions:0,minutes:0,studyCount:0,missingMinutes:0}));
   if(current){
    Object.assign(dailyStudy[0],{questions:27,minutes:12,studyCount:2,missingMinutes:1});
    Object.assign(dailyStudy[1],{questions:5,studyCount:1,missingMinutes:1});
    Object.assign(dailyStudy[2],{questions:9,studyCount:1});
   }
   const task={id:'legacy',studentId,studentName:'Orta Öğrenci',subjectName:'Matematik',resourceName:'Kitap A',title:'Kesirler testi',taskType:'TEST_TARGET',taskDate:day(0),dueDate:day(2),status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:40,targetMinutes:30,startPage:null,endPage:null};
   const tasks=current?[task,{...task,id:'new',taskDate:day(1),title:'Yeni test',targetMinutes:null,targetQuestions:10}]:[];
   return route.fulfill({json:{success:true,data:{educationLevel,studentId,weekStart,weekEnd:day(6),dailyStudy,taskCount:tasks.length,tasks}}});
  });
  await p.getByText('Haftalık Plan',{exact:true}).click();
  const plan=p.getByRole('region',{name:'Haftalık çalışma planı'});
  for(const label of ['40 soru · 30 dk','27 soru · 12 dk · 1 kayıtta süre eksik','Testteki süre, kaydedilmiş hedeftir.','10 soru','5 soru · Süre girilmedi','9 soru · 0 dk','Çalışma kaydı yok','Henüz başlamadı'])
   await plan.getByText(label,{exact:true}).first().waitFor();
  expect(await plan.getByText('40 soru · 30 dk',{exact:true}).count()).toBe(1);
  await button(p,'Sonraki hafta').click();
  await plan.getByRole('heading',{name:'Pazartesi'}).waitFor();
  await plan.getByText('Henüz başlamadı',{exact:true}).nth(6).waitFor();
  expect(await plan.getByText(/27 soru/).count()).toBe(0);
 }finally{await s.close();}
},40000);

browserTest('194 scoped week reminders and deliveries match on teacher and student plans',async()=>{
 const today='2026-12-31',start='2026-12-28',next='2027-01-04';
 const tasks=[
  {title:'Soru tekrarı',taskDate:'2027-01-03',dueDate:next,targetQuestions:30},
  {title:'Okuma',taskDate:'2027-01-03',dueDate:'2027-01-05',controlDate:'2027-01-05'},
  {title:'Konu taraması',taskDate:'2027-01-03',dueDate:'2027-01-03',controlDate:'2027-01-06'}
 ];
 for(const role of ['TEACHER','STUDENT'] as const){
  const s=await setup(role,()=>({today,tasks})),p=s.page;
  try{
   await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
   await p.setViewportSize({width:390,height:844});
   if(role==='TEACHER'){
    await p.route('**/api/data',async route=>{
     const {action,data,educationLevel}=route.request().postDataJSON();
     if(action!=='teacher-school-weekly-preview')return route.fallback();
     const {studentId,weekStart}=data;
     const rows=tasks.map((t,i)=>({id:String(i),studentId,studentName:'Orta Öğrenci',subjectName:'Matematik',resourceName:null,taskType:'FREE_TASK',status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,...t}));
     const dailyStudy=Array.from({length:7},(_,i)=>({date:new Date(Date.parse(weekStart)+i*86400000).toISOString().slice(0,10),questions:0,minutes:0,studyCount:0,missingMinutes:0}));
     return route.fulfill({json:{success:true,data:{educationLevel,studentId,weekStart,weekEnd:dailyStudy[6].date,dailyStudy,taskCount:3,tasks:rows}}});
    });
    await p.getByText('Haftalık Plan',{exact:true}).click();
   }else{
    await button(p,'Ortaokul').click();
    await button(p,'Haftalık programım').click();
   }
   const work=p.getByText('3 görev · 1 teslim',{exact:true});
   await work.waitFor();
   await button(p,role==='TEACHER'?'Sonraki hafta':'Sonraki').click();
   for(const label of ['0 görev · 1 teslim','0 görev · 1 teslim · 1 kontrol','0 görev · 1 kontrol'])
    await p.getByText(label+' · Yalnızca hatırlatma',{exact:true}).waitFor();
   expect(await p.getByText(/Teslim günü · Soru tekrarı/).count()).toBe(1);
   expect(await p.getByText(/Kontrol günü · Okuma/).count()).toBe(1);
   expect(await p.getByText(/30 soru/).count()).toBe(0);
   if(role==='STUDENT')await p.getByText('0 görev · 0 öğretmen onaylı',{exact:true}).waitFor();
   await button(p,role==='TEACHER'?'Önceki hafta':'Önceki').click();
   await work.waitFor();
  }finally{await s.close();}
 }
},60000);

browserTest('214 lost delivery response reuses the request across a reopened form and waits for confirmation',async()=>{
 const s=await setup('STUDENT'),p=s.page;
 try{
  const attempts:Record<string,unknown>[]=[];
  const saved=new Set<string>();
  let questions=0;
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   if(action!=='student-school-write')return route.fallback();
   attempts.push(data);
   const replayed=saved.has(data.requestId);
   if(!replayed){saved.add(data.requestId);questions+=data.questions;}
   if(attempts.length===1)return route.abort('connectionreset');
   const requestId=attempts.length===2?'unexpected':data.requestId;
   return route.fulfill({json:{success:true,data:{educationLevel,requestId,taskId:data.taskId,completed:true,replayed}}});
  });
  await button(p,'Ortaokul').click();
  await button(p,'Ödevler').click();
  const open=async()=>{
   await button(p,'Teslim et').click();
   await p.getByLabel('Çözülen soru').fill('15');
   await p.getByLabel('Çalışma süresi (dk)').fill('8');
   await button(p,'Kaydet').click();
   await p.getByText(/Kayıt sonucu doğrulanamadı/).waitFor();
   expect(await p.getByText(/Ödev teslim edildi/).count()).toBe(0);
  };
  await open();
  p.once('dialog',d=>d.accept());
  await button(p,'Vazgeç').click();
  await open();
  await button(p,'Tekrar dene').click();
  await p.getByText('Ödev teslim edildi. Öğretmen onayı bekleniyor.').waitFor();
  expect(attempts).toHaveLength(3);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[2]).toEqual(attempts[0]);
  expect([saved.size,questions]).toEqual([1,15]);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},45000);

browserTest('214 stalled write offers a manual retry and clears the key after success',async()=>{
 const s=await setup('STUDENT'),p=s.page;
 try{
  const ids:string[]=[];
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   if(action!=='student-school-write')return route.fallback();
   ids.push(data.requestId);
   if(ids.length===1)return;
   return route.fulfill({json:{success:true,data:{educationLevel,requestId:data.requestId,taskId:data.taskId,completed:false,replayed:ids.length===2}}});
  });
  await button(p,'Ortaokul').click();
  await button(p,'Ödevler').click();
  const record=async()=>{
   await button(p,'Teslim et').click();
   await p.getByLabel('Çözülen soru').fill('7');
   await button(p,'Kaydet').click();
  };
  await record();
  await button(p,'Tekrar dene').waitFor({timeout:24000});
  expect(ids).toHaveLength(1);
  expect(await p.getByLabel('Çözülen soru').isDisabled()).toBe(true);
  await button(p,'Tekrar dene').click();
  await p.getByText('Çalışman kaydedildi.').waitFor();
  await record();
  await p.getByText('Çalışman kaydedildi.').waitFor();
  expect(ids).toHaveLength(3);
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},55000);

browserTest('215 double clicks and lost replies use one assignment per recipient and package part',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:844});
  const roster=[{id:'a',name:'Ada'},{id:'b',name:'Deniz'}];
  const attempts:any[]=[],saved=new Map<string,string>(),rows:string[]=[];
  await p.route('**/api/data',async route=>{
   const {action,data,educationLevel}=route.request().postDataJSON();
   const ok=(result:unknown)=>route.fulfill({json:{success:true,data:result}});
   if(action==='teacher-school-homework-preview'){
    const targets=[{studentId:'a',studentName:'Ada',teacherId:'t',subjectId:'math',subjectName:'Matematik'}];
    return ok({educationLevel,tasks:[],taskCount:0,targets,targetCount:1,activeCount:0,pendingCount:0,overdueCount:0});
   }
   if(action==='teacher-school-assignment-options'){
    const target={teacherId:'t',subjectId:'math',subjectName:'Matematik',canAssignTests:true};
    const targets=[{...target,recipientType:'CLASS',recipientId:'cl',name:'8-A'},{...target,recipientType:'STUDENT',recipientId:'a',name:'Ada'}];
    return ok(data.target?{educationLevel,recipients:data.target.recipientType==='CLASS'?roster:roster.slice(0,1),books:[{id:'book',name:'Kesirler',startPage:1,endPage:50}],tests:[]}:{educationLevel,targets});
   }
   if(!['teacher-school-homework-create','teacher-school-assignment-create','teacher-school-package-create'].includes(action))return route.fallback();
   attempts.push(data);
   const {requestId,studentIds=[data.studentId],parts=[{}]}=data;
   if(!saved.has(requestId)){
    saved.set(requestId,JSON.stringify(data));
    for(const id of studentIds)parts.forEach((_:unknown,i:number)=>rows.push(id+':'+i));
    return route.abort('connectionreset');
   }
   if(saved.get(requestId)!==JSON.stringify(data))return route.fulfill({status:409});
   if(data.parts&&attempts.filter(v=>v.requestId===requestId).length===2){
    return ok({educationLevel,requestId,studentCount:2,partCount:2,createdCount:3,replayed:true});
   }
   if(data.studentId)return ok({educationLevel,id:'task-portal-'+requestId,replayed:true});
   return ok({educationLevel,requestId,studentCount:studentIds.length,createdCount:studentIds.length*parts.length,
    ...(data.parts?{partCount:parts.length}:{}),replayed:true});
  });
  const twice=async(label:string)=>{
   await button(p,label).evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});
  };
  const check=async(label:string,expected:string[],success:string)=>{
   const before=attempts.length,offset=rows.length;
   await twice(label);
   const retry='Aynı gönderimi tekrar dene';
   await button(p,retry).waitFor();
   expect(attempts.length).toBe(before+1);
   expect(await p.getByText(success,{exact:true}).count()).toBe(0);
   await p.getByText('Sonucu doğrulanamayan öğrenciler ('+new Set(expected.map(x=>x[0])).size+')').click();
   await p.getByRole('alert').locator('..').getByText('Ada',{exact:true}).waitFor();
   await twice(retry);
   if(label==='Paketi kaydet'){
    await button(p,retry).waitFor();
    expect(await p.getByText(success,{exact:true}).count()).toBe(0);
    await twice(retry);
   }
   await p.getByText(success,{exact:true}).waitFor();
   expect(attempts.length).toBe(before+(label==='Paketi kaydet'?3:2));
   expect(attempts[before]).toEqual(attempts[before+1]);
   expect(rows.slice(offset)).toEqual(expected);
  };
  await p.getByText('Ödev Ver',{exact:true}).click();
  await p.getByLabel('Sınıf ve ders').selectOption({index:1});
  await button(p,'Soru').click();
  await p.getByLabel('Soru sayısı').fill('15');
  await check('Ödevi ver',['a:0','b:0'],'2 öğrenciye ödev verildi.');
  await p.getByLabel('Özel öğrenci (bireysel)').check();
  await p.getByLabel('Öğrenci ve ders').selectOption({index:1});
  await button(p,'Sayfa').click();
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByLabel('İlk sayfa').fill('1');
  await p.getByLabel('Son sayfa').fill('5');
  await check('Ödevi ver',['a:0'],'1 öğrenciye ödev verildi.');
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Ödev paketi').click();
  await p.getByLabel('Öğrenci / sınıf ve ders').selectOption({index:1});
  await p.getByLabel('Paket başlığı').fill('Hafta');
  await p.getByLabel(/^Parça türü/).selectOption('QUESTIONS');
  await p.getByLabel('Soru sayısı').fill('10');
  await button(p,'Pakete ekle').click();
  await p.getByLabel(/^Parça türü/).selectOption('MINUTES');
  await p.getByLabel('Dakika').fill('20');
  await button(p,'Pakete ekle').click();
  await check('Paketi kaydet',['a:0','a:1','b:0','b:1'],'2 öğrenciye 2 parçalı ödev paketi verildi.');
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Kitapsız bireysel ödev').click();
  await p.getByLabel('Öğrenci ve ders').selectOption({index:1});
  await p.locator('form textarea').fill('Tekrar');
  await check('Ödevi kaydet',['a:0'],'Ödev başarıyla verildi.');
  expect(saved.size).toBe(4);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},60000);

browserTest('215 timeout waits for manual retry and respects a revoked assignment',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  const ids:string[]=[];
  await p.route('**/api/data',async route=>{
   const {action,data}=route.request().postDataJSON();
   if(action!=='teacher-school-assignment-create')return route.fallback();
   ids.push(data.requestId);
   if(ids.length===1)return;
   return route.fulfill({status:403,json:{success:false}});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  await p.getByLabel('Sınıf ve ders').selectOption({index:1});
  await button(p,'Soru').click();
  await p.getByLabel('Soru sayısı').fill('15');
  await button(p,'Ödevi ver').click();
  const retry=button(p,'Aynı gönderimi tekrar dene');
  await retry.waitFor({timeout:25000});
  expect(ids).toHaveLength(1);
  await retry.click();
  await p.getByText('Ödev işlemi doğrulanamadı.',{exact:true}).waitFor();
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  expect(await retry.count()).toBe(0);
  expect(await p.getByText(/öğrenciye ödev verildi/).count()).toBe(0);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},50000);

for(const action of ['Geri','Kaynaklar','Vazgeç'] as const){
 browserTest('218 empty and edited study form · '+action,async()=>{
  const s=await setup('STUDENT'),p=s.page;
  try{
   const prompts:string[]=[];
   let discard=false;
   p.on('dialog',async d=>{
    prompts.push(d.message());
    if(discard)await d.accept();else await d.dismiss();
   });
   await button(p,'Ortaokul').click();
   const open=async()=>{
    if(action!=='Vazgeç'||!await button(p,'Teslim et').isVisible())await button(p,'Ödevler').click();
    await button(p,'Teslim et').click();
   };
   const leave=async()=>{
    if(action==='Geri')await p.evaluate(()=>history.back());
    else await button(p,action).click();
   };
   const note=p.getByLabel('Not (isteğe bağlı)'),questions=p.getByLabel('Çözülen soru');
   await button(p,'Ödevler').click();
   await button(p,'Teslim et').click();
   await note.waitFor();
   await leave();await absent(note);
   expect(prompts).toHaveLength(0);
   await open();
   await questions.fill('12');await note.fill('İkinci deneme');
   const start=await p.evaluate(()=>history.state.index);
   await leave();
   await expect.poll(()=>prompts.length,{timeout:2000}).toBe(1);
   await p.waitForFunction(i=>history.state.index===i,start);
   expect(await questions.inputValue()).toBe('12');
   expect(await note.inputValue()).toBe('İkinci deneme');
   discard=true;
   await leave();await absent(note);
   expect(prompts).toHaveLength(2);
   if(action==='Geri')await p.getByText('Merhaba, Orta Öğrenci',{exact:true}).waitFor();
   if(action==='Kaynaklar')await p.getByRole('heading',{name:'Kaynaklar',exact:true}).first().waitFor();
   await open();
   expect(await note.inputValue()).toBe('');
   await questions.fill('1');await questions.fill('0');
   await button(p,'Vazgeç').click();await absent(note);
   expect(prompts).toHaveLength(2);
   expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
  }finally{await s.close();}
 },30000);
}

browserTest('218 prefilled pages, refresh and switching assignments',async()=>{
 const s=await setup('STUDENT',()=>({today:day,tasks:[
  {kind:'PAGE_TARGET',startPage:1,endPage:20,remainingPages:[[2,5],[9,12]]},{}
 ]})),p=s.page;
 try{
  let prompts=0;
  p.on('dialog',async d=>{prompts++;await d.dismiss();});
  await button(p,'Ortaokul').click();
  await button(p,'Ödevler').click();
  const first=p.getByLabel('İlk sayfa');
  await button(p,'Çalışma gir').click();
  expect(await first.inputValue()).toBe('2');
  await button(p,'Vazgeç').click();await absent(first);
  expect(prompts).toBe(0);
  await button(p,'Çalışma gir').click();
  await button(p,'9–12').click();
  await button(p,'Yenile').click();
  await button(p,'Teslim et').click();
  expect(prompts).toBe(2);
  expect(await first.inputValue()).toBe('9');
  expect(await p.getByLabel('Son sayfa').inputValue()).toBe('12');
  await button(p,'2–5').click();
  await button(p,'Teslim et').click();await absent(first);
  expect(prompts).toBe(2);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);

for(const level of ['Ortaokul','Lise'])browserTest('219 Istanbul year and week boundaries · '+level,async()=>{
 const schoolDate=(utc:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date(utc));
 let today=schoolDate('2026-12-31T20:59:59Z');
 const tasks=[
  {taskDate:'2026-12-31',dueDate:'2027-01-02',startPage:1,endPage:10},
  {taskDate:'2027-01-03',dueDate:'2027-01-05',startPage:11,endPage:22},
  {taskDate:'2026-12-30',dueDate:'2026-12-30',controlDate:'2027-01-04'},
  {taskDate:'2027-01-04',dueDate:'2027-01-04'}
 ];
 const s=await setup('STUDENT',()=>({today,tasks})),p=s.page;
 try{
  const card=button(p,'Haftalık programım');
  const current='28.12.2026 – 03.01.2027',next='04.01.2027 – 10.01.2027';
  const check=async(ids:number[],pages:string,total:number)=>{
   const summary=total+' görev · 0 öğretmen onaylı';
   await card.getByText(summary,{exact:true}).waitFor();
   await button(p,'Bugünkü görevler '+ids.length).click();
   const list=p.getByRole('region',{name:'Bugünkü görevler'});
   await list.waitFor();
   expect(await list.locator('article h3').allTextContents()).toEqual(ids.map(i=>'Görev '+i));
   if(pages)await list.getByText('Günlük hedef · s. '+pages,{exact:true}).waitFor();
   await button(p,'Haftalık Plan').click();
   await p.getByText(summary,{exact:true}).waitFor();
   const heading=new Date(today+'T12:00:00Z').toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Istanbul'});
   const section=p.locator('section').filter({has:p.getByRole('heading',{name:heading,exact:true})});
   await section.waitFor();
   expect(await section.locator('article h3').allTextContents()).toEqual(ids.map(i=>'Görev '+i));
   if(pages)await section.getByText('Günlük hedef · s. '+pages,{exact:true}).waitFor();
  };
  await button(p,level).click();
  await check([0],'1–5',3);
  await button(p,'Ana Sayfa').click();
  today=schoolDate('2026-12-31T21:00:00Z');
  expect(today).toBe('2027-01-01');
  await button(p,'Yenile').click();
  await check([0],'6–10',3);
  await button(p,'Ana Sayfa').click();
  today=schoolDate('2027-01-03T20:59:59Z');
  expect(today).toBe('2027-01-03');
  await button(p,'Yenile').click();
  await check([1],'11–16',3);
  await p.getByText(current,{exact:true}).waitFor();
  today=schoolDate('2027-01-03T21:00:00Z');
  expect(today).toBe('2027-01-04');
  await button(p,'Yenile').click();
  await p.getByText('04.01.2027',{exact:false}).first().waitFor();
  await p.getByText(next,{exact:true}).waitFor();
  await p.getByText(/Kontrol günü · Görev 2/).waitFor();
  await button(p,'Ana Sayfa').click();
  await check([1,3],'17–22',2);
  await button(p,'Önceki').click();
  await button(p,'Yenile').click();
  await p.getByText(current,{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  today='2027-01-05';
  await button(p,'Yenile').click();
  await button(p,'Haftalık Plan').click();
  await p.getByText('0 görev · 1 teslim · 1 kontrol · Yalnızca hatırlatma',{exact:true}).waitFor();
  await button(p,'Ana Sayfa').click();
  await check([],'',2);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},45000);

for(const level of ['Ortaokul','Lise'])browserTest('220 delayed second page and recovery on a historical week · '+level,async()=>{
 const previous='2026-12-14',range='14.12.2026 – 20.12.2026';
 const rows=Array.from({length:501},(_,i)=>({
  id:'task-'+i,title:'Satır '+i,taskDate:previous,dueDate:previous,canSubmit:false
 }));
 const s=await setup('STUDENT',()=>({today:day,tasks:rows})),p=s.page;
 const offsets:number[]=[];
 let release=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 try{
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   if(action!=='student-school-portal'||!data?.weekStart)return route.fallback();
   if(data.weekStart!==previous){
    return route.fulfill({json:{success:true,data:{educationLevel,userId:'account',studentId:'pupil',
     weekStart:data.weekStart,taskCount:0,tasks:[]}}});
   }
   offsets.push(data.offset);
   if(data.offset===500&&offsets.length===2){
    await gate;
    return route.fulfill({status:503,json:{success:false}});
   }
   // The first retry repeats the last ID from page one instead of task-500.
   if(data.offset===500)rows[500].id=offsets.length===4?rows[499].id:'task-500';
   return route.fallback();
  });
  await button(p,level).click();
  await button(p,'Haftalık programım').click();
  const empty=p.getByText('Planlanmış ödev yok.',{exact:true});
  await empty.first().waitFor();
  expect(await empty.count()).toBe(7);
  await button(p,'Önceki').click();
  const selected=p.getByText(range,{exact:true});
  const titles=p.locator('main article h3');
  const incomplete=async()=>{
   await selected.waitFor();
   expect(await empty.count()).toBe(0);
   expect(await titles.count()).toBe(0);
   expect(await p.getByText(/^\d+ görev · \d+ öğretmen onaylı$/).count()).toBe(0);
  };
  await expect.poll(()=>offsets.length).toBe(2);
  await p.getByText('Haftalık ödevler yükleniyor…',{exact:true}).waitFor();
  await incomplete();
  release();
  const error=p.getByRole('alert').filter({hasText:'Haftalık plan yüklenemedi.'});
  for(const count of [2,4]){
   await expect.poll(()=>offsets.length).toBe(count);
   await error.waitFor();
   await incomplete();
   await button(p,'Tekrar dene').click();
  }
  await p.getByText('501 görev · 0 öğretmen onaylı',{exact:true}).waitFor();
  await selected.waitFor();
  expect(await titles.allTextContents()).toEqual(rows.map(row=>row.title));
  expect(await error.count()).toBe(0);
  expect(offsets).toEqual([0,500,0,500,0,500]);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{release();await s.close();}
},45000);

browserTest('221 student exam filters switch the individual comparison independently of daily averages',async()=>{
 const s=await setup('STUDENT'),p=s.page;
 try{
  const results=[
   ['AYT','10','MATH',9],['YDT','11','LANGUAGE',0],
   ['AYT','12','MATH',12],['YDT','13','LANGUAGE',4]
  ].map(([type,d,section,correct])=>({
   id:type+'-'+d,examType:type,examDate:'2026-12-'+d,title:type+' Deneme '+d,
   scores:[{section,correct,incorrect:0,questionCount:type==='YDT'?80:40}]
  }));
  await p.route('**/api/data',async route=>{
   const {action,educationLevel}=route.request().postDataJSON();
   if(action!=='student-school-portal')return route.fallback();
   const studentId='pupil';
   return route.fulfill({json:{success:true,data:{educationLevel,studentId,userId:'account',today:day,
    name:'Deneme',className:'11-A',taskCount:0,resourceCount:0,studyCount:0,tasks:[],resources:[],study:[],
    exams:{educationLevel,studentId,resultCount:results.length,results}}}});
  });
  if(process.env.EXAM_CSS_197){
   for(const name of readdirSync('dist/assets').filter(n=>n.endsWith('.css')))
    await p.addStyleTag({path:'dist/assets/'+name});
  }
  await button(p,'Lise').click();
  await button(p,'Sınavlar').click();
  const table=p.getByRole('table',{name:'Ders bazında netler'});
  await table.waitFor();
  expect(await table.locator('tbody td').allTextContents()).toEqual(['0','4','+4']);
  await p.getByText('1 derste artış',{exact:true}).waitFor();
  await p.getByLabel('Sınav türü').selectOption('AYT');
  expect(await table.locator('tbody td').allTextContents()).toEqual(['9','12','+3']);
  await p.getByText('AYT Deneme 10',{exact:true}).waitFor();
  expect(await p.getByText('YDT Deneme 13',{exact:true}).count()).toBe(0);
  if(process.env.EXAM_CSS_197){
   for(const width of [320,390,768,1440]){
    await p.setViewportSize({width,height:900});
    expect(await table.evaluate(t=>t.scrollWidth<=t.parentElement!.clientWidth)).toBe(true);
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   }
  }
  await p.getByLabel('Sınav türü').selectOption('TYT');
  await p.getByText('Gösterilecek sınav sonucu yok.').waitFor();
  expect(await table.count()).toBe(0);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},45000);

for(const role of ['STUDENT','TEACHER'])browserTest('222 '+role+' notification opens its record and returns to the list',async()=>{
 const s=await setup(role),p=s.page;
 const items=Array.from({length:35},(_,i)=>({
  id:'n'+i,userId:'account',type:i===0?'ANNOUNCEMENT':role==='TEACHER'?'STUDY_RECORD_ENTERED':'NEW_TASK',
  title:'Bildirim '+i,message:'Sentetik metin',createdAt:'2026-12-01T09:00:00Z',isRead:false
 }));
 const requested:string[]=[];
 try{
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   const ok=(fields:object)=>route.fulfill({json:{success:true,data:{educationLevel,...fields}}});
   if(action==='school-notifications-list')return ok({notifications:items,notificationCount:35,unreadCount:35});
   if(action!=='school-notifications-target')return route.fallback();
   const {notificationId}=data;
   requested.push(notificationId);
   return ok({notificationId,target:notificationId==='n26'?{heading:'Seçili kayıt',lines:['Matematik','12 soru']}:null});
  });
  if(process.env.NOTIFICATION_CSS){
   for(const name of readdirSync('dist/assets').filter(n=>n.endsWith('.css')))
    await p.addStyleTag({path:'dist/assets/'+name});
  }else await p.addStyleTag({content:'[role=dialog] .overflow-y-auto {max-height:320px;overflow:auto}'});
  if(role==='STUDENT')await button(p,'Ortaokul').click();
  else{
   await p.getByText('Ödev Ver',{exact:true}).waitFor();
   await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  }
  await button(p,'Bildirimler').click();
  const dialog=p.getByRole('dialog');
  const list=dialog.locator('div.divide-y');
  await list.locator('article').first().waitFor();
  const link=(i:number)=>list.locator('article').nth(i).getByRole('button',{name:/aç$/});
  expect(await link(0).count()).toBe(0);
  await link(26).scrollIntoViewIfNeeded();
  const top=await list.evaluate(el=>el.scrollTop);
  expect(top).toBeGreaterThan(0);
  await link(26).click();
  await dialog.getByText('Seçili kayıt').waitFor();
  await dialog.getByText('12 soru').waitFor();
  await p.evaluate(()=>history.back());
  await link(26).waitFor();
  expect(await list.evaluate(el=>el.scrollTop)).toBe(top);
  expect(await link(26).evaluate(el=>el===document.activeElement)).toBe(true);
  await link(27).click();
  await dialog.getByText(/Bu kayıt açılamıyor/).waitFor();
  expect(await dialog.getByText('Seçili kayıt').count()).toBe(0);
  await dialog.getByRole('button',{name:/Bildirimlere dön/}).click();
  await link(27).waitFor();
  expect(await list.evaluate(el=>el.scrollTop)).toBe(top);
  expect(requested).toEqual(['n26','n27']);
  const y=await link(26).evaluate(el=>el.getBoundingClientRect().top);
  await link(26).click();
  await dialog.getByText('Seçili kayıt').waitFor();
  items.unshift({...items[1],id:'new',title:'Yeni bildirim'});
  items.pop();
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await list.getByText('Yeni bildirim').waitFor({state:'attached'});
  await p.keyboard.press('Escape');
  await link(27).waitFor();
  expect(await link(27).evaluate(el=>el===document.activeElement)).toBe(true);
  expect(Math.abs(await link(27).evaluate(el=>el.getBoundingClientRect().top)-y)).toBeLessThan(2);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},45000);

browserTest('223 updates the assignment summary for scope, dates and overlapping test recipients',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 const writes:any[]=[];
 try{
  await p.setViewportSize({width:320,height:830});
  if(process.env.ASSIGNMENT_CSS){
   for(const file of readdirSync('dist/assets').filter(n=>n.endsWith('.css')))
    await p.addStyleTag({path:'dist/assets/'+file});
  }
  const roster=[{id:'a',name:'Ada'},{id:'b',name:'Ada'},{id:'c',name:'Can'}];
  const tests=[['a','b'],['b']].map((missingStudentIds,i)=>({
   id:'12345678-1234-4234-8234-12345678901'+i,number:i+1,questions:10,topicName:'Kesirler',
   revision:1,remaining:missingStudentIds.length,missingStudentIds
  }));
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   const ok=(fields:object)=>route.fulfill({json:{success:true,data:{educationLevel,...fields}}});
   if(action==='teacher-school-assignment-create'){
    writes.push(data);
    return ok({requestId:data.requestId,studentCount:1,createdCount:1,replayed:false});
   }
   if(action!=='teacher-school-assignment-options')return route.fallback();
   const base={recipientType:'CLASS',teacherId:'t',subjectId:'math',subjectName:'Matematik'};
   const grade=educationLevel===M?8:11;
   if(!data.target)return ok({targets:[{...base,recipientId:'cl',name:grade+'-A'},
    {...base,recipientId:'second',name:grade+'-B'},{...base,recipientType:'STUDENT',recipientId:'c',name:'Can'}]});
   const recipients=data.target.recipientId==='cl'?roster:roster.slice(2);
   return ok({recipients,books:[{id:'book',name:'Kitap',startPage:1,endPage:50}],tests:[],
    ...(data.resourceId?{classTopics:[{id:'q',name:'Kesirler',unitName:null,assigned:false,tests}]}:{})});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  const summary=p.getByRole('region',{name:'Gönderim özeti'});
  const target=p.getByLabel('Sınıf ve ders'),submit=button(p,'Ödevi ver');
  const check=async(...expected:string[])=>{
   await summary.waitFor();
   for(const text of expected){
    if(/^\d+ öğrenci$/.test(text))expect(await summary.locator('strong').textContent()).toBe(text);
    else expect(await summary.textContent()).toContain(text);
   }
  };
  expect(await submit.isDisabled()).toBe(true);
  await target.selectOption({index:1});await button(p,'Soru').click();
  await p.getByLabel('Soru sayısı').fill('15');
  await p.getByLabel('Başlangıç',{exact:true}).fill('2027-01-06');
  await p.getByLabel('Teslim',{exact:true}).fill('2027-01-10');
  await check('Ortaokul','8-A','Matematik','3 öğrenci','06.01.2027','10.01.2027');
  if(process.env.ASSIGNMENT_CSS)expect(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  const scope=p.getByLabel(/^Öğrenci kapsamı/);
  await scope.selectOption('SELECTED');
  await check('0 öğrenci');
  expect(await submit.isDisabled()).toBe(true);
  await submit.evaluate(el=>(el as HTMLButtonElement).form!.requestSubmit());
  await p.getByLabel('Can',{exact:true}).check();
  await check('1 öğrenci','Seçili öğrenciler');
  expect(writes).toEqual([]);
  await target.selectOption({index:2});await button(p,'Soru').click();
  await check('8-B','1 öğrenci');
  expect(await summary.textContent()).not.toContain('8-A');
  await p.getByLabel('Özel öğrenci (bireysel)').check();
  await absent(summary);
  await p.getByLabel('Öğrenci ve ders').selectOption({index:1});await button(p,'Sayfa').click();
  await check('Bireysel','Can','1 öğrenci');
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Lise Öğretmen Portalı',{exact:true}).waitFor();
  await absent(summary);
  await p.getByText('Ödev Ver',{exact:true}).click();
  await target.selectOption({index:1});
  await p.getByLabel(/^Kitap/).selectOption('book');
  await p.getByRole('combobox',{name:'Konu',exact:true}).selectOption('q');
  await p.getByLabel('Başlangıç',{exact:true}).fill('2027-01-06');
  await p.getByLabel('Teslim',{exact:true}).fill('2027-01-10');
  await p.getByLabel('Kontrol',{exact:true}).fill('2027-01-12');
  await check('Lise','11-A','2 öğrenci','12.01.2027');
  await scope.selectOption('SELECTED');
  await p.getByLabel('Can',{exact:true}).check();
  expect(await submit.isDisabled()).toBe(true);
  await p.getByLabel('Ada',{exact:true}).first().check();
  await p.getByRole('combobox',{name:'Konu',exact:true}).selectOption('q');
  await check('Seçili öğrenciler','1 öğrenci');
  await scope.selectOption('ALL');
  await p.getByRole('combobox',{name:'Konu',exact:true}).selectOption('q');
  await p.getByRole('checkbox',{name:/Test 1/}).uncheck();
  await check('1 öğrenci');
  await p.getByRole('checkbox',{name:/Test 2/}).uncheck();
  expect(await submit.isDisabled()).toBe(true);
  await p.getByRole('checkbox',{name:/Test 2/}).check();
  await submit.click();
  await expect.poll(()=>writes.length).toBe(1);
  expect(writes[0]).toMatchObject({studentIds:['a','b','c'],taskDate:'2027-01-06',dueDate:'2027-01-10',controlDate:'2027-01-12'});
  expect(writes[0].testSelections).toHaveLength(1);
  expect(s.errors).toEqual([]);
 }finally{await s.close();}
},60000);

browserTest('224 teacher returns to the filtered submission in place and clears review across levels',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  if(process.env.REVIEW_CSS)for(const file of readdirSync('dist/assets').filter(n=>n.endsWith('.css')))await p.addStyleTag({path:'dist/assets/'+file});
  await p.setViewportSize({width:390,height:760});
  const tasks=Array.from({length:42},(_,i)=>({
   id:'task'+i,studentId:i%3?'a':'b',studentName:i%3?'Ada':'Ece',subjectName:'Matematik',resourceName:null,title:'Kesirler '+i,
   taskType:'FREE_TASK',taskDate:'2027-01-01',dueDate:'2027-01-01',status:'COMPLETED',verificationStatus:i%4?'PENDING':'VERIFIED',
   isCompleted:true,canApprove:true,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,batchId:null,batchClassName:null
  }));
  await p.route('**/api/data',async route=>{
   const {action,educationLevel}=route.request().postDataJSON();
   if(action!=='teacher-school-homework-preview'||educationLevel!==M)return route.fallback();
   return route.fulfill({json:{success:true,data:{educationLevel,tasks,taskCount:42,targets:[],targetCount:0,activeCount:0,pendingCount:31,overdueCount:0}}});
  });
  await button(p,'Tüm ödevlerim').click();
  const search=p.getByLabel('Ödev ara'),pending=button(p,'Kontrol bekleyen');
  await search.fill('Ada');await pending.click();
  const titles=p.locator('li p').filter({hasText:/^Kesirler /});
  const order=tasks.filter(t=>t.studentId==='a'&&t.verificationStatus==='PENDING').map(t=>t.title);
  expect(await titles.allTextContents()).toEqual(order);
  const row=p.locator('li').filter({hasText:'Kesirler 29'}).getByRole('button',{name:'Kontrol / yönet'});
  const panel=p.getByRole('region',{name:'Ödev kontrolü ve yönetimi'});
  await row.evaluate(e=>e.scrollIntoView({block:'center'}));
  const top=async()=>row.evaluate(e=>e.getBoundingClientRect().top);
  const before=await top();
  expect(await p.evaluate(()=>scrollY)).toBeGreaterThan(500);
  for(const close of ['Kapat','Geri','browser']){
   await row.click();await panel.waitFor();
   expect(await panel.evaluate(e=>e.getBoundingClientRect().top)).toBeLessThan(400);
   expect(await panel.evaluate(e=>e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
   if(close==='browser'){
    const refreshed=p.waitForResponse(r=>r.request().postDataJSON()?.action==='teacher-school-homework-preview');
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await refreshed;await row.waitFor();
   }
   if(close==='browser')await p.goBack();
   else if(close==='Geri')await button(p,'Geri').click();
   else await panel.getByRole('button',{name:'Kapat'}).click();
   await absent(panel);
   expect(await search.inputValue()).toBe('Ada');
   expect(await pending.getAttribute('aria-pressed')).toBe('true');
   expect(await titles.allTextContents()).toEqual(order);
   expect(Math.abs(await top()-before)).toBeLessThan(2);
   expect(await row.evaluate(e=>document.activeElement===e)).toBe(true);
  }
  await row.click();await panel.waitFor();
  await p.getByLabel('Okul kademesi').selectOption(H);
  await p.getByText('Lise Öğretmen Portalı',{exact:true}).waitFor();
  await button(p,'Tüm ödevlerim').click();await search.waitFor();
  expect(await search.inputValue()).toBe('');expect(await pending.getAttribute('aria-pressed')).toBe('false');
  await absent(panel);await absent(row);expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},45000);

browserTest('225 teacher counters, rows, mixed package and weekly student detail reconcile',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  const today='2026-12-30',past='2026-12-29';
  await p.clock.setFixedTime(new Date(today+'T09:00:00Z'));
  await p.setViewportSize({width:390,height:760});
  const row=(id:string,patch:Record<string,unknown>={})=>({id,studentId:'Ortapupil',studentName:'Orta Öğrenci',title:id,subjectName:'Matematik',resourceName:null,taskType:'FREE_TASK',taskDate:past,dueDate:today,status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,...patch});
  const tasks=[row('approved',{status:'COMPLETED',isCompleted:true,verificationStatus:'VERIFIED'}),row('direct-approved',{verificationStatus:'VERIFIED',dueDate:past}),row('review',{status:'COMPLETED',isCompleted:true}),row('late-review',{status:'LATE_COMPLETED',dueDate:past}),row('legacy-review',{status:'COMPLETED'}),row('rejected-past',{status:'COMPLETED',isCompleted:true,verificationStatus:'REJECTED',dueDate:past}),row('rejected-today',{verificationStatus:'REJECTED'}),row('today'),row('overdue',{dueDate:past}),row('future',{studentId:'other',studentName:'Can',dueDate:'2026-12-31'})];
  const packages=[{id:'12345678-1234-4234-8234-123456789012',studentId:'Ortapupil',studentName:'Orta Öğrenci',title:'Karma paket',taskDate:past,dueDate:today,percent:66,completed:false,verified:false,canApprove:false,parts:[{taskId:'review',label:'Teslim',position:1,percent:100,completed:true,verified:false},{taskId:'rejected-past',label:'Ret',position:2,percent:100,completed:true,verified:false},{taskId:'today',label:'Açık',position:3,percent:0,completed:false,verified:false}]}];
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   const ok=(fields:object)=>route.fulfill({json:{success:true,data:{educationLevel,...fields}}});
   if(action==='teacher-school-homework-preview'){
    if(educationLevel===H)return ok({taskCount:501,activeCount:501,pendingCount:0,overdueCount:0,targets:[],targetCount:0,tasks:Array.from({length:500},(_,i)=>row('Lise '+i,{studentId:'Lisepupil',studentName:'Lise Öğrenci'}))});
    return ok({tasks,taskCount:tasks.length,targets:[],targetCount:0,activeCount:3,overdueCount:2,pendingCount:1,packages,packageCount:1});
   }
   if(action==='teacher-school-reports-preview'){
    const totals={tasks:9,completed:3,overdue:2,targetQuestions:0,questions:0,targetMinutes:0,studyCount:0,minutes:0};
    return ok({...data,startDate:'2026-12-28',endDate:'2027-01-03',studentCount:1,classes:[],totals,students:[{...totals,id:data.studentId,name:'Orta Öğrenci',className:null,classId:null}],studyRecords:[],overdueTasks:[{id:'late-review',title:'late-review',subjectName:'Matematik',resourceName:null,dueDate:past},{id:'overdue',title:'overdue',subjectName:'Matematik',resourceName:null,dueDate:past}],completionToDate:{today,total:9,approved:2,review:3,rejected:2,open:2}});
   }
   return route.fallback();
  });
  const dashboardPending=p.locator('.tarhan-teacher-task-metric.is-pending');
  await p.getByText('Ödev Ver',{exact:true}).waitFor();
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>dashboardPending.locator('strong').textContent()).toBe('3');
  await dashboardPending.click();
  const summary=p.getByRole('region',{name:'Ödev durum sayaçları'}),listRows=p.locator('[data-review^="task-"]');
  await p.getByText('Gösterilen ödev satırı: 3',{exact:true}).waitFor();
  expect(await listRows.count()).toBe(3);
  const pack=p.getByRole('region',{name:'Ödev paketleri'});
  await pack.getByText('Karma paket',{exact:true}).waitFor();
  expect(await pack.innerText()).toContain('1/3 geçerli teslim');
  await p.getByLabel('Ödev ara').fill('Orta Öğrenci');
  for(const [label,n] of [['Tüm ödevler',9],['Teslim bekleyen',4],['Aktif ödevler',2],['Geciken ödevler',2],['Teslim edilen',5],['Kontrol bekleyen',3],['Onaylanan',2],['Reddedilen',2]] as const){
   const card=summary.getByRole('button',{name:new RegExp('^'+label)});
   expect(await card.locator('strong').innerText()).toBe(String(n));
   await card.click();await p.getByText('Gösterilen ödev satırı: '+n,{exact:true}).waitFor();expect(await listRows.count()).toBe(n);
  }
  expect(await p.getByText('Reddedildi · Gecikti',{exact:true}).count()).toBe(1);
  await button(p,'Geri').click();await p.getByText('Öğrencilerim',{exact:true}).click();
  await button(p,'Orta Öğrenci öğrenci detayı').click();
  const done=p.getByRole('region',{name:'Görev tamamlama',exact:true}),verify=p.getByRole('region',{name:'Öğretmen doğrulaması',exact:true});
  await done.getByText('5 / 9 tamamlandı').waitFor();
  expect(await done.innerText()).toContain('Reddedildi · 2');expect(await done.innerText()).toContain('Teslim edilmedi · 2');
  expect(await verify.innerText()).toContain('Onaylandı · 2');expect(await verify.innerText()).toContain('Onay bekliyor · 3');
  await p.getByLabel('Okul kademesi').selectOption(H);await p.getByText('Lise Öğretmen Portalı',{exact:true}).waitFor();
  const active=p.locator('.tarhan-teacher-task-metric.is-active');await expect.poll(()=>active.locator('strong').textContent()).toBe('500');
  await p.getByText('Sayaçlar en yeni 500 / 501 yetkili ödev satırını kapsar.',{exact:true}).waitFor();await active.click();
  await p.getByText('Gösterilen ödev satırı: 500',{exact:true}).waitFor();expect(await listRows.count()).toBe(500);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},60000);


browserTest('226 teacher searches authorized books without losing class and subject',async()=>{
 const s=await setup('TEACHER'),p=s.page;
 try{
  await p.setViewportSize({width:390,height:800});
  const books=[
   {id:'light',name:'Işık Matematik 8',publisher:'İz Yayınları',startPage:1,endPage:80,assignedStudentIds:['pupil']},
   {id:'plus',name:'Işık Matematik 8 Plus',publisher:'Örnek Yayınları',startPage:1,endPage:80},
   {id:'geometry',name:'İleri Geometri',publisher:'Işın Akademi',startPage:1,endPage:60},
   {id:'unlabelled',name:'Çözüm Matematik',publisher:null,startPage:1,endPage:40}
  ];
  let reads=0;
  await p.route('**/api/data',async route=>{
   const {action,educationLevel,data}=route.request().postDataJSON();
   if(action!=='teacher-school-assignment-options')return route.fallback();
   reads++;
   const ok=(fields:object)=>route.fulfill({json:{success:true,data:{educationLevel,...fields}}});
   const prefix=educationLevel===H?'Lise':'Orta',grade=educationLevel===H?11:8;
   if(!data.target)return ok({targets:['A','B'].map(c=>({recipientType:'CLASS',recipientId:prefix+c,teacherId:'t',subjectId:c==='A'?'math':'science',name:grade+'-'+c,subjectName:c==='A'?'Matematik':'Fen'}))});
   const allowed=data.target.recipientId==='OrtaA'?books:[{id:prefix+'fen',name:prefix+' Fen',publisher:'Başka',startPage:1,endPage:40}];
   return ok({recipients:[{id:'pupil',name:'Sentetik Öğrenci'}],books:allowed,tests:[]});
  });
  await p.getByText('Ödev Ver',{exact:true}).click();
  const target=p.getByLabel('Sınıf ve ders'),book=p.getByLabel('Kitap',{exact:true}),search=p.getByRole('searchbox',{name:'Kaynak ara',exact:true});
  const values=()=>book.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value));
  await target.selectOption(JSON.stringify(['CLASS','OrtaA','t','math']));
  const first=await target.inputValue();await search.waitFor();
  expect(await values()).toEqual(['','light','plus','geometry','unlabelled']);
  const before=reads;
  await search.fill('ISIK');expect(await values()).toEqual(['','light','plus']);
  await search.fill('ışık örnek');expect(await values()).toEqual(['','plus']);
  await search.fill('İZ YAYINLARI');expect(await values()).toEqual(['','light']);
  await search.fill('yetkisiz');expect(await values()).toEqual(['']);
  await p.getByText('Aramaya uygun kaynak bulunamadı.',{exact:true}).waitFor();
  await search.press('Enter');expect(s.writes).toEqual([]);
  await button(p,'Aramayı temizle').click();
  expect(await search.inputValue()).toBe('');expect(await target.inputValue()).toBe(first);
  expect(await values()).toEqual(['','light','plus','geometry','unlabelled']);expect(reads).toBe(before);
  await search.fill('Örnek');await book.selectOption('plus');
  await expect.poll(()=>book.inputValue()).toBe('plus');await search.waitFor();
  await search.fill('geometri');expect(await values()).toEqual(['','plus','geometry']);
  expect(await book.locator('option[value="plus"]').textContent()).toContain('Seçili (arama dışında)');
  expect(await book.inputValue()).toBe('plus');
  await button(p,'Aramayı temizle').click();expect(await book.inputValue()).toBe('plus');expect(await target.inputValue()).toBe(first);
  await target.selectOption(JSON.stringify(['CLASS','OrtaB','t','science']));await search.waitFor();
  expect(await search.inputValue()).toBe('');expect(await book.inputValue()).toBe('');expect(await values()).toEqual(['','Ortafen']);
  await search.fill('ISIK');expect(await values()).toEqual(['']);
  await p.getByText('Diğer ödev seçenekleri').click();
  await button(p,'Ödev paketi').click();
  await p.getByText('Ödev paketi oluştur',{exact:true}).waitFor();
  const pkgTarget=p.getByLabel('Öğrenci / sınıf ve ders');
  await pkgTarget.selectOption(JSON.stringify(['CLASS','OrtaA','t','math']));await search.waitFor();
  const packageScope=await pkgTarget.inputValue();
  await search.fill('ISIK PLUS');expect(await values()).toEqual(['','plus']);
  await button(p,'Aramayı temizle').click();expect(await pkgTarget.inputValue()).toBe(packageScope);
  expect(await values()).toEqual(['','light','plus','geometry','unlabelled']);
  expect(s.writes).toEqual([]);expect(s.errors).toEqual([]);
 }finally{await s.close();}
},30000);
