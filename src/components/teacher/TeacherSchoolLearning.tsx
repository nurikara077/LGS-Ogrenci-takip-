import {loadWeek} from '../../utils/weekPages';
import type {HomeworkRow} from '../../utils/teacherSchoolHomework';
import {weeklyPlan} from '../../utils/homeworkSchedule';
import {weeklyStatus,weeklyTargets} from '../../utils/weeklyPresentation';
import React,{useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import type {PortalStudent} from '../../utils/teacherSchoolPortal';
import {schoolToday} from '../../utils/teacherCompletion';
import {addCalendarDays,schoolMonday,parseWeekSnapshot,parseReportSnapshot,type WeekSnapshot,type ReportSnapshot,type ReportPeriod,type ReportInput} from '../../utils/teacherSchoolLearning';
async function post(action:string,level:SchoolLevel,data:unknown,signal:AbortSignal){
 const r=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,educationLevel:level,data})});
 if(!r.ok)throw new Error('Erişim doğrulanamadı.');const x=await r.json();if(x?.success!==true)throw new Error('Erişim doğrulanamadı.');return x.data as unknown;
}
function useFreshResult<T>(load:(signal:AbortSignal)=>Promise<T>,keys:unknown[],enabled:boolean){
 const [state,setState]=useState<T|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const refresh=()=>{setState(null);setError(false);setRevision(n=>n+1);};
 useEffect(()=>{setState(null);setError(false);if(!enabled)return;const c=new AbortController();
  void load(c.signal).then(v=>{if(!c.signal.aborted)setState(v);}).catch(()=>{if(!c.signal.aborted){setState(null);setError(true);}});
  return()=>c.abort();
 },[...keys,revision,enabled]);
 useEffect(()=>{const check=()=>{if(document.visibilityState!=='hidden')refresh();};const timer=window.setInterval(check,30000);window.addEventListener('focus',check);return()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};},[]);
 return {state,error,refresh};
}
const fmt=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'short',timeZone:'UTC'});
const DAYS=['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
const control='rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
export function TeacherSchoolWeekly({level,students}:{key?:SchoolLevel;level:SchoolLevel;students:PortalStudent[]}){
 const [studentId,setStudent]=useState(students[0]?.id??''),[week,setWeek]=useState(()=>schoolMonday(schoolToday()));
 const input={studentId,weekStart:week};
 const {state,error,refresh}=useFreshResult<WeekSnapshot>(async signal=>{
   const page=await loadWeek<HomeworkRow>(async offset=>{
     const query=offset===0?input:{...input,offset};
     return parseWeekSnapshot(await post('teacher-school-weekly-preview',level,query,signal),level,query);
   },signal);
   return {...page,...input,educationLevel:level,weekEnd:addCalendarDays(week,6)};
 },[level,studentId,week],Boolean(studentId));
 const visible=state&&state.studentId===studentId&&state.weekStart===week?state:null;
 const today=schoolToday();
 const plan=visible?weeklyPlan<HomeworkRow>(visible.tasks,week):null;
 return <section className="space-y-4" aria-label="Haftalık çalışma planı">
   <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Haftalık Çalışma Programlayıcı</h2><p className="text-sm text-slate-500">Ödevlerin öğrenci bazlı haftalık dağılımı</p></div><button className={control} type="button" onClick={refresh}>Yenile</button></header>
   <div className="rounded-xl border bg-white p-4 flex flex-wrap items-center gap-2">
    <select aria-label="Öğrenci" className={control} value={studentId} onChange={e=>setStudent(e.target.value)}>{students.map(s=><option key={s.id} value={s.id}>{s.name} ({s.className??'Bireysel'})</option>)}</select>
    <button aria-label="Önceki hafta" className={control} onClick={()=>setWeek(w=>addCalendarDays(w,-7))}><ChevronLeft className="h-4 w-4"/></button>
    <span className="font-semibold text-sm">{fmt(week)} – {fmt(addCalendarDays(week,6))}</span>
    <button aria-label="Sonraki hafta" className={control} onClick={()=>setWeek(w=>addCalendarDays(w,7))}><ChevronRight className="h-4 w-4"/></button><button type="button" className={control} onClick={()=>setWeek(schoolMonday(schoolToday()))}>Bu hafta</button>
   </div>
   {error&&<p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Güncel öğrenci veya hafta yetkisi doğrulanamadı.</p>}
   {!studentId&&<p className="rounded-xl bg-white p-4">Atanmış öğrenci yok.</p>}
   {studentId&&!visible&&!error&&<p role="status" className="rounded-xl bg-white p-4">Haftalık ödevler doğrulanıyor…</p>}
   {visible&&<>{visible.taskCount>visible.tasks.length&&<p className="text-xs text-amber-800">İlk {visible.tasks.length} görev gösteriliyor.</p>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{DAYS.map((day,i)=>{const date=addCalendarDays(week,i),tasks=plan?.get(date)??[];return <article key={date} className="rounded-xl bg-white border border-slate-200 p-4">
     <div className="flex justify-between items-center mb-3"><div><h3 className="font-semibold">{day}</h3><span className="text-xs text-slate-500">{fmt(date)}</span></div><span className="text-xs text-slate-600">{tasks.filter(e=>!e.reminder).length} görev</span></div>
     {tasks.map(({task:t,allocation,controlDate,reminder})=>{
       const status=weeklyStatus(t,today), targets=weeklyTargets(t);
       if(reminder)return <div key={t.id} className="rounded-lg bg-indigo-50 text-sm p-3 mb-2">
         Kontrol günü · {t.title||t.resourceName||t.subjectName} · Teslim {fmt(t.dueDate)} · {status}
       </div>;
       return <div key={t.id} className="rounded-lg bg-slate-50 p-3 mb-2 space-y-1">
         <div className="flex flex-wrap justify-between gap-2">
           <strong className="text-sm">{t.title||t.resourceName||'Ödev'}</strong>
           <span className={`text-xs ${t.verificationStatus==='VERIFIED'?'text-emerald-700':'text-amber-800'}`}>{status}</span>
         </div>
         <p className="text-xs text-slate-500">{t.subjectName} · Teslim {fmt(t.dueDate)}{controlDate&&' · Kontrol '+fmt(controlDate)}</p>
         {allocation&&<p className="font-semibold text-sm">Günlük hedef · s. {allocation.startPage}–{allocation.endPage}</p>}
         {targets&&<p className="text-xs text-slate-600">{targets}</p>}
       </div>;
     })}
     {!tasks.length&&<p className="text-xs text-slate-500">Ödev yok.</p>}</article>;})}</div></>}
 </section>;
}
export function TeacherSchoolReports({level,initialStudentId=null}:{key?:string;level:SchoolLevel;initialStudentId?:string|null}){
 const [period,setPeriod]=useState<ReportPeriod>('WEEKLY'),[classId,setClass]=useState<string|null>(null),[studentId,setStudent]=useState<string|null>(initialStudentId);
 const [classes,setClasses]=useState<{id:string;name:string}[]>([]),[search,setSearch]=useState('');
 const input:ReportInput={period,classId,studentId};
 const {state,error,refresh}=useFreshResult<ReportSnapshot>(async signal=>parseReportSnapshot(await post('teacher-school-reports-preview',level,input,signal),level,input),[level,period,classId,studentId],true);
 const visible=state?.period===period&&state.classId===classId&&state.studentId===studentId?state:null;
 useEffect(()=>{if(visible)setClasses(visible.classes);if(error)setClasses([]);},[visible,error]);
 const totals=visible?.totals;
 const rows=visible?.students.filter(s=>(s.name+' '+(s.className??'')).toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr')))??[];
 return <section className="space-y-4" aria-label="Öğretmen raporları">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{studentId?'Öğrenci çalışma raporu':'Analiz ve Raporlar'}</h2><p className="text-sm text-slate-500">Planlanan ve gerçekleşen çalışma</p></div><button className={control} type="button" onClick={refresh}><RefreshCw className="inline h-4 w-4"/> Yenile</button></header>
  <div className="rounded-xl border bg-white p-3 flex gap-2 flex-wrap">{studentId?<button type="button" className={control} onClick={()=>setStudent(null)}>← Tüm öğrenciler</button>:<select aria-label="Sınıf filtresi" value={classId??''} onChange={e=>{setClass(e.target.value||null);setStudent(null);}} className={control}><option value="">Tümü</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
  {([{value:'DAILY',label:'Bugün'},{value:'WEEKLY',label:'Bu hafta'},{value:'MONTHLY',label:'Bu ay'}] as const).map(p=><button key={p.value} type="button" onClick={()=>setPeriod(p.value)} aria-pressed={period===p.value} className={`rounded-lg px-3 py-2 text-sm ${period===p.value?'bg-slate-900 text-white':'bg-slate-100'}`}>{p.label}</button>)}</div>
  {error&&<p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Rapor kapsamı doğrulanamadı. Eski kayıtlar gösterilmiyor.</p>}
  {!visible&&!error&&<p role="status" className="rounded-xl bg-white p-4">Rapor doğrulanıyor…</p>}
  {visible&&totals&&<><p className="text-sm text-slate-500">{fmt(visible.startDate)} – {fmt(visible.endDate)} · {visible.studentCount} öğrenci</p>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[{label:'Çözülen soru',n:totals.questions,sub:`Hedef: ${totals.targetQuestions}`},{label:'Çalışma süresi',n:`${totals.minutes} dk`,sub:`Hedef: ${totals.targetMinutes} dk`},{label:'Tamamlanan ödev',n:`${totals.completed}/${totals.tasks}`,sub:'Seçili dönem'},{label:'Geciken ödev',n:totals.overdue,sub:'Tüm geçmişten açık'}].map(i=><div key={i.label} className="rounded-xl bg-white border p-4"><span className="text-xs text-slate-500 block">{i.label}</span><strong className="text-xl block">{i.n}</strong><span className="text-xs text-slate-600">{i.sub}</span></div>)}</div>
    <section className="rounded-xl bg-white border p-4 space-y-3"><h3 className="font-semibold">Öğrenci özeti</h3>{!studentId&&<input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Öğrenci ara" placeholder="Öğrenci veya sınıf ara" className="w-full rounded-lg border p-2 text-sm"/>}
    <div className="divide-y">{rows.map(s=><div key={s.id} className="flex flex-wrap justify-between gap-3 items-center py-3"><div><strong>{s.name}</strong><p className="text-xs text-slate-500">{s.className??'Bireysel'} · {s.studyCount} çalışma</p></div>
      <div className="text-sm">{s.questions}/{s.targetQuestions} soru · {s.minutes} dk · {s.completed}/{s.tasks} ödev · {s.overdue} geciken</div>{!studentId&&<button className={control} type="button" onClick={()=>setStudent(s.id)}>İncele</button>}</div>)}
      {!rows.length&&<p className="text-sm text-slate-500 py-3">Öğrenci bulunamadı.</p>}</div>{visible.studentCount>visible.students.length&&<p className="text-xs text-amber-800">İlk {visible.students.length} öğrenci listeleniyor, toplamlar tüm kapsamı içerir.</p>}</section>
    {studentId&&<><section className="rounded-xl bg-white border p-4"><h3 className="font-semibold">Çalışma kayıtları ({totals.studyCount})</h3><div className="divide-y mt-2">{visible.studyRecords.map(r=><div key={r.id} className="flex justify-between gap-2 flex-wrap py-2 text-sm"><span>{fmt(r.date)} · {r.subjectName??'Çalışma'} {r.resourceName?'· '+r.resourceName:''}</span><span>{r.questions} soru · {r.minutes} dk {r.startPage&&r.endPage?`· s. ${r.startPage}–${r.endPage}`:''}</span></div>)}{!visible.studyRecords.length&&<p className="text-sm text-slate-500">Bu dönemde çalışma kaydı yok.</p>}</div>{totals.studyCount>visible.studyRecords.length&&<p className="text-xs text-amber-800">Son {visible.studyRecords.length} kayıt.</p>}</section>
    <section className="rounded-xl bg-white border p-4"><h3 className="font-semibold">Geciken ödevler ({totals.overdue})</h3><div className="divide-y mt-2">{visible.overdueTasks.map(t=><div key={t.id} className="flex justify-between gap-2 py-2 text-sm"><span>{t.title||t.resourceName||'Ödev'} · {t.subjectName}</span><span className="text-amber-800">{fmt(t.dueDate)}</span></div>)}{!visible.overdueTasks.length&&<p className="text-sm text-slate-500">Geciken ödev yok.</p>}</div>{totals.overdue>visible.overdueTasks.length&&<p className="text-xs text-amber-800">İlk {visible.overdueTasks.length} kayıt.</p>}</section></>}
   </>}
 </section>;
}
