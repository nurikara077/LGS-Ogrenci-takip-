import {durationText,durationPercent} from '../../utils/durationDisplay';
import {WeeklyQuestions} from '../common/WeeklyQuestions';
import {weeklyQuestions,teacherWeeklyQuestions} from '../../utils/weeklyQuestions';
import {loadWeek} from '../../utils/weekPages';
import type {HomeworkRow} from '../../utils/teacherSchoolHomework';
import {dayScheduleLabel,weeklyPlan} from '../../utils/homeworkSchedule';
import {dayTargets,weeklyStatus,weeklyTargets} from '../../utils/weeklyPresentation';
import React,{useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import type {PortalStudent} from '../../utils/teacherSchoolPortal';
import {schoolToday} from '../../utils/teacherCompletion';
import {addCalendarDays,schoolMonday,historyLabels,parseTeacherHistory,parseSubjectDistribution,parseDayStudy,parseWeekSnapshot,parseReportSnapshot,type WeekSnapshot,type ReportSnapshot,type ReportPeriod,type ReportInput} from '../../utils/teacherSchoolLearning';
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
function CompletionCards({counts}:{counts:ReportSnapshot['completionToDate']}){
 if(!counts)return <p className="mt-3 text-sm text-slate-600">Tamamlama ve onay sayıları alınamadı.</p>;
 const {total,approved,review,rejected,open}=counts;
 const completed=approved+review;
 const card='min-w-0 rounded-2xl border border-slate-200 bg-white p-4';
 return <div className="mt-3 grid gap-3 md:grid-cols-2">
  <section aria-label="Görev tamamlama" className={card}>
   <h2 className="font-bold">Görev tamamlama</h2>
   <p className="mt-1 text-xs text-slate-600">Pazartesiden bugüne verilen görevler</p>
   {total===0?<p className="mt-3 text-sm">Bu hafta henüz görev verilmedi.</p>:<>
    <p className="mt-3 font-semibold">{completed} / {total} tamamlandı</p>
    <progress className="mt-2 block w-full accent-blue-700" aria-label="Tamamlanan görevler" max={total} value={completed}/>
    <p className="mt-2 text-sm">Teslim edilmedi · {open}</p>
    <p className="text-sm text-rose-800">Reddedildi · {rejected}</p>
   </>}
  </section>
  <section aria-label="Öğretmen doğrulaması" className={card}>
   <h2 className="font-bold">Öğretmen doğrulaması</h2>
   <p className="mt-1 text-xs text-slate-600">Tamamlanan görevlerin onay durumu</p>
   {completed===0?<p className="mt-3 text-sm">Doğrulanacak teslim yok.</p>:<>
    <p className="mt-3 font-semibold text-emerald-800">Onaylandı · {approved}</p>
    <progress className="mt-2 block w-full accent-emerald-700" aria-label="Onaylanan teslimler" max={completed} value={approved}/>
    <p className="mt-2 text-sm text-amber-800">Onay bekliyor · {review}</p>
   </>}
  </section>
 </div>;
}

export function TeacherWeeklyQuestions({level,studentId}:{key?:string;level:SchoolLevel;studentId:string}){
 const [summary,setSummary]=useState<{questions:ReturnType<typeof teacherWeeklyQuestions>;completion:ReportSnapshot['completionToDate'];duration:ReportSnapshot['durationToDate']}|null>(null);
 const [failed,setFailed]=useState(false);
 // The detail view revalidates the roster on focus and every 30 seconds.
 useEffect(()=>{
  const controller=new AbortController();
  const input:ReportInput={period:'WEEKLY',classId:null,studentId};
  void post('teacher-school-reports-preview',level,input,controller.signal).then(raw=>{
   const report=parseReportSnapshot(raw,level,input);
   const today=schoolToday();
   const result={questions:teacherWeeklyQuestions(report,today),completion:report.completionToDate?.today===today?report.completionToDate:undefined,duration:report.durationToDate?.today===today?report.durationToDate:undefined};
   if(!controller.signal.aborted)setSummary(result);
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[level,studentId]);
 if(!summary)return <p role="status" className="text-sm text-slate-600">{failed?'Haftalık soru bilgisi doğrulanamadı.':'Haftalık soru bilgisi yükleniyor…'}</p>;
 const d=summary.duration;
 const percent=d?durationPercent(d.targetMinutes,d.minutes,d.missingMinutes>0||!d.studyCount):null;
 return <>
  <WeeklyQuestions teacher summary={summary.questions}/>
  <section aria-label="Bu hafta çalışma süresi" className="mt-3 rounded-2xl border border-slate-200 bg-white p-4">
   <h2 className="font-bold">Haftalık çalışma süresi</h2>
   <p className="mt-1 text-xs text-slate-600">Pazartesiden bugüne · Yetkiniz kapsamındaki ödev ve çalışmalar</p>
   {d?<div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
    <span>{d.targetMinutes?'Hedef '+d.targetMinutes+' dk':'Hedef belirlenmedi'}</span>
    <span>Gerçekleşen {durationText(d)}</span>
    {percent!==null&&<strong className="text-emerald-800">Tamamlanma %{percent}</strong>}
   </div>:<p className="mt-2 text-sm">Güncel süre bilgisi alınamadı.</p>}
  </section>
  <CompletionCards counts={summary.completion}/>
 </>;
}

async function readWeek(level:SchoolLevel,studentId:string,weekStart:string,signal:AbortSignal){
 let dailyStudy:WeekSnapshot['dailyStudy'];
 const page=await loadWeek<HomeworkRow>(async offset=>{
  const query={studentId,weekStart,...(offset?{offset}:{})};
  const snapshot=parseWeekSnapshot(await post('teacher-school-weekly-preview',level,query,signal),level,query);
  if(!offset)dailyStudy=snapshot.dailyStudy;
  return snapshot;
 },signal);
 return {...page,dailyStudy,studentId,weekStart,educationLevel:level,weekEnd:addCalendarDays(weekStart,6)};
}

export function TeacherHistory({level,studentId,addPrior}:{key?:string;level:SchoolLevel;studentId:string;addPrior:()=>void}){
 const [data,setData]=useState<ReturnType<typeof parseTeacherHistory>|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  setData(null);setFailed(false);
  void post('teacher-school-history',level,{studentId},c.signal)
   .then(raw=>parseTeacherHistory(raw,level,studentId))
   .then(result=>{if(!c.signal.aborted)setData(result);})
   .catch(()=>{if(!c.signal.aborted)setFailed(true);});
  return ()=>c.abort();
 },[level,studentId,revision]);
 return <section className="mt-4 space-y-3" aria-label="İşlem geçmişi ve denetim izleri">
  <div className="flex flex-wrap items-center gap-2">
   <h3 className="mr-auto font-bold">İşlem geçmişi ve denetim izleri</h3>
   <button type="button" className={control} onClick={()=>reload(n=>n+1)}>Yenile</button>
   <button type="button" className="rounded-lg bg-blue-900 px-3 py-2 text-sm text-white" onClick={addPrior}>Geçmiş çalışma ekle</button>
  </div>
  <p className="text-sm text-slate-600">Şu anda erişebildiğiniz görevlerde yaptığınız işlemler · Türkiye saati</p>
  {failed?<p role="alert">İşlem geçmişi doğrulanamadı.</p>:!data?<p role="status">Geçmiş yükleniyor…</p>:!data.events.length?<p role="status">Görüntülenebilir işlem yok.</p>:<>
   {data.more&&<p role="status">En son 100 işlem gösteriliyor.</p>}
   <ol className="space-y-2">{data.events.map(e=><li key={e.id} className="rounded-xl border border-slate-200 p-3 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap justify-between gap-1"><strong className="text-blue-900">{historyLabels[e.action]}</strong>
     <time dateTime={e.at}>{new Date(e.at).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'})}</time></div>
    <p>{e.subject}{e.title?' · '+e.title:''}</p>
    <p className="text-xs text-slate-600">Görev tarihi · {e.taskDate.split('-').reverse().join('.')}</p>
   </li>)}</ol>
  </>}
 </section>;
}

export function TeacherSubjects({level,studentId}:{key?:string;level:SchoolLevel;studentId:string}){
 const [data,setData]=useState<ReturnType<typeof parseSubjectDistribution>|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  setData(null);setFailed(false);
  void post('teacher-school-subjects',level,{studentId},c.signal)
   .then(raw=>parseSubjectDistribution(raw,level,studentId))
   .then(result=>{if(!c.signal.aborted)setData(result);})
   .catch(()=>{if(!c.signal.aborted)setFailed(true);});
  return ()=>c.abort();
 },[level,studentId,revision]);
 const monday=data&&schoolMonday(data.today);
 return <section className="mt-4 space-y-3" aria-label="Ders ve branş dağılımı">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="font-bold">Ders ve branş dağılımı</h3>
   <button className={control} type="button" onClick={()=>reload(n=>n+1)}>Yenile</button>
  </div>
  {failed?<p role="alert">Ders yetkileri doğrulanamadı.</p>:!data?<p role="status">Dersler yükleniyor…</p>:<>
   <p className="text-sm text-slate-600">Yalnızca sizin verdiğiniz ödevler ve bu ödevlere bağlı çalışmalar gösterilir. Serbest çalışmalar dahil değildir.</p>
   {monday&&<p className="text-sm">Hedef · {fmt(monday)} – {fmt(addCalendarDays(monday,6))} · Çalışmalar {fmt(data.today)} dahil</p>}
   {!data.subjects.length&&<p role="status">Bu öğrenci için görüntüleyebileceğiniz ders yok.</p>}
   <div className="grid gap-3 md:grid-cols-2">
    {data.subjects.map(row=>{
     const {percent}=weeklyQuestions(row.target,row.questions);
     return <article key={row.id} className="min-w-0 space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm [overflow-wrap:anywhere]">
      <h4 className="font-bold text-blue-900">{row.name}</h4>
      <p>{row.tasks} görev · {row.target?row.target+' soru hedefi':'Hedef belirlenmedi'}</p>
      <p>Çözülen · {row.questions} soru{percent!==null&&<strong> · %{percent}</strong>}</p>
      <p>{durationText(row)}</p>
      {row.resources.length>0&&<p>Kaynaklar · {row.resources.join(', ')}</p>}
     </article>;
    })}
   </div>
  </>}
 </section>;
}

export function TeacherDay({level,studentId,day,select}:{key?:string;level:SchoolLevel;studentId:string;day:string;select:(date:string)=>void}){
 const today=schoolToday(),week=schoolMonday(day);
 const [tasks,setTasks]=useState<HomeworkRow[]|null>(null);
 const [study,setStudy]=useState<ReturnType<typeof parseDayStudy>|null>(null);
 const [error,setError]=useState({tasks:false,study:false});
 const [revision,reload]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  const input={studentId,date:day};
  setTasks(null);setStudy(null);setError({tasks:false,study:false});
  void readWeek(level,studentId,week,c.signal).then(result=>{
   if(!c.signal.aborted)setTasks(result.tasks);
  }).catch(()=>{if(!c.signal.aborted)setError(e=>({...e,tasks:true}));});
  void post('teacher-school-day-study',level,input,c.signal).then(raw=>parseDayStudy(raw,level,input)).then(result=>{
   if(!c.signal.aborted)setStudy(result);
  }).catch(()=>{if(!c.signal.aborted)setError(e=>({...e,study:true}));});
  return ()=>c.abort();
 },[level,studentId,day,week,revision]);
 const entries=tasks?weeklyPlan<HomeworkRow>(tasks,week).get(day)??[]:[];
 const dateLabel=(d:string)=>d.split('-').reverse().join('.');
 const box='rounded-xl border border-slate-200 p-3 space-y-1 text-sm [overflow-wrap:anywhere]';
 return <section className="mt-4 space-y-4" aria-label="Günlük görevler ve çalışma kayıtları">
  <div className="flex flex-wrap items-center gap-2">
   <label className="text-sm">Tarih <input className={control} type="date" min="2000-01-03" max="2100-01-01" value={day}
    onChange={e=>{if(e.target.value&&e.target.validity.valid)select(e.target.value);}}/></label>
   <button type="button" className={control} disabled={day==='2000-01-03'} onClick={()=>select(addCalendarDays(day,-1))}>Önceki gün</button>
   <button type="button" className={control} onClick={()=>select(today)}>Bugün</button>
   <button type="button" className={control} disabled={day==='2100-01-01'} onClick={()=>select(addCalendarDays(day,1))}>Sonraki gün</button>
   <button type="button" className={control} onClick={()=>reload(n=>n+1)}>Yenile</button>
  </div>
  <p className="text-sm text-slate-600">{dateLabel(day)} · {DAYS[Math.round((Date.parse(day)-Date.parse(week))/86400000)]}</p>
  <div className="grid gap-4 lg:grid-cols-2">
   <section aria-label="Günlük görevler" className="min-w-0 space-y-2">
    <h3 className="font-bold">Günlük görevler</h3>
    {tasks&&!error.tasks&&<p className="text-sm text-slate-600">{dayScheduleLabel(entries,day)}</p>}
    {error.tasks?<p role="alert">Görevler doğrulanamadı.</p>:!tasks?<p role="status">Görevler yükleniyor…</p>:!entries.length?<p>Bu gün için planlanmış görev yok.</p>:
     entries.map(({task:t,allocation,reminder,controlDate,deliveryOnly})=><article key={t.id} className={box}>
      <h4 className="font-semibold">{deliveryOnly?'Teslim · ':reminder?'Kontrol · ':''}{t.title||t.resourceName||t.subjectName}</h4>
      <p className="text-blue-900">{weeklyStatus(t,today)}</p>
      <p>{t.subjectName}{t.resourceName&&t.resourceName!==t.title?' · '+t.resourceName:''}</p>
      <p>Veriliş {dateLabel(t.taskDate)} · Teslim {dateLabel(t.dueDate)}{controlDate?' · Kontrol '+dateLabel(controlDate):''}</p>
      {allocation&&<p>Günlük sayfalar · {allocation.startPage}–{allocation.endPage}</p>}
      {!reminder&&<p>{weeklyTargets(t)}</p>}
      {study&&study.records.some(r=>r.taskId===t.id)&&<p className="text-emerald-800">Bu görev için {study.records.filter(r=>r.taskId===t.id).length} çalışma kaydı</p>}
     </article>)}
   </section>
   <section aria-label="Çalışma kayıtları" className="min-w-0 space-y-2">
    <h3 className="font-bold">Çalışma kayıtları</h3>
    {error.study?<p role="alert">Çalışma kayıtları doğrulanamadı.</p>:!study?<p role="status">Çalışmalar yükleniyor…</p>:!study.studyCount?<p>Bu gün için çalışma kaydı yok.</p>:<>
     {study.studyCount>study.records.length&&<p role="status">{study.studyCount} kaydın ilk {study.records.length} tanesi gösteriliyor.</p>}
     {study.records.map(r=><article key={r.id} className={box}>
      <h4 className="font-semibold">{r.taskId?r.taskTitle||'Ödev çalışması':'Serbest çalışma'}</h4>
      <p>{[dateLabel(r.date),r.subjectName,r.resourceName].filter(Boolean).join(' · ')}</p>
      <p>{r.questions} soru · {r.minutes===null?'Süre girilmedi':r.minutes+' dk'}</p>
      {r.startPage!==null&&r.endPage!==null&&<p>Sayfa {r.startPage}–{r.endPage}</p>}
     </article>)}
    </>}
   </section>
  </div>
 </section>;
}

export function TeacherSchoolWeekly({level,students,initialStudentId}:{key?:SchoolLevel;initialStudentId?:string|null;level:SchoolLevel;students:PortalStudent[]}){
 const [studentId,setStudent]=useState(()=>initialStudentId==null ? students[0]?.id??'' : students.find(s=>s.id===initialStudentId)?.id??''),[week,setWeek]=useState(()=>schoolMonday(schoolToday()));
 const {state,error,refresh}=useFreshResult<WeekSnapshot>(signal=>readWeek(level,studentId,week,signal),[level,studentId,week],Boolean(studentId));
 const visible=state&&state.educationLevel===level&&state.studentId===studentId&&state.weekStart===week?state:null;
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
    <p className="text-xs leading-5 text-slate-600">Soru ve süre hedefleri ödevin başladığı gün, çalışmalar kaydedildikleri gün sayılır. Sayfa aralıkları günlere bölünür.</p>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{DAYS.map((day,i)=>{const date=addCalendarDays(week,i),tasks=plan?.get(date)??[],actual=visible.dailyStudy?.[i];return <article key={date} className="rounded-xl bg-white border border-slate-200 p-4">
     <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><div><h3 className="font-semibold">{day}</h3><span className="text-xs text-slate-500">{fmt(date)}</span></div><span className="text-xs text-slate-600">{dayScheduleLabel(tasks,date)}</span></div>
     <dl className="mb-3 space-y-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-950">
      <div><dt className="text-xs font-medium">Soru ve süre hedefi</dt><dd className="font-semibold">{dayTargets(visible.tasks,date)}</dd></div>
      <div><dt className="text-xs font-medium">Gerçekleşen</dt><dd className="font-semibold">{date>today?'Henüz başlamadı':!actual?'Çalışma özeti alınamadı':
       actual.studyCount?actual.questions+' soru · '+durationText(actual):'Çalışma kaydı yok'}</dd></div>
     </dl>
     {tasks.map(({task:t,allocation,controlDate,reminder,deliveryOnly})=>{
       const status=weeklyStatus(t,today), targets=weeklyTargets(t);
       if(reminder)return <div key={t.id} className="rounded-lg bg-indigo-50 text-sm p-3 mb-2">
         {deliveryOnly?'Teslim günü':'Kontrol günü'} · {t.title||t.resourceName||t.subjectName} · Teslim {fmt(t.dueDate)}{deliveryOnly&&controlDate&&' · Kontrol '+fmt(controlDate)} · {status}
       </div>;
       return <div key={t.id} className="rounded-lg bg-slate-50 p-3 mb-2 space-y-1">
         <div className="flex flex-wrap justify-between gap-2">
           <strong className="text-sm">{t.title||t.resourceName||'Ödev'}</strong>
           <span className={`text-xs ${t.verificationStatus==='VERIFIED'?'text-emerald-700':'text-amber-800'}`}>{status}</span>
         </div>
         <p className="text-xs text-slate-500">{t.subjectName} · Teslim {fmt(t.dueDate)}{controlDate&&' · Kontrol '+fmt(controlDate)}</p>
         {allocation&&<p className="font-semibold text-sm">Günlük hedef · s. {allocation.startPage}–{allocation.endPage}</p>}
         {targets&&<p className="text-xs text-slate-600">{targets}</p>}
         {t.taskType==='TEST_TARGET'&&!!t.targetMinutes&&<p className="text-xs text-slate-600">Testteki süre, kaydedilmiş hedeftir.</p>}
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
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[{label:'Çözülen soru',n:totals.questions,sub:`Hedef: ${totals.targetQuestions}`},{label:'Çalışma süresi',n:durationText(totals),sub:totals.targetMinutes?'Hedef: '+totals.targetMinutes+' dk':'Hedef belirlenmedi'},{label:'Tamamlanan ödev',n:`${totals.completed}/${totals.tasks}`,sub:'Seçili dönem'},{label:'Geciken ödev',n:totals.overdue,sub:'Tüm geçmişten açık'}].map(i=><div key={i.label} className="rounded-xl bg-white border p-4"><span className="text-xs text-slate-500 block">{i.label}</span><strong className="text-xl block">{i.n}</strong><span className="text-xs text-slate-600">{i.sub}</span></div>)}</div>
    <section className="rounded-xl bg-white border p-4 space-y-3"><h3 className="font-semibold">Öğrenci özeti</h3>{!studentId&&<input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Öğrenci ara" placeholder="Öğrenci veya sınıf ara" className="w-full rounded-lg border p-2 text-sm"/>}
    <div className="divide-y">{rows.map(s=><div key={s.id} className="flex flex-wrap justify-between gap-3 items-center py-3"><div><strong>{s.name}</strong><p className="text-xs text-slate-500">{s.className??'Bireysel'} · {s.studyCount} çalışma</p></div>
      <div className="text-sm">{s.questions}/{s.targetQuestions} soru · {durationText(s)} · {s.completed}/{s.tasks} ödev · {s.overdue} geciken</div>{!studentId&&<button className={control} type="button" onClick={()=>setStudent(s.id)}>İncele</button>}</div>)}
      {!rows.length&&<p className="text-sm text-slate-500 py-3">Öğrenci bulunamadı.</p>}</div>{visible.studentCount>visible.students.length&&<p className="text-xs text-amber-800">İlk {visible.students.length} öğrenci listeleniyor, toplamlar tüm kapsamı içerir.</p>}</section>
    {studentId&&<><section className="rounded-xl bg-white border p-4"><h3 className="font-semibold">Çalışma kayıtları ({totals.studyCount})</h3><div className="divide-y mt-2">{visible.studyRecords.map(r=><div key={r.id} className="flex justify-between gap-2 flex-wrap py-2 text-sm"><span>{fmt(r.date)} · {r.subjectName??'Çalışma'} {r.resourceName?'· '+r.resourceName:''}</span><span>{r.questions} soru · {r.minutesMissing?'Süre girilmedi':r.minutes+' dk'} {r.startPage&&r.endPage?`· s. ${r.startPage}–${r.endPage}`:''}</span></div>)}{!visible.studyRecords.length&&<p className="text-sm text-slate-500">Bu dönemde çalışma kaydı yok.</p>}</div>{totals.studyCount>visible.studyRecords.length&&<p className="text-xs text-amber-800">Son {visible.studyRecords.length} kayıt.</p>}</section>
    <section className="rounded-xl bg-white border p-4"><h3 className="font-semibold">Geciken ödevler ({totals.overdue})</h3><div className="divide-y mt-2">{visible.overdueTasks.map(t=><div key={t.id} className="flex justify-between gap-2 py-2 text-sm"><span>{t.title||t.resourceName||'Ödev'} · {t.subjectName}</span><span className="text-amber-800">{fmt(t.dueDate)}</span></div>)}{!visible.overdueTasks.length&&<p className="text-sm text-slate-500">Geciken ödev yok.</p>}</div>{totals.overdue>visible.overdueTasks.length&&<p className="text-xs text-amber-800">İlk {visible.overdueTasks.length} kayıt.</p>}</section></>}
   </>}
 </section>;
}
