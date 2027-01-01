import {useAssignmentDelivery} from './useAssignmentDelivery';
import {AssignmentBookSelect} from './AssignmentBookSelect';
import React,{useEffect,useRef,useState} from 'react';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {getLocalToday} from '../../utils/dateUtils';
import {testBranchNotice,forSelectedStudents,assignmentTargetKey,getAssignableTopicTests,MAX_ASSIGNMENT_TESTS,parseAssignmentChoices,parseAssignmentInput,parseAssignmentOptions,parseAssignmentResult,type AssignmentChoice,type AssignmentInput,type AssignmentKind,type AssignmentOptions,type AssignmentTarget} from '../../utils/teacherSchoolAssignment';

type Post=(action:string,level:SchoolLevel,data:unknown,signal:AbortSignal)=>Promise<unknown>;
const dateLabel=(date:string)=>date?date.split('-').reverse().join('.'):'Seçilmedi';
const field='mt-1 block w-full rounded-lg border border-slate-300 p-2';
const shortcuts=[
 ['TEST_TARGET','Konu ve test'],['PAGE_TARGET','Sayfa'],['QUESTION_TARGET','Soru'],
 ['DURATION_TARGET','Süre'],['FREE_TASK','Serbest']
] as const;
type KindDraft={resource:string;selected:string[];topicId:string;lo:string;hi:string;amount:string;title:string;startDate:string;dueDate:string;control:string};

export function TeacherSchoolAssignmentForm({level,student,paused=false,post,onBusy,onClose,onSaved,onIndividual,onPackage}:{paused?:boolean;key?:number;student?:import('../../utils/teacherSchoolPortal').PortalStudent;onIndividual?:()=>void;onPackage?:()=>void;level:SchoolLevel;post:Post;onBusy:(v:boolean)=>void;onClose:()=>void;onSaved:(count:number,remaining:number)=>void}){
 const drafts=useRef(new Map<AssignmentKind,KindDraft>());
 const [choices,setChoices]=useState<AssignmentChoice[]|null>(null);
 const [targetKey,setTargetKey]=useState('');
 const [scope,setScope]=useState<'CLASS'|'STUDENT'>(student&&!student.className?'STUDENT':'CLASS');
 const [kind,setKind]=useState<AssignmentKind>('TEST_TARGET');
 const [resource,setResource]=useState('');
 const [options,setOptions]=useState<AssignmentOptions|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [topicId,setTopicId]=useState('');
 const [selectionMode,setSelectionMode]=useState<'ALL'|'SELECTED'>('ALL');
 const [selectedStudents,setSelectedStudents]=useState<string[]>([]);
 const [amount,setAmount]=useState('');
 const [lo,setLo]=useState('');const [hi,setHi]=useState('');
 const [title,setTitle]=useState('');
 const [startDate,setStartDate]=useState(getLocalToday);const [dueDate,setDueDate]=useState(getLocalToday);
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [version,setVersion]=useState(0);
 const [control,setControl]=useState('');
 const controlDate=control&&control>=dueDate?control:dueDate;
 const {deliver,recovery}=useAssignmentDelivery(level,v=>{setBusy(v);onBusy(v);},setError,onClose);
 const retry=useRef<{signature:string;id:string}|null>(null);
 const targets=choices?.filter(c=>c.recipientType===scope&&(!student||
   (c.recipientType==='STUDENT'?c.recipientId===student.id:c.name===student.className)))??[];
 const choice=targets.find(c=>assignmentTargetKey(c)===targetKey);
 const target:AssignmentTarget|null=choice?{recipientType:choice.recipientType,recipientId:choice.recipientId,teacherId:choice.teacherId,subjectId:choice.subjectId}:null;
 const needsBook=kind==='PAGE_TARGET'||kind==='TEST_TARGET';
 const topicMode=kind==='TEST_TARGET';
 const blockedTest=topicMode&&choice?.canAssignTests===false;
 const individual=scope==='STUDENT';

 useEffect(()=>{
  setChoices(null);if(paused)return;
  const c=new AbortController();
  void post('teacher-school-assignment-options',level,{target:null,resourceId:null},c.signal).then(raw=>{if(!c.signal.aborted)setChoices(parseAssignmentChoices(raw,level));})
   .catch(()=>{if(!c.signal.aborted)setError('Ödev seçenekleri doğrulanamadı. Yenileyin.');});
  return()=>c.abort();
 },[level,post,version,paused]);
 useEffect(()=>{
  setOptions(null);
  if(paused||!target||busy)return;
  const c=new AbortController();
  const book=needsBook&&resource?resource:null;
  void post('teacher-school-assignment-options',level,{target,resourceId:book},c.signal).then(raw=>{
   if(c.signal.aborted)return;
   const data=parseAssignmentOptions(raw,level,target,book);
   if(student&&(!data.recipients.some(r=>r.id===student.id)||(target.recipientType==='STUDENT'&&data.recipients.length!==1)))throw Error();
   setOptions(data);
  }).catch(()=>{if(!c.signal.aborted)setError('Öğrenci veya kaynak yetkisi doğrulanamadı. Yenileyin.');});
  return()=>c.abort();
 },[level,post,targetKey,choices,resource,needsBook,version,student,paused]); // target derived from targetKey/choices; do not clear during pending write

 const book=options?.books.find(b=>b.id===resource);
 const subset=selectionMode==='SELECTED';
 const recipients=options?.recipients.filter(r=>!subset||selectedStudents.includes(r.id))??[];
 const staleSelection=!!options&&subset&&recipients.length!==selectedStudents.length;
 const coverageMissing=subset&&options?.classTopics?.some(t=>t.tests.some(test=>!test.missingStudentIds));
 const topics=subset&&options?.classTopics?forSelectedStudents(options.classTopics,selectedStudents):options?.classTopics;
 const resetTopic=()=>{drafts.current.delete('TEST_TARGET');setTopicId('');setSelected([]);setError('');};
 const topic=topics?.find(value=>value.id===topicId);
 const available=getAssignableTopicTests(topic);
 const topicTests=available.filter(t=>selected.includes(t.id));
 // Aggregate counts alone cannot identify the pupils who still need a test.
 const missingByStudent=new Map<string,number[]>();
 const hasCoverage=topicMode&&!individual&&topicTests.length>0&&topicTests.every(t=>t.missingStudentIds!==undefined);
 if(hasCoverage){
  for(const test of topicTests)for(const id of test.missingStudentIds??[]){
   const numbers=missingByStudent.get(id)??[];
   numbers.push(test.number);
   missingByStudent.set(id,numbers);
  }
 }
 // The server checks the whole selected roster, even when only some pupils need a test.
 const deliveryRecipients=topicMode&&!topicTests.length?[]:
  hasCoverage?recipients.filter(r=>missingByStudent.has(r.id)):recipients;
 const invalidTests=topicMode&&(!topicTests.length||topicTests.length!==selected.length);
 const noRecipients=!deliveryRecipients.length||staleSelection;
 const chooseTarget=(v:string)=>{
  drafts.current.clear();retry.current=null;
  setSelectionMode(student&&scope==='CLASS'?'SELECTED':'ALL');setSelectedStudents(student?[student.id]:[]);setTargetKey(v);setOptions(null);setResource('');setSelected([]);setTopicId('');setLo('');setHi('');setError('');
  setKind('TEST_TARGET');setTitle('');setAmount('');
 };
 const chooseKind=(v:AssignmentKind)=>{
  if(v===kind||busy||!target||(v==='TEST_TARGET'&&choice?.canAssignTests===false))return;
  drafts.current.set(kind,{resource,selected,topicId,lo,hi,amount,title,startDate,dueDate,control});
  const saved=drafts.current.get(v);
  const nextBook=saved?.resource??'';
  if(resource!==nextBook||needsBook!==(v==='PAGE_TARGET'||v==='TEST_TARGET'))setOptions(null);
  setKind(v);setResource(nextBook);setSelected(saved?.selected??[]);setTopicId(saved?.topicId??'');
  setLo(saved?.lo??'');setHi(saved?.hi??'');setAmount(saved?.amount??'');setTitle(saved?.title??'');
  setStartDate(saved?.startDate??startDate);setDueDate(saved?.dueDate??dueDate);setControl(saved?.control??'');setError('');
 };
 const chooseBook=(v:string)=>{setOptions(null);setResource(v);setSelected([]);setTopicId('');setLo('');setHi('');setError('');};
 const submit=async()=>{
  if(!target||!options||busy||blockedTest)return;
  if(needsBook&&!book){setError('Kitap seçiniz.');return;}
  if(kind==='PAGE_TARGET'&&(!book?.startPage||!book.endPage||Number(lo)<book.startPage||Number(hi)>book.endPage)){setError('Sayfa aralığı kitabın atanmış sayfaları içinde olmalı.');return;}
  if(invalidTests){setError('Ödev verilmemiş ve yayımlanmış testleri olan bir konu seçiniz.');return;}
  if(staleSelection){setError('Alıcı listesi değişti. Öğrencileri yeniden seçin.');return;}
  const students=recipients.map(r=>r.id);
  if(student&&(!needsBook||students.length!==1||students[0]!==student.id)){setError('Öğrenci eşleşmesi doğrulanamadı.');return;}
  if(noRecipients||students.some(id=>!options.recipients.some(r=>r.id===id))){setError('Geçerli öğrenci seçimini kontrol edin.');return;}
  const payload={target,studentIds:[...students].sort(),...(selectionMode==='SELECTED'?{selectionMode}:{}),resourceId:needsBook?resource:null,taskType:kind,title:title.trim()||null,
   taskDate:startDate,dueDate,targetQuestions:kind==='QUESTION_TARGET'?Number(amount):null,targetMinutes:kind==='DURATION_TARGET'?Number(amount):null,
   startPage:kind==='PAGE_TARGET'?Number(lo):null,endPage:kind==='PAGE_TARGET'?Number(hi):null,
   ...(topicMode?{topicId,controlDate}:{}),testSelections:topicMode?topicTests.map(t=>({resourceTestId:t.id,expectedRevision:t.revision})):[]};
  const signature=JSON.stringify(payload);if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
  let input:AssignmentInput;try{input=parseAssignmentInput({...payload,requestId:retry.current.id});}catch{setError('Ödev bilgilerini, tarihleri ve hedefi kontrol edin.');return;}
  setError('');
  await deliver({names:deliveryRecipients.map(r=>r.name),send:async signal=>{
   const result=parseAssignmentResult(await post('teacher-school-assignment-create',level,input,signal),level,input);
   return ()=>{retry.current=null;onSaved(result.studentCount,students.length-result.studentCount);};
  }});
 };
 if(paused)return null;
 if(recovery)return recovery;
 return <form onSubmit={e=>{e.preventDefault();void submit();}} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3" aria-busy={busy}>
  {(!student||(student.individuallyAssigned&&student.className))&&<fieldset disabled={busy}>
   <legend className="mb-2 text-sm font-semibold text-slate-900">Kime ödev verilecek?</legend>
   <div className="grid grid-cols-2 gap-2">
    {(['CLASS','STUDENT'] as const).map(value=><label key={value} className={'flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 py-3 text-sm font-medium '+(scope===value?'border-blue-700 bg-blue-50 text-blue-950':'border-slate-200 text-slate-700')}>
     <input type="radio" name="recipient" checked={scope===value} onChange={()=>{setScope(value);chooseTarget('');}}/>
     {value==='CLASS'?'Sınıf':'Özel öğrenci (bireysel)'}
    </label>)}
   </div>
  </fieldset>}
  {error&&<p role="alert" className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>}
  {!choices?<p role="status" className="text-sm text-slate-500">Yetkili seçenekler yükleniyor…</p>:
   <label className="block text-sm font-medium">{individual?'Öğrenci':'Sınıf'} ve ders<select required disabled={busy} value={targetKey} onChange={e=>chooseTarget(e.target.value)} className={field}>
    <option value="">{individual?'Öğrenci seçiniz':'Sınıf seçiniz'}</option>{targets.map(c=><option key={assignmentTargetKey(c)} value={assignmentTargetKey(c)}>{c.name} · {c.subjectName}</option>)}
   </select></label>}
  {choices&&!targets.length&&<p role="status">Bu kademede uygun {individual?'öğrenci':'sınıf'} bulunamadı.</p>}
  {target&&<>
  <fieldset disabled={busy} className="min-w-0 space-y-2">
   <legend className="text-sm font-semibold text-slate-900">Hızlı ödev seçimi</legend>
   <div className="flex flex-wrap gap-2">
    {shortcuts.filter(([value])=>value==='TEST_TARGET'||value==='PAGE_TARGET'||(!student&&!individual)).map(([value,label])=>
     <button type="button" key={value} aria-pressed={kind===value}
      disabled={value==='TEST_TARGET'&&choice?.canAssignTests===false} onClick={()=>chooseKind(value)}
      className="min-h-11 rounded-lg border px-3 py-2 text-sm font-medium aria-pressed:bg-blue-900 aria-pressed:text-white disabled:opacity-50">{label}</button>)}
   </div>
   <p className="text-xs leading-5 text-slate-600">Tür değiştirirken taslaklar bu formda korunur. Sınıf, öğrenci veya ders değişince önceki seçimleri kontrol edin.</p>
  </fieldset>
  {!topicMode&&<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
   <strong>{{PAGE_TARGET:'Sayfa aralığı',FREE_TASK:'Serbest ödev',QUESTION_TARGET:'Soru hedefi',DURATION_TARGET:'Süre hedefi',TEST_TARGET:''}[kind]}</strong>
   <button type="button" className="text-blue-800 underline" disabled={busy||choice?.canAssignTests===false} onClick={()=>chooseKind('TEST_TARGET')}>Konu ve testlere dön</button>
  </div>}
  {!options?<p role="status" className="text-sm text-slate-500">Yetkili öğrenciler ve kaynaklar doğrulanıyor…</p>:<>
   {!student&&target.recipientType==='CLASS'&&<section className="space-y-2">
    <label className="block text-sm font-medium">Öğrenci kapsamı<select className={field} disabled={busy} value={selectionMode}
      onChange={e=>{setSelectionMode(e.target.value as 'ALL'|'SELECTED');setSelectedStudents([]);resetTopic();}}>
      <option value="ALL">Tüm aktif sınıf</option><option value="SELECTED">Seçili öğrenciler</option></select></label>
    {selectionMode==='SELECTED'&&<div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
      {options.recipients.map(r=><label key={r.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" disabled={busy}
        checked={selectedStudents.includes(r.id)} onChange={e=>{const checked=e.currentTarget.checked;resetTopic();setSelectedStudents(prev=>checked?[...prev,r.id]:prev.filter(id=>id!==r.id));}}/>{r.name}</label>)}
    </div>}
   </section>}
   {choice?.canAssignTests===false&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{testBranchNotice} Diğer ödev seçeneklerini kullanabilirsiniz.</p>}
   {staleSelection?<div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
    Alıcı listesi değişti. Öğrencileri yeniden seçin.
    <button type="button" className="ml-2 underline" disabled={busy} onClick={()=>{setSelectedStudents([]);resetTopic();}}>Seçimi temizle</button>
   </div>:!student&&recipients.length>0?<details className="rounded-lg border bg-slate-50 p-3 text-sm">
    <summary className="cursor-pointer font-medium text-blue-900">{hasCoverage?'Seçilen öğrenciler':'Alıcıları kontrol et'} ({recipients.length})</summary>
    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto [overflow-wrap:anywhere]">
     {recipients.map(r=><li key={r.id}>{r.name}</li>)}
    </ul>
   </details>:!student&&subset?<p role="status" className="text-sm text-slate-600">En az bir öğrenci seçin.</p>:null}
   {needsBook&&!blockedTest&&<label className="block text-sm font-medium">Kitap<AssignmentBookSelect books={options.books} selectedIds={subset?selectedStudents:undefined} required value={resource} onChange={e=>chooseBook(e.target.value)} disabled={busy} className={field}/>{!options.books.length&&<span className="text-xs text-amber-800">Atanmış kitap bulunamadı.</span>}</label>}
   {kind==='PAGE_TARGET'&&book&&<div className="grid grid-cols-2 gap-3">
    <label className="text-sm font-medium">İlk sayfa<input className={field} type="number" required min={book.startPage??1} max={book.endPage??undefined} value={lo} disabled={busy} onChange={e=>setLo(e.target.value)}/></label>
    <label className="text-sm font-medium">Son sayfa<input className={field} type="number" required min={lo||book.startPage||1} max={book.endPage??undefined} value={hi} disabled={busy} onChange={e=>setHi(e.target.value)}/></label>
    <p className="col-span-2 text-xs text-slate-500">Ortak sayfa aralığı: {book.startPage??'—'}–{book.endPage??'—'}</p>
   </div>}
   {topicMode&&!blockedTest&&book&&<section className="space-y-2" aria-label="Konu ve testleri">
    {subset&&!selectedStudents.length?<p>Önce öğrenci seçin.</p>:coverageMissing?<p role="alert">Öğrenci bazlı test bilgisi alınamadı. Seçenekleri yenileyin.</p>:topics===undefined?<p role="alert" className="text-sm text-amber-800">Konu ödevi seçenekleri alınamadı. Seçenekleri yenileyin.</p>:
     topics.length===0?<p className="text-sm text-slate-700">Bu kitapta konu bulunmuyor.</p>:<>
      <label className="block text-sm font-medium">Konu<select required className={field} value={topicId} disabled={busy}
       onChange={e=>{const id=e.target.value;setTopicId(id);const eligible=getAssignableTopicTests(topics?.find(t=>t.id===id));setSelected(eligible.length<=MAX_ASSIGNMENT_TESTS?eligible.map(t=>t.id):[]);setError('');}}>
       <option value="">Konu seçiniz</option>
       {topics.map(t=><option key={t.id} value={t.id} disabled={t.assigned||!t.tests.length}>
        {t.unitName?`${t.unitName} · `:''}{t.name}{!t.tests.length?' · Test yok':t.assigned?' · Verildi':t.tests.some(test=>test.remaining!==undefined&&test.remaining<(subset?selectedStudents.length:options.recipients.length))?' · Kısmen verildi':' · Verilmedi'}
       </option>)}
      </select></label>
      {topic&&!topic.assigned&&<div className="rounded-lg border border-slate-200 p-3 text-sm">
       {topic.tests.length>0?<><p role="status" className="font-semibold text-blue-900">Seçilen {topicTests.length} test · {topicTests.reduce((sum,t)=>sum+t.questions,0)} soru</p>
        <p className="my-1 text-slate-600">{individual?'Daha önce verilen testler seçilemez.':'Her öğrenciye yalnızca daha önce almadığı testler verilir.'}</p>
        {missingByStudent.size>0&&<details className="my-2">
         <summary className="cursor-pointer text-blue-900">Öğrenci bazında eksik testler</summary>
         <ul className="mt-2 max-h-48 overflow-auto">
          {recipients.map(r=><li key={r.id}>{r.name} · {missingByStudent.has(r.id)?'Test '+missingByStudent.get(r.id)!.join(', '):'Yeni test yok'}</li>)}
         </ul>
        </details>}
        <div className="flex flex-wrap gap-3">
         <button type="button" className="py-2 text-blue-800 disabled:opacity-50" disabled={busy||available.length>MAX_ASSIGNMENT_TESTS} onClick={()=>setSelected(available.map(t=>t.id))}>Tüm uygun testleri seç</button>
         <button type="button" className="py-2 text-blue-800" disabled={busy} onClick={()=>setSelected([])}>Seçimi temizle</button>
        </div>
        <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
         {topic.tests.map(t=><li key={t.id}>
          <label className="flex flex-wrap items-center gap-2 py-3">
           <input type="checkbox" checked={selected.includes(t.id)} disabled={busy||t.remaining===0||(!selected.includes(t.id)&&selected.length>=MAX_ASSIGNMENT_TESTS)}
            onChange={e=>{const checked=e.currentTarget.checked;setSelected(prev=>checked?[...prev,t.id]:prev.filter(id=>id!==t.id));}}/>
           Test {t.number} · {t.questions} soru
           <span className="text-slate-600">{t.remaining===0?'Verildi':!individual&&t.remaining!==undefined? t.remaining+' öğrenciye verilecek':''}</span>
          </label>
         </li>)}
        </ul>
        {available.length>MAX_ASSIGNMENT_TESTS&&<p>Bir ödevde en fazla {MAX_ASSIGNMENT_TESTS} test seçebilirsiniz.</p>}
       </>:<p>Bu konuda yayımlanmış test bulunmuyor.</p>}
      </div>}
     </>}
   </section>}

   {(kind==='QUESTION_TARGET'||kind==='DURATION_TARGET')&&<label className="block text-sm font-medium">{kind==='QUESTION_TARGET'?'Soru sayısı':'Dakika'}<input required className={field} type="number" min={1} max={kind==='QUESTION_TARGET'?10000:1440} value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/></label>}
  </>}
  {(!topicMode||topic)&&<>
   {!topicMode&&<label className="block text-sm font-medium">Açıklama<textarea className={field} required={kind==='FREE_TASK'} maxLength={500} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} rows={2}/></label>}
   <div className={'grid gap-3 '+(topicMode?'sm:grid-cols-3':'sm:grid-cols-2')}>
    <label className="min-w-0 text-sm font-medium">Başlangıç<input required className={field} type="date" value={startDate} onChange={e=>{setStartDate(e.target.value);if(e.target.value>dueDate)setDueDate(e.target.value);}} disabled={busy}/></label>
    <label className="min-w-0 text-sm font-medium">Teslim<input required className={field} type="date" min={startDate} value={dueDate} onChange={e=>setDueDate(e.target.value)} disabled={busy}/></label>
    {topicMode&&<label className="min-w-0 text-sm font-medium">Kontrol<input required className={field} type="date" min={dueDate} value={controlDate} onChange={e=>setControl(e.target.value)} disabled={busy}/></label>}
   </div>
  </>}
  </>}
  {error&&<button type="button" disabled={busy} onClick={()=>{chooseBook('');setVersion(v=>v+1);}} className="text-sm text-blue-800 underline">Tekrar dene</button>}
  {choice&&options&&!staleSelection&&!blockedTest&&(!topicMode||topic)&&
   <section aria-label="Gönderim özeti" aria-live="polite" aria-atomic="true"
    className="min-w-0 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <h3 className="font-semibold">Gönderim özeti</h3>
     <strong className="rounded-lg bg-white px-2 py-1 tabular-nums">
      {deliveryRecipients.length} öğrenci
     </strong>
    </div>
    <p className="mt-1 font-medium">{SCHOOL_LEVEL_LABELS[level]} · {individual?'Bireysel · ':''}{choice.name}{individual&&student?.className?' · '+student.className:''} · {choice.subjectName}</p>
    {!individual&&<p className="text-xs">{subset?'Seçili öğrenciler':'Tüm aktif sınıf'}{student?' · '+student.name:''}</p>}
    {hasCoverage&&deliveryRecipients.length<recipients.length&&
     <p className="mt-1">{recipients.length-deliveryRecipients.length} öğrenci seçili testlerin tümünü daha önce aldı.</p>}
    {topicMode&&topicTests.length>0&&!individual&&!hasCoverage&&<p className="mt-1">Seçilen öğrenci sayısı gösteriliyor. Yeni test alacakların kesin sayısı doğrulanamadı.</p>}
    {invalidTests&&<p className="mt-1 font-medium">Uygun bir test seçin.</p>}
    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-2 border-t border-blue-200 pt-2 tabular-nums">
     <div><dt className="text-xs">Başlangıç</dt><dd>{dateLabel(startDate)}</dd></div>
     <div><dt className="text-xs">Teslim</dt><dd>{dateLabel(dueDate)}</dd></div>
     {topicMode&&<div><dt className="text-xs">Kontrol</dt><dd>{dateLabel(controlDate)}</dd></div>}
    </dl>
   </section>}
  <div className="flex flex-wrap justify-end gap-2">
   <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Vazgeç</button>
   <button type="submit" disabled={busy||blockedTest||!options||!target||noRecipients||(needsBook&&!book)||invalidTests} className="rounded-lg bg-blue-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy?'Kaydediliyor…':'Ödevi ver'}</button>
  </div>
  <details className="border-t pt-3 text-sm">
   <summary className="cursor-pointer font-medium text-slate-700">Diğer ödev seçenekleri</summary>
   <div className="mt-3 flex flex-wrap gap-2">
    {target&&<button type="button" className="rounded-lg border p-2" disabled={busy} onClick={()=>chooseKind('PAGE_TARGET')}>Sayfa aralığı</button>}
    {!student&&target&&!individual&&(['FREE_TASK','QUESTION_TARGET','DURATION_TARGET'] as const).map(k=><button type="button" className="rounded-lg border p-2" key={k} disabled={busy} onClick={()=>chooseKind(k)}>{{FREE_TASK:'Serbest ödev',QUESTION_TARGET:'Soru hedefi',DURATION_TARGET:'Süre hedefi'}[k]}</button>)}
    {onIndividual&&<button type="button" className="rounded-lg border p-2" disabled={busy} onClick={onIndividual}>Kitapsız bireysel ödev</button>}
    {onPackage&&<button type="button" className="rounded-lg border p-2" disabled={busy} onClick={onPackage}>Ödev paketi</button>}
   </div>
   {topicMode&&target&&<label className="mt-3 block">Açıklama (isteğe bağlı)<textarea className={field} maxLength={500} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} rows={2}/></label>}
  </details>
 </form>;
}
