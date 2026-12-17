import {AdminResourceImportPanel} from './AdminResourceImportPanel';
import React,{useEffect,useState} from 'react';
import type {AdminDirectory,SchoolResource} from '../../utils/adminSchoolManagement';
import {adminSchoolRequest} from '../../utils/adminSchoolManagement';
import {parseResourceDetail,type ResourceDetail,type ResourceTargetKind} from '../../utils/adminResourceManagement';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
const field='block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm';
const action='rounded-lg px-3 py-2 text-sm font-semibold border border-slate-300 bg-white text-slate-800 disabled:opacity-40';
const primary='rounded-lg px-3 py-2 text-sm font-semibold bg-blue-900 text-white disabled:opacity-40';
const labels:Record<ResourceTargetKind,string>={CLASS:'Sınıf',STUDENT:'Öğrenci',TEACHER:'Öğretmen'};
type Queue=(p:unknown,label:string)=>void;
type Base=()=>{requestId:string;resourceId:string;expectedVersion:string};

export function AdminResourceManager({resources,data,selectedId,onSelect,busy,queue}:{key?:string;resources:SchoolResource[];data:AdminDirectory;selectedId:string;onSelect:(id:string)=>void;busy:boolean;queue:Queue}){
 const [creating,setCreating]=useState(false);
 const selected=data.resources.find(r=>r.id===selectedId);
 return <div className="grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] gap-4">
  <div className="rounded-xl border bg-white p-3 space-y-2 self-start">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{resources.length} / {data.resourceCount} kaynak</h2><button type="button" className={primary} disabled={busy} onClick={()=>{onSelect('');setCreating(true);}}>Yeni kaynak</button></div>
   <AdminResourceImportPanel directory={data} busy={busy} queue={queue}/>
   {resources.map(r=><button type="button" key={r.id} disabled={busy} aria-pressed={selectedId===r.id&&!creating} className={'block w-full text-left rounded-lg border p-3 '+(selectedId===r.id&&!creating?'border-blue-700 bg-blue-50':'border-slate-200 hover:bg-slate-50')} onClick={()=>{setCreating(false);onSelect(r.id);}}>
    <p className="text-sm font-semibold">{r.name}</p><p className="text-xs text-slate-500">{r.gradeLevel}. sınıf · {r.subjectName??'Ders tanımsız'} · {r.totalPages??'—'} sayfa</p>
   </button>)}
   {!resources.length&&<p className="p-3 text-sm text-slate-500">Bu filtrede kaynak yok.</p>}
  </div>
  {creating&&!selected?<CreateResource data={data} busy={busy} queue={queue}/>:selected?<ResourceDetailPanel key={selected.id} school={data.educationLevel} id={selected.id} busy={busy} queue={queue}/>:<p className="rounded-xl border bg-white p-5 text-sm text-slate-500">Kitap ekleyin veya ünite, konu, test ve atamalarını yönetmek için bir kaynak seçin.</p>}
 </div>;
}
function CreateResource({data,busy,queue}:{data:AdminDirectory;busy:boolean;queue:Queue}){
 const grades=data.educationLevel==='MIDDLE_SCHOOL'?[5,6,7,8]:[9,10,11,12];
 const [name,setName]=useState(''),[publisher,setPublisher]=useState(''),[grade,setGrade]=useState(String(grades[0])),[subject,setSubject]=useState(''),[total,setTotal]=useState(''),[lo,setLo]=useState('1'),[hi,setHi]=useState('');
 return <section className="rounded-xl border bg-white p-4 space-y-3">
  <h2 className="font-semibold">Yeni kitap / kaynak</h2>
  <label className="text-sm font-medium">Kaynak adı<input className={field} disabled={busy} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label className="text-sm font-medium">Yayınevi<input className={field} disabled={busy} maxLength={120} value={publisher} onChange={e=>setPublisher(e.target.value)}/></label>
  <div className="grid sm:grid-cols-2 gap-3">
   <label className="text-sm font-medium">Sınıf seviyesi<select className={field} disabled={busy} value={grade} onChange={e=>setGrade(e.target.value)}>{grades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>
   <label className="text-sm font-medium">Ders<select className={field} disabled={busy} value={subject} onChange={e=>setSubject(e.target.value)}><option value="">Ders seçin</option>{data.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  </div>
  <div className="grid sm:grid-cols-3 gap-3">
   <label className="text-sm font-medium">Toplam sayfa<input className={field} type="number" min={1} max={10000} disabled={busy} value={total} onChange={e=>setTotal(e.target.value)}/></label>
   <label className="text-sm font-medium">İlk çalışma sayfası<input className={field} type="number" min={1} disabled={busy} value={lo} onChange={e=>setLo(e.target.value)}/></label>
   <label className="text-sm font-medium">Son çalışma sayfası<input className={field} type="number" min={1} disabled={busy} value={hi} onChange={e=>setHi(e.target.value)}/></label>
  </div>
  <button type="button" className={primary} disabled={busy||!name.trim()||!subject||!total||!lo||!hi} onClick={()=>queue({requestId:crypto.randomUUID(),operation:'CREATE_RESOURCE',name,publisher:publisher.trim()||null,gradeLevel:Number(grade),subjectId:subject,totalPages:Number(total),startPage:Number(lo),endPage:Number(hi)},name.trim()+' · '+grade+'. sınıf · '+lo+'–'+hi+'. sayfa aralığıyla kaynak oluştur')}>Kaynağı kontrol et</button>
 </section>;
}
function ResourceDetailPanel({school,id,busy,queue}:{key?:string;school:SchoolLevel;id:string;busy:boolean;queue:Queue}){
 const [data,setData]=useState<ResourceDetail|null>(null),[error,setError]=useState(''),[tab,setTab]=useState<'INFO'|'CATALOG'|'ASSIGN'>('CATALOG');
 useEffect(()=>{const c=new AbortController();setData(null);setError('');void adminSchoolRequest('admin-school-resource-detail',school,{resourceId:id},c.signal).then(x=>parseResourceDetail(x,school,id)).then(x=>{if(!c.signal.aborted)setData(x);}).catch(()=>{if(!c.signal.aborted)setError('Kaynak ayrıntısı doğrulanamadı.');});return()=>c.abort();},[school,id]);
 if(error)return <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{error}</p>;
 if(!data)return <p role="status" className="rounded-xl border bg-white p-4 text-sm">Kaynak bilgileri yükleniyor…</p>;
 const base:Base=()=>({requestId:crypto.randomUUID(),resourceId:data.resourceId,expectedVersion:data.version});
 const limited=data.unitCount>data.units.length||data.topicCount>data.topics.length||data.testCount>data.tests.length||data.targetCount>data.targets.length||data.assignmentCount>data.assignments.length;
 return <section className="space-y-3">
  <div className="rounded-xl border bg-white p-4 space-y-2"><h2 className="font-semibold text-lg">{data.name}</h2><p className="text-xs text-slate-500">{data.publisher??'Yayınevi belirtilmemiş'} · {data.gradeLevel}. sınıf · {data.startPage??'—'}–{data.endPage??'—'}. sayfa</p>
   <div className="grid grid-cols-3 gap-2">{([{id:'INFO',label:'Kitap bilgisi'},{id:'CATALOG',label:'Ünite / konu / test'},{id:'ASSIGN',label:'Atamalar'}] as const).map(t=><button type="button" key={t.id} disabled={busy} aria-pressed={tab===t.id} className={tab===t.id?primary:action} onClick={()=>setTab(t.id)}>{t.label}</button>)}</div>
  </div>
  {limited&&<p className="text-xs rounded bg-amber-50 p-2 text-amber-900">Liste görüntüleme sınırına ulaştı; bazı kayıtlar gösterilmiyor.</p>}
  {tab==='INFO'?<BookLabel data={data} busy={busy} queue={queue} base={base}/>:tab==='CATALOG'?<Catalogue data={data} busy={busy} queue={queue} base={base}/>:<AssignmentEditor data={data} busy={busy} queue={queue} base={base}/>}
 </section>;
}
function BookLabel({data,busy,queue,base}:{data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [name,setName]=useState(data.name),[publisher,setPublisher]=useState(data.publisher??'');
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <label className="text-sm font-medium">Kitap adı<input className={field} disabled={busy} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label className="text-sm font-medium">Yayınevi<input className={field} disabled={busy} maxLength={120} value={publisher} onChange={e=>setPublisher(e.target.value)}/></label>
  <p className="text-xs text-slate-500">Sınıf seviyesi, ders ve sayfa sınırları geçmiş ödevleri korumak için bu işlemle değiştirilmez.</p>
  <button type="button" className={primary} disabled={busy||!name.trim()} onClick={()=>queue({...base(),operation:'UPDATE_RESOURCE_LABEL',name,publisher:publisher.trim()||null},data.name+' · kitap adını/yayınevini güncelle')}>Bilgileri kontrol et</button>
 </div>;
}
function Catalogue({data,busy,queue,base}:{data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [unitName,setUnitName]=useState(''),[unitCode,setUnitCode]=useState(''),[topicName,setTopicName]=useState(''),[unitId,setUnitId]=useState(''),[lo,setLo]=useState(''),[hi,setHi]=useState('');
 const [testId,setTestId]=useState(''),[topicId,setTopicId]=useState(''),[number,setNumber]=useState('1'),[questions,setQuestions]=useState(''),[testLo,setTestLo]=useState(''),[testHi,setTestHi]=useState(''),[evidence,setEvidence]=useState('');
 const draft=data.tests.find(t=>t.id===testId&&t.state==='DRAFT');
 const validTopic=data.topics.some(t=>t.id===topicId);
 const selectDraft=(id:string)=>{
  const t=data.tests.find(x=>x.id===id&&x.state==='DRAFT');setTestId(t?.id??'');setTopicId(t?.topicId??'');setNumber(t?String(t.number):'1');setQuestions(t?String(t.questions):'');setTestLo(t?.startPage==null?'':String(t.startPage));setTestHi(t?.endPage==null?'':String(t.endPage));setEvidence(t?.evidence??'');
 };
 const saveTest=(state:'DRAFT'|'PUBLISHED')=>queue({...base(),operation:'SAVE_RESOURCE_TEST',testId:draft?.id??null,expectedRevision:draft?.revision??null,topicId,number:Number(number),questions:Number(questions),startPage:testLo?Number(testLo):null,endPage:testHi?Number(testHi):null,state,evidence:evidence.trim()||null},data.name+' · '+(data.topics.find(t=>t.id===topicId)?.name??'')+' · Test '+number+' / '+questions+' soru · '+(state==='PUBLISHED'?'doğrulama kaynağıyla yayımla':'taslak kaydet'));
 return <div className="space-y-3">
  <AdminResourceImportPanel detail={data} busy={busy} queue={queue}/>
  <section className="rounded-xl border p-4 bg-white space-y-3">
   <h3 className="font-semibold">Üniteler ({data.unitCount})</h3>
   {data.units.length>0&&<div className="flex flex-wrap gap-1">{data.units.map(u=><span key={u.id} className="text-xs rounded-md bg-slate-100 p-2">{u.code} · {u.name}</span>)}</div>}
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Ünite adı<input className={field} disabled={busy} value={unitName} maxLength={120} onChange={e=>setUnitName(e.target.value)}/></label>
    <label className="text-sm">Ünite kodu<input className={field} disabled={busy} value={unitCode} maxLength={30} placeholder="U1" onChange={e=>setUnitCode(e.target.value)}/></label>
   </div>
   <button className={action} type="button" disabled={busy||!unitName.trim()||!unitCode.trim()} onClick={()=>queue({...base(),operation:'CREATE_RESOURCE_UNIT',name:unitName,code:unitCode},data.name+' · '+unitName.trim()+' ünitesini ekle')}>Ünite ekle</button>
  </section>
  <section className="rounded-xl border p-4 bg-white space-y-3"><h3 className="font-semibold">Konular ({data.topicCount})</h3>
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Konu adı<input className={field} disabled={busy} value={topicName} maxLength={160} onChange={e=>setTopicName(e.target.value)}/></label>
    <label className="text-sm">Ünite<select className={field} disabled={busy} value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Ünitesiz</option>{data.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <label className="text-sm">İlk sayfa<input className={field} disabled={busy} type="number" min={data.startPage??1} value={lo} onChange={e=>setLo(e.target.value)}/></label>
    <label className="text-sm">Son sayfa<input className={field} disabled={busy} type="number" max={data.endPage??undefined} value={hi} onChange={e=>setHi(e.target.value)}/></label>
   </div>
   <button className={action} type="button" disabled={busy||!topicName.trim()||!lo||!hi} onClick={()=>queue({...base(),operation:'CREATE_RESOURCE_TOPIC',name:topicName,unitId:unitId||null,startPage:Number(lo),endPage:Number(hi)},topicName.trim()+' · '+lo+'–'+hi+'. sayfa konusunu ekle')}>Konu ekle</button>
   <div className="divide-y">{data.topics.map(t=><div key={t.id} className="py-2 text-sm"><span className="font-medium">{t.name}</span><span className="text-xs text-slate-500"> · s. {t.startPage}–{t.endPage}{t.unitId?' · '+(data.units.find(u=>u.id===t.unitId)?.name??'Ünite'):''}</span></div>)}</div>
  </section>
  <section className="rounded-xl border p-4 bg-white space-y-3"><h3 className="font-semibold">Testler ({data.testCount})</h3>
   <label className="text-sm font-medium">İşlem<select className={field} disabled={busy} value={testId} onChange={e=>selectDraft(e.target.value)}><option value="">Yeni test</option>{data.tests.filter(t=>t.state==='DRAFT').map(t=><option key={t.id} value={t.id}>{data.topics.find(x=>x.id===t.topicId)?.name??'Konu'} · Test {t.number}</option>)}</select></label>
   <label className="text-sm font-medium">Konu<select className={field} disabled={busy||Boolean(draft)} value={topicId} onChange={e=>setTopicId(e.target.value)}><option value="">Konu seçin</option>{data.topics.map(t=><option key={t.id} value={t.id}>{t.name} · s. {t.startPage}–{t.endPage}</option>)}</select></label>
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Test numarası<input type="number" min={1} className={field} disabled={busy||Boolean(draft)} value={number} onChange={e=>setNumber(e.target.value)}/></label>
    <label className="text-sm">Soru sayısı<input type="number" min={1} max={10000} className={field} disabled={busy} value={questions} onChange={e=>setQuestions(e.target.value)}/></label>
    <label className="text-sm">İlk sayfa (isteğe bağlı)<input type="number" min={1} className={field} disabled={busy} value={testLo} onChange={e=>setTestLo(e.target.value)}/></label>
    <label className="text-sm">Son sayfa (isteğe bağlı)<input type="number" min={1} className={field} disabled={busy} value={testHi} onChange={e=>setTestHi(e.target.value)}/></label>
   </div>
   <label className="text-sm font-medium">Doğrulama kaynağı<input className={field} disabled={busy} value={evidence} maxLength={500} onChange={e=>setEvidence(e.target.value)} placeholder="ISBN, resmî dijital baskı, sayfa vb."/></label>
   <p className="text-xs text-slate-500">Yalnız doğrulanmış testleri yayımlayın. Yayımlanmış testler ve geçmiş ödevler değiştirilemez.</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={busy||!validTopic||!number||!questions} onClick={()=>saveTest('DRAFT')}>Taslak kaydet</button><button type="button" className={primary} disabled={busy||!validTopic||!number||!questions||!evidence.trim()} onClick={()=>saveTest('PUBLISHED')}>Yayımla</button></div>
   <div className="divide-y max-h-72 overflow-auto">{data.tests.map(t=><div key={t.id} className="py-2 flex items-center justify-between gap-2 text-sm"><div><p className="font-medium">{data.topics.find(x=>x.id===t.topicId)?.name??'Konu'} · Test {t.number}</p><p className="text-xs text-slate-500">{t.questions} soru{t.startPage!==null?' · s. '+t.startPage+'–'+t.endPage:''}</p></div><span className={'text-xs rounded px-2 py-1 '+(t.state==='PUBLISHED'?'bg-emerald-50 text-emerald-900':'bg-slate-100 text-slate-700')}>{t.state==='PUBLISHED'?'Yayında':t.state==='DRAFT'?'Taslak':'Arşiv'}</span></div>)}</div>
  </section>
 </div>;
}
function AssignmentEditor({data,busy,queue,base}:{data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [kind,setKind]=useState<ResourceTargetKind>('CLASS'),[targetId,setTargetId]=useState('');
 const targets=data.targets.filter(t=>t.kind===kind&&!data.assignments.some(a=>a.kind===kind&&a.targetId===t.id));
 const target=targets.find(t=>t.id===targetId);
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <h3 className="font-semibold">Kaynak atamaları ({data.assignmentCount})</h3>
  <label className="text-sm font-medium">Atama türü<select className={field} disabled={busy} value={kind} onChange={e=>{setKind(e.target.value as ResourceTargetKind);setTargetId('');}}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label className="text-sm font-medium">Hedef<select className={field} disabled={busy} value={targetId} onChange={e=>setTargetId(e.target.value)}><option value="">Seçiniz</option>{targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
  <p className="text-xs text-slate-500">Seçili kademe, uygun sınıf seviyesi ve öğretmen branşıyla sınırlı.</p>
  <button className={primary} type="button" disabled={busy||!target} onClick={()=>queue({...base(),operation:'ASSIGN_RESOURCE',kind,targetId},data.name+' → '+target?.name+' ('+labels[kind]+')')}>Kaynağı ata</button>
  <div className="divide-y">{data.assignments.map(a=><div key={a.kind+':'+a.id} className="py-2 flex items-center justify-between gap-2"><span className="text-sm">{a.name} · <span className="text-xs text-slate-500">{labels[a.kind]}</span></span><button type="button" disabled={busy} className="text-xs rounded border border-rose-200 text-rose-800 px-2 py-1" onClick={()=>queue({...base(),operation:'REVOKE_RESOURCE',kind:a.kind,targetId:a.targetId,assignmentId:a.id},data.name+' · '+a.name+' atamasını kaldır; geçmiş kayıtlar silinmez.')}>Kaldır</button></div>)}</div>
  {!data.assignments.length&&<p className="text-sm text-slate-500">Aktif atama bulunmuyor.</p>}
 </div>;
}
