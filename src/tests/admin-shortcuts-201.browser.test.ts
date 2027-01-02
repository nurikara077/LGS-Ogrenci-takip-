import {existsSync,readdirSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect,it} from 'vitest';
import {resolveStudentNavigationTab} from '../utils/studentNavigation';

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
const tabs=['classes','students','teachers','resources','tasks','exam-results','student-memberships','reports','data-management'];
it('201 rejects old administration history after a role change',()=>{
  for(const tab of tabs){
    expect(resolveStudentNavigationTab('TEACHER','admin-'+tab,'teacher-dashboard')).toBe('teacher-dashboard');
    expect(resolveStudentNavigationTab('STUDENT','admin-'+tab,'student-dashboard')).toBe('student-dashboard');
    expect(resolveStudentNavigationTab('INSTITUTE_ADMIN','admin-'+tab,'admin-dashboard')).toBe('admin-'+tab);
  }
  expect(resolveStudentNavigationTab('INSTITUTE_ADMIN','admin-removed','admin-dashboard')).toBe('admin-dashboard');
  expect(resolveStudentNavigationTab('INSTITUTE_ADMIN','teacher-resources','admin-dashboard')).toBe('teacher-resources');
  expect(resolveStudentNavigationTab('INSTITUTE_ADMIN','student-detail','admin-dashboard')).toBe('student-detail');
});

it.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('201 opens administrator tiles, revalidates school scope and returns to the initiating button',async()=>{
 const bundle=await build({stdin:{contents:`
   import React from 'react';
   import {createRoot} from 'react-dom/client';
   import App from './src/App';
   createRoot(document.getElementById('root')).render(<App/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,minify:true,loader:{'.css':'empty'},
 define:{'process.env.NODE_ENV':'"production"','import.meta.url':'"http://localhost/module.js"','import.meta.env':'{}'},
 plugins:[{name:'local-admin',setup(b){
   b.onResolve({filter:/\/(AppContext|useExamResultsFeatureStatus|useEducationLevelPortal|EducationCatalogPilot|NotificationsModal|AdminSchoolAnnouncements)$/},a=>({path:a.path,namespace:'fixture'}));
   b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
    export const AppProvider=({children})=>children,educationLevelPortalEnabled=true,
      EducationCatalogPilot=()=>null,NotificationsModal=()=>null,AdminSchoolAnnouncements=()=>null,
      useExamResultsFeatureStatus=()=>({enabled:location.hash!=='#off'});
    const user={id:'admin',role:'INSTITUTE_ADMIN',organizationId:'org',fullName:'Test Yönetici'};
    const context={currentUser:user,isAuthenticated:true,adminSchoolPortalPreview:true,legacyPortalOpen:true,
      educationPortal:{status:{kind:'ready',selection:{levels:['MIDDLE_SCHOOL'],activeLevel:'MIDDLE_SCHOOL'}}},
      organizations:[{id:'org',name:'Test'}],notifications:[],users:[user],studentProfiles:[],teacherProfiles:[],
      subjects:[],dailyTasks:[],studyRecords:[],classes:[],resources:[],teacherResources:[],studentResources:[],
      teacherClassRelations:[],teacherStudentRelations:[],getTeacherClasses:()=>[],getTeacherStudents:()=>[],getTeacherVisibleTasks:()=>[]};
    if(location.pathname==='/scope'){
      context.users.push({id:'t',fullName:'Test Branş',role:'TEACHER',organizationId:'org'});
      context.teacherProfiles.push({id:'p',userId:'t'},{id:'p2',userId:'t'});
      context.dailyTasks=['m','h','x','unlisted'].map(id=>({id,studentId:id==='unlisted'?'m':id,isCompleted:id==='m',targetQuestionCount:id==='m'?20:id==='h'?40:900,targetDurationMinutes:id==='m'?60:id==='h'?120:900}));
      context.studyRecords=['m','h','x','unlisted'].map(id=>({id,dailyTaskId:id,studentId:id==='unlisted'?'m':id,
        actualQuestionCount:id==='m'?12:id==='h'?0:800,actualDurationMinutes:id==='m'?45:id==='h'?0:800}));
      context.classes=[{id:'empty',name:'8-C'},{id:'m',name:'8-A'},{id:'h',name:'12-B'}].map(c=>({...c,organizationId:'org'}));
      for(const [id,fullName] of [['m','Ortaokul Öğrencisi'],['h','Lise Öğrencisi'],['x','Dış Kurum']]){
        context.users.push({id,fullName,role:'STUDENT',organizationId:id==='x'?'other':'org'});
        context.studentProfiles.push({id,userId:id,classId:id==='x'?'m':id});
      }
    }
    export const useApp=()=>context;
   `}));
 }}]});
 const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(4000);
  const errors:string[]=[],calls:string[]=[];
  p.on('pageerror',e=>errors.push(e.message));
  const M='MIDDLE_SCHOOL',H='HIGH_SCHOOL';
  let incomplete=false;
  let mixed=false, revokeOnHome=false;
  let allowedLevels=[M,H];
  await p.route('**/*',async route=>{
   const req=route.request();
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="tr"><body><div id="root"></div></body></html>'});
   if(req.url()==='http://localhost/images/tarhan-logo-384.webp')return route.fulfill({path:'public/images/tarhan-logo-384.webp'});
   if(req.method()!=='POST')return route.abort();
   const {action,educationLevel:l,data}=req.postDataJSON();
   const ok=(value:unknown)=>route.fulfill({json:{success:true,data:value}});
   if(action==='admin-school-management-access'){
     const snapshot=allowedLevels;
     if(revokeOnHome){revokeOnHome=false;allowedLevels=[];}
     return ok({allowedLevels:snapshot});
   }
   if(action==='admin-report-scope'){
     if(incomplete)return route.fulfill({status:502,json:{success:false,reason:'INCOMPLETE_DIRECTORY'}});
     if(l!==undefined||typeof data!=='boolean')errors.push('unexpected report input');
     if(revokeOnHome){revokeOnHome=false;allowedLevels=[];}
     if(!allowedLevels.length)return route.fulfill({status:403,json:{success:false}});
     return ok({allowedLevels,scopes:allowedLevels.map(educationLevel=>{
       const keys=mixed?(educationLevel===M?['m','x']:['h']):[];
       return {educationLevel,classes:mixed&&educationLevel===M?['m','empty']:keys.slice(0,1),tasks:keys,teachers:data&&mixed?['t']:[],
         students:keys.map(id=>({id,classId:keys[0]}))};
     })});
   }
   if(action==='list')return ok([]);
   if(action==='education-access-list')return ok({accounts:[],nextCursor:null});
   if(!allowedLevels.includes(l)){errors.push(action+':'+l);return route.abort();}
   calls.push((data?.kind??action)+':'+l);
   if(mixed&&action==='admin-school-task-ids')return ok({educationLevel:l,ids:l===M?['m','x']:['h']});
   if(mixed&&action==='admin-school-directory'&&data.kind==='TEACHERS'){
     const teachers=[{id:'t',name:'Test Branş',email:'t@example.invalid',profileId:'p',branchId:null,branchEditable:false,assignedLevels:[l],assignmentCount:0,assignments:[]}];
     return ok({educationLevel:l,allowedLevels,kind:data.kind,teachers,teacherCount:1,classes:[],classCount:0,
       students:[],studentCount:0,subjects:[],subjectCount:0,resources:[],resourceCount:0});
   }
   if(mixed&&action==='admin-school-directory'&&data.kind==='STUDENTS'){
     const id=l===M?'m':'h',name=l===M?'8-A':'12-B',gradeLevel=l===M?8:12;
     const students=(l===M?['m','x']:['h']).map(key=>({id:key,name:key,classId:id,className:name,gradeLevel,studentNumber:null,
       edit:{email:key+'@example.invalid',phone:null,parentPhone:null,notes:null,version:'a'.repeat(64),singleSchool:true,canMove:true}}));
     return ok({educationLevel:l,allowedLevels,kind:data.kind,classes:[{id,name,gradeLevel,academicYear:'2026'}],classCount:1,
       students,studentCount:students.length,subjects:[],subjectCount:0,teachers:[],teacherCount:0,resources:[],resourceCount:0});
   }
   if(action==='admin-school-directory')return ok({educationLevel:l,allowedLevels,kind:data.kind,classes:[],classCount:0,students:[],studentCount:0,subjects:[],subjectCount:0,teachers:[],teacherCount:0,resources:[],resourceCount:0});
   if(action==='admin-school-task-ids')return ok({educationLevel:l,ids:[]});
   if(action==='school-exam-analytics')return ok({educationLevel:l,filter:data,classes:[],classCount:0,cohortCount:0,resultCount:0,rows:[]});
   errors.push(action);return route.abort();
  });
  const open=async(hash:string)=>{
    await p.goto('http://localhost/'+hash);
    if(process.env.ADMIN_CSS_201)for(const file of readdirSync('dist/assets').filter(s=>s.endsWith('.css')))await p.addStyleTag({path:'dist/assets/'+file});
    await p.addScriptTag({content:bundle.outputFiles[0].text});
  };
  await open('');
  const tile=(tab:string)=>p.locator('[data-home-tab="admin-'+tab+'"]');
  const back=async(tab:string)=>{
    await p.getByRole('button',{name:'Geri',exact:true}).click();
    await tile(tab).waitFor();
    await p.waitForFunction(t=>document.activeElement?.getAttribute('data-home-tab')==='admin-'+t,tab);
  };
  for(const tab of tabs)await tile(tab).waitFor();
  if(process.env.ADMIN_CSS_201){
    await p.locator('img[src*=tarhan-logo]').first().evaluate((el)=> (el as HTMLImageElement).decode());
    for(const width of [390,1440]){
      await p.setViewportSize({width,height:900});
      expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await p.screenshot({path:'../admin201-'+width+'.png',fullPage:true});
    }
    await p.setViewportSize({width:390,height:844});
  }
  for(const tab of tabs){
    calls.length=0;
    await tile(tab).click();
    await p.locator('main[data-active-tab="admin-'+tab+'"]').waitFor();
    const action=tab==='tasks'?'admin-school-task-ids':tab==='exam-results'?'school-exam-analytics':tab.toUpperCase();
    if(tabs.indexOf(tab)<6){
      await expect.poll(()=>calls.includes(action+':'+(tab==='classes'?M:H))).toBe(true);
      if(tab==='classes'){
        await p.getByRole('button',{name:'Lise',exact:true}).click();
        await expect.poll(()=>calls.includes('CLASSES:'+H)).toBe(true);
      }
    }else{
      await p.locator('main').getByText(tab==='reports'?'Yönetici Raporları':tab==='data-management'?'Veri Yönetimi':/Katılım Tarihleri/i).first().waitFor();
    }
    if(tab==='data-management'){
      for(const [label,action] of [['Öğretmenler','TEACHERS'],['Öğrenciler','STUDENTS'],['Kaynaklar','RESOURCES'],['Ödevler','admin-school-task-ids']]){
        calls.length=0;
        await p.getByRole('button',{name:label,exact:true}).click();
        await expect.poll(()=>calls.includes(action+':'+H)).toBe(true);
        await p.getByRole('button',{name:'Geri',exact:true}).click();
        await p.getByRole('heading',{name:'Veri Yönetimi',exact:true}).waitFor();
      }
    }
    await back(tab);
  }
  await tile('education-access').click();
  await p.getByText('Aramanıza uyan hesap bulunamadı.').waitFor();
  await p.getByRole('button',{name:'Panele dön'}).click();
  await p.waitForFunction(()=>document.activeElement?.getAttribute('data-home-tab')==='admin-education-access');
  await tile('classes').waitFor();
  allowedLevels=[M];calls.length=0;
  await tile('students').click();
  await expect.poll(()=>calls).toEqual(['STUDENTS:'+M]);
  await p.goBack();
  await tile('students').waitFor();
  allowedLevels=[];calls.length=0;
  await tile('classes').click();
  await p.getByText(/aktif okul kademesi yetkisi bulunamadı/i).waitFor();
  expect(calls).toEqual([]);
  await back('classes');
  await open('disabled#off');
  await tile('classes').waitFor();
  expect(await tile('exam-results').count()).toBe(0);
  // 204: identical cached data, changing server permissions.
  mixed=true;
  allowedLevels=[M,H];
  await open('scope');
  const main=p.locator('main');
  await main.getByText('12-B',{exact:true}).first().waitFor({state:'attached'});
  expect(await main.innerText()).not.toContain('Dış Kurum');
  expect(await tile('students').textContent()).toContain('2 öğrenci');
  expect(await tile('teachers').textContent()).toContain('1 öğretmen');
  expect(await main.locator('.admin-overview-metrics').textContent()).toContain('%50');
  await tile('reports').click();
  await main.getByText('Lise Öğrencisi',{exact:true}).waitFor();
  // 230: manually enumerated allowed rows, independent of the app's scope and metrics.
  const levelFilter=main.getByLabel('Kademe filtresi',{exact:true});
  const classFilter=main.getByLabel('Sınıf filtresi',{exact:true});
  const allowedRows=[
    {level:M,target:20,questions:12,minutes:45,done:1},
    {level:H,target:40,questions:0,minutes:0,done:0}
  ];
  for(const level of [M,H,'ALL']){
    await levelFilter.selectOption({value:level});
    const rows=allowedRows.filter(r=>level==='ALL'||r.level===level);
    const sum=(key:'target'|'questions'|'minutes'|'done')=>rows.reduce((n,r)=>n+r[key],0);
    const cards=main.getByRole('region',{name:'Çalışma toplamları'});
    const metrics=await cards.locator(':scope > div').allTextContents();
    expect(metrics).toHaveLength(3);
    expect(metrics[0]).toContain(sum('questions')+'çözüldü');
    expect(metrics[0]).toContain('Hedef: '+sum('target'));
    expect(metrics[1]).toContain('('+sum('minutes')+' dk)');
    expect(metrics[2]).toContain(sum('done')+'tamamlanan');
    expect(metrics[2]).toContain('Toplam: '+rows.length);
    expect(metrics[2]).toContain('%'+Math.round(100*sum('done')/rows.length));
    if(level===H){
      expect(metrics[0]).toContain('%0');
      expect(await main.innerText()).not.toMatch(/Ortaokul Öğrencisi|Henüz çalışma kaydı yok/);
      expect(await classFilter.locator('option[value="m"]').count()).toBe(0);
    }
    if(level===M){
      await classFilter.selectOption({value:'empty'});
      await main.getByText('Bu sınıfta öğrenci yok.').waitFor();
      expect(await cards.count()).toBe(0);
    }
  }
  incomplete=true;
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await main.getByText(/Dizin eksik/).waitFor();
  expect(await main.getByRole('region',{name:'Çalışma toplamları'}).count()).toBe(0);
  incomplete=false;
  await main.getByRole('button',{name:'Yeniden dene'}).click();
  await main.getByText('Lise Öğrencisi',{exact:true}).waitFor();
  await main.locator('select').filter({has:p.locator('option[value="m"]')}).selectOption('m');
  expect(await main.innerText()).not.toContain('Lise Öğrencisi');
  await main.getByText('Ortaokul Öğrencisi',{exact:true}).waitFor();
  allowedLevels=[M];
  await back('reports');
  await expect.poll(()=>tile('students').textContent()).toContain('1 öğrenci');
  expect(await main.locator('.admin-overview-metrics').textContent()).toContain('%100');
  expect(await main.textContent()).not.toContain('12-B');
  await tile('reports').click();
  await main.getByText('Ortaokul Öğrencisi',{exact:true}).waitFor();
  expect(await main.textContent()).not.toMatch(/12-B|Lise Öğrencisi|Dış Kurum/);
  revokeOnHome=true;
  await back('reports');
  await main.getByText(/Kademe verileri doğrulanamadı/).waitFor();
  expect(errors).toEqual([]);
  allowedLevels=[];
  await tile('reports').click();
  await main.getByText(/Kademe verileri doğrulanamadı/).waitFor();
  expect(await main.textContent()).not.toContain('Ortaokul Öğrencisi');
  allowedLevels=[H];
  await main.getByRole('button',{name:'Yeniden dene'}).click();
  await main.getByText('Lise Öğrencisi',{exact:true}).waitFor();
  expect(await main.textContent()).not.toContain('Ortaokul Öğrencisi');
  // 216: keep the same screen open and change only server-side permissions.
  const focus=()=>p.evaluate(()=>{window.dispatchEvent(new Event('focus'));});
  allowedLevels=[M,H];
  await focus();
  await main.getByText('Ortaokul Öğrencisi',{exact:true}).waitFor();
  await main.locator('select').filter({has:p.locator('option[value="h"]')}).selectOption('h');
  await main.getByText('Lise Öğrencisi',{exact:true}).waitFor();
  allowedLevels=[M];
  await focus();
  await main.getByText('Ortaokul Öğrencisi',{exact:true}).waitFor();
  expect(await main.textContent()).not.toMatch(/12-B|Lise Öğrencisi/);

  // Simulate a transport which finishes despite cancellation. Hold a valid
  // response, revoke access, then release the response after the new denial.
  const holdNext=()=>p.evaluate(()=>{
    const native=window.fetch;
    window.fetch=async (url,init)=>{
      if(!String(init?.body).includes('admin-report-scope'))return native(url,init);
      window.fetch=native;
      const response=await native(url,{...init,signal:undefined});
      await new Promise<void>(resolve=>{(window as any).releaseScope=resolve;});
      return response;
    };
  });
  const hold=async()=>{
    await holdNext();
    await focus();
    await p.waitForFunction(()=>typeof (window as any).releaseScope==='function');
    await main.getByText(/Kademe yetkileri kontrol ediliyor/).waitFor();
    expect(await main.textContent()).not.toMatch(/12-B|Lise Öğrencisi|Ortaokul Öğrencisi|8-A/);
  };
  const denyAndRelease=async()=>{
    allowedLevels=[];
    await focus();
    await main.getByText(/Kademe verileri doğrulanamadı/).waitFor();
    await p.evaluate(async()=>{
      (window as any).releaseScope();
      delete (window as any).releaseScope;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    expect(await main.textContent()).toContain('Kademe verileri doğrulanamadı');
    expect(await main.textContent()).not.toMatch(/12-B|Lise Öğrencisi|Ortaokul Öğrencisi|8-A/);
  };
  await hold();
  await denyAndRelease();
  allowedLevels=[M,H];
  await main.getByRole('button',{name:'Yeniden dene'}).click();
  await main.getByText('Lise Öğrencisi',{exact:true}).waitFor();
  await back('reports');
  await expect.poll(()=>tile('students').textContent()).toContain('2 öğrenci');
  await hold();
  expect(await tile('students').textContent()).not.toContain('2 öğrenci');
  await denyAndRelease();
  expect(await main.locator('.admin-overview-metrics').count()).toBe(0);
  allowedLevels=[H];
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await expect.poll(()=>tile('students').textContent()).toContain('1 öğrenci');
  expect(await main.textContent()).not.toContain('8-A');
  // Timer-driven revalidation and hidden-tab cleanup, without a real minute of waiting.
  await p.clock.install();
  const visibility=async (state:'hidden'|'visible')=>p.evaluate(value=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  await visibility('hidden');
  await main.getByText(/Kademe yetkileri kontrol ediliyor/).waitFor();
  expect(await main.textContent()).not.toContain('12-B');
  allowedLevels=[M];
  await visibility('visible');
  await main.getByText('8-A',{exact:true}).first().waitFor({state:'attached'});
  await holdNext();
  await p.clock.fastForward(61000);
  await p.waitForFunction(()=>typeof (window as any).releaseScope==='function');
  await main.getByText(/Kademe yetkileri kontrol ediliyor/).waitFor();
  expect(await main.textContent()).not.toContain('8-A');
  await p.clock.fastForward(13000);
  await main.getByText(/Kademe verileri doğrulanamadı/).waitFor();
  await p.evaluate(()=>{(window as any).releaseScope();delete (window as any).releaseScope;});
  allowedLevels=[H];
  await main.getByRole('button',{name:'Yeniden dene'}).click();
  await main.getByText('12-B',{exact:true}).first().waitFor({state:'attached'});
  expect(await main.textContent()).not.toContain('8-A');
  allowedLevels=[];
  await p.clock.fastForward(61000);
  await main.getByText(/Kademe verileri doğrulanamadı/).waitFor();
  expect(await main.textContent()).not.toContain('12-B');
  expect(errors).toEqual([]);
 }finally{await browser.close();}
},60000);
