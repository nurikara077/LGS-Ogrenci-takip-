import React,{useEffect,useRef,useState} from 'react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {getLocalToday} from '../../utils/dateUtils';
import {assignmentTargetKey,getAssignableTopicTests,MAX_ASSIGNMENT_TESTS,parseAssignmentChoices,parseAssignmentInput,parseAssignmentOptions,parseAssignmentResult,type AssignmentChoice,type AssignmentInput,type AssignmentKind,type AssignmentOptions,type AssignmentTarget} from '../../utils/teacherSchoolAssignment';

type Post=(action:string,level:SchoolLevel,data:unknown,signal:AbortSignal)=>Promise<unknown>;
const field='mt-1 block w-full rounded-lg border border-slate-300 p-2';
export function TeacherSchoolAssignmentForm({level,post,onBusy,onClose,onSaved}:{level:SchoolLevel;post:Post;onBusy:(v:boolean)=>void;onClose:()=>void;onSaved:(count:number)=>void}){
 const [choices,setChoices]=useState<AssignmentChoice[]|null>(null);
 const [targetKey,setTargetKey]=useState('');
 const [kind,setKind]=useState<AssignmentKind>('PAGE_TARGET');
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
 const [testQuery,setTestQuery]=useState('');
 const write=useRef<AbortController|null>(null);
 const retry=useRef<{signature:string;id:string}|null>(null);
 const choice=choices?.find(c=>assignmentTargetKey(c)===targetKey);
 const target:AssignmentTarget|null=choice?{recipientType:choice.recipientType,recipientId:choice.recipientId,teacherId:choice.teacherId,subjectId:choice.subjectId}:null;
 const needsBook=kind==='PAGE_TARGET'||kind==='TEST_TARGET';
 const classTopicMode=kind==='TEST_TARGET'&&target?.recipientType==='CLASS';
 useEffect(()=>{
  const c=new AbortController();setChoices(null);
  void post('teacher-school-assignment-options',level,{target:null,resourceId:null},c.signal).then(raw=>{if(!c.signal.aborted)setChoices(parseAssignmentChoices(raw,level));})
   .catch(()=>{if(!c.signal.aborted)setError('Ödev seçenekleri doğrulanamadı. Yenileyin.');});
  return()=>c.abort();
 },[level,post,version]);
 useEffect(()=>{
  setOptions(null);
  if(!target||busy)return;
  const c=new AbortController();
  const book=needsBook&&resource?resource:null;
  void post('teacher-school-assignment-options',level,{target,resourceId:book},c.signal).then(raw=>{
   if(c.signal.aborted)return;
   const data=parseAssignmentOptions(raw,level,target,book);setOptions(data);
  }).catch(()=>{if(!c.signal.aborted)setError('Öğrenci veya kaynak yetkisi doğrulanamadı. Yenileyin.');});
  return()=>c.abort();
 },[level,post,targetKey,choices,resource,needsBook,version]); // target derived from targetKey/choices; do not clear during pending write
 useEffect(()=>()=>{write.current?.abort();},[]);
 const book=options?.books.find(b=>b.id===resource);
 const tests=options?.tests??[];
 const topic=options?.classTopics?.find(value=>value.id===topicId);
 const available=getAssignableTopicTests(topic);
 const topicTests=available.filter(t=>selected.includes(t.id));
 const chooseTarget=(v:string)=>{
  setSelectionMode('ALL');setSelectedStudents([]);setTargetKey(v);setOptions(null);setResource('');setSelected([]);setTopicId('');setTestQuery('');setLo('');setHi('');setError('');
  setKind(choices?.find(c=>assignmentTargetKey(c)===v)?.recipientType==='CLASS'?'TEST_TARGET':'PAGE_TARGET');
 };
 const chooseKind=(v:AssignmentKind)=>{
  if(resource||needsBook!==(v==='PAGE_TARGET'||v==='TEST_TARGET'))setOptions(null);
  if(v==='TEST_TARGET'&&target?.recipientType==='CLASS'){setSelectionMode('ALL');setSelectedStudents([]);}
  setKind(v);setResource('');setSelected([]);setTopicId('');setTestQuery('');setLo('');setHi('');setAmount('');setError('');
 };
 const chooseBook=(v:string)=>{setOptions(null);setResource(v);setSelected([]);setTopicId('');setTestQuery('');setLo('');setHi('');setError('');};
 const submit=async()=>{
  if(!target||!options||busy||write.current)return;
  if(needsBook&&!book){setError('Kitap seçiniz.');return;}
  if(kind==='PAGE_TARGET'&&(!book?.startPage||!book.endPage||Number(lo)<book.startPage||Number(hi)>book.endPage)){setError('Sayfa aralığı kitabın atanmış sayfaları içinde olmalı.');return;}
  if(classTopicMode&&(!topicTests.length||topicTests.length!==selected.length)){setError('Ödev verilmemiş ve yayımlanmış testleri olan bir konu seçiniz.');return;}
  if(kind==='TEST_TARGET'&&!classTopicMode&&selected.some(id=>!tests.some(t=>t.id===id))){setError('Test seçimi güncel değil.');return;}
  const students=selectionMode==='SELECTED'?selectedStudents:options.recipients.map(x=>x.id);
  if(!students.length||students.some(id=>!options.recipients.some(r=>r.id===id))){setError('Geçerli öğrenci seçimini kontrol edin.');return;}
  const payload={target,studentIds:[...students].sort(),...(selectionMode==='SELECTED'?{selectionMode}:{}),resourceId:needsBook?resource:null,taskType:kind,title:title.trim()||null,
   taskDate:startDate,dueDate,targetQuestions:kind==='QUESTION_TARGET'?Number(amount):null,targetMinutes:kind==='DURATION_TARGET'?Number(amount):null,
   startPage:kind==='PAGE_TARGET'?Number(lo):null,endPage:kind==='PAGE_TARGET'?Number(hi):null,
   ...(classTopicMode?{topicId}:{}),testSelections:kind==='TEST_TARGET'?
    (classTopicMode?topicTests:tests.filter(t=>selected.includes(t.id))).map(t=>({resourceTestId:t.id,expectedRevision:t.revision})):[]};
  const signature=JSON.stringify(payload);if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
  let input:AssignmentInput;try{input=parseAssignmentInput({...payload,requestId:retry.current.id});}catch{setError('Ödev bilgilerini, tarihleri ve hedefi kontrol edin.');return;}
  const c=new AbortController();write.current=c;setBusy(true);onBusy(true);setError('');
  try{
   const result=parseAssignmentResult(await post('teacher-school-assignment-create',level,input,c.signal),level,input);
   if(!c.signal.aborted){retry.current=null;onSaved(result.studentCount);}
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Ödev kaydedilemedi.');}
  finally{write.current=null;if(!c.signal.aborted){setBusy(false);onBusy(false);}}
 };
 const visibleTests=tests.filter(t=>!testQuery.trim()||(`${t.topicName} Test ${t.number}`).toLocaleLowerCase('tr-TR').includes(testQuery.trim().toLocaleLowerCase('tr-TR')));
 return <form onSubmit={e=>{e.preventDefault();void submit();}} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3" aria-busy={busy}>
  <h3 className="font-bold text-slate-900">Yeni ödev ver</h3>
  {error&&<p role="alert" className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>}
  {!choices?<p role="status" className="text-sm text-slate-500">Yetkili seçenekler yükleniyor…</p>:
   <label className="block text-sm font-medium">Sınıf veya öğrenci ve ders<select required disabled={busy} value={targetKey} onChange={e=>chooseTarget(e.target.value)} className={field}>
    <option value="">Seçiniz</option>{choices.map(c=><option key={assignmentTargetKey(c)} value={assignmentTargetKey(c)}>{c.recipientType==='CLASS'?'Sınıf: ':'Öğrenci: '}{c.name} · {c.subjectName}</option>)}
   </select></label>}
  {target&&<><label className="block text-sm font-medium">Ödev türü<select value={kind} onChange={e=>chooseKind(e.target.value as AssignmentKind)} disabled={busy} className={field}>
   <option value="TEST_TARGET">{target.recipientType==='CLASS'?'Kitap konusu ve testleri':'Katalog testleri'}</option><option value="PAGE_TARGET">Kitap sayfa aralığı</option>
   {target.recipientType==='CLASS'&&<><option value="FREE_TASK">Serbest ödev</option><option value="QUESTION_TARGET">Soru hedefi</option><option value="DURATION_TARGET">Süre hedefi</option></>}
  </select></label>
  {!options?<p role="status" className="text-sm text-slate-500">Yetkili öğrenciler ve kaynaklar doğrulanıyor…</p>:<>
   {target.recipientType==='CLASS'&&!classTopicMode&&<section className="space-y-2">
    <label className="block text-sm font-medium">Öğrenci kapsamı<select className={field} disabled={busy} value={selectionMode}
      onChange={e=>{setSelectionMode(e.target.value as 'ALL'|'SELECTED');setSelectedStudents([]);}}>
      <option value="ALL">Tüm aktif sınıf</option><option value="SELECTED">Seçili öğrenciler</option></select></label>
    {selectionMode==='SELECTED'&&<div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
      {options.recipients.map(r=><label key={r.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" disabled={busy}
        checked={selectedStudents.includes(r.id)} onChange={e=>setSelectedStudents(prev=>e.target.checked?[...prev,r.id]:prev.filter(id=>id!==r.id))}/>{r.name}</label>)}
    </div>}
   </section>}
   {needsBook&&<label className="block text-sm font-medium">Atanmış kitap<select required value={resource} onChange={e=>chooseBook(e.target.value)} disabled={busy} className={field}>
    <option value="">Kitap seçiniz</option>{options.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
   </select>{!options.books.length&&<span className="text-xs text-amber-800">Bu hedefe atanmış ortak kitap bulunmuyor.</span>}</label>}
   {kind==='PAGE_TARGET'&&book&&<div className="grid grid-cols-2 gap-3">
    <label className="text-sm font-medium">İlk sayfa<input className={field} type="number" required min={book.startPage??1} max={book.endPage??undefined} value={lo} disabled={busy} onChange={e=>setLo(e.target.value)}/></label>
    <label className="text-sm font-medium">Son sayfa<input className={field} type="number" required min={lo||book.startPage||1} max={book.endPage??undefined} value={hi} disabled={busy} onChange={e=>setHi(e.target.value)}/></label>
    <p className="col-span-2 text-xs text-slate-500">Ortak sayfa aralığı: {book.startPage??'—'}–{book.endPage??'—'}</p>
   </div>}
   {classTopicMode&&book&&<section className="space-y-2" aria-label="Konu ve testleri">
    {options.classTopics===undefined?<p role="alert" className="text-sm text-amber-800">Konu ödevi seçenekleri alınamadı. Seçenekleri yenileyin.</p>:
     options.classTopics.length===0?<p className="text-sm text-slate-700">Bu kitapta konu bulunmuyor.</p>:<>
      <label className="block text-sm font-medium">Konu<select required className={field} value={topicId} disabled={busy}
       onChange={e=>{const id=e.target.value;setTopicId(id);const eligible=getAssignableTopicTests(options.classTopics?.find(t=>t.id===id));setSelected(eligible.length<=MAX_ASSIGNMENT_TESTS?eligible.map(t=>t.id):[]);setError('');}}>
       <option value="">Konu seçiniz</option>
       {options.classTopics.map(t=><option key={t.id} value={t.id} disabled={t.assigned}>
        {t.unitName?`${t.unitName} · `:''}{t.name}{t.assigned?' · Tüm öğrencilere verildi':''}
       </option>)}
      </select></label>
      {topic&&!topic.assigned&&<div className="rounded-lg border border-slate-200 p-3 text-sm">
       {topic.tests.length>0?<><p role="status" className="font-semibold text-blue-900">Seçilen {topicTests.length} test · {topicTests.reduce((sum,t)=>sum+t.questions,0)} soru</p>
        <p className="my-1 text-slate-600">Her öğrenciye yalnızca daha önce almadığı testler verilir.</p>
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
           <span className="text-slate-600">{t.remaining===0?'Tüm öğrencilere verildi':t.remaining!==undefined? t.remaining+' öğrenciye verilecek':''}</span>
          </label>
         </li>)}
        </ul>
        {available.length>MAX_ASSIGNMENT_TESTS&&<p>Bir ödevde en fazla {MAX_ASSIGNMENT_TESTS} test seçebilirsiniz.</p>}
       </>:<p>Bu konuda yayımlanmış test bulunmuyor.</p>}
      </div>}
     </>}
   </section>}
   {kind==='TEST_TARGET'&&!classTopicMode&&book&&<section className="space-y-2">
     <div className="flex flex-wrap justify-between items-center gap-2"><p className="text-sm font-medium">{selected.length} test · {tests.filter(t=>selected.includes(t.id)).reduce((sum,t)=>sum+t.questions,0)} soru</p>
      <input type="search" aria-label="Test ara" placeholder="Konu veya test ara" className="rounded-lg border border-slate-300 p-2 text-sm" value={testQuery} onChange={e=>setTestQuery(e.target.value)}/></div>
     <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
      {visibleTests.map(t=><label key={t.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" checked={selected.includes(t.id)} disabled={busy||(!selected.includes(t.id)&&selected.length>=MAX_ASSIGNMENT_TESTS)}
       onChange={e=>setSelected(prev=>e.target.checked?[...prev,t.id]:prev.filter(id=>id!==t.id))}/><span>{t.topicName} · Test {t.number} · {t.questions} soru</span></label>)}
      {!visibleTests.length&&<p className="p-3 text-sm text-slate-500">Yayınlanmış uygun test bulunamadı.</p>}
     </div>
   </section>}
   {(kind==='QUESTION_TARGET'||kind==='DURATION_TARGET')&&<label className="block text-sm font-medium">{kind==='QUESTION_TARGET'?'Soru sayısı':'Dakika'}<input required className={field} type="number" min={1} max={kind==='QUESTION_TARGET'?10000:1440} value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/></label>}
   {!classTopicMode&&<p className="text-sm text-slate-700">{selectionMode==='SELECTED'?selectedStudents.length:options.recipients.length} öğrenciye ödev verilecek{selectionMode==='ALL'&&target.recipientType==='CLASS'?' (tüm aktif sınıf).':'.'}</p>}
  </>}
  <label className="block text-sm font-medium">Açıklama<textarea className={field} required={kind==='FREE_TASK'} maxLength={500} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} rows={2}/></label>
  <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">Başlangıç<input required className={field} type="date" value={startDate} onChange={e=>{setStartDate(e.target.value);if(e.target.value>dueDate)setDueDate(e.target.value);}} disabled={busy}/></label>
  <label className="text-sm font-medium">Son tarih<input required className={field} type="date" min={startDate} value={dueDate} onChange={e=>setDueDate(e.target.value)} disabled={busy}/></label></div></>}
  <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={()=>{chooseBook('');setVersion(v=>v+1);}} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Seçenekleri yenile</button>
   <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Vazgeç</button>
   <button type="submit" disabled={busy||!options||!target||(selectionMode==='SELECTED'&&!selectedStudents.length)||(needsBook&&!book)||(kind==='TEST_TARGET'&&!(classTopicMode?topicTests.length:selected.length))} className="rounded-lg bg-blue-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy?'Kaydediliyor…':'Ödevi kaydet'}</button></div>
 </form>;
}
