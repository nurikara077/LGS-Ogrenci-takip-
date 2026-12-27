import {loadWeek} from '../../utils/weekPages';
import {parseStudentWeek} from '../../utils/studentSchoolPortal';
import {StudentProgress} from './StudentProgress';
import {StudentBookSearch} from './StudentBookSearch';
import {ExamScoreTable} from '../common/ExamScoreTable';
import type {HomeworkPackage} from '../../utils/homeworkPackage';
import {weeklyPlan,type PlanEntry} from '../../utils/homeworkSchedule';
import {weeklyStatus,weeklyTargets} from '../../utils/weeklyPresentation';
import React,{useEffect,useRef,useState} from 'react';
import {BookOpen,CalendarDays,ClipboardList,GraduationCap,Home,LogOut,Bell,RefreshCw,ChartNoAxesCombined} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {SchoolAccessDenied,SCHOOL_LEVEL_LABELS,SCHOOL_LEVELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {parseStudentPortalSnapshot,parseStudentPortalWrite,parseStudentWriteResult,studentPortalRequest,type StudentPortalSnapshot,type StudentPortalTask,type StudentPortalBook,type StudentPortalWrite,type StudentTaskTest} from '../../utils/studentSchoolPortal';
import {schoolMonday,addCalendarDays} from '../../utils/teacherSchoolLearning';
import {examRecordedNet} from '../../utils/teacherSchoolExams';
import {SchoolNotificationsDialog,useSchoolNotifications} from '../common/SchoolNotifications';
import {YksCountdown} from '../common/YksCountdown';
import {LgsCountdown} from '../common/LgsCountdown';

const ExamProgress = React.lazy(() => import('../common/ExamProgress').then(m => ({default: m.ExamProgress})));
const panels=[['home','Ana Sayfa',Home],['tasks','Ödevler',ClipboardList],['books','Kaynaklar',BookOpen],['study','Çalışmalarım',ChartNoAxesCombined],['week','Haftalık Plan',CalendarDays],['exams','Sınavlar',GraduationCap]] as const;
type Panel=typeof panels[number][0];
type Selection={task:StudentPortalTask;test?:StudentTaskTest}|{book:StudentPortalBook;test?:StudentTaskTest};
const box='rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';
const button='rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const light='rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50';
const input='w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const dateLabel=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'});
function taskStatus(t:StudentPortalTask,today:string){return t.verificationStatus==='VERIFIED'?'Onaylandı':t.completed?'Onay bekliyor':t.dueDate<today?'Gecikmiş':t.status==='IN_PROGRESS'?'Devam ediyor':'Bekliyor';}
function TaskCard({t,today,onSelect,entry}:{entry?:PlanEntry<StudentPortalTask>;key?:string;t:StudentPortalTask;today:string;onSelect:(s:Selection)=>void}){
 const status=entry?weeklyStatus(t,today):taskStatus(t,today);
 const targets=entry?weeklyTargets(t):'';
 if(entry?.reminder)return <article className={box+' bg-indigo-50 text-sm'}>Kontrol günü · {t.title||t.resourceName||t.subjectName} · Teslim {dateLabel(t.dueDate)} · {status}</article>;
 return <article className={box}><div className="flex flex-wrap gap-2 items-center justify-between"><h3 className="font-bold">{t.title||t.resourceName||t.subjectName}</h3><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{status}</span></div>
 <p className="text-sm text-slate-600 mt-2">{t.subjectName}{t.resourceName&&' · '+t.resourceName} · Teslim: {dateLabel(t.dueDate)}{entry?.controlDate&&' · Kontrol '+dateLabel(entry.controlDate)}</p>
 {entry?.allocation&&<p className="font-semibold text-sm mt-1">Günlük hedef · s. {entry.allocation.startPage}–{entry.allocation.endPage}</p>}
 {entry?<>{targets&&<p className="text-sm mt-1">{targets}</p>}
   {t.kind==='TEST_TARGET'&&t.tests.length>0&&<p className="text-sm mt-1">{t.tests.filter(x=>x.submitted).length}/{t.tests.length} test</p>}
 </>:<p className="text-sm mt-1">{t.startPage!==null&&t.endPage!==null?`Sayfa ${t.startPage}–${t.endPage}`:t.targetQuestions?`${t.targetQuestions} soru`:t.targetMinutes?`${t.targetMinutes} dakika`:t.kind==='TEST_TARGET'?`${t.tests.filter(x=>x.submitted).length}/${t.tests.length} test`:null}</p>}
 {t.remainingPages&&<p className="text-sm mt-2 text-indigo-800">{t.remainingPages.length
   ? 'Kalan sayfalar · '+t.remainingPages.map(([a,b])=>a===b?a:a+'–'+b).join(', ')
   : 'Tüm sayfalar kaydedildi'}</p>}
 {t.kind==='TEST_TARGET'&&<ul className="mt-3 space-y-2">{t.tests.map(test=><li key={test.id} className="flex flex-wrap justify-between gap-2 border-t pt-2 text-sm"><span>Test {test.label} · {test.questions} soru{test.submitted?' · Kaydedildi':''}{test.correct!==null?` · D: ${test.correct} Y: ${test.incorrect} B: ${test.blank}`:''}</span>{t.canSubmit&&<button className={light} onClick={()=>onSelect({task:t,test})}>{test.submitted?'Sonucu düzenle':'Sonucu gir'}</button>}</li>)}</ul>}
 {t.kind!=='TEST_TARGET'&&t.canSubmit&&!t.completed&&t.remainingPages?.length!==0&&<button className={button+' mt-3'} onClick={()=>onSelect({task:t})}>{t.kind==='FREE_TASK'?'Teslim et':'Çalışma gir'}</button>}
 </article>;
}
function PackageCard({p,tasks,today,onSelect}:{key?:string;p:HomeworkPackage;tasks:StudentPortalTask[];today:string;onSelect:(s:Selection)=>void}){
 return <article className={box+' border-blue-200 space-y-3'}>
  <div className="flex justify-between items-start gap-3"><div><h3 className="font-bold text-lg">{p.title}</h3><p className="text-sm text-slate-600">{p.parts.length} parça · Teslim: {dateLabel(p.dueDate)}</p></div><strong className="text-lg text-blue-800">%{p.percent}</strong></div>
  <progress max={100} value={p.percent} className="w-full h-2 accent-blue-700" aria-label="Ödev paketi ilerlemesi"/>
  <p className="text-sm font-medium">{p.verified?'Paket onaylandı':p.completed?'Tüm parçalar teslim edildi, öğretmen onayı bekleniyor':p.parts.filter(x=>x.completed).length+'/'+p.parts.length+' parça tamamlandı'}</p>
  <div className="space-y-2">{p.parts.map(part=>{const task=tasks.find(t=>t.id===part.taskId);return <details key={part.taskId} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
   <summary className="cursor-pointer text-sm font-semibold">{part.position}. {part.label} · %{part.percent}{part.verified?' · Onaylandı':part.completed?' · Teslim edildi':''}</summary>
   {task?<div className="mt-2"><TaskCard t={{...task,title:part.label}} today={today} onSelect={onSelect}/></div>:<p className="p-2 text-xs text-slate-600">{part.completed?'Geçmiş kaydı.':'Bu parça son 500 kayıt listesinde değil; öğretmeninize danışın.'}</p>}
  </details>;})}</div>
 </article>;
}
function StudyForm({selection,submit,cancel,busy,error}:{key?:string;selection:Selection;submit:(p:StudentPortalWrite)=>void;cancel:()=>void;busy:boolean;error:string|null}){
 const task='task' in selection?selection.task:null,book='book' in selection?selection.book:null,test='test' in selection?selection.test:undefined;
 const [questions,setQuestions]=useState('0'),[minutes,setMinutes]=useState('0'),[lo,setLo]=useState(task?.kind==='PAGE_TARGET'?String(task.remainingPages?.[0]?.[0]??task.startPage??''):''),[hi,setHi]=useState(task?.kind==='PAGE_TARGET'?String(task.remainingPages?.[0]?.[1]??task.endPage??''):'');
 const [correct,setCorrect]=useState(String(test?.correct??0)),[incorrect,setIncorrect]=useState(String(test?.incorrect??0)),[blank,setBlank]=useState(String(test?.blank??test?.questions??0)),[notes,setNotes]=useState(''),[invalid,setInvalid]=useState(false);
 const outside=task?.remainingPages && !task.remainingPages.some(([a,b])=>Number(lo)>=a&&Number(hi)<=b&&Number(lo)<=Number(hi));
 const request=useRef<{serialized:string;id:string}|null>(null);
 const onSubmit=(e:React.FormEvent)=>{e.preventDefault();if(outside)return;setInvalid(false);try{
  const numbers=[questions,minutes,correct,incorrect,blank];if(numbers.some(x=>!/^\d+$/.test(x))||(lo&&!/^\d+$/.test(lo))||(hi&&!/^\d+$/.test(hi)))throw Error();
  if(test&&Number(correct)+Number(incorrect)+Number(blank)!==test.questions)throw Error();
  const bare={operation:book?'STUDY':test?'TEST':'TASK',taskId:task?.id??null,resourceId:book?.id??null,questions:test?(book?Number(correct)+Number(incorrect):0):Number(questions),minutes:Number(minutes),startPage:lo?Number(lo):null,endPage:hi?Number(hi):null,notes,entry:test?{taskTestId:test.id,expectedRevision:test.revision,correct:Number(correct),incorrect:Number(incorrect),blank:Number(blank)}:null};
  const serialized=JSON.stringify(bare);if(request.current?.serialized!==serialized)request.current={serialized,id:crypto.randomUUID()};
  submit(parseStudentPortalWrite({...bare,requestId:request.current.id}));
 }catch{setInvalid(true);}};
 const numeric=(label:string,v:string,set:(s:string)=>void,max:number,min=0,required=true)=><label className="text-sm font-semibold">{label}<input className={input+' mt-1'} type="number" min={min} max={max} step={1} required={required} value={v} onChange={e=>set(e.target.value)}/></label>;
 return <form onSubmit={onSubmit} className={box+' space-y-3'}><h2 className="font-bold text-lg">{test?`Test ${test.label} · ${test.questions} soru`:task?.title||task?.subjectName||book?.name}</h2>
 <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
 {test?<>{numeric('Doğru',correct,setCorrect,test.questions)}{numeric('Yanlış',incorrect,setIncorrect,test.questions)}{numeric('Boş',blank,setBlank,test.questions)}</>:numeric('Çözülen soru',questions,setQuestions,10000)}
 {numeric('Çalışma süresi (dk)',minutes,setMinutes,1440)}
 {task?.remainingPages&&<div className="flex flex-wrap items-center gap-2 text-sm">Kalan sayfalar
   {task.remainingPages.map(([a,b])=><button type="button" key={a} className={light} onClick={()=>{setLo(String(a));setHi(String(b));}}>{a}–{b}</button>)}
 </div>}
 {((book&&!test)||task?.kind==='PAGE_TARGET')&&<>{numeric('İlk sayfa',lo,setLo,book?.endPage??task?.endPage??100000,book?.startPage??task?.startPage??1,!!task)}{numeric('Son sayfa',hi,setHi,book?.endPage??task?.endPage??100000,book?.startPage??task?.startPage??1,!!task)}</>}
 <label className="sm:col-span-2 text-sm font-semibold">Not (isteğe bağlı)<textarea className={input+' mt-1'} maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)}/></label></fieldset>
 {outside&&<p role="alert" className="text-sm text-red-700">Yalnızca tek bir kalan aralık içindeki sayfaları girin.</p>}
 {(invalid||error)&&<p role="alert" className="text-sm text-red-700">{invalid?'Soru, süre ve sayfa bilgilerini kontrol edin.':error}</p>}
 <div className="flex gap-2"><button className={button} disabled={busy||outside} type="submit">{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={light} disabled={busy} onClick={cancel}>Vazgeç</button></div></form>;
}
export function StudentSchoolPortal(){
 const {currentUser,logout}=useApp();
 const [levelError,setLevelError]=useState('');
 const [levels,setLevels]=useState<SchoolLevel[]|null>(null);
 const [selected,select]=useState<SchoolLevel|null>(null);
 const [retry,reload]=useState(0);
 useEffect(()=>{
   const c=new AbortController();
   setLevelError('');
   setLevels(null);
   select(null);
   void studentPortalRequest('student-school-levels',null,undefined,c.signal).then(value=>{
     if(c.signal.aborted)return;
     if(!Array.isArray(value)||value.some(level=>!SCHOOL_LEVELS.includes(level))||new Set(value).size!==value.length)throw Error('Geçersiz kademe listesi');
     const allowed=SCHOOL_LEVELS.filter(level=>value.includes(level));
     setLevels(allowed);
     select(allowed.length===1?allowed[0]:null);
   }).catch(e=>{
     if(!c.signal.aborted)setLevelError(e instanceof SchoolAccessDenied?e.message:'Profil bilgileri alınamadı. Lütfen tekrar deneyin.');
   });
   return ()=>c.abort();
 },[currentUser.id,retry]);
 if(selected&&levels?.includes(selected))return <StudentProfile selected={selected}
   switchLevel={levels.length>1?()=>{select(null);setLevels(null);reload(n=>n+1);}:undefined}/>;
 return <main className="max-w-md mx-auto p-6 space-y-4">
   {levelError?<p role="alert" className="font-semibold">{levelError}</p>:
    <h1 className="text-xl font-bold">{!levels?'Kademeler kontrol ediliyor…':levels.length?'Öğrenci profilini seç':'Aktif öğrenci profili bulunamadı.'}</h1>}
   {levels?.map(level=><button key={level} className={button+' block w-full'} onClick={()=>select(level)}>{SCHOOL_LEVEL_LABELS[level]}</button>)}
   {(levelError||levels?.length===0)&&<button className={button} onClick={()=>reload(n=>n+1)}>Tekrar dene</button>}
   <button className="block" onClick={()=>void logout()}>Çıkış</button>
 </main>;
}

function StudentProfile({selected,switchLevel}:{selected:SchoolLevel;switchLevel?:()=>void}){
 const {currentUser,logout,isLoggingOut}=useApp();
 const [data,setData]=useState<StudentPortalSnapshot|null>(null),[failure,setFailure]=useState(''),[rev,setRev]=useState(0),[panel,setPanel]=useState<Panel>('home'),[week,setWeek]=useState<string|null>(null),[selection,setSelection]=useState<Selection|null>(null),[busy,setBusy]=useState(false),[writeError,setWriteError]=useState<string|null>(null),[notice,setNotice]=useState<string|null>(null),[showNotifications,setShowNotifications]=useState(false),[filter,setFilter]=useState<'all'|'open'|'completed'>('open');
 const mutation=useRef<AbortController|null>(null);
 const refresh=()=>{setData(null);setFailure('');setRev(n=>n+1);};
 useEffect(()=>{const c=new AbortController();void studentPortalRequest('student-school-portal',selected,undefined,c.signal).then(v=>parseStudentPortalSnapshot(v,currentUser.id,selected)).then(d=>{if(!c.signal.aborted){setData(d);setWeek(w=>w??schoolMonday(d.today));}}).catch(e=>{if(!c.signal.aborted){setFailure(e instanceof SchoolAccessDenied?e.message:'Öğrenci paneli yüklenemedi. Lütfen tekrar deneyin.');setData(null);}});return()=>c.abort();},[currentUser.id,rev,selected]);
 useEffect(()=>()=>mutation.current?.abort(),[currentUser.id]);
 const [examFilter,setExamFilter]=useState('ALL');
 const examRows=(data?.exams.results??[]).filter(e=>examFilter==='ALL'||e.examType===examFilter);
 const level=data?.educationLevel??null;
 const notifications=useSchoolNotifications(level,currentUser.id);
 const choose=(s:Selection)=>{setSelection(s);window.scrollTo({top:0,behavior:'smooth'});setWriteError(null);setNotice(null);};
 const send=async(p:StudentPortalWrite)=>{if(!level||mutation.current)return;const c=new AbortController();mutation.current=c;setBusy(true);setWriteError(null);try{
   const result=parseStudentWriteResult(await studentPortalRequest('student-school-write',level,p,c.signal),level,p);
   if(!c.signal.aborted){setSelection(null);setNotice(result.completed?p.taskId&&packageTaskIds.has(p.taskId)?'Paketin bu parçası teslim edildi.':'Ödev teslim edildi. Öğretmen onayı bekleniyor.':'Çalışman kaydedildi.');notifications.refresh();refresh();}
 }catch(e){if(!c.signal.aborted)setWriteError(e instanceof Error?e.message:'Kayıt doğrulanamadı. Aynı formu tekrar deneyin.');}
 finally{if(!c.signal.aborted){mutation.current=null;setBusy(false);}}};
 const packageTaskIds=new Set((data?.packages??[]).flatMap(p=>p.parts.map(part=>part.taskId)));
 const filteredPackages=(data?.packages??[]).filter(p=>filter==='all'||(filter==='completed'?p.completed:!p.completed));
 const filteredTasks=(data?.tasks??[]).filter(t=>!packageTaskIds.has(t.id)&&(filter==='all'||(filter==='completed'?t.completed:!t.completed)));
 const school=level==='HIGH_SCHOOL'?'Özel Başakşehir Tarhan Anadolu Lisesi':'Özel Başakşehir Tarhan Ortaokulu';
 const [weekly,setWeekly]=useState<{key:string;tasks:StudentPortalTask[]|null}|null>(null);
 const weekKey=JSON.stringify([currentUser.id,selected,data?.studentId,week,rev]);
 useEffect(()=>{
   setWeekly(null);
   if(panel!=='week'||!week||!data)return;
   // A complete snapshot already contains every week. Only truncated histories need a separate query.
   if(data.tasks.length===data.taskCount){
     setWeekly({key:weekKey,tasks:data.tasks});
     return;
   }
   const c=new AbortController();
   void loadWeek<StudentPortalTask>(async offset=>{
     const query={weekStart:week,offset};
     const raw=await studentPortalRequest('student-school-portal',selected,query,c.signal);
     const page=parseStudentWeek(raw,currentUser.id,selected,query);
     if(page.studentId!==data.studentId)throw new Error('Student changed');
     return page;
   },c.signal).then(({tasks})=>{
     if(!c.signal.aborted)setWeekly({key:weekKey,tasks});
   }).catch(()=>{if(!c.signal.aborted)setWeekly({key:weekKey,tasks:null});});
   return ()=>c.abort();
 },[currentUser.id,selected,weekKey,data,panel,week]);
 const shown=weekly?.key===weekKey?weekly:null;
 const plan=panel==='week'&&week&&shown?.tasks?weeklyPlan<StudentPortalTask>(shown.tasks,week):null;
 return <div className={`min-h-screen bg-slate-50 text-slate-900 ${level==='HIGH_SCHOOL'?'border-t-4 border-indigo-700':'border-t-4 border-sky-600'}`}>
 <header className={`sticky top-0 z-10 text-white shadow-sm ${level==='HIGH_SCHOOL'?'bg-indigo-950':'bg-slate-900'}`}><div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-3">
 <img src="/images/tarhan-logo-384.webp" className="w-10 h-10 object-contain" alt="Tarhan Koleji"/><div className="flex-1 min-w-[170px]"><p className="font-bold leading-tight">{level?school:'Tarhan360'}</p><p className="text-xs text-slate-200">Öğrenci Portalı{data?.className?' · '+data.className:''}</p></div>
 {switchLevel&&<button disabled={busy} className="p-2 rounded hover:bg-white/10" onClick={switchLevel}>Kademe değiştir</button>}
 {level&&<button className="p-2 rounded hover:bg-white/10 relative" aria-label="Bildirimler" onClick={()=>setShowNotifications(true)}><Bell size={20}/>{!!notifications.data?.unreadCount&&<span className="absolute -top-1 -right-1 bg-red-600 rounded-full text-xs px-1">{notifications.data.unreadCount}</span>}</button>}
 <button disabled={busy||isLoggingOut} className="p-2 rounded hover:bg-white/10" aria-label="Çıkış" onClick={()=>void logout()}><LogOut size={20}/></button></div></header>
 {!data?<main className="mx-auto max-w-lg p-5"><section className={box}>{failure?<><p role="alert" className="font-bold">{failure}</p><button className={button+' mt-4'} onClick={refresh}>Tekrar dene</button></>:<p role="status">Öğrenci paneli yükleniyor…</p>}</section></main>:<>
 <nav className="bg-white border-b overflow-x-auto" aria-label="Öğrenci menüsü"><div className="max-w-6xl mx-auto flex min-w-max px-4 gap-1">{panels.map(([key,label,Icon])=><button key={key} disabled={busy} aria-current={panel===key?'page':undefined} onClick={()=>{setPanel(key);setSelection(null);setWriteError(null);}} className={`flex gap-2 items-center px-3 py-3 text-sm font-semibold border-b-2 ${panel===key?'border-blue-700 text-blue-800':'border-transparent text-slate-600'}`}><Icon size={17}/>{label}</button>)}</div></nav>
 <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
 <div className="flex justify-between gap-3 items-center"><div><p className="text-xs font-semibold text-slate-500">{SCHOOL_LEVEL_LABELS[data.educationLevel]} · {dateLabel(data.today)}</p><h1 className="font-bold text-2xl">{panel==='home'?`Merhaba, ${data.name}`:panels.find(p=>p[0]===panel)?.[1]}</h1></div><button className={light} disabled={busy} onClick={()=>{setSelection(null);refresh();}} aria-label="Yenile"><RefreshCw size={17}/></button></div>
 {notice&&<p role="status" className="rounded-lg bg-emerald-50 text-emerald-800 p-3 text-sm">{notice}</p>}
 {selection&&<StudyForm key={'task' in selection?selection.task.id+(selection.test?.id??''):selection.book.id+(selection.test?.id??'')} selection={selection} submit={p=>void send(p)} cancel={()=>setSelection(null)} busy={busy} error={writeError}/>}
 {panel!=='week'&&data.taskCount>data.tasks.length&&<p className="text-sm text-amber-800">Ayrıntı listesinde son {data.tasks.length} ödev gösteriliyor. İlerleme oranları tüm uygun ödevleri kapsıyor.</p>}
 {panel==='home'&&<>
 <button type="button" disabled={busy} onClick={()=>{setPanel('tasks');setFilter('all');setSelection(null);}} className="block w-full text-left rounded-2xl bg-blue-950 text-white p-5 sm:p-6 shadow-sm">
  <span className="flex flex-wrap gap-2 items-center justify-between"><span className="text-xl font-bold">Ödevlerim</span><span className="text-sm">Tümünü gör →</span></span>
  {data.progress?<StudentProgress today={data.today} progress={data.progress}/>:<span className="block mt-3">İlerleme özeti alınamadı.</span>}
  <span className="block mt-3 text-xs leading-5 text-blue-100">Yalnızca öğretmenin onayladığı ödevler ilerlemeye dahildir. Paket parçaları ayrı sayılır.</span>
 </button>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 {([['week','Haftalık programım',CalendarDays],['books','Kaynaklarım',BookOpen],['study','Çalışmalarım',ChartNoAxesCombined]] as const).map(([key,label,Icon])=><button type="button" disabled={busy} key={key} className={box+' flex gap-2 items-center font-semibold text-blue-950 hover:bg-blue-50'} onClick={()=>{setSelection(null);setPanel(key);}}><Icon size={20}/>{label}</button>)}
 </div>
 {level==='HIGH_SCHOOL'?<YksCountdown today={data.today}/>:<LgsCountdown today={data.today}/>}
 <h2 className="font-bold text-lg">Yaklaşan ve geciken ödevler</h2>{data.tasks.filter(t=>!t.completed).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5).map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}{!data.tasks.some(t=>!t.completed)&&<p className={box}>Bekleyen ödev yok.</p>}</>}
 {panel==='tasks'&&<><div className="flex flex-wrap gap-2">{(['open','completed','all'] as const).map(f=><button key={f} className={f===filter?button:light} onClick={()=>setFilter(f)}>{f==='open'?'Bekleyen':f==='completed'?'Tamamlanan':'Tümü'}</button>)}</div>{(data.packageCount??0)>(data.packages?.length??0)&&<p className="text-xs text-amber-800">En yeni 200 paket gruplanır, diğer ödevler ayrı gösterilir.</p>}{filteredPackages.map(p=><PackageCard key={p.id} p={p} tasks={data.tasks} today={data.today} onSelect={choose}/>)}{filteredTasks.map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}{!filteredPackages.length&&!filteredTasks.length&&<p className={box}>Bu filtrede ödev yok.</p>}</>}
 {panel==='books'&&<StudentBookSearch key={JSON.stringify([currentUser.id,data.educationLevel])} level={data.educationLevel} userId={currentUser.id}>{b=><article key={b.id} className={box}><p className="text-sm text-slate-500">{b.subjectName}</p><h2 className="font-bold">{b.name}</h2>{b.publisher&&<p className="text-sm text-slate-600">{b.publisher}</p>}<p className="text-sm mt-2">Sayfa {b.startPage}–{b.endPage} · {b.completedPages}/{b.endPage-b.startPage+1} sayfa · {b.tests.filter(t=>t.completed).length}/{b.tests.length} listelenen test</p><progress className="w-full mt-2" max={b.endPage-b.startPage+1} value={b.completedPages}/><button className={button+' mt-3'} onClick={()=>choose({book:b})}>Çalışma kaydet</button>{b.tests.length>0&&<details className="mt-3"><summary className="text-sm font-semibold cursor-pointer">Test kataloğu</summary><ul className="max-h-60 overflow-auto text-sm divide-y mt-2">{b.tests.map(t=><li key={t.id} className="py-2">{t.topic} · Test {t.number} · {t.questions} soru{t.completed?' · Tamamlandı':t.revision&&<button type="button" className={light+' ml-2'} disabled={busy} onClick={()=>choose({book:b,test:{id:t.id,label:t.topic+' / '+t.number,questions:t.questions,revision:t.revision!,submitted:false,correct:null,incorrect:null,blank:null}})}>Sonuç gir</button>}</li>)}</ul>{b.tests.length===1000&&<p className="text-xs">İlk 1.000 test gösteriliyor.</p>}</details>}</article>}</StudentBookSearch>}
 {panel==='study'&&<><p className="text-sm text-slate-600">Son {data.study.length} çalışma kaydı</p>{!data.study.length&&<p className={box}>Henüz çalışma kaydı yok.</p>}{data.study.map(r=><article key={r.id} className={box}><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{r.resourceName||r.subjectName||'Çalışma'}</h3><span className="text-sm text-slate-500">{dateLabel(r.date)}</span></div><p className="text-sm mt-2">{r.score&&<strong className="block">{r.score}</strong>}{r.questions} soru · {r.minutes} dakika{r.startPage!==null&&` · Sayfa ${r.startPage}–${r.endPage}`}</p></article>)}</>}
 {panel==='week'&&week&&<><div className="flex justify-between items-center gap-2"><button className={light} onClick={()=>setWeek(addCalendarDays(week,-7))}>Önceki</button><p className="text-sm font-bold">{dateLabel(week)} – {dateLabel(addCalendarDays(week,6))}</p><button className={light} onClick={()=>setWeek(addCalendarDays(week,7))}>Sonraki</button></div>
 {!shown?<p role="status">Haftalık ödevler yükleniyor…</p>:!plan?
 <p role="alert">Haftalık plan yüklenemedi. <button className={light} onClick={refresh}>Tekrar dene</button></p>:
 Array.from({length:7},(_,i)=>addCalendarDays(week,i)).map(d=><section key={d} className={box}><h2 className="font-bold mb-2">{new Date(d+'T12:00:00Z').toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Istanbul'})}</h2>{plan?.get(d)?.map(entry=><TaskCard key={entry.task.id} entry={entry} t={entry.task} today={data.today} onSelect={choose}/>)}{!plan?.get(d)?.length&&<p className="text-sm text-slate-500">Planlanmış ödev yok.</p>}</section>)}</>}
 {panel==='exams'&&<>
  {level==='HIGH_SCHOOL'&&<label className={box+' block'}>Sınav türü
    <select className={input+' mt-1'} value={examFilter} onChange={e=>setExamFilter(e.target.value)}>
     <option value="ALL">Tüm sınavlar</option>{['TYT','AYT','YDT'].map(t=><option key={t}>{t}</option>)}
    </select></label>}
  <ExamProgress key={examFilter} results={examRows}/>
  {data.exams.resultCount>data.exams.results.length&&<p className="text-sm">Son {data.exams.results.length} sınav gösteriliyor.</p>}
  {!examRows.length&&<p className={box}>Gösterilecek sınav sonucu yok.</p>}
  {examRows.map(e=>{const net=examRecordedNet(e);return <article key={e.id} className={box}>
   <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{e.examType} · {e.title}</h2>
   <span className="text-sm text-slate-600">{dateLabel(e.examDate)}{net!==null&&' · '+net.toLocaleString('tr-TR')+' net'}</span></div>
   <ExamScoreTable type={e.examType} scores={e.scores} lgsPoint={e.lgsPoint} yksPoints={e.yksPoints}/>
  </article>;})}
 </>}
 </main></>}
 {level&&showNotifications&&<SchoolNotificationsDialog level={level} model={notifications} onClose={()=>setShowNotifications(false)}/>}
 </div>;
}
