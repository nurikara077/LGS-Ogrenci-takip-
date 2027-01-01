import {lazyPanel, PanelRecovery} from '../common/PanelRecovery';
import {usePortalHistory} from '../../hooks/usePortalHistory';
import {BookCard} from '../common/BookCard';
import {StudentStudyFilters} from './StudentStudyFilters';
import {studentStudyPeriods} from '../../utils/studentStudyPeriods';
import {loadWeek} from '../../utils/weekPages';
import {parseStudentWeek} from '../../utils/studentSchoolPortal';
import {StudentPerformancePanel} from './StudentPerformancePanel';
import {StudentProgress} from './StudentProgress';
import {useStudentBookSummary} from './useStudentBookSummary';
import {StudentBookSearch} from './StudentBookSearch';
import {ExamScoreTable} from '../common/ExamScoreTable';
import type {HomeworkPackage} from '../../utils/homeworkPackage';
import {dayScheduleLabel,weeklyPlan,type PlanEntry} from '../../utils/homeworkSchedule';
import {weeklyStatus,weeklyTargets} from '../../utils/weeklyPresentation';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import './StudentDashboard.css';
import {TrendingUp,ArrowRight,ArrowUpRight,CircleAlert,CircleCheck,BookOpen,CalendarDays,ClipboardList,GraduationCap,Home,LogOut,Bell,RefreshCw,ChartNoAxesCombined} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {SchoolAccessDenied,SCHOOL_LEVEL_LABELS,SCHOOL_LEVELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {parseStudentPortalSnapshot,parseStudentPortalWrite,parseStudentWriteResult,StudentWriteRejected,studentPortalRequest,type StudentPortalSnapshot,type StudentPortalTask,type StudentPortalBook,type StudentPortalWrite,type StudentTaskTest} from '../../utils/studentSchoolPortal';
import {schoolMonday,addCalendarDays} from '../../utils/teacherSchoolLearning';
import {examRecordedNet} from '../../utils/teacherSchoolExams';
import {SchoolNotificationsDialog,useSchoolNotifications} from '../common/SchoolNotifications';
import {YksCountdown} from '../common/YksCountdown';
import {LgsCountdown} from '../common/LgsCountdown';

const ExamProgress = lazyPanel(() => import('../common/ExamProgress').then(m => ({default: m.ExamProgress})));
const panels=[['home','Ana Sayfa',Home],['tasks','Ödevler',ClipboardList],['books','Kaynaklar',BookOpen],['study','Çalışmalarım',ChartNoAxesCombined],['week','Haftalık Plan',CalendarDays],['exams','Sınavlar',GraduationCap]] as const;
type Panel=typeof panels[number][0]|'performance';
type Selection={task:StudentPortalTask;test?:StudentTaskTest}|{book:StudentPortalBook;test?:StudentTaskTest};
const box='rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';
const button='rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const light='rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50';
const input='w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const dateLabel=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'});
function submitted(t:StudentPortalTask){
 return t.completed||t.status==='COMPLETED'||t.status==='LATE_COMPLETED';
}
function outstanding(t:StudentPortalTask){
 return t.verificationStatus!=='VERIFIED'&&!submitted(t);
}

// Match the overall progress snapshot. Only the server can count beyond the detail limit.
function completionSummary(data:StudentPortalSnapshot){
 const assigned=data.tasks.filter(t=>t.taskDate<=data.today);
 const approved=assigned.filter(t=>t.verificationStatus==='VERIFIED');
 const overdue=assigned.filter(t=>outstanding(t)&&t.dueDate<data.today)
   .sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
 const counts=data.progress?.overall??(data.taskCount===data.tasks.length?{
   approved:approved.length,
   overdue:overdue.length,
   review:assigned.filter(t=>t.verificationStatus!=='VERIFIED'&&t.verificationStatus!=='REJECTED'&&
     submitted(t)).length
 }:null);
 const overdueCount=data.tasks.length===data.taskCount?overdue.length:counts?.overdue;
 // These are the actual top-level list rows. A package replaces its individual parts.
 const packages=data.packages??[];
 const packageTaskIds=new Set(packages.flatMap(p=>p.parts.map(part=>part.taskId)));
 const tasks=data.tasks.filter(t=>!packageTaskIds.has(t.id));
 const rows=(completed?:boolean)=>{
   const group=completed===undefined?packages:packages.filter(p=>p.completed===completed);
   const singles=completed===undefined?tasks:tasks.filter(t=>t.completed===completed);
   return {packages:group,tasks:singles,count:group.length+singles.length};
 };
 const lists={all:rows(),completed:rows(true),open:rows(false)};
 const chart={completed:lists.completed.count,open:lists.open.count,approved:approved.length,assigned:assigned.length};
 return {approved,counts,overdue,overdueCount,packageTaskIds,lists,chart};
}

function taskStatus(t:StudentPortalTask,today:string){
 // Keep the student's overdue label aligned with the school-day cutoff in the counter.
 const status=weeklyStatus(t.status==='OVERDUE'&&t.dueDate>=today?{...t,status:'PLANNED'}:t,today);
 return status==='Gecikmiş'&&t.status==='IN_PROGRESS'?'Gecikmiş · Devam ediyor':status;
}

function TaskState({task,today}:{task:StudentPortalTask;today:string}){
 const tone=task.verificationStatus==='REJECTED'?'bg-red-50 text-red-800':
   task.verificationStatus==='VERIFIED'?'bg-emerald-50 text-emerald-800':
   submitted(task)?'bg-blue-50 text-blue-800':task.dueDate<today?'bg-amber-50 text-amber-900':'bg-slate-100 text-slate-800';
 return <span className={'rounded-full px-3 py-1 text-xs font-semibold '+tone}>{taskStatus(task,today)}</span>;
}
function TaskCard({t,today,onSelect,entry}:{entry?:PlanEntry<StudentPortalTask>;key?:string;t:StudentPortalTask;today:string;onSelect:(s:Selection)=>void}){
 const reason=t.verificationStatus==='REJECTED'&&t.rejectionReason?
   <p className="mt-2 whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-900 [overflow-wrap:anywhere]"><strong>Ret açıklaması · </strong>{t.rejectionReason}</p>:null;
 const targets=entry?weeklyTargets(t):'';
 if(entry?.reminder)return <article className={box+' bg-indigo-50 text-sm'}>{entry.deliveryOnly?'Teslim günü':'Kontrol günü'} · {t.title||t.resourceName||t.subjectName} · Teslim {dateLabel(t.dueDate)}{entry.deliveryOnly&&entry.controlDate&&' · Kontrol '+dateLabel(entry.controlDate)} · <TaskState task={t} today={today}/>{reason}</article>;
 return <article className={box}><div className="flex flex-wrap gap-2 items-center justify-between"><h3 className="font-bold">{t.title||t.resourceName||t.subjectName}</h3><TaskState task={t} today={today}/></div>
 {reason}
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
   <summary className="cursor-pointer text-sm font-semibold">{part.position}. {part.label} · %{part.percent}{task?' · '+taskStatus(task,today):part.verified?' · Onaylandı':part.completed?' · Teslim edildi':''}</summary>
   {task?<div className="mt-2"><TaskCard t={{...task,title:part.label}} today={today} onSelect={onSelect}/></div>:<p className="p-2 text-xs text-slate-600">{part.completed?'Geçmiş kaydı.':'Bu parça son 500 kayıt listesinde değil; öğretmeninize danışın.'}</p>}
  </details>;})}</div>
 </article>;
}
const uncertainWrite='Kayıt sonucu doğrulanamadı. Bağlantınızı kontrol edip bilgileri değiştirmeden tekrar deneyin.';
function studyKey(s:Selection){
 return JSON.stringify(['task' in s?'task':'book','task' in s?s.task.id:s.book.id,s.test?.id]);
}

function StudyForm({selection,submit,cancel,busy,error,dirty}:{dirty:{current:boolean};key?:string;selection:Selection;submit:(p:StudentPortalWrite)=>void;cancel:()=>void;busy:boolean;error:string|null}){
 const task='task' in selection?selection.task:null,book='book' in selection?selection.book:null,test='test' in selection?selection.test:undefined;
 const [questions,setQuestions]=useState('0'),[minutes,setMinutes]=useState('0'),[lo,setLo]=useState(task?.kind==='PAGE_TARGET'?String(task.remainingPages?.[0]?.[0]??task.startPage??''):''),[hi,setHi]=useState(task?.kind==='PAGE_TARGET'?String(task.remainingPages?.[0]?.[1]??task.endPage??''):'');
 const [correct,setCorrect]=useState(String(test?.correct??0)),[incorrect,setIncorrect]=useState(String(test?.incorrect??0)),[blank,setBlank]=useState(String(test?.blank??test?.questions??0)),[notes,setNotes]=useState(''),[invalid,setInvalid]=useState(false);
 const values=JSON.stringify([questions,minutes,lo,hi,correct,incorrect,blank,notes]);
 const initial=useRef(values);
 const changed=values!==initial.current;
 useLayoutEffect(()=>{
  if(!changed)return;
  dirty.current=true;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
  window.addEventListener('beforeunload',warn);
  return ()=>{dirty.current=false;window.removeEventListener('beforeunload',warn);};
 },[changed,dirty]);
 const outside=task?.remainingPages && !task.remainingPages.some(([a,b])=>Number(lo)>=a&&Number(hi)<=b&&Number(lo)<=Number(hi));
 const onSubmit=(e:React.FormEvent)=>{e.preventDefault();if(outside)return;setInvalid(false);try{
  const numbers=[questions,minutes,correct,incorrect,blank];if(numbers.some(x=>!/^\d+$/.test(x))||(lo&&!/^\d+$/.test(lo))||(hi&&!/^\d+$/.test(hi)))throw Error();
  if(test&&Number(correct)+Number(incorrect)+Number(blank)!==test.questions)throw Error();
  const bare={operation:book?'STUDY':test?'TEST':'TASK',taskId:task?.id??null,resourceId:book?.id??null,questions:test?(book?Number(correct)+Number(incorrect):0):Number(questions),minutes:Number(minutes),startPage:lo?Number(lo):null,endPage:hi?Number(hi):null,notes,entry:test?{taskTestId:test.id,expectedRevision:test.revision,correct:Number(correct),incorrect:Number(incorrect),blank:Number(blank)}:null};
  submit(parseStudentPortalWrite({...bare,requestId:crypto.randomUUID()}));
 }catch{setInvalid(true);}};
 const numeric=(label:string,v:string,set:(s:string)=>void,max:number,min=0,required=true)=><label className="text-sm font-semibold">{label}<input className={input+' mt-1'} type="number" min={min} max={max} step={1} required={required} value={v} onChange={e=>set(e.target.value)}/></label>;
 return <form onSubmit={onSubmit} className={box+' space-y-3'}><h2 className="font-bold text-lg">{test?`Test ${test.label} · ${test.questions} soru`:task?.title||task?.subjectName||book?.name}</h2>
 <fieldset disabled={busy||error===uncertainWrite} className="grid gap-3 sm:grid-cols-2">
 {test?<>{numeric('Doğru',correct,setCorrect,test.questions)}{numeric('Yanlış',incorrect,setIncorrect,test.questions)}{numeric('Boş',blank,setBlank,test.questions)}</>:numeric('Çözülen soru',questions,setQuestions,10000)}
 {numeric('Çalışma süresi (dk)',minutes,setMinutes,1440)}
 {task?.remainingPages&&<div className="flex flex-wrap items-center gap-2 text-sm">Kalan sayfalar
   {task.remainingPages.map(([a,b])=><button type="button" key={a} className={light} onClick={()=>{setLo(String(a));setHi(String(b));}}>{a}–{b}</button>)}
 </div>}
 {((book&&!test)||task?.kind==='PAGE_TARGET')&&<>{numeric('İlk sayfa',lo,setLo,book?.endPage??task?.endPage??100000,book?.startPage??task?.startPage??1,!!task)}{numeric('Son sayfa',hi,setHi,book?.endPage??task?.endPage??100000,book?.startPage??task?.startPage??1,!!task)}</>}
 <label className="sm:col-span-2 text-sm font-semibold">Not (isteğe bağlı)<textarea className={input+' mt-1'} maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)}/></label></fieldset>
 {outside&&<p role="alert" className="text-sm text-red-700">Yalnızca tek bir kalan aralık içindeki sayfaları girin.</p>}
 {(invalid||error)&&<p role="alert" className="text-sm text-red-700">{invalid?'Soru, süre ve sayfa bilgilerini kontrol edin.':error}</p>}
 <div className="flex gap-2"><button className={button} disabled={busy||outside} type="submit">{busy?'Kaydediliyor…':error===uncertainWrite?'Tekrar dene':'Kaydet'}</button><button type="button" className={light} disabled={busy} onClick={cancel}>Vazgeç</button></div></form>;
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
 const [data,setData]=useState<StudentPortalSnapshot|null>(null),[failure,setFailure]=useState(''),[rev,setRev]=useState(0),[panel,setPanel]=useState<Panel>('home'),[selectedWeek,setSelectedWeek]=useState<string|null>(null),[selection,setSelection]=useState<Selection|null>(null),[busy,setBusy]=useState(false),[writeError,setWriteError]=useState<string|null>(null),[notice,setNotice]=useState<string|null>(null),[showNotifications,setShowNotifications]=useState(false),[filter,setFilter]=useState<'all'|'open'|'completed'|'today'|'approved'|'overdue'>('open');
 // Only an explicit week choice is fixed. Follow the server's school date on refresh.
 const currentWeek=data?schoolMonday(data.today):null;
 const week=selectedWeek??currentWeek;
 const moveWeek=(monday:string)=>setSelectedWeek(monday===currentWeek?null:monday);
 const mutation=useRef<AbortController|null>(null);
 const refresh=()=>{setData(null);setFailure('');setRev(n=>n+1);};
 useEffect(()=>{const c=new AbortController();void studentPortalRequest('student-school-portal',selected,undefined,c.signal).then(v=>parseStudentPortalSnapshot(v,currentUser.id,selected)).then(d=>{if(!c.signal.aborted){setData(d);}}).catch(e=>{if(!c.signal.aborted){setFailure(e instanceof SchoolAccessDenied?e.message:'Öğrenci paneli yüklenemedi. Lütfen tekrar deneyin.');setData(null);}});return()=>c.abort();},[currentUser.id,rev,selected]);
 useEffect(()=>()=>{mutation.current?.abort();mutation.current=null;},[currentUser.id]);
 const dirty=useRef(false);
 const canLeave=()=>!dirty.current||window.confirm('Kaydedilmemiş değişikliklerin var. Kaydetmeden ayrılmak istiyor musun?');
 const leaveForm=()=>{
   if(mutation.current||!canLeave())return false;
   setSelection(null);setWriteError(null);
   return true;
 };
 const openPanel=(key:Panel,scroll=false)=>{
   if(!leaveForm())return;
   if(key==='week'&&panel!=='week')setSelectedWeek(null);
   if(scroll)window.scrollTo(0,0);
   setPanel(key);
 };
 const [examFilter,setExamFilter]=useState('ALL');
 usePortalHistory(selected, 'home', {view:panel,filter,examFilter,week:selectedWeek}, busy || isLoggingOut, entry=>{
   setSelection(null);setWriteError(null);setShowNotifications(false);
   setPanel(entry.view);setFilter(entry.filter);setExamFilter(entry.examFilter);setSelectedWeek(entry.week);
 },canLeave);
 const examRows=(data?.exams.results??[]).filter(e=>examFilter==='ALL'||e.examType===examFilter);
 const level=data?.educationLevel??null;
 const notifications=useSchoolNotifications(level,currentUser.id);
 const choose=(s:Selection)=>{
   if(mutation.current)return;
   if(!selection||studyKey(selection)!==studyKey(s)){
     if(!canLeave())return;
     setSelection(s);setWriteError(null);setNotice(null);
   }
   window.scrollTo({top:0,behavior:'smooth'});
 };
 // Keep ambiguous attempts across form remounts in this profile only.
 const unresolved=useRef(new Map<string,string>());
 const send=async(input:StudentPortalWrite)=>{
   if(!level||!data||mutation.current)return;
   const {requestId,...body}=input;
   const key=JSON.stringify([currentUser.id,level,data.studentId,body]);
   const p={...body,requestId:unresolved.current.get(key)??requestId};
   const c=new AbortController();
   mutation.current=c;
   setBusy(true);
   setWriteError(null);
   setNotice(null);
   const timer=setTimeout(()=>c.abort(),15000);
   try{
     const result=parseStudentWriteResult(await studentPortalRequest('student-school-write',level,p,c.signal),level,p);
     if(c.signal.aborted)throw new Error();
     unresolved.current.delete(key);
     setSelection(null);setNotice(result.completed?p.taskId&&completion?.packageTaskIds.has(p.taskId)?'Paketin bu parçası teslim edildi.':'Ödev teslim edildi. Öğretmen onayı bekleniyor.':'Çalışman kaydedildi.');notifications.refresh();refresh();
   }catch(e){
     if(mutation.current!==c)return;
     if(e instanceof StudentWriteRejected){
       setWriteError(e.message);
     }else{
       unresolved.current.set(key,p.requestId);
       setWriteError(uncertainWrite);
     }
   }finally{
     clearTimeout(timer);
     if(mutation.current===c){mutation.current=null;setBusy(false);}
   }
 };
 const openOverdue=()=>{if(leaveForm()){setPanel('tasks');setFilter('overdue');}};
 const bookSummary=useStudentBookSummary(data);
 const periods=useMemo(()=>data?studentStudyPeriods(data):null,[data]);
 const dailyStudy=periods?.dailyLabel??'';
 const completion=useMemo(()=>data?completionSummary(data):null,[data]);
 const visible=completion?.lists[filter==='completed'||filter==='open'?filter:'all'];
 const filteredPackages=visible?.packages??[];
 const filteredTasks=visible?.tasks??[];
 const school=level==='HIGH_SCHOOL'?'Özel Başakşehir Tarhan Anadolu Lisesi':'Özel Başakşehir Tarhan Ortaokulu';
 const [weekly,setWeekly]=useState<{key:string;tasks:StudentPortalTask[]|null}|null>(null);
 // The dashboard and its filtered list share the same week, even after browsing another week.
 const showToday=panel==='home'||(panel==='tasks'&&filter==='today');
 const activeWeek=showToday?currentWeek:panel==='week'?week:null;
 const weekKey=JSON.stringify([currentUser.id,selected,data?.studentId,activeWeek,rev]);
 useEffect(()=>{
   setWeekly(null);
   if(!activeWeek||!data)return;
   if(data.tasks.length===data.taskCount)return;
   const c=new AbortController();
   void loadWeek<StudentPortalTask>(async offset=>{
     const query={weekStart:activeWeek,offset};
     const raw=await studentPortalRequest('student-school-portal',selected,query,c.signal);
     const page=parseStudentWeek(raw,currentUser.id,selected,query);
     if(page.studentId!==data.studentId)throw new Error('Student changed');
     return page;
   },c.signal).then(({tasks})=>{
     if(!c.signal.aborted)setWeekly({key:weekKey,tasks});
   }).catch(()=>{if(!c.signal.aborted)setWeekly({key:weekKey,tasks:null});});
   return ()=>c.abort();
 },[currentUser.id,selected,weekKey,data,activeWeek]);
 // Present complete weeks in the first dashboard render. Only paged histories need async state.
 const shown=useMemo(()=>{
   if(!activeWeek||!data)return null;
   if(data.tasks.length===data.taskCount)return {key:weekKey,tasks:data.tasks};
   return weekly?.key===weekKey?weekly:null;
 },[activeWeek,data,weekKey,weekly]);
 const plan=useMemo(()=>activeWeek&&shown?.tasks?weeklyPlan<StudentPortalTask>(shown.tasks,activeWeek):null,[activeWeek,shown]);
 // One assignment may span several workdays. Review-only entries are not work.
 const weekSummary=useMemo(()=>{
   if(!plan)return null;
   const tasks=new Map<string,StudentPortalTask>();
   for(const entries of plan.values()){
     for(const {task,reminder} of entries)if(!reminder)tasks.set(task.id,task);
   }
   const approved=Array.from(tasks.values()).filter(t=>t.verificationStatus==='VERIFIED').length;
   return {total:tasks.size,approved};
 },[plan]);
 const weekLabel=weekSummary
   ?weekSummary.total+' görev · '+weekSummary.approved+' öğretmen onaylı'
   :shown?'Plan yüklenemedi':'Plan yükleniyor…';
 const todayEntries=showToday&&data?plan?.get(data.today)?.filter(entry=>!entry.reminder):undefined;
 return <div className={`min-h-screen ${panel==="home"?"bg-[#f6f8fb]":"bg-slate-50"} text-slate-900 ${level==='HIGH_SCHOOL'?'border-t-4 border-indigo-700':'border-t-4 border-sky-600'}`}>
 <header className={`sticky top-0 z-10 text-white shadow-sm ${level==='HIGH_SCHOOL'?'bg-indigo-950':'bg-slate-900'}`}><div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-3">
 <img src="/images/tarhan-logo-384.webp" className="w-10 h-10 object-contain" alt="Tarhan Koleji"/><div className="flex-1 min-w-[170px]"><p className="font-bold leading-tight">{level?school:'Tarhan360'}</p><p className="text-xs text-slate-200">Öğrenci Portalı{data?.className?' · '+data.className:''}</p></div>
 {switchLevel&&<button disabled={busy} className="p-2 rounded hover:bg-white/10" onClick={()=>{if(canLeave())switchLevel();}}>Kademe değiştir</button>}
 {level&&<button className="p-2 rounded hover:bg-white/10 relative" aria-label="Bildirimler" onClick={()=>setShowNotifications(true)}><Bell size={20}/>{!!notifications.data?.unreadCount&&<span className="absolute -top-1 -right-1 bg-red-600 rounded-full text-xs px-1">{notifications.data.unreadCount}</span>}</button>}
 <button disabled={busy||isLoggingOut} className="p-2 rounded hover:bg-white/10" aria-label="Çıkış" onClick={()=>{if(canLeave())void logout();}}><LogOut size={20}/></button></div></header>
 {!data?<main className="mx-auto max-w-lg p-5"><section className={box}>{failure?<><p role="alert" className="font-bold">{failure}</p><button className={button+' mt-4'} onClick={refresh}>Tekrar dene</button></>:<p role="status">Öğrenci paneli yükleniyor…</p>}</section></main>:<>
 <nav className="bg-white border-b overflow-x-auto" aria-label="Öğrenci menüsü"><div className="max-w-6xl mx-auto flex min-w-max px-4 gap-1">{panels.map(([key,label,Icon])=><button key={key} disabled={busy} aria-current={panel===key?'page':undefined} onClick={()=>openPanel(key)} className={`flex gap-2 items-center px-3 py-3 text-sm font-semibold border-b-2 ${panel===key?'border-blue-700 text-blue-800':'border-transparent text-slate-600'}`}><Icon size={17}/>{label}</button>)}</div></nav>
 <main className={panel==='home'?'tarhan-panel mx-auto max-w-[1264px] px-3 sm:px-8 pb-8 space-y-4':'max-w-6xl mx-auto p-4 sm:p-6 space-y-4'}>
 {panel!=='home'&&<div className="flex justify-between gap-3 items-center"><div><p className="text-xs font-semibold text-slate-500">{SCHOOL_LEVEL_LABELS[data.educationLevel]} · {dateLabel(data.today)}</p><h1 className="font-bold text-2xl">{panel==='performance'?'Performansım':panels.find(p=>p[0]===panel)?.[1]}</h1></div><button className={light} disabled={busy} onClick={()=>{if(leaveForm())refresh();}} aria-label="Yenile"><RefreshCw size={17}/></button></div>}
 {notice&&<p role="status" className="rounded-lg bg-emerald-50 text-emerald-800 p-3 text-sm">{notice}</p>}
 {selection&&<StudyForm key={studyKey(selection)} dirty={dirty} selection={selection} submit={p=>void send(p)} cancel={leaveForm} busy={busy} error={writeError}/>}
 {panel!=='week'&&!(panel==='tasks'&&filter==='today')&&data.taskCount>data.tasks.length&&<p className="text-sm text-amber-800">Ayrıntı listesinde son {data.tasks.length} ödev gösteriliyor. İlerleme oranları tüm uygun ödevleri kapsıyor.</p>}
 {panel==='home'&&<>
 <div className="student-dashboard" data-arena-student-dashboard="">
   <div className="arena-student-heading">
     <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
       <div className="arena-student-greeting [overflow-wrap:anywhere]">
         <p className="arena-student-kicker">ÖĞRENCİ PORTALI · {SCHOOL_LEVEL_LABELS[data.educationLevel]}</p>
         <h1>Merhaba, {data.name}</h1>
         <p className="arena-student-date">{new Date(data.today+'T12:00:00Z').toLocaleDateString('tr-TR',{dateStyle:'full',timeZone:'Europe/Istanbul'})}</p>
       </div>
       <button className={light} disabled={busy} onClick={()=>{if(leaveForm())refresh();}} aria-label="Yenile"><RefreshCw size={17}/></button>
     </div>
     {level==='HIGH_SCHOOL'?<YksCountdown today={data.today}/>:<LgsCountdown today={data.today}/>}
   </div>
   <section className="student-homework-card" aria-label="Ödevlerim özeti">
     <span className="arena-student-homework-glow" aria-hidden="true"/>
     <span className="arena-student-homework-inner">
       <button type="button" disabled={busy} onClick={()=>{if(leaveForm()){setPanel('tasks');setFilter('all');}}} className="arena-student-homework-heading w-full text-left after:absolute after:inset-0 focus-visible:outline-white">
         <span>
           <span className="arena-student-homework-eyebrow">ÖDEV TAKİBİ</span>
           <span className="arena-student-homework-title">Ödevlerim</span>
           <span className="arena-student-homework-caption">Atanan ödevlerindeki ilerlemeni görüntüle</span>
         </span>
         <span className="arena-student-homework-action">Tümünü gör <ArrowRight aria-hidden="true"/></span>
       </button>
       <span className="arena-student-summary-heading">Görev özeti<span className="arena-student-summary-rule"/></span>
       <span className="mt-3 grid gap-3 md:grid-cols-3">
       <button type="button" disabled={busy} aria-label={'Bugünkü görevler'+(todayEntries?' '+todayEntries.length:'')}
         className="arena-student-metric relative w-full !flex-row !items-center !min-h-0 text-left hover:bg-white/10 focus-visible:outline-white"
         onClick={()=>{if(leaveForm()){setPanel('tasks');setFilter('today');}}}>
         <span className="arena-student-metric-icon"><CalendarDays aria-hidden="true"/></span>
         <span className="arena-student-metric-copy"><span>Bugünkü görevler</span>
           <strong aria-live="polite">{todayEntries?todayEntries.length:shown?'—':'…'}</strong>
         </span>
         <ArrowRight className="ml-auto" size={16} aria-hidden="true"/>
       </button>
       <button type="button" disabled={busy} aria-label={'Tamamlanan görevler '+(completion?.counts?.approved??'—')+' Yalnızca öğretmen onaylı'} className="arena-student-metric relative w-full !flex-row !items-center !min-h-0 text-left hover:bg-white/10 focus-visible:outline-white"
         onClick={()=>{if(leaveForm()){setPanel('tasks');setFilter('approved');}}}>
         <span className="arena-student-metric-icon is-complete"><CircleCheck aria-hidden="true"/></span>
         <span className="arena-student-metric-copy">
           <span>Tamamlanan görevler</span>
           <strong>{completion?.counts?.approved??'—'}</strong>
           <span>Yalnızca öğretmen onaylı</span>
         </span>
         <ArrowRight className="ml-auto" size={16} aria-hidden="true"/>
       </button>
       <button type="button" disabled={busy} onClick={openOverdue}
         aria-label={'Geciken ödevler '+(completion?.overdueCount??'—')}
         className="arena-student-metric relative w-full !flex-row !items-center !min-h-0 text-left hover:bg-white/10 focus-visible:outline-white">
         <span className="arena-student-metric-icon is-overdue"><CircleAlert aria-hidden="true"/></span>
         <span className="arena-student-metric-copy"><span>Geciken ödevler</span>
           <strong>{completion?.overdueCount??'—'}</strong>
         </span>
         <ArrowRight className="ml-auto" size={16} aria-hidden="true"/>
       </button>
       </span>
       <span className="block mt-3 text-xs leading-5 text-blue-100">
         {completion?.counts?<>Bugüne kadar verilenlerden teslim edilip onay bekleyen <b>{completion.counts.review}</b> görev tamamlananlara dahil değildir.</>:'Tamamlanan görevlerin toplamı alınamadı.'}
       </span>
       {data.progress?<StudentProgress today={data.today} progress={data.progress}/>:<span className="block mt-3">İlerleme özeti alınamadı. Yalnızca öğretmenin onayladığı ödevler ilerlemeye dahildir. Paket parçaları ayrı sayılır.</span>}
     </span>
   </section>
   {completion&&(completion.overdueCount??completion.overdue.length)>0&&
     <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
       <span className="flex items-center gap-2"><CircleAlert size={18} aria-hidden="true"/>
         {completion.overdueCount===undefined?'Teslim süresi geçen ödevlerin var.':completion.overdueCount+' ödevin teslim süresi geçti.'}
       </span>
       <button type="button" disabled={busy} onClick={openOverdue} className="rounded-lg bg-red-800 px-3 py-2 font-semibold text-white hover:bg-red-900">Gecikenleri göster</button>
     </div>}
   <section className="arena-student-menu">
     <div className="arena-student-menu-heading"><h2>Öğrenci menüsü</h2><p>Çalışmalarına hızlı ulaş</p></div>
     <div className="arena-student-menu-grid lg:!grid-cols-4">
       {([
         ['week','Haftalık programım',CalendarDays,'is-blue',weekSummary?.total===0?'Bu hafta görev yok.':weekLabel],
         ['books','Kaynaklarım',BookOpen,'is-amber',bookSummary],
         ['performance','Performansım',TrendingUp,'is-violet',dailyStudy],
         ['study','Çalışmalarım',ChartNoAxesCombined,'is-blue','Çalışma kayıtlarını incele']
       ] as const).map(([key,label,Icon,color,caption])=>
         <button type="button" disabled={busy} key={key} aria-label={label}
           aria-describedby={key==='performance'?'student-approved-total student-daily-summary':
             key==='week'?'student-week-summary':key==='books'?'student-book-summary':undefined}
           className="arena-student-menu-card" onClick={()=>openPanel(key,true)}>
           <span className="arena-student-menu-card-top"><span className={'arena-student-menu-icon '+color}><Icon aria-hidden="true"/></span>
             {key==='week'&&<span className="arena-student-menu-badge">Bu hafta</span>}
             {key==='books'&&<span className="arena-student-menu-badge">Tüm kaynaklar</span>}
             {key==='performance'&&<span id="student-approved-total" className="arena-student-menu-badge">{completion?.counts?.approved??'—'} onaylı görev</span>}
           </span>
           <span className="arena-student-menu-card-bottom">
             <span className="arena-student-menu-copy"><strong>{label}</strong><span id={key==='performance'?'student-daily-summary':key==='week'?'student-week-summary':key==='books'?'student-book-summary':undefined}>{caption}</span></span>
             <ArrowUpRight aria-hidden="true" className="arena-student-menu-arrow"/>
           </span>
         </button>)}
     </div>
   </section>
 </div>
 <h2 className="font-bold text-lg">Yaklaşan ve geciken ödevler</h2>{data.tasks.filter(outstanding).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5).map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}{!data.tasks.some(outstanding)&&<p className={box}>Bekleyen ödev yok.</p>}</>}
 {panel==='tasks'&&<>
   <div className="flex flex-wrap gap-2">
     {(['open','today','overdue','approved','completed','all'] as const).map(f=>
       <button key={f} aria-pressed={f===filter} className={f===filter?button:light} onClick={()=>setFilter(f)}>
         {{open:'Bekleyen',today:'Bugün',overdue:'Geciken',approved:'Öğretmen onaylı',completed:'Tamamlanan',all:'Tümü'}[f]}
       </button>)}
   </div>
   {filter==='overdue'&&completion?
     <section aria-label="Geciken ödevler" className="space-y-3">
       <h2 className="font-bold">Geciken ödevler ({completion.overdueCount??'—'})</h2>
       <p className="text-sm text-slate-600">Teslim tarihi bugünden önce olan açık ödevler. Paket parçaları ayrı sayılır.</p>
       {completion.overdueCount!==completion.overdue.length&&
         <p className="text-sm text-amber-800">Son {data.tasks.length} ödev içinde {completion.overdue.length} geciken ödev gösteriliyor.</p>}
       {completion.overdue.map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}
       {completion.overdueCount===0&&<p className={box}>Geciken ödevin yok.</p>}
     </section>:
   filter==='approved'&&completion?
     <section aria-label="Öğretmen onaylı görevler" className="space-y-3">
       <h2 className="font-bold">Tamamlanan görevler ({completion.counts?.approved??'—'})</h2>
       <p className="text-sm text-slate-600">Bugüne kadar verilen ve öğretmenin onayladığı görevler. Paket parçaları ayrı sayılır. Onay bekleyen veya reddedilen teslimler dahil değildir.</p>
       {completion.counts?.approved!==completion.approved.length&&
         <p className="text-sm text-amber-800">Son {data.tasks.length} ödev içinde {completion.approved.length} onaylı görev gösteriliyor.</p>}
       {completion.approved.map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}
       {completion.counts?.approved===0&&<p className={box}>Henüz öğretmen onaylı görev yok.</p>}
     </section>:
   filter==='today'?(!shown?<p role="status">Bugünkü görevler yükleniyor…</p>:!todayEntries?
     <p role="alert">Bugünkü görevler alınamadı. <button className={light} onClick={refresh}>Tekrar dene</button></p>:
     <section aria-label="Bugünkü görevler" className="space-y-3">
       <h2 className="font-bold">Bugünkü görevler ({todayEntries.length}) · {dateLabel(data.today)}</h2>
       <p className="text-sm text-slate-600">Tamamlananlar dahil, bugüne planlanan çalışmalar. Paket parçaları ayrı sayılır. Teslim ve kontrol hatırlatmaları dahil değildir.</p>
       {todayEntries.map(entry=><TaskCard key={entry.task.id} entry={entry} t={entry.task} today={data.today} onSelect={choose}/>)}
       {!todayEntries.length&&<p className={box}>Bugün için planlanmış görev yok.</p>}
     </section>):<>
   <p className="text-sm font-semibold" role="status">{visible?.count??0} ödev veya paket</p>
   {filter==='completed'&&<p className="text-sm text-slate-600">Tamamlandı olarak işaretlenen ödev ve paketler. Öğretmen onayı bekleyen teslimler de burada görünebilir.</p>}
   {(data.packageCount??0)>(data.packages?.length??0)&&<p className="text-xs text-amber-800">En yeni 200 paket gruplanır, diğer ödevler ayrı gösterilir.</p>}{filteredPackages.map(p=><PackageCard key={p.id} p={p} tasks={data.tasks} today={data.today} onSelect={choose}/>)}{filteredTasks.map(t=><TaskCard key={t.id} t={t} today={data.today} onSelect={choose}/>)}{!filteredPackages.length&&!filteredTasks.length&&<p className={box}>Bu filtrede ödev yok.</p>}</>}
 </>}
 {panel==='books'&&<div className={box}>
   <h2 className="font-bold text-sm">Tüm atanmış kitaplar</h2>
   <p className="mt-1 text-sm">{bookSummary}</p>
   <p className="mt-1 text-xs text-slate-600">Tüm sayfaları biten kitaplar tamamlanmış sayılır. Arama ve ders filtreleri yalnızca aşağıdaki listeyi değiştirir.</p>
 </div>}
 {panel==='books'&&<StudentBookSearch key={JSON.stringify([currentUser.id,data.educationLevel])} level={data.educationLevel} userId={currentUser.id}>{b=><BookCard key={b.id} book={b} done={b.completedPages} total={b.endPage-b.startPage+1}><p className="text-xs text-slate-600">{b.tests.filter(t=>t.completed).length}/{b.tests.length} listelenen test</p><button className={button+' mt-3'} onClick={()=>choose({book:b})}>Çalışma kaydet</button>{b.tests.length>0&&<details className="mt-3"><summary className="text-sm font-semibold cursor-pointer">Test kataloğu</summary><ul className="max-h-60 overflow-auto text-sm divide-y mt-2">{b.tests.map(t=><li key={t.id} className="py-2">{t.topic} · Test {t.number} · {t.questions} soru{t.completed?' · Tamamlandı':t.revision&&<button type="button" className={light+' ml-2'} disabled={busy} onClick={()=>choose({book:b,test:{id:t.id,label:t.topic+' / '+t.number,questions:t.questions,revision:t.revision!,submitted:false,correct:null,incorrect:null,blank:null}})}>Sonuç gir</button>}</li>)}</ul>{b.tests.length===1000&&<p className="text-xs">İlk 1.000 test gösteriliyor.</p>}</details>}</BookCard>}</StudentBookSearch>}
 {panel==='performance'&&periods&&completion&&<StudentPerformancePanel data={data} periods={periods} approved={completion?.counts?.approved}
   homework={completion.chart} showTasks={filter=>{
     if(leaveForm()){window.scrollTo(0,0);setFilter(filter);setPanel('tasks');}
   }}
   open={key=>openPanel(key,true)}/>}
 {panel==='study'&&<>
 <section className={box} aria-label="Performansım">
   <h2 className="font-bold">Performansım</h2>
   <p className="mt-1 text-sm">Bugüne kadar öğretmen onaylı görevler · {completion?.counts?.approved??'—'}</p>
   <p className="mt-1 text-sm">{dailyStudy}</p>
 </section>
 <p className="text-sm text-slate-600">Son {data.study.length} çalışma kaydı</p>
 <StudentStudyFilters records={data.study} scope="Yalnızca aşağıdaki çalışma kayıtları süzülür.">
 {rows=><>{!data.study.length&&<p className={box}>Henüz çalışma kaydı yok.</p>}{rows.map(r=><article key={r.id} className={box}><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{r.resourceName||r.subjectName||'Çalışma'}</h3><span className="text-sm text-slate-500">{dateLabel(r.date)}</span></div><p className="text-sm mt-2">{r.score&&<strong className="block">{r.score}</strong>}{r.questions} soru · {r.minutesMissing?'Süre girilmedi':r.minutes+' dakika'}{r.startPage!==null&&` · Sayfa ${r.startPage}–${r.endPage}`}</p></article>)}</>}
 </StudentStudyFilters></>}
 {panel==='week'&&week&&<><div className="flex justify-between items-center gap-2"><button className={light} onClick={()=>moveWeek(addCalendarDays(week,-7))}>Önceki</button><p className="text-sm font-bold">{dateLabel(week)} – {dateLabel(addCalendarDays(week,6))}</p><button className={light} onClick={()=>moveWeek(addCalendarDays(week,7))}>Sonraki</button></div>
 {weekSummary&&<div className={box}>
   <p className="font-semibold text-sm">{weekLabel}</p>
   <p className="mt-1 text-xs text-slate-600">Haftanın tüm görevleri dahildir. Birden çok güne yayılan ödevler bir kez sayılır. Teslim ve kontrol hatırlatmaları sayılmaz.</p>
 </div>}
 {!shown?<p role="status">Haftalık ödevler yükleniyor…</p>:!plan?
 <p role="alert">Haftalık plan yüklenemedi. <button className={light} onClick={refresh}>Tekrar dene</button></p>:
 Array.from({length:7},(_,i)=>addCalendarDays(week,i)).map(d=><section key={d} className={box}><h2 className="font-bold mb-2">{new Date(d+'T12:00:00Z').toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Istanbul'})}</h2><p className="mb-2 text-sm font-medium text-slate-600">{dayScheduleLabel(plan?.get(d)??[],d)}</p>{plan?.get(d)?.map(entry=><TaskCard key={entry.task.id} entry={entry} t={entry.task} today={data.today} onSelect={choose}/>)}{!plan?.get(d)?.length&&<p className="text-sm text-slate-500">Planlanmış ödev yok.</p>}</section>)}</>}
 {panel==='exams'&&<>
  {level==='HIGH_SCHOOL'&&<label className={box+' block'}>Sınav türü
    <select className={input+' mt-1'} value={examFilter} onChange={e=>setExamFilter(e.target.value)}>
     <option value="ALL">Tüm sınavlar</option>{['TYT','AYT','YDT'].map(t=><option key={t}>{t}</option>)}
    </select></label>}
  <PanelRecovery onHome={() => {setPanel('home');window.scrollTo(0,0);}}>
    <ExamProgress key={examFilter} results={examRows} studentComparison/>
  </PanelRecovery>
  {data.exams.resultCount>200&&<p className="text-sm">Son 200 sınav kaydı incelendi.</p>}
  {data.exams.incompleteTytCount && (examFilter==='ALL'||examFilter==='TYT') &&
   <p role="status" className={box}>Bölümleri eksik olan {data.exams.incompleteTytCount} TYT sonucu gösterilmedi ve hesaplamalara katılmadı.</p>}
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
