import React,{useEffect,useState} from 'react';
import {StudentBookPages} from './StudentBookPages';
import {BookOpen,ChevronLeft,RefreshCw} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {parseResourceList,parseResourceDetail,assignedPageProgress,type ResourceList,type ResourceDetail} from '../../utils/teacherSchoolResources';
async function loadResources(level:SchoolLevel,resourceId:string|null,signal:AbortSignal){
 const r=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'teacher-school-resource-preview',educationLevel:level,data:{resourceId}})});
 if(!r.ok)throw new Error('Kaynak yetkisi doğrulanamadı.');
 const x=await r.json();if(x?.success!==true)throw new Error('Kaynak yetkisi doğrulanamadı.');return x.data as unknown;
}
const range=(a:number|null,b:number|null)=>a&&b&&b>=a?`s. ${a}–${b}`:'Sayfa aralığı tanımlı değil';
export function TeacherSchoolResources({level}:{key?:SchoolLevel;level:SchoolLevel}){
 const [list,setList]=useState<ResourceList|null>(null),[selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<ResourceDetail|null>(null);
 const [version,setVersion]=useState(0),[err,setErr]=useState(''),[query,setQuery]=useState(''),[subject,setSubject]=useState('ALL');
 const [tab,setTab]=useState<'catalog'|'students'>('catalog'),[detailQuery,setDetailQuery]=useState('');
 // Retain only the expanded page windows across periodic data reloads.
 const [windows,setWindows]=useState(new Map<string,number>());
 function showPages(key:string,position:number|undefined){
  setWindows(current=>{
   const next=new Map(current);
   if(position===undefined)next.delete(key);else next.set(key,position);
   return next;
  });
 }
 const reload=()=>{setList(null);setDetail(null);setErr('');setVersion(v=>v+1);};
 useEffect(()=>{
  const c=new AbortController();
  void loadResources(level,null,c.signal).then(raw=>{if(c.signal.aborted)return;const x=parseResourceList(raw,level);setList(x);if(selected&&!x.resources.some(b=>b.id===selected)){setSelected(null);setDetail(null);setErr('Bu kitap artık erişim kapsamınızda değil.');}})
   .catch(()=>{if(!c.signal.aborted){setList(null);setDetail(null);setSelected(null);setErr('Kaynak listesi doğrulanamadı.');}});
  return()=>c.abort();
 },[level,version]); 
 useEffect(()=>{
  setDetail(null);if(!selected||!list?.resources.some(b=>b.id===selected))return;
  const c=new AbortController();
  void loadResources(level,selected,c.signal).then(raw=>{if(!c.signal.aborted)setDetail(parseResourceDetail(raw,level,selected));})
   .catch(()=>{if(!c.signal.aborted){setDetail(null);setErr('Kitap ayrıntısı veya güncel yetki doğrulanamadı.');}});
  return()=>c.abort();
 },[level,selected,list]);
 useEffect(()=>{
  const check=()=>{if(document.visibilityState!=='hidden')reload();};
  const timer=window.setInterval(check,30000);window.addEventListener('focus',check);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};
 },[level]);
 const book=list?.resources.find(b=>b.id===selected);
 const norm=(s:string)=>s.toLocaleLowerCase('tr-TR');
 const filtered=(list?.resources??[]).filter(b=>(subject==='ALL'||b.subjectName===subject)&&norm([b.name,b.publisher,b.subjectName].join(' ')).includes(norm(query.trim())));
 const studentRows=detail?.students.filter(s=>norm([s.name,s.className].join(' ')).includes(norm(detailQuery.trim())))??[];
 const testRows=detail?.tests.filter(t=>norm([t.unitName,t.topicName,'Test '+t.number].join(' ')).includes(norm(detailQuery.trim())))??[];
 return <section className="space-y-4" aria-label="Kaynaklarım">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900">Kaynaklarım</h2><p className="text-sm text-slate-500">{list?.resourceCount??'—'} atanmış kaynak</p></div>
   <button type="button" onClick={reload} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><RefreshCw className="h-4 w-4"/> Yenile</button></header>
  {err&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
  {!list&&!err&&<p role="status" className="rounded-xl bg-white p-5">Kaynaklar doğrulanıyor…</p>}
  {list&&(!book?<section className="rounded-xl bg-white border border-slate-200 p-4">
   <div className="flex flex-wrap gap-2"><input aria-label="Kitap ara" type="search" placeholder="Kitap veya yayınevi ara" value={query} onChange={e=>setQuery(e.target.value)} className="flex-1 min-w-40 rounded-lg border p-2 text-sm"/>
   <select aria-label="Ders filtresi" value={subject} onChange={e=>setSubject(e.target.value)} className="rounded-lg border p-2 text-sm"><option value="ALL">Tüm dersler</option>{[...new Set<string>(list.resources.map(b=>b.subjectName))].sort((a,b)=>a.localeCompare(b,'tr')).map(s=><option key={s}>{s}</option>)}</select></div>
   {list.resourceCount>list.resources.length&&<p className="mt-2 text-xs text-amber-800">İlk {list.resources.length} kaynak gösteriliyor.</p>}
   <div className="mt-3 divide-y divide-slate-100">{filtered.map(b=><button key={b.id} type="button" onClick={()=>{setWindows(new Map());setSelected(b.id);setTab('catalog');setDetailQuery('');setErr('');}} className="flex w-full text-left items-center gap-3 py-3">
    <span className="rounded-lg bg-blue-50 p-3 text-blue-900"><BookOpen className="h-5 w-5"/></span><span className="flex-1"><strong className="block text-slate-900">{b.name}</strong><span className="text-xs text-slate-600">{b.publisher?b.publisher+' · ':''}{b.subjectName} · {b.gradeLevel}. sınıf</span><span className="block text-xs text-slate-500">{b.classCount} sınıf · {b.studentCount} öğrenci</span></span>
    <span className="text-sm text-blue-900">İncele →</span></button>)}
    {!filtered.length&&<p className="text-sm text-slate-500 py-6 text-center">Bu kapsamda atanmış kitap bulunamadı.</p>}
   </div></section>:<section className="rounded-xl border bg-white border-slate-200 p-4 space-y-4">
     <button type="button" onClick={()=>{setSelected(null);setDetail(null);setErr('');}} className="inline-flex items-center gap-2 text-sm text-blue-900"><ChevronLeft className="h-4 w-4"/> Kitap listesi</button>
     {detail&&<><div><h3 className="font-bold text-xl">{book.name}</h3><p className="text-sm text-slate-600">{book.subjectName} · {book.gradeLevel}. sınıf · {book.publisher??'Yayınevi belirtilmemiş'} · {book.totalPages??'—'} sayfa</p><p className="text-sm text-slate-500">{range(book.startPage,book.endPage)}</p></div>
     <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[{label:'Konu',n:detail.topicCount},{label:'Yayımlı test',n:detail.testCount},{label:'Katalog sorusu',n:detail.questionCount},{label:'Öğrenci',n:detail.studentCount}].map(i=><div key={i.label} className="rounded-lg bg-slate-50 p-3"><span className="text-xs text-slate-500 block">{i.label}</span><strong className="text-xl">{i.n}</strong></div>)}</div>
     <div className="flex gap-2 flex-wrap"><button type="button" onClick={()=>{setTab('catalog');setDetailQuery('');}} aria-pressed={tab==='catalog'} className={`rounded-lg px-3 py-2 text-sm ${tab==='catalog'?'bg-slate-900 text-white':'bg-slate-100'}`}>Konu ve testler</button>
       <button type="button" onClick={()=>{setTab('students');setDetailQuery('');}} aria-pressed={tab==='students'} className={`rounded-lg px-3 py-2 text-sm ${tab==='students'?'bg-slate-900 text-white':'bg-slate-100'}`}>Atamalar ve ilerleme</button></div>
     <input type="search" aria-label={tab==='catalog'?'Test ara':'Öğrenci ara'} value={detailQuery} onChange={e=>setDetailQuery(e.target.value)} placeholder={tab==='catalog'?'Konu veya test ara':'Öğrenci veya sınıf ara'} className="w-full rounded-lg border p-2 text-sm"/>
     {tab==='catalog'?<><h4 className="font-semibold">Konular ({detail.topicCount})</h4>
     <div className="divide-y max-h-56 overflow-auto">{detail.topics.filter(t=>norm([t.unitName,t.name].join(' ')).includes(norm(detailQuery.trim()))).map(t=><div key={t.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{t.unitName? t.unitName+' · ':''}{t.name}</span><span className="text-slate-500">{range(t.startPage,t.endPage)}</span></div>)}</div>
     <h4 className="font-semibold">Yayımlanmış testler ({detail.testCount})</h4><div className="divide-y max-h-80 overflow-auto">{testRows.map(t=><div key={t.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{t.topicName} · Test {t.number}</span><span className="text-slate-600">{t.questions} soru · {range(t.startPage,t.endPage)}</span></div>)}{!testRows.length&&<p className="text-sm text-slate-500">Görüntülenecek test yok.</p>}</div>
     {detail.topicCount>detail.topics.length||detail.testCount>detail.tests.length?<p className="text-xs text-amber-800">Konu/test listesi ilk kayıtlarla sınırlı.</p>:null}</>:<>
       <h4 className="font-semibold">Atanmış sınıflar ({detail.classCount})</h4><p className="text-sm text-slate-600">{detail.classes.map(c=>c.name).join(' · ')||'Sınıf ataması yok'}</p>
       <h4 className="font-semibold">Öğrenci ilerlemesi</h4>
       <div className="space-y-2">{studentRows.map(s=>{const {completed,total,percent:pct}=assignedPageProgress(s);
       const windowKey=JSON.stringify([level,book.id,s.id,s.startPage,s.endPage]);
       return <article key={s.id} className="rounded-lg border border-slate-200 p-3 space-y-2"><div className="flex justify-between gap-2 flex-wrap"><strong>{s.name}</strong><span className="text-sm text-slate-600">{s.className??'Bireysel'} · {s.source==='CLASS'?'Sınıf ataması':'Öğrenci ataması'}</span></div>
       <p className="text-xs text-slate-500">Atanan kapsam: {range(s.startPage,s.endPage)}</p>
       <div className="flex justify-between text-sm"><span>Atanan sayfalar: {total===null?'—':completed+'/'+total+' sayfa'}</span><strong>{pct===null?'—':`% ${pct.toLocaleString('tr-TR')}`}</strong></div>
       {pct!==null&&<div className="bg-slate-100 rounded-full h-2 overflow-hidden"><div className="bg-emerald-600 h-full" style={{width:`${pct}%`}}/></div>}
       <div className="grid grid-cols-2 sm:grid-cols-4 text-sm gap-2"><span>Kitabın tamamı: {s.completedPages}/{book.totalPages??'—'} sayfa</span><span>{s.completedTests}/{detail.testCount} test</span><span>{s.completedHomework}/{s.homeworkCount} ödev</span><span>{s.questions} soru · {s.minutes} dk</span></div>
       <StudentBookPages student={s} position={windows.get(windowKey)} onPosition={value=>showPages(windowKey,value)}/>
       </article>})}
       {!studentRows.length&&<p className="text-sm text-slate-500">Gösterilecek öğrenci bulunamadı.</p>}</div>
       {detail.studentCount>detail.students.length&&<p className="text-xs text-amber-800">İlk {detail.students.length} öğrenci gösteriliyor.</p>}
     </>}</>}
     {!detail&&!err&&<p role="status">Kitap bilgileri doğrulanıyor…</p>}
   </section>)}
 </section>;
}
