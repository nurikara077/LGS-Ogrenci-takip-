import {useAssignmentDelivery} from './useAssignmentDelivery';
import {testBranchNotice,packageTestCoverage} from '../../utils/teacherSchoolAssignment';
import {AssignmentBookSelect} from './AssignmentBookSelect';
import React,{useEffect,useRef,useState} from 'react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {getLocalToday} from '../../utils/dateUtils';
import {assignmentTargetKey,parseAssignmentChoices,parseAssignmentOptions,type AssignmentChoice,type AssignmentOptions,type AssignmentTarget} from '../../utils/teacherSchoolAssignment';
import {parseHomeworkPackageInput,parseHomeworkPackageResult,parseHomeworkPart,type HomeworkPart} from '../../utils/homeworkPackage';
type Post=(action:string,level:SchoolLevel,data:unknown,signal:AbortSignal)=>Promise<unknown>;
type Draft={part:HomeworkPart;label:string;eligible?:string[]};
const field='mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const action='rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
const primary='rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const kinds=[['PAGE','Sayfa aralığı'],['TOPIC','Konu'],['TEST','Katalog testleri'],['QUESTIONS','Soru hedefi'],['MINUTES','Süre hedefi'],['FREE','Serbest görev']] as const;
export function TeacherHomeworkPackageForm({level,post,onBusy,onClose,onSaved}:{level:SchoolLevel;post:Post;onBusy:(v:boolean)=>void;onClose:()=>void;onSaved:(students:number,parts:number)=>void}){
 const [choices,setChoices]=useState<AssignmentChoice[]|null>(null),[targetKey,setTargetKey]=useState(''),[base,setBase]=useState<AssignmentOptions|null>(null),[catalog,setCatalog]=useState<AssignmentOptions|null>(null);
 const [mode,setMode]=useState<'ALL'|'SELECTED'>('ALL'),[students,setStudents]=useState<string[]>([]),[parts,setParts]=useState<Draft[]>([]);
 const [kind,setKind]=useState<HomeworkPart['kind']>('PAGE'),[bookId,setBookId]=useState(''),[lo,setLo]=useState(''),[hi,setHi]=useState(''),[topicId,setTopicId]=useState(''),[tests,setTests]=useState<string[]>([]),[query,setQuery]=useState(''),[amount,setAmount]=useState(''),[instruction,setInstruction]=useState('');
 const [title,setTitle]=useState(''),[taskDate,setTaskDate]=useState(getLocalToday),[dueDate,setDueDate]=useState(getLocalToday),[busy,setBusy]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const retry=useRef<{body:string;id:string}|null>(null);
 const {deliver,recovery}=useAssignmentDelivery(level,v=>{setBusy(v);onBusy(v);},setError,onClose);
 const choice=choices?.find(c=>assignmentTargetKey(c)===targetKey);
 const target:AssignmentTarget|null=choice?{recipientType:choice.recipientType,recipientId:choice.recipientId,teacherId:choice.teacherId,subjectId:choice.subjectId}:null;
 const book=base?.books.find(b=>b.id===bookId),needsBook=kind==='PAGE'||kind==='TOPIC'||kind==='TEST';
 const recipients=mode==='SELECTED'?students:base?.recipients.map(s=>s.id)??[];
 const coverage=catalog?packageTestCoverage(catalog):new Map<string,string[]>();
 const canUse=(id:string)=>!coverage.has(id)||recipients.every(student=>coverage.get(id)!.includes(student));
 const branchBlocked=choice?.canAssignTests===false;
 const invalidTests=parts.some(d=>d.part.kind==='TEST'&&(branchBlocked||recipients.some(id=>d.eligible&&!d.eligible.includes(id))));
 const blockedSelection=kind==='TEST'&&(branchBlocked||!recipients.length||tests.some(id=>!canUse(id)));
 function clearEditor(){setLo('');setHi('');setTopicId('');setTests([]);setQuery('');setAmount('');setInstruction('');}
 useEffect(()=>{const c=new AbortController();setChoices(null);void post('teacher-school-assignment-options',level,{target:null,resourceId:null},c.signal).then(x=>parseAssignmentChoices(x,level)).then(x=>{if(!c.signal.aborted)setChoices(x);}).catch(()=>{if(!c.signal.aborted)setError('Yetkili öğrenci ve sınıflar alınamadı.');});return()=>c.abort();},[level,post,refresh]);
 useEffect(()=>{setBase(null);if(!target)return;const c=new AbortController();void post('teacher-school-assignment-options',level,{target,resourceId:null},c.signal).then(x=>parseAssignmentOptions(x,level,target,null)).then(x=>{if(!c.signal.aborted)setBase(x);}).catch(()=>{if(!c.signal.aborted)setError('Öğrenci/kaynak yetkileri doğrulanamadı.');});return()=>c.abort();},[level,post,targetKey,choices,refresh]);
 useEffect(()=>{setCatalog(null);if(!target||!bookId||!(kind==='TOPIC'||kind==='TEST'))return;const c=new AbortController();void post('teacher-school-assignment-options',level,{target,resourceId:bookId},c.signal).then(x=>parseAssignmentOptions(x,level,target,bookId)).then(x=>{if(!c.signal.aborted)setCatalog(x);}).catch(()=>{if(!c.signal.aborted)setError('Konu ve test listesi doğrulanamadı.');});return()=>c.abort();},[level,post,targetKey,choices,bookId,kind,refresh]);

 const add=()=>{
  setError('');
  if(parts.length>=10){setError('Bir pakete en fazla 10 parça eklenebilir.');return;}
  try{
   let part:HomeworkPart,label:string,eligible:string[]|undefined;
   if(blockedSelection)throw Error('Testleri ve öğrenci seçimini kontrol edin.');
   if(kind==='PAGE'){
    if(!book||book.startPage===null||book.endPage===null||!/^[0-9]+$/.test(lo)||!/^[0-9]+$/.test(hi)||Number(lo)<book.startPage||Number(hi)>book.endPage)throw Error('Sayfalar atanmış aralık içinde olmalı.');
    part=parseHomeworkPart({kind,resourceId:book.id,startPage:Number(lo),endPage:Number(hi)});label=book.name+' · s. '+lo+'–'+hi;
   }else if(kind==='TOPIC'){
    const topic=catalog?.topics?.find(t=>t.id===topicId);if(!book||!topic)throw Error('Konu seçin.');
    part=parseHomeworkPart({kind,resourceId:book.id,topicId:topic.id,startPage:topic.startPage,endPage:topic.endPage});label=book.name+' · '+topic.name+' · s. '+topic.startPage+'–'+topic.endPage;
   }else if(kind==='TEST'){
    const selected=catalog?.tests.filter(t=>tests.includes(t.id))??[];
    if(!book||!selected.length||selected.length!==tests.length)throw Error('Geçerli testleri seçin.');
    eligible=catalog?.recipients.map(r=>r.id).filter(id=>selected.every(t=>!coverage.has(t.id)||coverage.get(t.id)!.includes(id)));
    part=parseHomeworkPart({kind,resourceId:book.id,testSelections:selected.map(t=>({resourceTestId:t.id,expectedRevision:t.revision}))});label=book.name+' · '+selected.length+' test · '+selected.reduce((n,t)=>n+t.questions,0)+' soru';
   }else if(kind==='FREE'){part=parseHomeworkPart({kind,instruction});label=instruction.trim();}
   else{if(!/^\d+$/.test(amount))throw Error('Tam sayı girin.');part=parseHomeworkPart({kind,amount:Number(amount)});label=amount+(kind==='QUESTIONS'?' soru':' dakika');}
   if(parts.some(v=>JSON.stringify(v.part)===JSON.stringify(part)))throw Error('Bu parça zaten eklendi.');
   if(part.kind==='PAGE'||part.kind==='TOPIC'){const p=part;if(parts.some(({part:q})=>(q.kind==='PAGE'||q.kind==='TOPIC')&&q.resourceId===p.resourceId&&p.startPage<=q.endPage&&q.startPage<=p.endPage))throw Error('Aynı kitaptaki sayfa aralıkları çakışıyor.');}
   if(part.kind==='TEST'){const ids=new Set(part.testSelections.map(t=>t.resourceTestId));if(parts.some(({part:q})=>q.kind==='TEST'&&q.testSelections.some(t=>ids.has(t.resourceTestId))))throw Error('Aynı test birden fazla parçaya eklenemez.');}
   setParts(prev=>[...prev,{part,label,eligible}]);clearEditor();
  }catch(e){setError(e instanceof Error&&e.message!=='Invalid homework package'?e.message:'Parça bilgilerini kontrol edin.');}
 };
 const submit=async()=>{
  if(!target||!base||busy||invalidTests)return;
  setError('');
  const body={target,studentIds:[...recipients].sort(),...(mode==='SELECTED'?{selectionMode:mode}:{}),title:title.trim(),taskDate,dueDate,parts:parts.map(p=>p.part)};
  const serialized=JSON.stringify(body);if(retry.current?.body!==serialized)retry.current={body:serialized,id:crypto.randomUUID()};
  let input;try{input=parseHomeworkPackageInput({...body,requestId:retry.current.id});}catch{setError('Başlık, öğrenci, tarih ve parça bilgilerini kontrol edin (en çok 500 öğrenci × parça kaydı).');return;}
  const names=base.recipients.filter(r=>input.studentIds.includes(r.id)).map(r=>r.name);
  if(names.length!==input.studentIds.length){setError('Alıcı listesi değişti. Öğrencileri yeniden seçin.');return;}
  await deliver({names,parts:input.parts.length,send:async signal=>{
   const result=parseHomeworkPackageResult(await post('teacher-school-package-create',level,input,signal),level,input);
   return ()=>{retry.current=null;onSaved(result.studentCount,result.partCount);};
  }});
 };
 if(recovery)return recovery;
 return <section className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4" aria-busy={busy}>
  <div className="flex items-center justify-between gap-3"><h3 className="text-lg font-bold">Ödev paketi oluştur</h3><button type="button" className={action} disabled={busy} onClick={onClose}>Kapat</button></div>
  {error&&<p role="alert" className="bg-amber-50 text-amber-900 rounded-lg p-3 text-sm">{error}</p>}
  <label className="block text-sm font-medium">Öğrenci / sınıf ve ders<select className={field} value={targetKey} disabled={busy||!choices} onChange={e=>{setTargetKey(e.target.value);if(kind==='TEST')setKind('PAGE');setMode('ALL');setStudents([]);setParts([]);setBase(null);setBookId('');clearEditor();setError('');}}><option value="">{choices?'Seçiniz':'Yükleniyor…'}</option>{choices?.map(c=><option key={assignmentTargetKey(c)} value={assignmentTargetKey(c)}>{c.recipientType==='CLASS'?'Sınıf: ':'Öğrenci: '}{c.name} · {c.subjectName}</option>)}</select></label>
  {target&&!base&&<p role="status" className="text-sm">Öğrenci ve kitap kapsamı doğrulanıyor…</p>}
  {target&&base&&<>
   {target.recipientType==='CLASS'&&<div className="space-y-2"><label className="block text-sm font-medium">Öğrenci kapsamı<select className={field} value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as typeof mode);setStudents([]);setTests([]);}}><option value="ALL">Tüm sınıf</option><option value="SELECTED">Seçili öğrenciler</option></select></label>
    {mode==='SELECTED'&&<div className="rounded-lg border max-h-44 overflow-auto divide-y">{base.recipients.map(r=><label key={r.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" disabled={busy} checked={students.includes(r.id)} onChange={e=>{const checked=e.currentTarget.checked;setTests([]);setStudents(prev=>checked?[...prev,r.id]:prev.filter(x=>x!==r.id));}}/>{r.name}</label>)}</div>}</div>}
   <label className="block text-sm font-medium">Paket başlığı<input className={field} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} disabled={busy} placeholder="Örn. Haftalık fen çalışması"/></label>
   <div className="grid sm:grid-cols-2 gap-3"><label className="text-sm font-medium">Başlangıç<input type="date" className={field} value={taskDate} onChange={e=>{setTaskDate(e.target.value);if(e.target.value>dueDate)setDueDate(e.target.value);}} disabled={busy}/></label><label className="text-sm font-medium">Son tarih<input type="date" className={field} min={taskDate} value={dueDate} onChange={e=>setDueDate(e.target.value)} disabled={busy}/></label></div>
   <div className="rounded-xl bg-slate-50 border p-3 space-y-3">
    <h4 className="font-semibold">Ödev parçası ekle</h4>
    {choice?.canAssignTests===false&&<p role="status" className="text-sm text-amber-900">{testBranchNotice}</p>}
    <label className="block text-sm font-medium">Parça türü<select className={field} value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as HomeworkPart['kind']);clearEditor();setError('');}}>{kinds.map(([v,name])=><option disabled={v==='TEST'&&choice?.canAssignTests===false} key={v} value={v}>{name}</option>)}</select></label>
    {needsBook&&<label className="block text-sm font-medium">Kitap<AssignmentBookSelect books={base.books} selectedIds={recipients} className={field} value={bookId} disabled={busy} onChange={e=>{setBookId(e.target.value);clearEditor();}}/></label>}
    {kind==='PAGE'&&book&&<div className="grid grid-cols-2 gap-2"><label className="text-sm">İlk sayfa<input className={field} type="number" min={book.startPage??1} max={book.endPage??undefined} value={lo} disabled={busy} onChange={e=>setLo(e.target.value)}/></label><label className="text-sm">Son sayfa<input className={field} type="number" min={lo||book.startPage||1} max={book.endPage??undefined} value={hi} disabled={busy} onChange={e=>setHi(e.target.value)}/></label><p className="col-span-2 text-xs text-slate-600">Atanmış aralık {book.startPage??'—'}–{book.endPage??'—'}</p></div>}
    {(kind==='TOPIC'||kind==='TEST')&&book&&!catalog&&<p role="status" className="text-sm">Katalog yükleniyor…</p>}
    {kind==='TOPIC'&&catalog&&<label className="block text-sm font-medium">Konu (tüm sayfaları)<select className={field} value={topicId} disabled={busy} onChange={e=>setTopicId(e.target.value)}><option value="">Konu seçiniz</option>{catalog.topics?.map(t=><option key={t.id} value={t.id}>{t.name} · s. {t.startPage}–{t.endPage}</option>)}</select>{!catalog.topics?.length&&<span className="text-xs text-amber-800">Yetkili sayfa aralığında konu bulunamadı.</span>}</label>}
    {kind==='TEST'&&catalog&&<p className="text-xs text-slate-600">Paket tüm alıcılara aynı testleri verir. Öğrencilere göre kalan testleri dağıtmak için Konu ve test seçeneğini kullanın.</p>}
    {kind==='TEST'&&catalog&&<div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm">{tests.length} test seçili</span><input className={field+' max-w-48'} type="search" aria-label="Test ara" placeholder="Test ara" value={query} onChange={e=>setQuery(e.target.value)} disabled={busy}/></div><div className="rounded-lg bg-white border divide-y max-h-52 overflow-auto">{catalog.tests.filter(t=>(t.topicName+' Test '+t.number).toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR'))).map(t=><label className="flex items-center gap-2 p-2 text-sm" key={t.id}><input type="checkbox" disabled={busy||!recipients.length||!canUse(t.id)||(!tests.includes(t.id)&&tests.length>=100)} checked={tests.includes(t.id)} onChange={e=>setTests(prev=>e.target.checked?[...prev,t.id]:prev.filter(x=>x!==t.id))}/>{t.topicName} · Test {t.number} · {t.questions} soru{coverage.has(t.id)&&<span className="text-xs text-slate-600">{coverage.get(t.id)!.filter(id=>recipients.includes(id)).length}/{recipients.length} öğrenci için uygun</span>}</label>)}</div></div>}
    {(kind==='QUESTIONS'||kind==='MINUTES')&&<label className="block text-sm font-medium">{kind==='QUESTIONS'?'Soru sayısı':'Dakika'}<input className={field} disabled={busy} type="number" min={1} max={kind==='QUESTIONS'?10000:1440} value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
    {kind==='FREE'&&<label className="block text-sm font-medium">Görev açıklaması<textarea className={field} value={instruction} maxLength={350} onChange={e=>setInstruction(e.target.value)} disabled={busy} rows={2}/></label>}
    <button type="button" className={action} disabled={busy||blockedSelection||parts.length>=10||needsBook&&!book||(kind==='TOPIC'||kind==='TEST')&&!catalog} onClick={add}>Pakete ekle</button>
   </div>
   <div className="rounded-xl border p-3 space-y-2"><div className="flex gap-3 justify-between items-center"><h4 className="font-semibold">Paketin parçaları ({parts.length}/10)</h4><span className="text-xs text-slate-600">{recipients.length} öğrenci · {parts.length*recipients.length} ödev kaydı</span></div>
    {invalidTests&&<p role="alert" className="text-sm text-amber-900">Paketin testleri bu alıcıların tümüne uygun değil. Alıcıları değiştirin veya ilgili test parçasını kaldırın.</p>}
    {!parts.length?<p className="text-sm text-slate-500">Bir veya daha fazla parça ekleyin.</p>:<ol className="divide-y">{parts.map((item,i)=><li key={JSON.stringify(item.part)} className="flex justify-between items-center gap-2 py-2 text-sm"><span>{i+1}. {item.label}</span><button type="button" className={action} disabled={busy} onClick={()=>setParts(prev=>prev.filter((_,j)=>i!==j))}>Kaldır</button></li>)}</ol>}
    <p className="text-xs text-slate-600">Tüm parçalar birlikte atanır. İlerleme, parça yüzdelerinin eşit ağırlıklı ortalamasıdır.</p>
   </div>
  </>}
  <div className="flex flex-wrap justify-end gap-2"><button type="button" className={action} disabled={busy} onClick={()=>{setError('');setParts([]);setBookId('');setStudents([]);setMode('ALL');clearEditor();setRefresh(x=>x+1);}}>Taslağı temizle / yenile</button><button type="button" className={primary} disabled={busy||invalidTests||!base||!target||!title.trim()||!parts.length||!recipients.length||parts.length*recipients.length>500} onClick={()=>void submit()}>{busy?'Kaydediliyor…':'Paketi kaydet'}</button></div>
 </section>;
}
