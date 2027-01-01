import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect, test} from 'vitest';

const executablePath = [process.env.CHROMIUM_PATH || chromium.executablePath(), '/usr/bin/google-chrome', '/usr/lib/chromium/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(path => existsSync(path));

test.skipIf(!executablePath && !process.env.GITHUB_ACTIONS)('panel access, search counts, homework summary and report headings', async () => {
  const bundle = await build({
    stdin: {resolveDir: process.cwd(), loader:'tsx', contents:`
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {AdminSchoolWorkspace} from './src/components/admin/AdminSchoolWorkspace';
      import {StudentSchoolPortal} from './src/components/student/StudentSchoolPortal';
      import {TeacherSchoolPortalPreview} from './src/components/teacher/TeacherSchoolPortalPreview';
      import {TeacherReports} from './src/components/teacher/TeacherReports';
      const panel=location.hash.slice(1);
      createRoot(document.getElementById('root')).render(
        panel==='admin'?<AdminSchoolWorkspace kind="STUDENTS"/>:
        panel==='student'?<StudentSchoolPortal/>:
        panel==='teacher'?<TeacherSchoolPortalPreview/>:<TeacherReports onSelectStudent={()=>{}}/>
      );
    `},
    plugins: [{name:'synthetic-user',setup(b){
      b.onResolve({filter:/\/context\/AppContext$/},()=>({path:'context',namespace:'mock'}));
      b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
        const role=location.hash.startsWith('#teacher')?'TEACHER':location.hash==='#student'?'STUDENT':'INSTITUTE_ADMIN';
        const empty=()=>[];
        export const useApp=()=>({currentUser:{id:'test',role,fullName:'Test'},notifications:[],
          users:[],dailyTasks:[],studyRecords:[],subjects:[],studentProfiles:[],
          getTeacherStudents:empty,getTeacherVisibleTasks:empty,getTeacherClasses:empty});
      `}));
    }}],
    bundle:true,outfile:'panel.js',write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'},
  });
  const browser=await chromium.launch(executablePath?{executablePath}:{channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(4000);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    let status=503, summaryStatus=503;
    let releaseTeacher!: () => void;
    const teacherGate=new Promise<void>(resolve=>{releaseTeacher=resolve;});
    const levels=['MIDDLE_SCHOOL'];
    await page.route('**/*',async route=>{
      const url=route.request().url();
      if(url==='http://localhost/')return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><div id="root"></div>'});
      if(url!=='http://localhost/api/data')return route.abort();
      const {action}=route.request().postDataJSON();
      const reply=(data:unknown,code=status)=>route.fulfill({status:code,json:{success:code===200,data}});
      if(action==='admin-school-management-access')return reply({allowedLevels:[]});
      if(action==='student-school-levels')return reply([]);
      if(action==='teacher-school-portal-preview')await teacherGate;
      if(action==='teacher-school-portal-preview')return reply({
        access:{assignedLevels:levels,grantedLevels:levels,allowedLevels:levels,defaultLevel:levels[0],status:'READY'},
        educationLevel:levels[0],studentCount:2,
        students:['Ada','Ece'].map(name=>({name,id:name,className:'8-A',gradeLevel:8,individuallyAssigned:false})),
      });
      if(action==='teacher-school-homework-preview')return reply({educationLevel:levels[0],
        taskCount:0,activeCount:0,overdueCount:0,pendingCount:0,targetCount:0,tasks:[],targets:[]},summaryStatus);
      return reply(null,503);
    });
    const open=async (panel:string)=>{
      await page.goto('about:blank');
      await page.goto('http://localhost/#'+panel);
      for(const file of bundle.outputFiles){
        if(file.path.endsWith('.css'))await page.addStyleTag({content:file.text});
        else await page.addScriptTag({content:file.text});
      }
    };
    const visible=(s:string)=>page.getByText(s,{exact:false}).first().waitFor();
    for(const panel of ['admin','student','teacher']){
      status=503;
      await open(panel);
      if(panel==='teacher'){
        const loading=page.locator('main[aria-busy="true"] .teacher-skeleton[aria-hidden="true"]');
        try {
          // This component fixture omits index.css. The empty cards have no intrinsic height.
          await loading.waitFor({state:'attached'});
          expect(await loading.locator('.tarhan-teacher-task-metric').count()).toBe(4);
          expect(await loading.locator('.student-dashboard-link-card').count()).toBe(4);
          expect(await loading.locator('button,a,input,select,[tabindex]').count()).toBe(0);
          expect(await loading.textContent()).toBe('');
        } finally {releaseTeacher();}
        await loading.waitFor({state:'detached'});
      }
      await visible('bilgileri alınamadı');
      expect(await page.locator('body').innerText()).not.toMatch(/bulunamadı|erişim reddedildi/);
      const retry=page.getByRole('button',{name:panel==='admin'?'Yetkiyi yenile':'Tekrar dene'});
      status=403;
      await retry.click();
      await visible('erişim reddedildi');
      status=200;
      await retry.click();
      await visible(panel==='admin'?'yetkisi bulunamadı':panel==='student'?'profili bulunamadı':'Özet alınamadı');
      expect(await page.getByText('erişim reddedildi',{exact:false}).count()).toBe(0);
    }
    expect(await page.getByText('Özet alınamadı',{exact:true}).count()).toBe(3);
    await page.getByRole('button',{name:/Öğrencilerim/}).click();
    const search=page.getByRole('searchbox');
    await search.fill('ada');
    await visible('1 eşleşme · Toplam 2 öğrenci');
    await search.fill('xyz');
    await visible('0 eşleşme · Toplam 2 öğrenci');
    await search.clear();
    expect(await page.getByText(/eşleşme/).count()).toBe(0);
    summaryStatus=200;
    await open('teacher');
    await visible('Kontrole git');
    expect(await page.locator('.tarhan-teacher-task-metric strong').allTextContents()).toEqual(['2','0','0','0']);
    for(const [panel,title] of [['admin-report','Yönetici Raporları'],['teacher-report','Öğretmen Raporları']]){
      await open(panel);
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
    }
    expect(errors).toEqual([]);
  } finally {await browser.close();}
},30000);
