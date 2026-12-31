import {AdminResourceImportPanel} from './AdminResourceImportPanel';
import React,{useEffect,useState} from 'react';
import type {AdminDirectory,SchoolResource} from '../../utils/adminSchoolManagement';
import {adminSchoolRequest,parseAdminDirectory,type SchoolStudent} from '../../utils/adminSchoolManagement';
import {parseResourceDetail,type ResourceDetail,type ResourceTargetKind} from '../../utils/adminResourceManagement';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
const field='block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm';
const action='rounded-lg px-3 py-2 text-sm font-semibold border border-slate-300 bg-white text-slate-800 disabled:opacity-40';
const primary='rounded-lg px-3 py-2 text-sm font-semibold bg-blue-900 text-white disabled:opacity-40';
const labels:Record<ResourceTargetKind,string>={CLASS:'Sınıf',STUDENT:'Öğrenci',TEACHER:'Öğretmen'};
type Queue=(p:unknown,label:string)=>void;
type Base=()=>{requestId:string;resourceId:string;expectedVersion:string};

export function AdminResourceManager({resources,data,selectedId,onSelect,busy,queue}:{key?:string;resources:SchoolResource[];data:AdminDirectory;selectedId:string;onSelect:(id:string)=>void;busy:boolean;queue:Queue}){
 const [creating,setCreating]=useState(false),[status,setStatus]=useState<'ALL'|'ACTIVE'|'ARCHIVED'>('ALL');
 const filtered=resources.filter(r=>status==='ALL'||(status==='ARCHIVED'?r.archived:!r.archived));
 const selected=data.resources.find(r=>r.id===selectedId);
 return <div className="grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] gap-4">
  <div className="rounded-xl border bg-white p-3 space-y-2 self-start">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{filtered.length} / {data.resourceCount} kaynak</h2><button type="button" className={primary} disabled={busy} onClick={()=>{onSelect('');setCreating(true);}}>Yeni kaynak</button></div>
   <AdminResourceImportPanel directory={data} busy={busy} queue={queue}/>
   <label className="text-sm font-medium">Kaynak durumu<select className={field} value={status} disabled={busy} onChange={e=>setStatus(e.target.value as typeof status)}><option value="ALL">Tümü</option><option value="ACTIVE">Aktif</option><option value="ARCHIVED">Arşiv</option></select></label>
   {filtered.map(r=><button type="button" key={r.id} disabled={busy} aria-pressed={selectedId===r.id&&!creating} className={'block w-full text-left rounded-lg border p-3 '+(selectedId===r.id&&!creating?'border-blue-700 bg-blue-50':'border-slate-200 hover:bg-slate-50')} onClick={()=>{setCreating(false);onSelect(r.id);}}>
    <p className="text-sm font-semibold">{r.name} {r.archived&&<span className="ml-1 text-xs text-amber-800">Arşiv</span>}</p><p className="text-xs text-slate-500">{r.gradeLevel}. sınıf · {r.subjectName??'Ders tanımsız'} · {r.totalPages??'—'} sayfa</p>
   </button>)}
   {!filtered.length&&<p className="p-3 text-sm text-slate-500">Bu filtrede kaynak yok.</p>}
  </div>
  {creating&&!selected?<CreateResource data={data} busy={busy} queue={queue}/>:selected?<ResourceDetailPanel onSelect={onSelect} directory={data} key={selected.id} school={data.educationLevel} id={selected.id} busy={busy} queue={queue}/>:<p className="rounded-xl border bg-white p-5 text-sm text-slate-500">Kitap ekleyin veya ünite, konu, test ve atamalarını yönetmek için bir kaynak seçin.</p>}
 </div>;
}
function pageRangeError(total:string,lo:string,hi:string){
 const values=[total,lo,hi].map(Number);
 if(!values.every(n=>Number.isSafeInteger(n)&&n>0)||values[0]>10000)return 'Toplam sayfa 1–10.000 arasında olmalı. Sayfa numaralarını pozitif tam sayı olarak girin.';
 if(values[1]>values[2])return 'İlk çalışma sayfası son sayfadan büyük olamaz.';
 if(values[2]>values[0])return 'Son çalışma sayfası kitabın toplam sayfa sayısını aşamaz.';
 return '';
}
function CreateResource({data,busy,queue,source}:{source?:ResourceDetail;data:AdminDirectory;busy:boolean;queue:Queue}){
 const grades=data.educationLevel==='MIDDLE_SCHOOL'?[5,6,7,8]:[9,10,11,12];
 const [name,setName]=useState(source?.name??''),[publisher,setPublisher]=useState(source?.publisher??''),[grade,setGrade]=useState(String(source?.gradeLevel??grades[0]));
 const [subject,setSubject]=useState(data.subjects.find(s=>s.id===source?.subjectId)?.id??'');
 const [total,setTotal]=useState(String(source?.totalPages??'')),[lo,setLo]=useState(String(source?.startPage??1)),[hi,setHi]=useState(String(source?.endPage??''));
 const rangeError=total&&lo&&hi?pageRangeError(total,lo,hi):'';
 const sameName=source&&source.name.trim().toLocaleLowerCase('tr-TR')===name.trim().toLocaleLowerCase('tr-TR');
 return <section className="rounded-xl border bg-white p-4 space-y-3">
  <h2 className="font-semibold">{source?'Yeni baskı oluştur':'Yeni kitap / kaynak'}</h2>
  {source&&<p className="text-sm rounded-lg bg-blue-50 p-3">“{source.name}” bilgileriyle ayrı bir kaynak oluşturulacak. Ada baskı yılını veya numarasını ekleyin. Eski testler, atamalar ve öğrenci sonuçları yalnızca önceki baskıda kalır.</p>}
  <label className="text-sm font-medium">Kaynak adı<input className={field} disabled={busy} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label className="text-sm font-medium">Yayınevi<input className={field} disabled={busy} maxLength={120} value={publisher} onChange={e=>setPublisher(e.target.value)}/></label>
  <div className="grid sm:grid-cols-2 gap-3">
   <label className="text-sm font-medium">Sınıf seviyesi<select className={field} disabled={busy||!!source} value={grade} onChange={e=>setGrade(e.target.value)}>{grades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>
   <label className="text-sm font-medium">Ders<select className={field} disabled={busy||!!source?.subjectId} value={subject} onChange={e=>setSubject(e.target.value)}><option value="">Ders seçin</option>{data.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  </div>
  <div className="grid sm:grid-cols-3 gap-3">
   <label className="text-sm font-medium">Toplam sayfa<input className={field} type="number" min={1} max={10000} disabled={busy} value={total} onChange={e=>setTotal(e.target.value)}/></label>
   <label className="text-sm font-medium">İlk çalışma sayfası<input className={field} type="number" min={1} disabled={busy} value={lo} onChange={e=>setLo(e.target.value)}/></label>
   <label className="text-sm font-medium">Son çalışma sayfası<input className={field} type="number" min={1} disabled={busy} value={hi} onChange={e=>setHi(e.target.value)}/></label>
  </div>
  {rangeError&&<p role="alert" className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">{rangeError}</p>}
  {sameName&&<p role="status" className="text-sm text-amber-900">Yeni baskıyı ayırt etmek için kaynak adına baskı yılı veya numarası ekleyin.</p>}
  <button type="button" className={primary} disabled={busy||Boolean(rangeError)||sameName||!name.trim()||!subject||!total||!lo||!hi} onClick={()=>queue({requestId:crypto.randomUUID(),operation:'CREATE_RESOURCE',...(source?{previousId:source.resourceId,previousVersion:source.version}:{}),name,publisher:publisher.trim()||null,gradeLevel:Number(grade),subjectId:subject,totalPages:Number(total),startPage:Number(lo),endPage:Number(hi)},name.trim()+' · '+grade+'. sınıf · '+lo+'–'+hi+'. sayfa aralığıyla kaynak oluştur')}>Kaynağı kontrol et</button>
 </section>;
}
export function StudentResourceShortcut({student,school,busy,queue,canAssign}:{
 key?:string;student:SchoolStudent;school:SchoolLevel;busy:boolean;queue:Queue;canAssign:()=>boolean;
}){
 const [open,setOpen]=useState(false),[directory,setDirectory]=useState<AdminDirectory|null>(null);
 const [book,setBook]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  if(!open)return;
  const c=new AbortController();
  void adminSchoolRequest('admin-school-directory',school,{kind:'RESOURCES'},c.signal)
   .then(x=>parseAdminDirectory(x,school,'RESOURCES'))
   .then(d=>{if(!c.signal.aborted)setDirectory(d);})
   .catch(()=>{if(!c.signal.aborted)setError('Kaynak listesi doğrulanamadı.');});
  return ()=>c.abort();
 },[open,school]);
 const books=directory?.resources.filter(r=>!r.archived&&(student.gradeLevel===null||r.gradeLevel===student.gradeLevel))??[];
 const selected=books.find(r=>r.id===book);
 const check=()=>{
  if(canAssign())return true;
  setError('Önce öğrenci değişikliklerini kaydedin.');
  return false;
 };
 return <section className="rounded-xl border bg-white p-4 space-y-3">
  <button type="button" disabled={busy} className={primary} aria-expanded={open} onClick={()=>{
   if(!open&&!check())return;
   setDirectory(null);setBook('');setError('');setOpen(!open);
  }}>{open?'Atamayı kapat':'Kaynak Ata'}</button>
  {error&&<p role="alert">{error}</p>}
  {open&&<>
   <h3 className="font-semibold">{student.name} · {student.className??'Bireysel'}</h3>
   {!directory&&!error&&<p role="status">Kaynaklar yükleniyor…</p>}
   {directory&&<>
    <label className="block text-sm">Atanacak kaynak<select className={field} value={book} disabled={busy} onChange={e=>setBook(e.target.value)}>
     <option value="">Kaynak seçiniz</option>{books.map(r=><option key={r.id} value={r.id}>{r.name} · {r.gradeLevel}. sınıf</option>)}
    </select></label>
    {!books.length&&<p role="status">Uygun kaynak bulunamadı.</p>}
    {directory.resourceCount>directory.resources.length&&<p>Kaynak listesinin yalnızca ilk {directory.resources.length} kaydı gösteriliyor.</p>}
    {selected&&<ResourceDetailPanel key={selected.id} school={school} directory={directory} id={selected.id} busy={busy}
      student={student} onSelect={setBook} queue={(payload,label)=>{if(check())queue(payload,label);}}/>}
   </>}
  </>}
 </section>;
}
function ResourceDetailPanel({student,onSelect,directory,school,id,busy,queue}:{student?:SchoolStudent;onSelect:(id:string)=>void;directory:AdminDirectory;key?:string;school:SchoolLevel;id:string;busy:boolean;queue:Queue}){
 const [edition,setEdition]=useState(false);
 const [data,setData]=useState<ResourceDetail|null>(null),[error,setError]=useState(''),[tab,setTab]=useState<'INFO'|'CATALOG'|'ASSIGN'>('CATALOG');
 useEffect(()=>{const c=new AbortController();setData(null);setError('');void adminSchoolRequest('admin-school-resource-detail',school,{resourceId:id},c.signal).then(x=>parseResourceDetail(x,school,id)).then(x=>{if(!c.signal.aborted)setData(x);}).catch(()=>{if(!c.signal.aborted)setError('Kaynak ayrıntısı doğrulanamadı.');});return()=>c.abort();},[school,id]);
 if(error)return <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{error}</p>;
 if(!data)return <p role="status" className="rounded-xl border bg-white p-4 text-sm">Kaynak bilgileri yükleniyor…</p>;
 if(edition)return <div className="space-y-3">
  <button className={action} disabled={busy} onClick={()=>setEdition(false)}>← Kaynağa dön</button>
  <CreateResource data={directory} source={data} busy={busy} queue={queue}/>
 </div>;
 const base:Base=()=>({requestId:crypto.randomUUID(),resourceId:data.resourceId,expectedVersion:data.version});
 if(student){
  const duplicate=data.assignments.some(a=>a.kind==='STUDENT'&&a.targetId===student.id);
  const eligible=!data.archived&&(student.gradeLevel===null||student.gradeLevel===data.gradeLevel)
    &&data.targets.some(t=>t.kind==='STUDENT'&&t.id===student.id);
  if(duplicate||!eligible)return <p role="status">{duplicate?'Bu kaynak öğrenciye zaten atanmış.':'Bu kaynak için öğrenci ve kademe eşleşmesi doğrulanamadı.'}</p>;
  return <AssignmentEditor key={student.id} studentId={student.id} data={data} busy={busy} queue={queue} base={base}/>;
 }
 const limited=data.unitCount>data.units.length||data.topicCount>data.topics.length||data.testCount>data.tests.length||data.targetCount>data.targets.length||data.assignmentCount>data.assignments.length;
 return <section className="space-y-3">
  <div className="rounded-xl border bg-white p-4 space-y-2"><h2 className="font-semibold text-lg">{data.name}</h2><button type="button" className={action} disabled={busy} onClick={()=>setEdition(true)}>Yeni baskı oluştur</button>
   {!!data.editions?.length&&<div className="flex flex-wrap gap-2">{data.editions.map(e=><button type="button" key={e.id} className={action} disabled={busy} onClick={()=>onSelect(e.id)}>{e.previous?'Önceki baskı':'Sonraki baskı'} · {e.name}</button>)}</div>}<p className="text-xs text-slate-500">{data.publisher??'Yayınevi belirtilmemiş'} · {data.gradeLevel}. sınıf · {data.startPage??'—'}–{data.endPage??'—'}. sayfa</p>
   <div className="grid grid-cols-3 gap-2">{([{id:'INFO',label:'Kitap bilgisi'},{id:'CATALOG',label:'Ünite / konu / test'},{id:'ASSIGN',label:'Atamalar'}] as const).map(t=><button type="button" key={t.id} disabled={busy} aria-pressed={tab===t.id} className={tab===t.id?primary:action} onClick={()=>setTab(t.id)}>{t.label}</button>)}</div>
  </div>
  {limited&&<p className="text-xs rounded bg-amber-50 p-2 text-amber-900">Liste görüntüleme sınırına ulaştı; bazı kayıtlar gösterilmiyor.</p>}
  {data.archived?<div className="rounded-xl border bg-amber-50 p-4 space-y-3"><h3 className="font-semibold">Arşivdeki kaynak</h3><p className="text-sm">Yeni ödev ve çalışma seçiminde görünmez; kayıtlı ödev, çalışma ve atama geçmişi silinmez.</p><button type="button" className={primary} disabled={busy} onClick={()=>queue({...base(),operation:'SET_RESOURCE_ARCHIVED',archived:false},data.name+' · kaynağı yeniden etkinleştir; geçerli atamalar görünür olacak')}>Yeniden etkinleştir</button></div>:null}
  {tab==='INFO'?<BookLabel data={data} busy={busy||Boolean(data.archived)} queue={queue} base={base}/>:tab==='CATALOG'?<Catalogue data={data} busy={busy||Boolean(data.archived)} queue={queue} base={base}/>:<AssignmentEditor data={data} busy={busy||Boolean(data.archived)} queue={queue} base={base}/>}
 </section>;
}
function BookLabel({data,busy,queue,base}:{data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [name,setName]=useState(data.name),[publisher,setPublisher]=useState(data.publisher??''),[total,setTotal]=useState(String(data.totalPages??'')),[lo,setLo]=useState(String(data.startPage??'')),[hi,setHi]=useState(String(data.endPage??''));
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <label className="text-sm font-medium">Kitap adı<input className={field} disabled={busy} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label className="text-sm font-medium">Yayınevi<input className={field} disabled={busy} maxLength={120} value={publisher} onChange={e=>setPublisher(e.target.value)}/></label>
  <p className="text-xs text-slate-500">Sınıf seviyesi ve ders değişmez; bağlantılı geçmiş kayıtların kimlikleri korunur.</p>
  <button type="button" className={primary} disabled={busy||!name.trim()} onClick={()=>queue({...base(),operation:'UPDATE_RESOURCE_LABEL',name,publisher:publisher.trim()||null},data.name+' · kitap adını/yayınevini güncelle')}>Bilgileri kontrol et</button>
  <div className="border-t pt-3 space-y-2"><h3 className="font-semibold text-sm">Sayfa sınırları</h3><div className="grid sm:grid-cols-3 gap-2">
   <label className="text-sm">Toplam<input type="number" min={1} max={10000} className={field} value={total} disabled={busy} onChange={e=>setTotal(e.target.value)}/></label>
   <label className="text-sm">İlk sayfa<input type="number" min={1} className={field} value={lo} disabled={busy} onChange={e=>setLo(e.target.value)}/></label>
   <label className="text-sm">Son sayfa<input type="number" min={1} className={field} value={hi} disabled={busy} onChange={e=>setHi(e.target.value)}/></label>
   </div><p className="text-xs text-slate-500">Yalnız katalog, ödev, çalışma ve atama geçmişi olmayan kitaplarda değiştirilebilir.</p>
   <button type="button" className={action} disabled={busy||!total||!lo||!hi||data.topicCount>0||data.assignmentCount>0} onClick={()=>queue({...base(),operation:'UPDATE_RESOURCE_PAGES',totalPages:Number(total),startPage:Number(lo),endPage:Number(hi)},data.name+' · '+total+' toplam, s. '+lo+'–'+hi+' sayfa sınırlarını düzelt')}>Sayfaları kontrol et</button></div>
  {!data.archived&&<div className="border-t pt-3 space-y-2"><h3 className="font-semibold text-sm">Kaynağı arşivle</h3><p className="text-xs text-slate-600">{data.pendingTaskCount===undefined?'Ödev geçmişi sunucuda kontrol edilir.':data.pendingTaskCount+' doğrulanmamış ödev var.'} Arşiv kayıtları silmez; mevcut atamalar korunur ve yeniden etkinleştirildiğinde geçerli olanlar açılır.</p><button type="button" className={action+' text-rose-800'} disabled={busy||(data.pendingTaskCount??0)>0} onClick={()=>queue({...base(),operation:'SET_RESOURCE_ARCHIVED',archived:true},data.name+' · arşivle; yeni ödev ve çalışma seçiminden kaldır, geçmişi koru')}>Arşivle</button></div>}
 </div>;
}
function Catalogue({data,busy,queue,base}:{data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [editUnit,setEditUnit]=useState(''),[editTopic,setEditTopic]=useState('');
 const [unitName,setUnitName]=useState(''),[unitCode,setUnitCode]=useState(''),[topicName,setTopicName]=useState(''),[unitId,setUnitId]=useState(''),[lo,setLo]=useState(''),[hi,setHi]=useState('');
 const [testId,setTestId]=useState(''),[topicId,setTopicId]=useState(''),[number,setNumber]=useState('1'),[questions,setQuestions]=useState(''),[testLo,setTestLo]=useState(''),[testHi,setTestHi]=useState(''),[evidence,setEvidence]=useState('');
 const draft=data.tests.find(t=>t.id===testId&&(t.state==='DRAFT'||(t.state==='PUBLISHED'&&t.used===false)));
 const correcting=draft?.state==='PUBLISHED';
 const activeUnits=data.units.filter(u=>!u.archived);
 const validTopic=data.topics.some(t=>t.id===topicId);
 const selectDraft=(id:string)=>{
  const t=data.tests.find(x=>x.id===id&&(x.state==='DRAFT'||(x.state==='PUBLISHED'&&x.used===false)));setTestId(t?.id??'');setTopicId(t?.topicId??'');setNumber(t?String(t.number):'1');setQuestions(t?String(t.questions):'');setTestLo(t?.startPage==null?'':String(t.startPage));setTestHi(t?.endPage==null?'':String(t.endPage));setEvidence(t?.evidence??'');
 };
 const saveTest=(state:'DRAFT'|'PUBLISHED')=>queue({...base(),operation:correcting?'CORRECT_RESOURCE_TEST':'SAVE_RESOURCE_TEST',testId:draft?.id??null,expectedRevision:draft?.revision??null,topicId,number:Number(number),questions:Number(questions),startPage:testLo?Number(testLo):null,endPage:testHi?Number(testHi):null,state,evidence:evidence.trim()||null},data.name+' · '+(data.topics.find(t=>t.id===topicId)?.name??'')+' · Test '+number+' / '+questions+' soru · '+(correcting?'doğrulanmış test düzeltmesi':state==='PUBLISHED'?'doğrulama kaynağıyla yayımla':'taslak kaydet'));
 return <div className="space-y-3">
  <AdminResourceImportPanel detail={data} busy={busy} queue={queue}/>
  <section className="rounded-xl border p-4 bg-white space-y-3">
   <h3 className="font-semibold">Üniteler ({data.unitCount})</h3>
   {data.units.length>0&&<div className="divide-y">{data.units.map(u=><div key={u.id} className="py-2 flex gap-2 flex-wrap items-center justify-between"><span className="text-sm">{u.code} · {u.name}{u.archived?' · Arşiv':''}</span><div className="flex gap-1"><button type="button" className={action} disabled={busy||u.archived} onClick={()=>{setEditUnit(u.id);setUnitName(u.name);setUnitCode(u.code);}}>Düzenle</button><button type="button" className={action} disabled={busy||(!u.archived&&data.topics.some(t=>t.unitId===u.id))} onClick={()=>queue({...base(),operation:'SET_RESOURCE_UNIT_ARCHIVED',unitId:u.id,archived:!u.archived},u.name+' · '+(u.archived?'yeniden etkinleştir':'boş üniteyi arşivle'))}>{u.archived?'Etkinleştir':'Arşivle'}</button></div></div>)}</div>}
   <p className="text-xs text-slate-500">Konu içeren üniteler arşivlenemez.</p>
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Ünite adı<input className={field} disabled={busy} value={unitName} maxLength={120} onChange={e=>setUnitName(e.target.value)}/></label>
    <label className="text-sm">Ünite kodu<input className={field} disabled={busy} value={unitCode} maxLength={30} placeholder="U1" onChange={e=>setUnitCode(e.target.value)}/></label>
   </div>
   <button className={action} type="button" disabled={busy||!unitName.trim()||!unitCode.trim()} onClick={()=>queue({...base(),...(editUnit?{operation:'UPDATE_RESOURCE_UNIT',unitId:editUnit}:{operation:'CREATE_RESOURCE_UNIT'}),name:unitName,code:unitCode},data.name+' · '+unitName.trim()+(editUnit?' ünitesini düzelt':' ünitesini ekle'))}>{editUnit?'Üniteyi güncelle':'Ünite ekle'}</button>{editUnit&&<button type="button" className={action} disabled={busy} onClick={()=>{setEditUnit('');setUnitName('');setUnitCode('');}}>Vazgeç</button>}
  </section>
  <section className="rounded-xl border p-4 bg-white space-y-3"><h3 className="font-semibold">Konular ({data.topicCount})</h3>
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Konu adı<input className={field} disabled={busy} value={topicName} maxLength={160} onChange={e=>setTopicName(e.target.value)}/></label>
    <label className="text-sm">Ünite<select className={field} disabled={busy} value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Ünitesiz</option>{activeUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <label className="text-sm">İlk sayfa<input className={field} disabled={busy} type="number" min={data.startPage??1} value={lo} onChange={e=>setLo(e.target.value)}/></label>
    <label className="text-sm">Son sayfa<input className={field} disabled={busy} type="number" max={data.endPage??undefined} value={hi} onChange={e=>setHi(e.target.value)}/></label>
   </div>
   <button className={action} type="button" disabled={busy||!topicName.trim()||!lo||!hi} onClick={()=>queue({...base(),...(editTopic?{operation:'UPDATE_RESOURCE_TOPIC',topicId:editTopic}:{operation:'CREATE_RESOURCE_TOPIC'}),name:topicName,unitId:unitId||null,startPage:Number(lo),endPage:Number(hi)},topicName.trim()+' · '+lo+'–'+hi+'. sayfa konusunu '+(editTopic?'düzelt':'ekle'))}>{editTopic?'Konuyu güncelle':'Konu ekle'}</button>{editTopic&&<button type="button" className={action} disabled={busy} onClick={()=>{setEditTopic('');setTopicName('');setUnitId('');setLo('');setHi('');}}>Vazgeç</button>}
   <p className="text-xs text-slate-500">Testi veya ödevi olan konularda ünite ve sayfa değişikliği kilitli; ad düzeltilebilir.</p>
   <div className="divide-y">{data.topics.map(t=><div key={t.id} className="py-2 text-sm flex flex-wrap justify-between items-center gap-2"><div><span className="font-medium">{t.name}</span><span className="text-xs text-slate-500"> · s. {t.startPage}–{t.endPage}{t.unitId?' · '+(data.units.find(u=>u.id===t.unitId)?.name??'Ünite'):''}</span></div><button type="button" className={action} disabled={busy} onClick={()=>{setEditTopic(t.id);setTopicName(t.name);setUnitId(t.unitId??'');setLo(String(t.startPage));setHi(String(t.endPage));}}>Düzenle</button></div>)}</div>
  </section>
  <section className="rounded-xl border p-4 bg-white space-y-3"><h3 className="font-semibold">Testler ({data.testCount})</h3>
   <label className="text-sm font-medium">İşlem<select className={field} disabled={busy} value={testId} onChange={e=>selectDraft(e.target.value)}><option value="">Yeni test</option>{data.tests.filter(t=>t.state==='DRAFT'||(t.state==='PUBLISHED'&&t.used===false)).map(t=><option key={t.id} value={t.id}>{data.topics.find(x=>x.id===t.topicId)?.name??'Konu'} · Test {t.number} ({t.state==='PUBLISHED'?'Yayında · düzelt':'Taslak'})</option>)}</select></label>
   <label className="text-sm font-medium">Konu<select className={field} disabled={busy||Boolean(draft)} value={topicId} onChange={e=>setTopicId(e.target.value)}><option value="">Konu seçin</option>{data.topics.map(t=><option key={t.id} value={t.id}>{t.name} · s. {t.startPage}–{t.endPage}</option>)}</select></label>
   <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Test numarası<input type="number" min={1} className={field} disabled={busy||Boolean(draft)} value={number} onChange={e=>setNumber(e.target.value)}/></label>
    <label className="text-sm">Soru sayısı<input type="number" min={1} max={10000} className={field} disabled={busy} value={questions} onChange={e=>setQuestions(e.target.value)}/></label>
    <label className="text-sm">İlk sayfa (isteğe bağlı)<input type="number" min={1} className={field} disabled={busy} value={testLo} onChange={e=>setTestLo(e.target.value)}/></label>
    <label className="text-sm">Son sayfa (isteğe bağlı)<input type="number" min={1} className={field} disabled={busy} value={testHi} onChange={e=>setTestHi(e.target.value)}/></label>
   </div>
   <label className="text-sm font-medium">Doğrulama kaynağı<input className={field} disabled={busy} value={evidence} maxLength={500} onChange={e=>setEvidence(e.target.value)} placeholder="ISBN, resmî dijital baskı, sayfa vb."/></label>
   <p className="text-xs text-slate-500">Yalnız doğrulanmış testleri yayımlayın. Ödevde kullanılan testin içeriği kilitlidir; arşivlenebilir veya yeniden yayımlanabilir.</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={busy||correcting||!validTopic||!number||!questions} onClick={()=>saveTest('DRAFT')}>Taslak kaydet</button><button type="button" className={primary} disabled={busy||!validTopic||!number||!questions||!evidence.trim()} onClick={()=>saveTest('PUBLISHED')}>{correcting?'Düzeltmeyi onaya gönder':'Yayımla'}</button></div>
   <div className="divide-y max-h-72 overflow-auto">{data.tests.map(t=><div key={t.id} className="py-2 flex items-center justify-between gap-2 text-sm"><div><p className="font-medium">{data.topics.find(x=>x.id===t.topicId)?.name??'Konu'} · Test {t.number}</p><p className="text-xs text-slate-500">{t.questions} soru{t.startPage!==null?' · s. '+t.startPage+'–'+t.endPage:''}</p></div><span className={'text-xs rounded px-2 py-1 '+(t.state==='PUBLISHED'?'bg-emerald-50 text-emerald-900':'bg-slate-100 text-slate-700')}>{t.state==='PUBLISHED'?'Yayında':t.state==='DRAFT'?'Taslak':'Arşiv'}</span>{t.state!=='DRAFT'&&<button type="button" className={action} disabled={busy} onClick={()=>queue({...base(),operation:'SET_RESOURCE_TEST_ARCHIVED',testId:t.id,expectedRevision:t.revision,archived:t.state!=='ARCHIVED'},'Test '+t.number+' · '+(t.state==='ARCHIVED'?'yeniden yayımla':'arşivle; ödev geçmişi korunur'))}>{t.state==='ARCHIVED'?'Etkinleştir':'Arşivle'}</button>}</div>)}</div>
  </section>
 </div>;
}
function AssignmentEditor({studentId,data,busy,queue,base}:{key?:string;studentId?:string;data:ResourceDetail;busy:boolean;queue:Queue;base:Base}){
 const [kind,setKind]=useState<ResourceTargetKind>(studentId?'STUDENT':'CLASS'),[targetId,setTargetId]=useState(studentId??'');
 const targets=data.targets.filter(t=>t.kind===kind&&!data.assignments.some(a=>a.kind===kind&&a.targetId===t.id));
 const target=targets.find(t=>t.id===targetId);
 const assign=()=>{if(target&&!busy)queue({...base(),operation:'ASSIGN_RESOURCE',kind,targetId},data.name+' → '+target.name+' ('+labels[kind]+')');};
 if(studentId)return <button className={primary} type="button" disabled={busy||!target} onClick={assign}>Kaynağı ata</button>;
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <h3 className="font-semibold">Kaynak atamaları ({data.assignmentCount})</h3>
  <label className="text-sm font-medium">Atama türü<select className={field} disabled={busy} value={kind} onChange={e=>{setKind(e.target.value as ResourceTargetKind);setTargetId('');}}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label className="text-sm font-medium">Hedef<select className={field} disabled={busy} value={targetId} onChange={e=>setTargetId(e.target.value)}><option value="">Seçiniz</option>{targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
  <p className="text-xs text-slate-500">Seçili kademe, uygun sınıf seviyesi ve öğretmen branşıyla sınırlı.</p>
  <button className={primary} type="button" disabled={busy||!target} onClick={assign}>Kaynağı ata</button>
  <div className="divide-y">{data.assignments.map(a=><div key={a.kind+':'+a.id} className="py-2 flex items-center justify-between gap-2"><span className="text-sm">{a.name} · <span className="text-xs text-slate-500">{labels[a.kind]}</span></span><button type="button" disabled={busy} className="text-xs rounded border border-rose-200 text-rose-800 px-2 py-1" onClick={()=>queue({...base(),operation:'REVOKE_RESOURCE',kind:a.kind,targetId:a.targetId,assignmentId:a.id},data.name+' · '+a.name+' atamasını kaldır; geçmiş kayıtlar silinmez.')}>Kaldır</button></div>)}</div>
  {!data.assignments.length&&<p className="text-sm text-slate-500">Aktif atama bulunmuyor.</p>}
 </div>;
}
