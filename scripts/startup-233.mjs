// Task 233. Run from the repository root with npm run perf:233.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync,existsSync,readdirSync,appendFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {strict as assert} from 'node:assert';

const levels=['MIDDLE_SCHOOL'], educationLevel=levels[0], day='2026-12-29';
const counts={total:1,approved:0,review:0,open:1,overdue:0};
const roles={STUDENT:'Haftalık ilerleme',TEACHER:'Öğrencilerim',INSTITUTE_ADMIN:'Okul Geneli Ödev Tamamlama'};
const modes={base:[0,0],static80:[80,0],session150:[80,150],size500:[80,0]};
function reply(role,{action,scope,data}){
  const user={id:'account',role,organizationId:'org',fullName:'Test',email:'test@example.invalid',isActive:true,mustChangePassword:false};
  const ok=data=>({success:true,data});
  switch(action){
    case 'restore-session':return {success:true,user,examResultsEnabled:false,
      studentSchoolPortalPreview:role==='STUDENT',teacherSchoolPortalPreview:role==='TEACHER',adminSchoolPortalPreview:role==='INSTITUTE_ADMIN'};
    case 'student-school-levels':return ok(levels);
    case 'student-school-portal':return ok({educationLevel,userId:user.id,studentId:'pupil',name:'Test',className:'8-A',today:day,
      weekStart:data?.weekStart,taskCount:1,resourceCount:0,studyCount:0,resources:[],study:[],progress:{weekly:counts,overall:counts},
      tasks:[{id:'work',title:'Ödev',subjectName:'Matematik',resourceName:null,kind:'FREE_TASK',taskDate:day,dueDate:day,status:'PENDING',verificationStatus:'PENDING',completed:false,canSubmit:true,startPage:null,endPage:null,targetQuestions:null,targetMinutes:null,tests:[]}],
      exams:{educationLevel,studentId:'pupil',resultCount:0,results:[]}});
    case 'teacher-school-portal-preview':return ok({educationLevel,access:{assignedLevels:levels,grantedLevels:levels,allowedLevels:levels,defaultLevel:educationLevel,status:'READY'},
      studentCount:1,students:[{id:'pupil',name:'Test',className:'8-A',gradeLevel:8,individuallyAssigned:false}]});
    case 'teacher-school-homework-preview':return ok({educationLevel,taskCount:1,activeCount:1,overdueCount:0,pendingCount:0,targetCount:0,targets:[],
      tasks:[{id:'work',studentId:'pupil',studentName:'Test',subjectName:'Matematik',resourceName:null,title:'Ödev',taskType:'FREE_TASK',taskDate:day,dueDate:day,status:'PLANNED',verificationStatus:'PENDING',isCompleted:false,canApprove:false,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,batchId:'batch',batchClassName:'8-A'}]});
    case 'school-notifications-list':return ok({educationLevel,notifications:[],notificationCount:0,unreadCount:0});
    case 'admin-school-management-access':return ok({allowedLevels:levels});
    case 'admin-report-scope':return ok({allowedLevels:levels,scopes:[{educationLevel,students:[],classes:[],teachers:[],tasks:[]}]});
    case 'snapshot':return ok({scope,organizations:[{id:'org',name:'Test',code:'TEST'}],users:[user],studentProfiles:[],teacherProfiles:[],teacherClassRelations:[],classes:[],subjects:[],resources:[],resourceTopics:[],studentResources:[]});
    case 'scopedSnapshot':return ok({scope,classResourceAssignments:[],teacherClassRelations:[],teacherStudentRelations:[],dailyTasks:[],studyRecords:[],notifications:[]});
    case 'list':case 'education-access-list':return ok(action==='list'?[]:{accounts:[],nextCursor:null});
    default:throw Error('Unexpected synthetic action: '+action);
  }
}

const assets=new Map(),hash=createHash('sha256');
const types={html:'text/html',css:'text/css',js:'text/javascript',webp:'image/webp',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',ico:'image/x-icon',jpg:'image/jpeg'};
for(const name of readdirSync('dist',{recursive:true}).sort()){
  const type=types[name.split('.').pop()];
  if(!type||name.startsWith('ocr/')||name.startsWith('server.'))continue;
  const bytes=readFileSync('dist/'+name);
  const path='/'+name.replaceAll('\\','/');
  hash.update(path).update(bytes);
  const gzip=type.startsWith('text/');
  assets.set(path,{type,body:gzip?gzipSync(bytes):bytes,gzip});
}
assert(assets.has('/index.html'));
let current;
const server=createServer(async(req,res)=>{
  const sample=current;
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    let body,type,gzip=false,delay=0;
    if(path==='/api/auth'||path==='/api/data'){
      let input='';for await(const chunk of req)input+=chunk;
      const request=JSON.parse(input);
      sample.actions.push(request.action);
      delay=request.action==='restore-session'?modes[sample.mode][1]:0;
      body=Buffer.from(JSON.stringify(reply(sample.role,request)));
      type='application/json';
    }else{
      if(path==='/favicon.ico'&&!assets.has(path)){res.writeHead(204);res.end();return}
      const asset=assets.get(path==='/'?'/index.html':path);
      if(!asset)throw Error('Missing static asset '+path);
      ({body,type,gzip}=asset);
      delay=modes[sample.mode][0]+(sample.mode==='size500'?body.length/500:0);
    }
    if(delay)await wait(delay);
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Content-Length':body.length,'Cache-Control':'no-store',...(gzip?{'Content-Encoding':'gzip'}:{})});
    res.end(body);
    sample.bytes+=body.length;
  }catch(error){sample.errors.push(error.message);res.writeHead(500);res.end()}
});
const chrome=process.env.CHROME_PATH||'/usr/bin/google-chrome';
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{channel:'chrome'});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const baseline={sha:process.env.GITHUB_SHA||'local',assets:hash.digest('hex'),chrome:browser.version()};
console.log('BASE233',JSON.stringify(baseline));
async function measure(role,width,mode,round){
  const sample=current={role,width,mode,round,bytes:0,errors:[],actions:[]};
  const context=await browser.newContext({viewport:{width,height:({320:568,390:844,768:1024})[width]},serviceWorkers:'block',locale:'tr-TR',timezoneId:'Europe/Istanbul'});
  try{
    await context.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      sample.errors.push('External request blocked');return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',e=>sample.errors.push(e.message));
    page.on('requestfailed',r=>sample.errors.push(r.failure()?.errorText));
    await page.addInitScript(target=>{
      window.metrics={cls:0,ready:0,fcp:0,lcp:0};
      const m=window.metrics;
      for(const type of ['layout-shift','largest-contentful-paint','paint']){
        if(!PerformanceObserver.supportedEntryTypes.includes(type))throw Error(type);
        new PerformanceObserver(list=>{
          for(const entry of list.getEntries()){
            if(type==='layout-shift'&&!entry.hadRecentInput)m.cls+=entry.value;
            if(type==='largest-contentful-paint')m.lcp=entry.startTime;
            if(entry.name==='first-contentful-paint')m.fcp=entry.startTime;
          }
        }).observe({type,buffered:true});
      }
      function frame(){
        if(document.body?.innerText.includes(target))requestAnimationFrame(()=>{m.ready=performance.now()});
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    },roles[role]);
    await page.goto(origin,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.metrics?.ready>0,null,{timeout:12000});
    await wait(850);
    const metrics=await page.evaluate(()=>({...window.metrics,overflow:document.documentElement.scrollWidth>innerWidth,
      failed:/Özet alınamadı|doğrulanamadı|alınamadı|yüklenemedi/i.test(document.body.innerText)}));
    assert.deepEqual(sample.errors,[]);
    assert.equal(sample.actions.filter(a=>a==='restore-session').length,1);
    assert(metrics.fcp>0&&metrics.lcp>0&&!metrics.failed);
    return {role,width,mode,round,...metrics,bytes:sample.bytes};
  }catch(e){
    console.error('ERROR233',JSON.stringify(sample),e.message);
    console.error(await pageText(context));
    throw e;
  }finally{await context.close()}
}
async function pageText(context){
  return context.pages()[0]?.evaluate(()=>document.body.innerText.slice(0,320)).catch(()=>'');
}
const rows=[],conditions=Object.keys(modes).flatMap(mode=>[320,390,768].flatMap(width=>Object.keys(roles).map(role=>({mode,width,role}))));
try{
  for(let round=1;round<=10;round++){
    const order=round%2?[...conditions]:[...conditions].reverse();
    for(const {mode,width,role} of order){
      const row=await measure(role,width,mode,round);
      rows.push(row);console.log('RAW233',JSON.stringify(row));
    }
  }
  const report=['# 233 · '+baseline.sha,baseline.assets+' · Chrome '+baseline.chrome,'','|Role|px|Mode|n|Ready median/p90 ms|CLS median/p90|Body bytes median/p90|FCP median/p90|LCP median/p90|Overflow|','|---|---|---|---|---|---|---|---|---|---|'];
  for(const group of conditions){
    const part=rows.filter(r=>r.role===group.role&&r.width===group.width&&r.mode===group.mode);
    assert.equal(part.length,10);
    function pair(key){
      const v=part.map(r=>r[key]).sort((a,b)=>a-b);
      return [(v[4]+v[5])/2,v[8]].map(x=>Number(x.toFixed(key==='cls'?5:1)));
    }
    const result={...group,n:part.length,ready:pair('ready'),cls:pair('cls'),bytes:pair('bytes'),fcp:pair('fcp'),lcp:pair('lcp'),overflow:part.filter(r=>r.overflow).length};
    console.log('ROW233',JSON.stringify(result));
    report.push('|'+Object.values(result).map(x=>Array.isArray(x)?x.join('/'):x).join('|')+'|');
  }
  report[3]='|Mode|px|Role|n|Ready median/p90 ms|CLS median/p90|Body bytes median/p90|FCP median/p90|LCP median/p90|Overflow|';
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,report.join('\n')+'\n');
}finally{await browser.close();server.close()}
