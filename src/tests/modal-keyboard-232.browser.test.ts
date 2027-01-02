import {existsSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {expect,test} from 'vitest';

const chrome=process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome');
test.skipIf(!existsSync(chrome)&&!process.env.GITHUB_ACTIONS)('232 modal keyboard and 200% text',async()=>{
  const {build:buildCss}=await import('vite');
  const {default:tailwind}=await import('@tailwindcss/vite');
  const compiled=await buildCss({configFile:false,plugins:[tailwind()],logLevel:'error',
    build:{write:false,rollupOptions:{input:'src/index.css'}}});
  const css=[compiled].flat().flatMap((output:any)=>output.output)
    .filter(a=>a.fileName.endsWith('.css')).map(a=>a.source).join('\n');
  expect(css).toContain('.modal-readable');
  const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {NotificationsModal} from './src/components/common/NotificationsModal';
    import {SchoolNotificationsDialog} from './src/components/common/SchoolNotifications';
    import {StudyRecordModal} from './src/components/student/StudyRecordModal';
    import {TaskModal} from './src/components/teacher/TaskModal';
    import {useApp} from './src/context/AppContext';
    const task={id:'work',studentId:'s',subjectId:'math',dayOfWeek:'Salı',taskType:'QUESTION_TARGET',targetQuestionCount:12};
    function Demo(){
      const [open,setOpen]=React.useState(false);
      const onClose=()=>setOpen(false);
      const {notifications}=useApp();
      const kind=location.hash.slice(1);
      const level='MIDDLE_SCHOOL';
      const model={data:{educationLevel:level,notifications,notificationCount:1,unreadCount:1},refresh:()=>{},mark:()=>{}};
      return <><button id="start" onClick={()=>setOpen(true)}>Aç</button>
        {open&&(kind==='admin'?<NotificationsModal isOpen onClose={onClose}/>:
         kind==='study'||kind==='submit'?<StudyRecordModal isOpen onClose={onClose} task={kind==='study'?task:
          {...task,taskType:'TEST_TARGET',tests:[{origin:'ASSIGNED',questionCount:10}]}}/>:
         kind==='assign'?<TaskModal isOpen onClose={onClose} selectedStudentId="s"/>:
         <SchoolNotificationsDialog level={level} model={model} onClose={onClose}/>)}
         <button>Arka plan</button></>;
    }
    createRoot(document.getElementById('root')).render(<Demo/>);
  `},bundle:true,write:false,minify:true,jsx:'automatic',loader:{'.css':'empty'},
  define:{'process.env.NODE_ENV':'"production"','import.meta.env':'{}','import.meta.url':JSON.stringify('http://localhost/module.js')},
  plugins:[{name:'fixture',setup(b){
    b.onResolve({filter:/\/(AppContext|useTestHomeworkEnabled|useEducationLevelPortal)$/},a=>({path:a.path,namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
      const role=location.hash==='#admin'?'INSTITUTE_ADMIN':['#assign','#teacher'].includes(location.hash)?'TEACHER':'STUDENT';
      const students=[{id:'s',userId:'student',organizationId:'org',gradeLevel:8}];
      const ctx={currentUser:{id:'account',role,organizationId:'org',fullName:'Test'},
        notifications:[{id:'n',title:'Ders bildirimi',message:'Bugünkü çalışmanı kontrol et.',userId:'account',createdAt:'2026-12-01T09:00:00Z',isRead:false,type:'ANNOUNCEMENT'}],
        markNotificationsAsRead:()=>{},studentProfiles:students,teacherProfiles:[{id:'t',userId:'account',branchSubjectId:'math'}],
        subjects:[{id:'math',name:'Matematik',code:'MAT'}],teacherStudentRelations:[],teacherClassRelations:[],
        users:[{id:'student',organizationId:'org',fullName:'Test Öğrenci',role:'STUDENT'}],
        resourceTopics:[],resources:[],studentResources:[],dailyTasks:[],studyRecords:[],classes:[],classResourceAssignments:[],
        getTeacherStudents:()=>students,isTaskOverdue:()=>false};
      export const useApp=()=>ctx, useTestHomeworkEnabled=()=>false,educationLevelPortalEnabled=false;
    `}));
  }}]});
  const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(4500);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().resourceType()==='document'?
      route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="tr"><body><div id="root"></div></body></html>'}):route.abort());
    const actions={admin:'Kapat',student:'Tümünü okundu yap',teacher:'Tümünü okundu yap',study:'Ödevi Yaptım',submit:'Ödevin tamamını yaptım',assign:'Ödevi Ver'};
    for(const width of [320,768])for(const [kind,action] of Object.entries(actions)){
      const label=kind+' '+width;
      await page.setViewportSize({width,height:width===320?640:900});
      await page.goto('http://localhost/'+label.replace(' ','-')+'#'+kind);
      await page.addStyleTag({content:css+' html{font-size:200% !important}'});
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      const start=page.locator('#start');
      await start.press('Enter');
      const dialog=page.getByRole('dialog');
      await dialog.waitFor().catch(error=>{throw Error(label+' '+errors.join(' ')+' '+error.message)});
      expect(errors,label).toEqual([]);
      expect(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize)).toBe('32px');
      const active=()=>dialog.evaluate(el=>el.contains(document.activeElement));
      expect(await active(),label).toBe(true);
      await page.evaluate(()=>document.activeElement?.setAttribute('data-first','yes'));
      await page.keyboard.press('Shift+Tab');
      expect(await active(),label).toBe(true);
      expect(await page.locator('[data-first]:focus').count(),label).toBe(0);
      await page.keyboard.press('Tab');
      expect(await page.locator('[data-first]:focus').count(),label).toBe(1);
      const primary=dialog.getByRole('button',{name:action,exact:true});
      await primary.waitFor();
      let reached=false;
      for(let i=0;i<60;i++){
        await page.keyboard.press('Tab');
        expect(await active(),label).toBe(true);
        if(await primary.evaluate(el=>el===document.activeElement)){reached=true;break}
      }
      expect(reached,label).toBe(true);
      await expect.poll(()=>primary.evaluate(el=>{
        const box=el.getBoundingClientRect();
        const visible=box.left>=0 && box.right<=innerWidth+1 && box.top>=0 && box.bottom<=innerHeight+1 &&
          el.scrollWidth<=el.clientWidth+1 && el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
        return visible || [box.x,box.y,box.width,box.height,el.scrollWidth,el.clientWidth];
      }),{message:label}).toBe(true);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      expect(await start.evaluate(el=>el===document.activeElement),label).toBe(true);
    }
    expect(errors).toEqual([]);
  }finally{await browser.close()}
},90000);
