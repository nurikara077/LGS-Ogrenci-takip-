import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Pencil,Trash2} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {parseHomeworkManagement,parseManagementInput,parseManagementResult,type HomeworkManagement,type ManagementInput} from '../../utils/teacherSchoolHomeworkManagement';

type Post=(action:string,level:SchoolLevel,data:unknown,signal:AbortSignal)=>Promise<unknown>;
const field='mt-1 block w-full rounded-lg border border-slate-300 p-2';
export function TeacherSchoolHomeworkManagement({level,taskId,post,onBusy,onClose,onSaved}:{key?:string;level:SchoolLevel;taskId:string;post:Post;onBusy:(busy:boolean)=>void;onClose:()=>void;onSaved:(count:number,operation:'EDIT'|'DELETE')=>void}){
 const [detail,setDetail]=useState<HomeworkManagement|null>(null);
 const [revision,setRevision]=useState(0);const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);const [editing,setEditing]=useState(false);const [confirmDelete,setConfirmDelete]=useState(false);
 const [title,setTitle]=useState('');const [start,setStart]=useState('');const [due,setDue]=useState('');
 const [questions,setQuestions]=useState('');const [minutes,setMinutes]=useState('');const [lo,setLo]=useState('');const [hi,setHi]=useState('');
 const write=useRef<AbortController|null>(null);
 const refresh=()=>{setDetail(null);setEditing(false);setConfirmDelete(false);setError('');setRevision(n=>n+1);};
 useEffect(()=>{
  const c=new AbortController();
  void post('teacher-school-homework-management',level,{taskId},c.signal).then(raw=>{
   const d=parseHomeworkManagement(raw,level,taskId);
   if(c.signal.aborted)return;
   setDetail(d);setTitle(d.title??'');setStart(d.taskDate);setDue(d.dueDate);
   setQuestions(d.targetQuestions===null?'':String(d.targetQuestions));setMinutes(d.targetMinutes===null?'':String(d.targetMinutes));
   setLo(d.startPage===null?'':String(d.startPage));setHi(d.endPage===null?'':String(d.endPage));
  }).catch(()=>{if(!c.signal.aborted){setDetail(null);setError('Ödev kapsamı veya ayrıntıları doğrulanamadı.');}});
  return()=>c.abort();
 },[level,taskId,post,revision]);
 useEffect(()=>{
  if(!detail||busy||editing||confirmDelete)return;
  const check=()=>{if(document.visibilityState!=='hidden'&&!write.current)refresh();};
  const timer=window.setInterval(check,30000);window.addEventListener('focus',check);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};
 },[detail,busy,editing,confirmDelete]);
 useEffect(()=>()=>{write.current?.abort();},[]);
 const submit=async (operation:'EDIT'|'DELETE')=>{
  if(!detail?.token||write.current||busy||(operation==='EDIT'&&!detail.canEdit)||(operation==='DELETE'&&(!detail.canDelete||!confirmDelete)))return;
  let input:ManagementInput;
  try{
   const base={taskId,token:detail.token,operation};
   input=parseManagementInput(operation==='DELETE'?base:{...base,title:title.trim()||null,taskDate:start,dueDate:due,
    targetQuestions:detail.taskType==='QUESTION_TARGET'?Number(questions):detail.targetQuestions,
    targetMinutes:detail.taskType==='DURATION_TARGET'?Number(minutes):detail.targetMinutes,
    startPage:detail.taskType==='PAGE_TARGET'?Number(lo):detail.startPage,endPage:detail.taskType==='PAGE_TARGET'?Number(hi):detail.endPage});
  }catch{setError('Ödev bilgilerini ve tarihleri kontrol edin.');return;}
  const c=new AbortController();write.current=c;setBusy(true);onBusy(true);setError('');
  try{
   const result=parseManagementResult(await post('teacher-school-homework-manage',level,input,c.signal),level,input);
   if(result.affectedCount!==detail.groupCount)throw new Error('İşlem kapsamı doğrulanamadı.');
   if(!c.signal.aborted)onSaved(result.affectedCount,operation);
  }catch(e){if(!c.signal.aborted){setError(e instanceof Error?e.message:'İşlem doğrulanamadı.');setDetail(null);setEditing(false);setConfirmDelete(false);}}
  finally{write.current=null;if(!c.signal.aborted){setBusy(false);onBusy(false);}}
 };
 const panel=useRef<HTMLElement>(null);
 useLayoutEffect(()=>{
  panel.current?.focus({preventScroll:true});
  panel.current?.scrollIntoView({block:'start',behavior:'instant'});
 },[taskId]);
 return <section ref={panel} tabIndex={-1} style={{scrollMarginTop:96}} aria-label="Ödev kontrolü ve yönetimi" aria-busy={busy||!detail&&!error} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
  <div className="flex flex-wrap justify-between gap-2 items-center"><h3 className="text-lg font-bold text-slate-900">Ödev kontrolü ve yönetimi</h3>
   <div className="flex gap-2"><button type="button" disabled={busy} onClick={refresh} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Yenile</button>
   <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Kapat</button></div></div>
  {error&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  {!detail&&!error&&<p role="status" className="text-sm text-slate-500">Ödev ve çalışma kayıtları doğrulanıyor…</p>}
  {detail&&<>
   <div><p className="font-semibold text-slate-900">{detail.title||'Ödev ayrıntısı'}</p>
   <p className="text-sm text-slate-600">{detail.isClass?(detail.className??'Sınıf')+' · '+(detail.groupCount||'Doğrulanamadı')+' kayıt': 'Bireysel ödev'} · Son tarih: {detail.dueDate}</p></div>
   <div className="grid grid-cols-3 gap-2">
    {[{label:'Çalışma kaydı',value:detail.studyCount},{label:'Çözülen soru',value:detail.studyQuestions},{label:'Süre (dk)',value:detail.studyMinutes}].map(x=><div key={x.label} className="rounded-lg bg-slate-50 p-3"><span className="block text-xs text-slate-500">{x.label}</span><strong className="text-lg text-slate-900">{x.value}</strong></div>)}
   </div>
   {detail.tests.length>0&&<div className="space-y-2"><h4 className="text-sm font-semibold text-slate-800">Seçilen öğrencinin testleri ({detail.tests.filter(t=>t.completed).length}/{detail.tests.length})</h4>
    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
     {detail.tests.map(t=><div key={t.id} className="flex flex-wrap justify-between items-center gap-2 p-3 text-sm">
       <div><div className="font-medium text-slate-900">{t.topicName} · Test {t.testNumber}</div><span className="text-xs text-slate-500">{t.questionCount} soru</span></div>
       <div className="text-right"><span className={t.completed?'text-emerald-700':'text-slate-500'}>{t.completed?'Tamamlandı':'Bekliyor'}</span>
        {t.correct!==null&&<p className="text-xs text-slate-600">{t.correct} doğru · {t.incorrect} yanlış · {t.blank} boş</p>}</div>
     </div>)}
    </div>
   </div>}
   {detail.lockReason&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{detail.lockReason}</p>}
   {detail.isClass&&detail.groupCount>0&&(detail.canEdit||detail.canDelete)&&<p className="text-sm text-slate-600">İşlem yalnızca uygun {detail.groupCount} kaydı etkiler. Başlanmış ve tamamlanmış ödevler ile sınıftan ayrılan öğrencilerin kayıtları korunur.</p>}
   {!editing&&!confirmDelete&&<div className="flex flex-wrap gap-2">
    {detail.canEdit&&<button type="button" disabled={busy} onClick={()=>setEditing(true)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm flex items-center gap-2"><Pencil className="h-4 w-4"/> Düzenle</button>}
    {detail.canDelete&&<button type="button" disabled={busy} onClick={()=>setConfirmDelete(true)} className="rounded-lg border border-red-200 text-red-700 px-3 py-2 text-sm flex items-center gap-2"><Trash2 className="h-4 w-4"/> {detail.isClass?'Uygun kayıtları toplu sil':'Sil'}</button>}
   </div>}
   {editing&&detail.canEdit&&<form onSubmit={e=>{e.preventDefault();void submit('EDIT');}} className="space-y-3 border-t border-slate-200 pt-3">
    <label className="block text-sm font-medium">Açıklama<textarea className={field} required={detail.taskType==='FREE_TASK'} maxLength={500} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">Başlangıç<input required type="date" className={field} disabled={busy} value={start} onChange={e=>{setStart(e.target.value);if(e.target.value>due)setDue(e.target.value);}}/></label>
     <label className="text-sm font-medium">Son tarih<input required type="date" min={start} className={field} disabled={busy} value={due} onChange={e=>setDue(e.target.value)}/></label></div>
    {detail.taskType==='QUESTION_TARGET'&&<label className="block text-sm font-medium">Soru sayısı<input required type="number" min={1} max={10000} className={field} disabled={busy} value={questions} onChange={e=>setQuestions(e.target.value)}/></label>}
    {detail.taskType==='DURATION_TARGET'&&<label className="block text-sm font-medium">Dakika<input required type="number" min={1} max={1440} className={field} disabled={busy} value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}
    {detail.taskType==='PAGE_TARGET'&&<div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">İlk sayfa<input required type="number" min={1} className={field} disabled={busy} value={lo} onChange={e=>setLo(e.target.value)}/></label><label className="text-sm font-medium">Son sayfa<input required type="number" min={lo||1} className={field} disabled={busy} value={hi} onChange={e=>setHi(e.target.value)}/></label></div>}
    {detail.taskType==='TEST_TARGET'&&<p className="text-xs text-slate-500">Mevcut test listesi ve soru sayıları korunacak.</p>}
    <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={()=>setEditing(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Vazgeç</button>
     <button type="submit" disabled={busy} className="rounded-lg bg-blue-900 px-4 py-2 text-sm text-white">{busy?'Kaydediliyor…':'Değişikliği kaydet'}</button></div>
   </form>}
   {confirmDelete&&detail.canDelete&&<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-3">
    <p className="text-sm text-red-900">{detail.isClass?(detail.className??'Sınıf')+' · ':''}{detail.groupCount} başlanmamış ödev kaydı silinecek. Öğrenci çalışma kayıtlarına dokunulmayacak. Devam edilsin mi?</p>
    <div className="flex gap-2 justify-end"><button type="button" disabled={busy} onClick={()=>setConfirmDelete(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">Vazgeç</button>
     <button type="button" disabled={busy} onClick={()=>void submit('DELETE')} className="rounded-lg bg-red-700 px-3 py-2 text-white text-sm">{busy?'Siliniyor…':'Silmeyi onayla'}</button></div>
   </div>}
  </>}
 </section>;
}
