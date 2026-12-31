import {BookCard} from '../common/BookCard';
import React,{useEffect,useState} from 'react';
import {StudentBookPages,BookMatrix} from './StudentBookPages';
import {ChevronLeft,RefreshCw} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {emptyBookFilters,filterBooks,catalogueProgress,parseBookCards,parseResourceDetail,assignedPageProgress,type ResourceList,type ResourceDetail} from '../../utils/teacherSchoolResources';
async function loadResources(level:SchoolLevel,resourceId:string|null,signal:AbortSignal,studentId:string|null=null){
 const r=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'teacher-school-resource-preview',educationLevel:level,data:resourceId===null?{cardsFor:studentId}:{resourceId}})});
 if(!r.ok)throw new Error('Kaynak yetkisi doğrulanamadı.');
 const x=await r.json();if(x?.success!==true)throw new Error('Kaynak yetkisi doğrulanamadı.');return x.data as unknown;
}
const range=(a:number|null,b:number|null)=>a&&b&&b>=a?`s. ${a}–${b}`:'Sayfa aralığı tanımlı değil';
function useBookFilters(list:ResourceList|null){
 const [filters,set]=useState(emptyBookFilters);
 const books=list?.resources??[];
 const filtered=filterBooks(books,filters);
 const field='mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900';
 function dropdown(key:'publisher'|'subject'|'grade'|'progress',title:string,all:string,values:string[],labels:Record<string,string>={}){
  // Keep the selection visible if the refreshed list no longer contains it.
  const options=[...new Set([...values,filters[key]].filter(Boolean))];
  if(key!=='progress')options.sort((a,b)=>a.localeCompare(b,'tr',{numeric:true}));
  return <label className="min-w-0 text-xs font-medium text-slate-700">{title}
   <select aria-label={title+' filtresi'} className={field} value={filters[key]} onChange={e=>set({...filters,[key]:e.target.value})}>
    <option value="">{all}</option>
    {options.map(value=><option key={value} value={value}>{Object.hasOwn(labels,value)?labels[value]:value}</option>)}
   </select>
  </label>;
 }
 const controls=<div className="space-y-2">
  <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
   <label className="min-w-0 text-xs font-medium text-slate-700">Kaynak
    <input aria-label="Kitap ara" type="search" placeholder="Kitap, yayınevi veya ders" className={field}
     value={filters.query} onChange={e=>set({...filters,query:e.target.value})}/>
   </label>
   {dropdown('publisher','Yayınevi','Tüm yayınevleri',books.map(b=>b.publisher?.trim()||'Yayınevi belirtilmemiş'))}
   {dropdown('subject','Ders','Tüm dersler',books.map(b=>b.subjectName))}
   {dropdown('grade','Sınıf','Tüm sınıflar',books.map(b=>String(b.gradeLevel)))}
   {dropdown('progress','Sayfa ilerlemesi','Tüm durumlar',['start','active','done','unknown'],
    {start:'Başlanmadı',active:'Devam ediyor',done:'Tamamlandı',unknown:'Hesaplanamadı'})}
   <button type="button" onClick={()=>set(emptyBookFilters)} className="self-end rounded-lg border px-2 py-2 text-sm font-semibold text-blue-900">Filtreleri temizle</button>
  </div>
  {books.length>0&&<p role="status" className="text-sm text-slate-600">{filtered.length?filtered.length+' / '+books.length+' kitap gösteriliyor':'Filtrelere uygun kitap bulunamadı.'}</p>}
 </div>;
 return {filtered,controls};
}

export function TeacherSchoolResources({level}:{key?:SchoolLevel;level:SchoolLevel}){
 const [list,setList]=useState<ResourceList|null>(null),[selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<ResourceDetail|null>(null);
 const [version,setVersion]=useState(0),[err,setErr]=useState('');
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
  void loadResources(level,null,c.signal).then(raw=>{if(c.signal.aborted)return;const x=parseBookCards(raw,level,null);setList(x);if(selected&&!x.resources.some(b=>b.id===selected)){setSelected(null);setDetail(null);setErr('Bu kitap artık erişim kapsamınızda değil.');}})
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
 const {filtered,controls}=useBookFilters(list);
 const studentRows=detail?.students.filter(s=>norm([s.name,s.className].join(' ')).includes(norm(detailQuery.trim())))??[];
 const testRows=detail?.tests.filter(t=>norm([t.unitName,t.topicName,'Test '+t.number].join(' ')).includes(norm(detailQuery.trim())))??[];
 return <section className="space-y-4" aria-label="Kaynaklarım">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900">Kaynaklarım</h2><p className="text-sm text-slate-500">{list?.resourceCount??'—'} atanmış kaynak</p></div>
   <button type="button" onClick={reload} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><RefreshCw className="h-4 w-4"/> {err?'Tekrar dene':'Yenile'}</button></header>
  {err&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
  {!list&&!err&&<p role="status" className="rounded-xl bg-white p-5">Kaynaklar doğrulanıyor…</p>}
  {list&&(!book?<section className="rounded-xl bg-white border border-slate-200 p-4">
   {controls}
   {list.resourceCount>list.resources.length&&<p className="mt-2 text-xs text-amber-800">İlk {list.resources.length} kaynak gösteriliyor.</p>}
   <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{filtered.map(b=>
    <BookCard key={b.id} book={b} done={b.finishedPages} total={b.assignedPages} aggregate>
     <p className="text-xs text-slate-600">{b.classCount} sınıf · {b.studentCount} öğrenci</p>
     <button type="button" aria-label={b.name+' kitabını incele'} className="w-full rounded-lg bg-indigo-50 p-2 text-sm font-semibold text-indigo-900" onClick={()=>{setWindows(new Map());setSelected(b.id);setTab('catalog');setDetailQuery('');setErr('');}}>İncele →</button>
    </BookCard>)}
    {!list.resources.length&&<p className="text-sm text-slate-500 py-6 text-center">Bu kapsamda atanmış kitap bulunamadı.</p>}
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
       const windowKey=JSON.stringify([level,book.id,book.startPage,book.endPage,s.id,s.startPage,s.endPage]);
       return <article key={s.id} className="rounded-lg border border-slate-200 p-3 space-y-2"><div className="flex justify-between gap-2 flex-wrap"><strong>{s.name}</strong><span className="text-sm text-slate-600">{s.className??'Bireysel'} · {s.source==='CLASS'?'Sınıf ataması':'Öğrenci ataması'}</span></div>
       <p className="text-xs text-slate-500">Atanan kapsam: {range(s.startPage,s.endPage)}</p>
       <div className="flex justify-between text-sm"><span>Atanan sayfalar: {total===null?'—':completed+'/'+total+' sayfa'}</span><strong>{pct===null?'—':`% ${pct.toLocaleString('tr-TR')}`}</strong></div>
       {pct!==null&&<div className="bg-slate-100 rounded-full h-2 overflow-hidden"><div className="bg-emerald-600 h-full" style={{width:`${pct}%`}}/></div>}
       <div className="grid grid-cols-2 sm:grid-cols-4 text-sm gap-2"><span>Kitabın tamamı: {s.completedPages}/{book.totalPages??'—'} sayfa</span><span>{s.completedTests}/{detail.testCount} test</span><span>{s.completedHomework}/{s.homeworkCount} ödev</span><span>{s.questions} soru · {s.minutes} dk</span></div>
       <StudentBookPages book={book} student={s} position={windows.get(windowKey)} onPosition={value=>showPages(windowKey,value)}/>
       </article>})}
       {!studentRows.length&&<p className="text-sm text-slate-500">Gösterilecek öğrenci bulunamadı.</p>}</div>
       {detail.studentCount>detail.students.length&&<p className="text-xs text-amber-800">İlk {detail.students.length} öğrenci gösteriliyor.</p>}
     </>}</>}
     {!detail&&!err&&<p role="status">Kitap bilgileri doğrulanıyor…</p>}
   </section>)}
 </section>;
}

const approvalLabels={
 VERIFIED:'Ödev onaylandı',REJECTED:'Ödev reddedildi',PENDING:'Ödev onayı bekliyor',INDEPENDENT:'Öğretmen onayı uygulanmaz'
} as const;

function BookCatalogue({book}:{book:ResourceList['resources'][number]}){
 const topics=book.catalogueTopics;
 if(!topics)return <p className="text-xs text-slate-600">Katalog ilerlemesi alınamadı.</p>;
 if(!topics.length)return <p className="text-sm text-slate-600">Bu kapsamda yayımlanmış test yok.</p>;
 const p=catalogueProgress(topics);
 const rows=[
  {label:'Ünite',done:p.completedUnits,total:p.units},
  {label:'Konu',done:p.completedTopics,total:p.topics},
  {label:'Test',done:p.solved,total:p.tests}
 ];
 return <section aria-label={book.name+' katalog ilerlemesi'} className="space-y-2 border-t border-slate-200 pt-3 text-sm">
  <h4 className="font-semibold">Katalog ilerlemesi</h4>
  {rows.map(({label,done,total})=><div key={label}>
   <div className="flex flex-wrap justify-between gap-1"><span>{label}</span>
    {total?<strong className="tabular-nums">{done}/{total}</strong>:<span>Ünite tanımlı değil</span>}
   </div>
   {total>0&&<progress aria-label={book.name+' · '+label} className="block h-2 w-full accent-teal-700" value={done} max={total}/>}
  </div>)}
  <p className="text-xs leading-5 text-slate-600">Konu ve ünite, bu aralıktaki tüm yayımlanmış testleri çözülünce tamamlanır. Sayfa ödevleri ayrı izlenir.</p>
  <details>
   <summary className="cursor-pointer font-semibold text-blue-900">Konu başına çözülen testler</summary>
   <ul className="divide-y">{topics.map(t=><li key={t.id} className="flex justify-between gap-2 py-2 text-xs">
    <span>{t.unitName??'Ünitesiz'} · {t.name}</span><strong className="shrink-0">{t.completed}/{t.total}</strong>
   </li>)}</ul>
  </details>
  {topics.some(t=>t.tests)&&<details>
   <summary className="cursor-pointer font-semibold text-blue-900">Test sonuçları</summary>
   <p className="my-2 text-xs text-slate-600">Çözülen soru sayısı doğru ve yanlış toplamıdır. Onay, testin bağlı olduğu ödeve aittir.</p>
   {topics.map(topic=><div key={topic.id} className="mt-3">
    <h5 className="font-semibold">{topic.unitName?topic.unitName+' · ':''}{topic.name}</h5>
    <ul className="divide-y">{topic.tests?.map(({id,number,questions,result})=>
     <li key={id} className="space-y-1 py-2">
      <div className="flex flex-wrap justify-between gap-1 font-medium"><span>Test {number}</span><span>{questions} soru</span></div>
      {result?<>
       <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-50 p-2 text-xs tabular-nums">
        <span>Doğru {result.correct}</span><span>Yanlış {result.incorrect}</span>
        <span>Boş {result.blank}</span><span>Çözülen {result.correct+result.incorrect}</span>
       </div>
       <p className="text-xs">{result.approval==='INDEPENDENT'?'Bağımsız sonuç kaydedildi':'Teslim edildi'} · {approvalLabels[result.approval]}</p>
      </>:<p className="text-xs text-slate-600">Geçerli teslim yok</p>}
     </li>)}</ul>
   </div>)}
  </details>}
 </section>;
}

function BookHomework({book}:{book:ResourceList['resources'][number]}){
 const counts=book.homework;
 if(!counts)return <p className="text-xs text-slate-600">Ödev sayıları alınamadı.</p>;
 const {assigned,completed}=counts;
 if(!assigned)return <p className="text-sm text-slate-600">Bu kaynaktan ödev atamadınız.</p>;
 const bars=[
  {label:'Atanan',value:assigned,color:'bg-indigo-600'},
  {label:'Tamamlanan',value:completed,color:'bg-emerald-600'},
  {label:'Yapılmayan',value:assigned-completed,color:'bg-amber-500'}
 ];
 return <figure aria-label={book.name+' ödev dağılımı'} className="space-y-2 border-t border-slate-200 pt-3">
  <figcaption className="text-sm font-semibold">Ödev dağılımı</figcaption>
  {bars.map(({label,value,color})=><div key={label}>
   <div className="flex justify-between gap-1 text-xs"><span>{label}</span><strong>{value}</strong></div>
   <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
    <div className={'h-full rounded-full '+color} style={{width:(value/assigned*100)+'%'}}/>
   </div>
  </div>)}
 </figure>;
}

export function TeacherStudentBooks({level,studentId}:{key?:string;level:SchoolLevel;studentId:string}){
 const [list,setList]=useState<ResourceList|null>(null),[error,setError]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  setError(false);setList(null);
  loadResources(level,null,c.signal,studentId).then(raw=>{
   if(!c.signal.aborted)setList(parseBookCards(raw,level,studentId));
  }).catch(()=>{if(!c.signal.aborted)setError(true);});
  return()=>c.abort();
 },[level,studentId,version]);
 const {filtered,controls}=useBookFilters(list);
 return <section className="space-y-3">
  <button type="button" className="rounded-lg border p-2 text-sm" onClick={()=>setVersion(v=>v+1)}>{error?'Tekrar dene':'Kitapları yenile'}</button>
  {error?<p role="alert">Kitaplar doğrulanamadı.</p>:!list?<p>Kitaplar yükleniyor…</p>:<>
   {controls}
   {filtered.some(b=>b.homework)&&<p className="text-xs text-slate-600">Tüm tarihler · Yalnızca sizin atadığınız ödevler. Teslim edilen ve onaylanan ödevler tamamlananlara, reddedilen ve henüz bitmeyen ödevler yapılmayanlara dahildir.</p>}
   {!list.resources.length&&<p>Bu öğrenciye atanmış kitap yok.</p>}
   {list.resourceCount>list.resources.length&&<p>İlk {list.resources.length} kitap gösteriliyor.</p>}
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{filtered.map(b=>
    <BookCard key={b.id} book={b} done={b.finishedPages} total={b.assignedPages}><BookCatalogue book={b}/><BookHomework book={b}/><BookMatrix key={JSON.stringify([b.id,b.bookStartPage,b.bookEndPage,b.startPage,b.endPage])} book={b}/></BookCard>)}</div>
  </>}
 </section>;
}
