import {useAssignmentDelivery} from './useAssignmentDelivery';
import {post,fetchSchoolHomework} from '../../utils/teacherHomeworkRequest';
export {post,fetchSchoolHomework};
import {AssignmentBookSelect} from './AssignmentBookSelect';
import {parseHomeworkPart,type HomeworkPart,type HomeworkPackage} from '../../utils/homeworkPackage';
import {parseAssignmentTarget,parseAssignmentOptions,type AssignmentOptions} from '../../utils/teacherSchoolAssignment';
import {TeacherHomeworkPackageForm} from './TeacherHomeworkPackageForm';
import {parsePackageApproval,parsePackageApprovalResult} from '../../utils/homeworkPackage';
import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BookOpen,CheckCircle2,Clock3,ClipboardList,CircleAlert,Plus,RefreshCw} from 'lucide-react';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {getLocalToday} from '../../utils/dateUtils';
import {parseApprovalInput,parseCreateHomeworkInput,parseHomeworkMutation,type ApprovalInput,type CreateHomeworkInput,type HomeworkSnapshot,type HomeworkTarget,type SimpleHomeworkType} from '../../utils/teacherSchoolHomework';

import {TeacherSchoolHomeworkManagement} from './TeacherSchoolHomeworkManagement';
import {TeacherSchoolAssignmentForm} from './TeacherSchoolAssignmentForm';
import {schoolToday} from '../../utils/teacherCompletion';
import {countHomeworkRows,homeworkListScope,homeworkStatusLabel,type HomeworkFilter} from '../../utils/teacherSchoolHomeworkStatus';

const TYPES:Record<string,string>={FREE_TASK:'Serbest ödev',QUESTION_TARGET:'Soru hedefi',DURATION_TARGET:'Süre hedefi',PAGE_TARGET:'Sayfa hedefi',PERCENT_TARGET:'Yüzde hedefi',TOPIC_TARGET:'Konu hedefi',TEST_TARGET:'Test ödevi'};
const choiceKey=(t:HomeworkTarget)=>JSON.stringify([t.studentId,t.teacherId,t.subjectId]);
type Filter=HomeworkFilter;
const filters:{id:Filter;label:string}[]=[{id:'ALL',label:'Tümü'},{id:'WAITING',label:'Teslim bekleyen'},{id:'ACTIVE',label:'Aktif'},{id:'OVERDUE',label:'Geciken'},{id:'DELIVERED',label:'Teslim edilen'},{id:'PENDING',label:'Kontrol bekleyen'},{id:'VERIFIED',label:'Onaylanan'},{id:'REJECTED',label:'Reddedilen'}];

export async function createSchoolHomework(level:SchoolLevel,input:CreateHomeworkInput,signal:AbortSignal){
  const payload=parseCreateHomeworkInput(input);
  return parseHomeworkMutation(await post('teacher-school-homework-create',level,payload,signal),level,(payload.priorWork?'task-prior-':'task-portal-')+payload.requestId.toLowerCase());
}
export async function approveSchoolHomework(level:SchoolLevel,input:ApprovalInput,signal:AbortSignal){
  const payload=parseApprovalInput(input);
  return parseHomeworkMutation(await post('teacher-school-homework-approval',level,payload,signal),level,payload.taskId,payload.approved?'VERIFIED':'PENDING');
}

export function TeacherSchoolHomeworkPreview({level,onBusy,priorFor,review,initialView='ALL'}:{review?:{id:string|null;setId:(id:string|null)=>void};priorFor?:{studentId:string;finish:(saved:boolean)=>void};initialView?:Filter|'CREATE';key?:SchoolLevel;level:SchoolLevel;onBusy:(busy:boolean)=>void}){
  const [snapshot,setSnapshot]=useState<HomeworkSnapshot|null>(null);
  const [revision,setRevision]=useState(0);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const pendingWrite=useRef<AbortController|null>(null);
  const [notice,setNotice]=useState<{error:boolean;text:string}|null>(null);
  const [filter,setFilter]=useState<Filter>(initialView==='CREATE'?'ALL':initialView);
  const [search,setSearch]=useState('');
  const [formOpen,setFormOpen]=useState(Boolean(priorFor));
  const [draft,setDraft]=useState(0);
  const [advancedOpen,setAdvancedOpen]=useState(initialView==='CREATE');
 const [packageOpen,setPackageOpen]=useState(false);
  const [edit,setEdit]=useState<{row:string;operation:'EDIT'|'DELETE'|'TARGETS';oldTitle:string;oldStart:string;oldDue:string;title:string;taskDate:string;dueDate:string}|null>(null);
  const [localId,setLocalId]=useState<string|null>(null);
  const managementId=review?review.id:localId;
  const setManagementId=review?review.setId:setLocalId;
  const list=useRef<HTMLElement>(null);
  const origin=useRef<{id:string;top:number;y:number}|null>(null);
  const inspect=(id:string,button:HTMLButtonElement)=>{
    origin.current={id:button.dataset.review!,top:button.getBoundingClientRect().top,y:window.scrollY};
    setManagementId(id);
  };
  useLayoutEffect(()=>{
    if(failed){origin.current=null;return;}
    if(managementId||!snapshot||!origin.current)return;
    const {id,top,y}=origin.current;
    origin.current=null;
    // A revalidated list can contain new DOM nodes or omit a deleted submission.
    const trigger=list.current?.querySelector<HTMLButtonElement>(`[data-review="${CSS.escape(id)}"]`);
    trigger?.focus({preventScroll:true});
    window.scrollTo({top:trigger?window.scrollY+trigger.getBoundingClientRect().top-top:y,behavior:'instant'});
  },[managementId,snapshot,failed]);
  const advancedBusy=useCallback((v:boolean)=>{if(v)setNotice(null);setBusy(v);onBusy(v);},[onBusy]);
  const [target,setTarget]=useState('');
  const [prior,setPrior]=useState(Boolean(priorFor));
  const [books,setBooks]=useState<AssignmentOptions['books']>([]);
  const [bookId,setBookId]=useState('');
  const [bookError,setBookError]=useState(false);
  const [fromPage,setFromPage]=useState('');
  const [toPage,setToPage]=useState('');
  const selectedBook=books.find(book=>book.id===bookId);
  useEffect(()=>{
    if(!prior||!target)return;
    const [recipientId,teacherId,subjectId]=JSON.parse(target) as string[];
    const recipient={recipientType:'STUDENT' as const,recipientId,teacherId,subjectId};
    const c=new AbortController();
    void post('teacher-school-assignment-options',level,{target:recipient,resourceId:null},c.signal)
      .then(data=>{if(!c.signal.aborted)setBooks(parseAssignmentOptions(data,level,recipient,null).books);})
      .catch(()=>{if(!c.signal.aborted)setBookError(true);});
    return ()=>c.abort();
  },[prior,target,level]);
  function resetBook(){
    setBooks([]);setBookId('');setBookError(false);setFromPage('');setToPage('');
  }
  const [kind,setKind]=useState<SimpleHomeworkType>('FREE_TASK');
  const [title,setTitle]=useState('');
  const [amount,setAmount]=useState('');
  const [startDate,setStartDate]=useState(getLocalToday);
  const [dueDate,setDueDate]=useState(getLocalToday);
  const retry=useRef<{signature:string;id:string}|null>(null);
  const refresh=useCallback(()=>{setSnapshot(null);setFailed(false);setRevision(n=>n+1);},[]);
  useEffect(()=>{
    const c=new AbortController();
    void fetchSchoolHomework(level,c.signal).then(data=>{if(!c.signal.aborted)setSnapshot(data);})
      .catch(()=>{if(!c.signal.aborted){setSnapshot(null);setManagementId(null);setFailed(true);}});
    return ()=>c.abort();
  },[level,revision]);
  useEffect(()=>{
    if(!snapshot||busy||formOpen||advancedOpen||packageOpen)return;
    const check=()=>{if(document.visibilityState!=='hidden'&&!pendingWrite.current)refresh();};
    const timer=window.setInterval(check,30000);window.addEventListener('focus',check);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};
  },[snapshot,busy,formOpen,refresh,advancedOpen,packageOpen]);
  useEffect(()=>()=>{pendingWrite.current?.abort();onBusy(false);},[onBusy]);

  const mutate=async (operation:(signal:AbortSignal)=>Promise<unknown>,success:string,after?:()=>void)=>{
    if(pendingWrite.current||!snapshot||busy)return;
    const c=new AbortController();pendingWrite.current=c;setBusy(true);onBusy(true);setNotice(null);
    try{
      await operation(c.signal);
      if(!c.signal.aborted){setNotice({error:false,text:success});after?.();}
    }catch(e){
      if(!c.signal.aborted)setNotice({error:true,text:e instanceof Error?e.message:'İşlem doğrulanamadı.'});
    }finally{
      if(!c.signal.aborted){pendingWrite.current=null;setBusy(false);onBusy(false);refresh();}
    }
  };
  const targets=snapshot?.targets.filter(t=>!priorFor||t.studentId===priorFor.studentId)??[];
  const individual=useAssignmentDelivery(level,advancedBusy,
    text=>setNotice({error:true,text}),()=>{setFormOpen(false);setAdvancedOpen(true);});
  const submit=()=>{
    const selected=targets.find(x=>choiceKey(x)===target);
    if(!selected||busy)return;
    const payload={studentId:selected.studentId,teacherId:selected.teacherId,subjectId:selected.subjectId,
      ...(prior?{priorWork:true,resourceId:bookId||null,startPage:bookId?Number(fromPage):null,endPage:bookId?Number(toPage):null}:{}),
      taskType:kind,title:title.trim()||null,taskDate:startDate,dueDate:prior?startDate:dueDate,
      targetQuestions:kind==='QUESTION_TARGET'?Number(amount):null,targetMinutes:kind==='DURATION_TARGET'?Number(amount):null};
    const signature=JSON.stringify(payload);
    if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
    let input:CreateHomeworkInput;
    try{input=parseCreateHomeworkInput({...payload,requestId:retry.current.id});}
    catch{setNotice({error:true,text:'Ödev açıklaması, hedef ve tarih bilgilerini kontrol edin.'});return;}
    if(!prior){
      setNotice(null);
      void individual.deliver({names:[selected.studentName],send:async signal=>{
        await createSchoolHomework(level,input,signal);
        return ()=>{
          retry.current=null;setTitle('');setAmount('');setFormOpen(false);setAdvancedOpen(true);
          setFilter('ALL');setTarget('');resetBook();setSearch('');
          setNotice({error:false,text:'Ödev başarıyla verildi.'});refresh();
        };
      }});
      return;
    }
    void mutate(signal=>createSchoolHomework(level,input,signal),'Geçmiş çalışma onaylı kaydedildi.',()=>{
      if(priorFor){priorFor.finish(true);return;}
      retry.current=null;setTitle('');setAmount('');setFormOpen(false);setAdvancedOpen(!prior);setFilter('ALL');setPrior(false);setTarget('');resetBook();setSearch('');
    });
  };
  const today=schoolToday();
  const {rows,counts,packageRows,ids,allById}=homeworkListScope(snapshot,search,filter,today);
  const batches=new Map<string,HomeworkSnapshot['tasks'][number]>();
  for(const row of snapshot?.tasks??[]){
    if(row.batchId&&!batches.has(row.batchId))batches.set(row.batchId,row);
  }
  if(individual.recovery)return individual.recovery;
  return <section ref={list} className="space-y-4" aria-label="Ödevlerim" aria-busy={busy||(!snapshot&&!failed)}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-bold text-slate-900">{prior?'Geçmiş çalışma':advancedOpen||formOpen||packageOpen?'Ödev ver':'Ödevlerim'}</h2><p className="text-sm text-slate-500">{SCHOOL_LEVEL_LABELS[level]}</p></div>
      {!advancedOpen&&!formOpen&&!packageOpen&&<div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={refresh} className="rounded-lg border bg-white px-3 py-2 text-sm inline-flex items-center gap-2"><RefreshCw className="h-4 w-4"/> Yenile</button>
        <button type="button" disabled={busy||!snapshot} className="rounded-lg border border-blue-800 bg-white px-3 py-2 text-sm text-blue-900"
          onClick={()=>{origin.current=null;setManagementId(null);setNotice(null);setTarget('');setTitle('');setKind('FREE_TASK');resetBook();
            setStartDate(getLocalToday());setPrior(true);setFormOpen(true);}}>Geçmiş çalışma ekle</button>
        <button type="button" disabled={busy} onClick={()=>{origin.current=null;setManagementId(null);setNotice(null);setAdvancedOpen(true);}} className="rounded-lg bg-blue-900 px-4 py-2 text-sm text-white inline-flex items-center gap-2"><Plus className="h-4 w-4"/> Ödev ver</button>
      </div>}
    </div>
    {advancedOpen&&<button type="button" disabled={busy} className="rounded-lg border px-3 py-2" onClick={()=>{setAdvancedOpen(false);setFilter('ALL');setNotice(null);}}>Ödevleri Düzenle</button>}
    {notice&&<p role={notice.error?'alert':'status'} className={`rounded-lg border p-3 text-sm ${notice.error?'border-amber-200 bg-amber-50 text-amber-900':'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice.text}</p>}
    {packageOpen&&<TeacherHomeworkPackageForm level={level} post={post} onBusy={advancedBusy} onClose={()=>{setPackageOpen(false);setAdvancedOpen(true);}} onSaved={(students,parts)=>{setPackageOpen(false);setAdvancedOpen(true);setFilter('ALL');setNotice({error:false,text:`${students} öğrenciye ${parts} parçalı ödev paketi verildi.`});refresh();}}/>}
    {(advancedOpen||packageOpen||(formOpen&&!prior))&&<TeacherSchoolAssignmentForm paused={!advancedOpen} key={draft} level={level} onIndividual={()=>{setAdvancedOpen(false);setFormOpen(true);}} onPackage={()=>{setAdvancedOpen(false);setPackageOpen(true);}} post={post} onBusy={advancedBusy} onClose={()=>setAdvancedOpen(false)} onSaved={(count,remaining)=>{setDraft(n=>n+1);setAdvancedOpen(true);setFilter('ALL');setNotice({error:false,text:`${count} öğrenciye ödev verildi.`+(remaining?` ${remaining} öğrenciye yeni atama yapılmadı. Ödev listesini kontrol edin.`:'')});refresh();}}/>}
    {managementId&&<TeacherSchoolHomeworkManagement key={managementId} level={level} taskId={managementId} post={post}
      onBusy={advancedBusy} onClose={()=>setManagementId(null)} onSaved={(count,operation)=>{setManagementId(null);setNotice({error:false,text:`${count} ödev kaydı ${operation==='DELETE'?'silindi':'güncellendi'}.`});refresh();}}/>}
    {failed?<p role="alert" className="rounded-xl border border-amber-200 bg-white p-5">Kademe ödevleri doğrulanamadı. Yenileyin; önceki kayıtlar gösterilmiyor.</p>:!snapshot?
      <p role="status" className="rounded-xl border border-slate-200 bg-white p-5">Ödevler doğrulanıyor…</p>:<>
      {!advancedOpen&&!packageOpen&&!formOpen&&<><section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Ödev durum sayaçları">
        {[
          {label:'Tüm ödevler',value:counts.ALL,Icon:BookOpen,id:'ALL' as const},
          {label:'Teslim bekleyen',value:counts.WAITING,Icon:ClipboardList,id:'WAITING' as const},
          {label:'Aktif ödevler',value:counts.ACTIVE,Icon:ClipboardList,id:'ACTIVE' as const},
          {label:'Geciken ödevler',value:counts.OVERDUE,Icon:CircleAlert,id:'OVERDUE' as const},
          {label:'Teslim edilen',value:counts.DELIVERED,Icon:CheckCircle2,id:'DELIVERED' as const},
          {label:'Kontrol bekleyen',value:counts.PENDING,Icon:Clock3,id:'PENDING' as const},
          {label:'Onaylanan',value:counts.VERIFIED,Icon:CheckCircle2,id:'VERIFIED' as const},
          {label:'Reddedilen',value:counts.REJECTED,Icon:CircleAlert,id:'REJECTED' as const},
        ].map(({label,value,Icon,id})=><button type="button" key={id} onClick={()=>setFilter(id)} aria-pressed={filter===id}
          className={`rounded-xl border bg-white p-4 text-left ${filter===id?'border-blue-700 ring-1 ring-blue-700':'border-slate-200'}`}>
          <Icon className="mb-2 h-5 w-5 text-slate-600"/><span className="block text-xs text-slate-600">{label}</span><strong className="text-2xl text-slate-900">{value}</strong>
        </button>)}
      </section><p className="text-xs text-slate-600">Sayaçlar öğrencinin her ödev satırını bir kez sayar; paket parçaları ayrıca paket olarak toplanmaz. Teslim edilen = kontrol bekleyen + onaylanan. Teslim bekleyen = aktif + geciken; reddedilenler bu grubun içindedir. Öğrenci detayındaki haftalık sayılar farklı tarih aralığını kapsar.</p></>}
      {formOpen&&<form onSubmit={e=>{e.preventDefault();submit();}} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-bold text-slate-900">{prior?'Geçmiş çalışmayı onayla':'Bireysel ödev ver'}</h3>
        <p className="text-xs text-slate-600">{prior?'Kitap ve sayfa aralığı seçin veya çalışmayı açıklayın. Öğrenciye yeni ödev bildirimi gitmez.':'Kitap gerektirmeyen bireysel ödevler için kullanın.'}</p>
        <label className="block text-sm font-medium">Öğrenci ve ders<select required value={target} onChange={e=>{resetBook();setTarget(e.target.value);}} disabled={busy} className="mt-1 block w-full rounded-lg border border-slate-300 p-2">
          <option value="">Seçiniz</option>{targets.map(t=><option key={choiceKey(t)} value={choiceKey(t)}>{t.studentName} · {t.subjectName}</option>)}
        </select></label>
        {priorFor&&!targets.length&&<p role="status">Bu öğrenci için yetkili ders seçeneği bulunamadı.</p>}
        {snapshot.targetCount>snapshot.targets.length&&<p className="text-xs text-amber-800">İlk {snapshot.targets.length} öğrenci-ders seçeneği gösteriliyor.</p>}
        {prior?<fieldset disabled={busy} className="space-y-3">
          <label className="block text-sm">Çalışma tarihi<input type="date" required max={getLocalToday()} value={startDate}
            onChange={e=>setStartDate(e.target.value)} className="mt-1 block w-full rounded-lg border p-2"/></label>
          {target&&<label className="block text-sm">Kitap (isteğe bağlı)
            <AssignmentBookSelect books={books} emptyLabel="Kitapsız çalışma" value={bookId} onChange={e=>{setBookId(e.target.value);setFromPage('');setToPage('');}} className="mt-1 block w-full rounded-lg border p-2"/>
          </label>}
          {bookError&&<p role="alert">Kitaplar alınamadı. Öğrenciyi tekrar seçin.</p>}
          {selectedBook&&<div className="grid grid-cols-2 gap-3">
            <label>İlk sayfa<input className="block w-full rounded-lg border p-2" type="number" min={selectedBook.startPage??1} max={selectedBook.endPage??undefined} required value={fromPage} onChange={e=>setFromPage(e.target.value)}/></label>
            <label>Son sayfa<input className="block w-full rounded-lg border p-2" type="number" min={Number(fromPage)||selectedBook.startPage||1} max={selectedBook.endPage??undefined} required value={toPage} onChange={e=>setToPage(e.target.value)}/></label>
          </div>}
        </fieldset>:<>
        <label className="block text-sm font-medium">Ödev türü<select value={kind} onChange={e=>{setKind(e.target.value as SimpleHomeworkType);setAmount('');}} disabled={busy} className="mt-1 block w-full rounded-lg border border-slate-300 p-2">
          <option value="FREE_TASK">Serbest ödev</option><option value="QUESTION_TARGET">Soru hedefi</option><option value="DURATION_TARGET">Süre hedefi</option>
        </select></label></>}
        {kind!=='FREE_TASK'&&<label className="block text-sm font-medium">{kind==='QUESTION_TARGET'?'Soru sayısı':'Süre (dakika)'}<input required type="number" min={1} max={kind==='QUESTION_TARGET'?10000:1440} step={1} value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-2"/></label>}
        <label className="block text-sm font-medium">Açıklama<textarea required={!bookId&&kind==='FREE_TASK'} maxLength={500} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-2" rows={3}/></label>
        {!prior&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm font-medium">Başlangıç<input required type="date" value={startDate} disabled={busy} onChange={e=>{setStartDate(e.target.value);if(e.target.value>dueDate)setDueDate(e.target.value);}} className="mt-1 block w-full rounded-lg border border-slate-300 p-2"/></label>
          <label className="text-sm font-medium">Son tarih<input required type="date" min={startDate} value={dueDate} disabled={busy} onChange={e=>setDueDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-2"/></label>
        </div>}
        <div className="flex gap-2 justify-end"><button type="button" disabled={busy} onClick={()=>{if(priorFor){priorFor.finish(false);return;}setFormOpen(false);if(prior){setPrior(false);setTarget('');resetBook();setTitle('');}else setAdvancedOpen(true);}} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Vazgeç</button><button type="submit" disabled={busy||!targets.some(t=>choiceKey(t)===target)} className="rounded-lg bg-blue-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy?'Kaydediliyor…':prior?'Onaylı kaydet':'Ödevi kaydet'}</button></div>
      </form>}
      {!advancedOpen&&!packageOpen&&!formOpen&&filter==='ALL'&&batches.size>0&&
      <section className="rounded-xl border bg-white p-4" aria-label="Sınıf atamaları">
        <h3 className="font-semibold">Ödevleri Düzenle</h3>
        <p className="text-sm">Her satır ayrı bir atamadır. İşlem kapsamı ve silme izni ayrıntıda doğrulanır.</p>
        <ul className="max-h-72 divide-y overflow-y-auto">
          {[...batches].map(([id,row])=><li key={id} className="flex flex-wrap justify-between gap-2 py-3">
            <span><strong>{row.batchClassName}</strong> · {row.title||row.resourceName||TYPES[row.taskType]} · {row.taskDate} – {row.dueDate} · #{id.slice(-8)}</span>
            <button type="button" disabled={busy} className="rounded border px-3 py-2"
              data-review={'batch-'+row.id} onClick={e=>{inspect(row.id,e.currentTarget);setNotice(null);}}>Düzenle / sil</button>
          </li>)}
        </ul>
      </section>}
    {!advancedOpen&&!packageOpen&&!formOpen&&<section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2 items-center">
          {filters.map(f=><button type="button" key={f.id} onClick={()=>setFilter(f.id)} aria-pressed={f.id===filter} className={`rounded-lg px-3 py-2 text-xs font-semibold ${f.id===filter?'bg-slate-900 text-white':'bg-slate-100 text-slate-700'}`}>{f.label}</button>)}
          <input type="search" aria-label="Ödev ara" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Öğrenci veya ödev ara" className="w-full sm:ml-auto sm:w-auto rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
        </div>
        <p aria-live="polite" className="mt-2 text-sm text-slate-600">Gösterilen ödev satırı: {rows.length}</p>
        {!!snapshot.packages?.length&&<section className="mt-4 space-y-3" aria-label="Ödev paketleri"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Ödev paketleri</h3><span className="text-xs text-slate-600">{packageRows.length} / {snapshot.packageCount} öğrenci paketi</span></div>
        {(snapshot.packageCount??0)>(snapshot.packages?.length??0)&&<p className="text-xs text-amber-800">En yeni 200 paket gösteriliyor.</p>}
        {!packageRows.length&&<p className="text-sm text-slate-500">Bu filtrede paket yok.</p>}
        {packageRows.map(p=>{const known=p.parts.flatMap(part=>{const task=allById.get(part.taskId);return task?[task]:[];});const partCounts=countHomeworkRows(known,today);return <article key={p.id+':'+p.studentId} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-semibold">{p.title}</h4><p className="text-xs text-slate-600">{p.studentName} · {p.parts.length} parça · Son tarih: {p.dueDate}</p></div><span className="font-semibold text-blue-900">%{p.percent}</span></div>
          <progress max={100} value={p.percent} className="w-full h-2 accent-blue-800" aria-label="Ödev paketi ilerlemesi"/>
          <div className="flex flex-wrap gap-2 items-center justify-between"><span className="text-xs text-slate-700">{known.length===p.parts.length?<>{partCounts.DELIVERED}/{p.parts.length} geçerli teslim · {partCounts.VERIFIED} onaylı · {partCounts.PENDING} kontrol bekleyen · {partCounts.WAITING} teslim bekleyen</>:<>{known.length}/{p.parts.length} parça bu satır kapsamında; diğerlerinin ayrıntılı durumu doğrulanamadı.</>} · {p.parts.filter(part=>ids.has(part.taskId)).length} parça bu filtrede</span>
          {p.canApprove&&<button type="button" disabled={busy} className="rounded-lg bg-blue-900 px-3 py-2 text-sm font-semibold text-white" onClick={()=>{setManagementId(null);void mutate(async signal=>{const input=parsePackageApproval({packageId:p.id,studentId:p.studentId});return parsePackageApprovalResult(await post('teacher-school-package-approve',level,input,signal),level,input);},'Paketin tüm parçaları onaylandı.');}}>Paketi onayla</button>}</div>
          {snapshot.packages?.some(x=>x.id===p.id&&(x.completed||x.parts.some(part=>part.completed||part.percent>0)))?
            <p className="text-xs text-amber-900">Çalışma başladığı için paket düzenleme ve silme kilitli.</p>:
            edit?.row===p.id+':'+p.studentId&&edit.operation==='TARGETS'?
            <PackageTargets key={p.id} pkg={p} level={level} busy={busy} close={()=>setEdit(null)} save={parts=>{
              void mutate(signal=>post('teacher-school-package-targets',level,{operation:'REPLACE',packageId:p.id,parts,
                oldTitle:edit.oldTitle,oldStart:edit.oldStart,oldDue:edit.oldDue},signal),
                'Hedefler tüm öğrenciler için güncellendi.',()=>{setEdit(null);setManagementId(null);setFilter('ALL');});
            }}/>:
            edit?.row===p.id+':'+p.studentId?
            <form className="space-y-3 rounded-lg border bg-white p-3 text-sm" onSubmit={event=>{
              event.preventDefault();
              const {row,...payload}=edit;
              if(row!==p.id+':'+p.studentId)return;
              void mutate(signal=>post('teacher-school-package-manage',level,{...payload,packageId:p.id},signal),
                edit.operation==='DELETE'?'Paket tüm öğrencilerden kaldırıldı.':'Paket tüm öğrenciler için güncellendi.',
                ()=>{setEdit(null);setManagementId(null);setFilter('ALL');});
            }}>
              <p className="font-semibold">Bu işlem paketin atandığı tüm öğrencileri ve tüm parçaları etkiler.</p>
              {edit.operation==='DELETE'?<p>“{edit.oldTitle}” paketini tüm öğrencilerden kaldırmak istiyor musunuz?</p>:
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="sm:col-span-2">Paket başlığı<input className="block w-full rounded border p-2" required maxLength={120} value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})}/></label>
                <label>Başlangıç<input type="date" className="block w-full rounded border p-2" required value={edit.taskDate} onChange={e=>setEdit({...edit,taskDate:e.target.value})}/></label>
                <label>Teslim<input type="date" className="block w-full rounded border p-2" required min={edit.taskDate} value={edit.dueDate} onChange={e=>setEdit({...edit,dueDate:e.target.value})}/></label>
              </div>}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={()=>setEdit(null)}>Vazgeç</button>
                <button disabled={busy||!edit.title.trim()} className={edit.operation==='DELETE'?'rounded bg-red-700 px-3 py-2 text-white':'rounded bg-blue-900 px-3 py-2 text-white'}>{edit.operation==='DELETE'?'Tüm öğrencilerden sil':'Tümü için kaydet'}</button>
              </div>
            </form>:
            <div className="flex flex-wrap gap-2">{(['TARGETS','EDIT','DELETE'] as const).map(operation=>
              <button key={operation} type="button" disabled={busy} className="rounded border bg-white px-3 py-2 text-xs font-semibold" onClick={()=>{setManagementId(null);setEdit({row:p.id+':'+p.studentId,operation,oldTitle:p.title,oldStart:p.taskDate,oldDue:p.dueDate,title:p.title,taskDate:p.taskDate,dueDate:p.dueDate});}}>
                {operation==='TARGETS'?'Hedefleri düzenle':operation==='EDIT'?'Paketi düzenle':'Paketi sil'}
              </button>)}</div>}
          <details className="text-sm"><summary className="cursor-pointer font-medium">Parça ilerlemeleri ve ayrıntıları</summary><ul className="mt-2 divide-y divide-blue-100">{p.parts.map(part=><li key={part.taskId} className="py-2 flex flex-wrap items-center justify-between gap-2"><span>{part.position}. {part.label}</span><div className="flex items-center gap-2"><span className="text-xs">%{part.percent} · {allById.has(part.taskId)?homeworkStatusLabel(allById.get(part.taskId)!,today):'Ayrıntılı durum bu satır kapsamı dışında'}</span><button type="button" className="rounded border bg-white px-2 py-1 text-xs" disabled={busy} onClick={()=>{setAdvancedOpen(false);setFormOpen(false);setPackageOpen(false);setManagementId(part.taskId);}}>Ayrıntı</button></div></li>)}</ul></details>
        </article>})}
        <p className="text-xs text-slate-500">Paket kartı tüm parçaları özetler. Sayaçlara yalnızca aşağıdaki ödev satırları dahil edilir; paket ayrıca sayılmaz. Paket yüzdesi parça ilerlemelerinin eşit ağırlıklı ortalamasıdır.</p></section>}
        {snapshot.taskCount>snapshot.tasks.length&&<p className="mt-3 text-sm text-amber-800">{snapshot.taskCount} yetkili ödevden en yeni {snapshot.tasks.length} satır alınabildi. Sayaçlar ve filtreler yalnız bu satırları kapsar.</p>}
        <ul className="mt-3 divide-y divide-slate-100">
          {rows.map(t=><li key={t.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{t.title||t.resourceName||TYPES[t.taskType]}</p>
              <p className="text-sm text-slate-600">{t.studentName} · {t.subjectName} · {TYPES[t.taskType]}</p>
              <p className="text-xs text-slate-500">Son tarih: {t.dueDate}{t.targetQuestions? ` · ${t.targetQuestions} soru`:''}{t.targetMinutes? ` · ${t.targetMinutes} dk`:''}{t.startPage!==null&&t.endPage!==null?` · s. ${t.startPage}–${t.endPage}`:''}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-600">{homeworkStatusLabel(t,today)}</span>
              <button type="button" disabled={busy} data-review={'task-'+t.id} onClick={e=>{setAdvancedOpen(false);setFormOpen(false);setPackageOpen(false);inspect(t.id,e.currentTarget);}}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Kontrol / yönet</button>
              {t.canApprove&&<button type="button" disabled={busy} onClick={()=>{setManagementId(null);void mutate(signal=>approveSchoolHomework(level,{taskId:t.id,expected:t.verificationStatus,approved:t.verificationStatus!=='VERIFIED'},signal),t.verificationStatus==='VERIFIED'?'Onay geri alındı.':'Ödev onaylandı.');}}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold flex items-center gap-1"><CheckCircle2 className="h-4 w-4"/>{t.verificationStatus==='VERIFIED'?'Onayı geri al':t.isCompleted?'Onayla':'Doğrudan onayla'}</button>}
            </div>
          </li>)}
        </ul>
        {!rows.length&&<p className="py-6 text-center text-sm text-slate-500">Bu filtrede ödev bulunamadı.</p>}
      </section>}
    </>}
  </section>;
}

function PackageTargets({pkg,level,busy,close,save}:{
 key?:string;pkg:HomeworkPackage;level:SchoolLevel;busy:boolean;close:()=>void;save:(parts:HomeworkPart[])=>void
}){
 const [parts,setParts]=useState<HomeworkPart[]>([]);
 const [original,setOriginal]=useState('');
 const [count,setCount]=useState(0);
 const [catalogs,setCatalogs]=useState<Record<string,AssignmentOptions>>({});
 const [error,setError]=useState('');
 useEffect(()=>{
  const c=new AbortController();
  async function load(){
   const result=await post('teacher-school-package-targets',level,{operation:'READ',packageId:pkg.id},c.signal) as {parts:unknown[];target:unknown;studentCount:number};
   const parsed=result.parts.map(parseHomeworkPart);
   const target=parseAssignmentTarget(result.target);
   const books=new Set(parsed.flatMap(x=>x.kind==='TEST'?[x.resourceId]:[]));
   const options:Record<string,AssignmentOptions>={};
   for(const resourceId of books){
    const data=await post('teacher-school-assignment-options',level,{target,resourceId},c.signal);
    options[resourceId]=parseAssignmentOptions(data,level,target,resourceId);
   }
   if(c.signal.aborted)return;
   setCatalogs(options);setCount(result.studentCount);setOriginal(JSON.stringify(parsed));setParts(parsed);
  }
  void load().catch(()=>{if(!c.signal.aborted)setError('Hedefler alınamadı. Listeyi yenileyin.');});
  return()=>c.abort();
 },[pkg.id,level]);
 function update(i:number,part:HomeworkPart){
  setParts(prev=>prev.map((x,j)=>i===j?part:x));setError('');
 }
 const field='block border rounded p-2 w-full';
 return <form className="rounded-lg border bg-white p-3 space-y-3 text-sm" onSubmit={e=>{
  e.preventDefault();
  try{
   const next=parts.map(parseHomeworkPart);
   const tests=next.flatMap(x=>x.kind==='TEST'?x.testSelections.map(t=>t.resourceTestId):[]);
   if(tests.length!==new Set(tests).size){setError('Aynı testi iki parçada seçemezsiniz.');return;}
   if(JSON.stringify(next)===original){setError('Önce bir hedefi değiştirin.');return;}
   save(next);
  }catch{setError('Sayfa aralıklarını, soru sayısını ve test seçimlerini kontrol edin.');}
 }}>
  <strong>Hedefleri düzenle</strong>
  {count>0?<p>Değişiklikler paketin atandığı {count} öğrencinin tamamına uygulanacak.</p>:!error&&<p>Hedefler yükleniyor…</p>}
  {parts.map((part,i)=><fieldset key={i} disabled={busy} className="border-t py-2">
   <legend className="font-medium">{i+1}. {pkg.parts[i]?.label}</legend>
   {part.kind==='PAGE'?<div className="grid grid-cols-2 gap-2">
    <label>İlk sayfa<input className={field} type="number" required min={1} value={part.startPage||''} onChange={e=>update(i,{...part,startPage:Number(e.target.value)})}/></label>
    <label>Son sayfa<input className={field} type="number" required min={part.startPage||1} value={part.endPage||''} onChange={e=>update(i,{...part,endPage:Number(e.target.value)})}/></label>
   </div>:part.kind==='QUESTIONS'?<label>Soru sayısı<input className={field} required type="number" min={1} max={10000} value={part.amount||''} onChange={e=>update(i,{...part,amount:Number(e.target.value)})}/></label>:
   part.kind==='TEST'?<div>
    <p>{part.testSelections.length} test seçili</p>
    <div className="max-h-52 overflow-auto">{catalogs[part.resourceId].tests.map(t=>{
     const selected=part.testSelections.some(x=>x.resourceTestId===t.id);
     return <label key={t.id} className="flex items-center gap-2 py-1">
      <input type="checkbox" checked={selected} disabled={!selected&&part.testSelections.length>=100} onChange={()=>update(i,{...part,testSelections:selected?part.testSelections.filter(x=>x.resourceTestId!==t.id):[...part.testSelections,{resourceTestId:t.id,expectedRevision:t.revision}]})}/>
      {t.topicName} · Test {t.number} · {t.questions} soru
     </label>;
    })}</div>
    <button type="button" className="underline" onClick={()=>update(i,{...part,testSelections:[]})}>Seçimi temizle</button>
   </div>:<span className="text-slate-500">Aynı kalacak</span>}
  </fieldset>)}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <div className="flex gap-2 flex-wrap">
   <button type="button" className="border rounded p-2" disabled={busy} onClick={close}>Vazgeç</button>
   <button className="bg-blue-900 rounded p-2 text-white disabled:opacity-50" disabled={busy||!count||original===JSON.stringify(parts)}>Tüm öğrenciler için kaydet</button>
  </div>
 </form>;
}
