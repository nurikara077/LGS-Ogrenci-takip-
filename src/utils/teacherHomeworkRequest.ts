import {testBranchNotice} from './teacherSchoolAssignment';
import {parseHomeworkSnapshot} from './teacherSchoolHomework';
import type {SchoolLevel} from './schoolLevelScope';

export class HomeworkRejected extends Error {}

export async function post(action:string,educationLevel:SchoolLevel,data:unknown,signal:AbortSignal){
  const res=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,educationLevel,...(data===undefined?{}:{data})})});
  if(res.status===403&&action==='teacher-school-assignment-create'){
    const failure=await res.json().catch(()=>null);
    if(failure?.reason==='TEST_BRANCH_MISMATCH')throw new HomeworkRejected(testBranchNotice);
  }
  if(!res.ok&&res.status===409&&(action==='teacher-school-package-manage'||action==='teacher-school-package-targets'))throw new Error('Paket değişmiş, çalışma başlamış veya başka bir ödevle çakışıyor. İşlem yapılmadı. Listeyi yenileyin.');
  if([400,401,403,409].includes(res.status))throw new HomeworkRejected(res.status===409?'Ödev durumu değişti. Yenileyip tekrar deneyin.':res.status===400?'Ödev bilgilerini kontrol edin.':'Ödev işlemi doğrulanamadı.');
  if(!res.ok)throw new Error('Ödev işlemi doğrulanamadı.');
  const p:unknown=await res.json();
  if(!p||typeof p!=='object'||!('success' in p)||p.success!==true||!('data' in p))throw new Error('Ödev işlemi doğrulanamadı.');
  return p.data;
}
export async function fetchSchoolHomework(level:SchoolLevel,signal:AbortSignal){
  return parseHomeworkSnapshot(await post('teacher-school-homework-preview',level,undefined,signal),level);
}
