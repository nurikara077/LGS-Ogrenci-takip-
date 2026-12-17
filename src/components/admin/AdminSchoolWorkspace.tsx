import React,{useEffect,useRef,useState} from 'react';
import {RefreshCw,Users,Building2,BookOpen,GraduationCap} from 'lucide-react';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {adminSchoolRequest,parseAdminSchoolAccess,parseAdminDirectory,parseAdminMutationResult,parseAdminMutation,type AdminDirectory,type DirectoryKind,type TeacherAccount,type AdminSchoolMutation,type RelationKind} from '../../utils/adminSchoolManagement';

const field='block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm';
const action='rounded-lg px-3 py-2 text-sm font-semibold border border-slate-300 bg-white text-slate-800 disabled:opacity-40';
const primary='rounded-lg px-3 py-2 text-sm font-semibold bg-blue-900 text-white disabled:opacity-40';
const titles:Record<DirectoryKind,string>={TEACHERS:'Öğretmenler',CLASSES:'Sınıflar',STUDENTS:'Öğrenciler',RESOURCES:'Kaynaklar'};
const icons={TEACHERS:GraduationCap,CLASSES:Building2,STUDENTS:Users,RESOURCES:BookOpen};
const norm=(s:string)=>s.toLocaleLowerCase('tr-TR').trim();
const relationLabel:Record<RelationKind,string>={CLASS:'Sınıf',PRIVATE_STUDENT:'Bireysel öğrenci',INSTITUTIONAL_STUDENT:'Kurum öğrenci ataması'};

export function AdminSchoolWorkspace({kind,preferredLevel,onLevelChange}:{key?:string;kind:DirectoryKind;preferredLevel?:SchoolLevel|null;onLevelChange?:(l:SchoolLevel)=>void}){
 const [allowed,setAllowed]=useState<SchoolLevel[]|null>(null),[level,setLevel]=useState<SchoolLevel|null>(null),[data,setData]=useState<AdminDirectory|null>(null);
 const [revision,setRevision]=useState(0),[accessRevision,setAccessRevision]=useState(0),[error,setError]=useState(''),[query,setQuery]=useState(''),[teacherId,setTeacherId]=useState('');
 const [grade,setGrade]=useState('ALL'),[subject,setSubject]=useState('ALL'),[classFilter,setClassFilter]=useState('ALL');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[review,setReview]=useState<{payload:AdminSchoolMutation;label:string}|null>(null);
 const write=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();setAllowed(null);setData(null);setError('');
  void adminSchoolRequest('admin-school-management-access',null,undefined,c.signal).then(parseAdminSchoolAccess).then(x=>{
   if(c.signal.aborted)return;const preferred=preferredLevel&&x.allowedLevels.includes(preferredLevel)?preferredLevel:x.allowedLevels[0]??null;
   setAllowed(x.allowedLevels);setLevel(preferred);if(preferred)onLevelChange?.(preferred);
  }).catch(()=>{if(!c.signal.aborted){setAllowed([]);setLevel(null);setError('Yönetici kademe yetkisi doğrulanamadı.');}});
  return()=>c.abort();
 },[accessRevision]);
 useEffect(()=>{
  if(!level||!allowed?.includes(level))return;
  const c=new AbortController();setData(null);setError('');
  void adminSchoolRequest('admin-school-directory',level,{kind},c.signal).then(x=>parseAdminDirectory(x,level,kind)).then(x=>{
   if(!c.signal.aborted){setAllowed(x.allowedLevels);setData(x);}
  }).catch(()=>{if(!c.signal.aborted){setData(null);setError('Seçili kademenin güncel verileri doğrulanamadı.');}});
  return()=>c.abort();
 },[level,kind,revision,accessRevision]);
 useEffect(()=>()=>{write.current?.abort();},[]);
 const visible=data?.educationLevel===level&&data.kind===kind?data:null;
 const chooseLevel=(next:SchoolLevel)=>{
  if(busy||!allowed?.includes(next)||next===level)return;
  setData(null);setLevel(next);onLevelChange?.(next);setQuery('');setTeacherId('');setGrade('ALL');setSubject('ALL');setClassFilter('ALL');setReview(null);setNotice('');setError('');
 };
 const reload=()=>{if(busy)return;setData(null);setReview(null);setRevision(x=>x+1);};
 const recheckAccess=()=>{if(busy)return;setData(null);setReview(null);setAllowed(null);setLevel(null);setTeacherId('');setAccessRevision(x=>x+1);};
 const queue=(p:unknown,label:string)=>{
  if(!level||!visible||busy)return;
  try{setReview({payload:parseAdminMutation(p),label});setNotice('');setError('');}
  catch{setError('İşlem bilgilerini kontrol edin.');}
 };
 const save=async()=>{
  if(!review||!level||busy||write.current)return;
  const c=new AbortController();write.current=c;setBusy(true);setError('');
  try{
   const result=parseAdminMutationResult(await adminSchoolRequest('admin-school-mutate',level,review.payload,c.signal),level,review.payload);
   if(!c.signal.aborted){setNotice(result.changed?'İşlem kaydedildi.':'Kayıt zaten güncel.');setReview(null);setData(null);setRevision(x=>x+1);}
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'İşlem doğrulanamadı.');}
  finally{write.current=null;if(!c.signal.aborted)setBusy(false);}
 };
 const Icon=icons[kind],q=norm(query);
 const teachers=visible?.teachers.filter(t=>norm(t.name+' '+t.email).includes(q))??[];
 const selected=visible?.teachers.find(t=>t.id===teacherId)??null;
 const classes=visible?.classes.filter(c=>norm(c.name).includes(q)&&(grade==='ALL'||c.gradeLevel===Number(grade)))??[];
 const students=visible?.students.filter(s=>norm(s.name+' '+(s.studentNumber??'')).includes(q)&&(classFilter==='ALL'||(classFilter==='PRIVATE'?s.classId===null:s.classId===classFilter)))??[];
 const resources=visible?.resources.filter(r=>norm(r.name+' '+(r.subjectName??'')).includes(q)&&(grade==='ALL'||r.gradeLevel===Number(grade))&&(subject==='ALL'||r.subjectId===subject))??[];
 const availableGrades=level==='MIDDLE_SCHOOL'?[5,6,7,8]:[9,10,11,12];
 const truncated=visible&&(visible.teacherCount>visible.teachers.length||visible.classCount>visible.classes.length||visible.studentCount>visible.students.length||visible.subjectCount>visible.subjects.length||visible.resourceCount>visible.resources.length);
 return <section className="space-y-4" aria-label={titles[kind]}>
  <header className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 flex flex-wrap gap-3 justify-between items-center">
   <div className="flex items-center gap-3"><div className="rounded-xl bg-blue-50 text-blue-900 p-3"><Icon className="h-6 w-6" aria-hidden="true"/></div><div><h1 className="text-xl font-bold text-slate-900">{titles[kind]}</h1><p className="text-sm text-slate-500">{kind==='TEACHERS'?'Tek hesap · kademe branşı ve atamaları':'Kademe bazlı kurum kayıtları'}</p></div></div>
   <button type="button" disabled={busy} onClick={recheckAccess} className={action}><RefreshCw className="inline h-4 w-4 mr-1" aria-hidden="true"/>Yetkiyi yenile</button>
  </header>
  {allowed===null&&<p role="status" className="p-4 rounded-xl bg-white border text-sm">Yönetici yetkileri doğrulanıyor…</p>}
  {allowed?.length===0&&<p className="p-4 rounded-xl bg-amber-50 text-amber-900 text-sm">Bu hesap için aktif okul kademesi yetkisi bulunamadı.</p>}
  {allowed&&allowed.length>0&&<div className="flex gap-2 flex-wrap" aria-label="Okul kademesi">{allowed.map(l=><button key={l} type="button" disabled={busy} aria-pressed={l===level} onClick={()=>chooseLevel(l)} className={l===level?primary:action}>{SCHOOL_LEVEL_LABELS[l]}</button>)}</div>}
  {error&&<p role="alert" className="rounded-xl bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 text-emerald-900 p-3 text-sm">{notice}</p>}
  {level&&!visible&&!error&&<p role="status" className="rounded-xl border bg-white p-4 text-sm">Okul kayıtları doğrulanıyor…</p>}
  {visible&&<>
   {truncated&&<p className="text-xs p-2 rounded bg-amber-50 text-amber-900">Liste sınırına ulaşıldı. Gösterilen kayıt sayısı toplamdan az olabilir.</p>}
   <div className="rounded-xl border bg-white p-3 flex flex-wrap gap-2 items-end">
    <label className="flex-1 min-w-[160px] text-sm font-medium">Ara<input className={field} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ad veya numara"/></label>
    {(kind==='CLASSES'||kind==='RESOURCES')&&<label className="text-sm font-medium">Sınıf seviyesi<select className={field} value={grade} onChange={e=>setGrade(e.target.value)}><option value="ALL">Tümü</option>{availableGrades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>}
    {kind==='STUDENTS'&&<label className="text-sm font-medium">Sınıf<select className={field} value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="ALL">Tümü</option><option value="PRIVATE">Bireysel</option>{Array.from(new Map(visible.students.filter(s=>s.classId).map(s=>[s.classId!,s.className!])).entries()).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}
    {kind==='RESOURCES'&&<label className="text-sm font-medium">Ders<select className={field} value={subject} onChange={e=>setSubject(e.target.value)}><option value="ALL">Tümü</option>{visible.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    <button type="button" disabled={busy} onClick={reload} className={action}>Yenile</button>
   </div>
   {kind==='TEACHERS'?<>
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-4">
     <div className="rounded-xl border bg-white p-3 space-y-2"><h2 className="font-semibold">{teachers.length} / {visible.teacherCount} öğretmen hesabı</h2>
      {teachers.map(t=><button key={t.id} type="button" disabled={busy} aria-pressed={teacherId===t.id} onClick={()=>{setTeacherId(t.id);setReview(null);setError('');setNotice('');}} className={`block text-left w-full rounded-lg border p-3 ${teacherId===t.id?'border-blue-700 bg-blue-50':'border-slate-200 hover:bg-slate-50'}`}>
       <p className="font-semibold text-slate-900">{t.name}</p><p className="text-xs text-slate-500 break-all">{t.email}</p>
       <p className="text-xs mt-2 text-slate-700">{t.assignedLevels.length?t.assignedLevels.map(l=>SCHOOL_LEVEL_LABELS[l]).join(' · '):'Aktif kademe ataması yok'}</p>
       <p className="text-xs text-slate-500">{t.profileId?(visible.subjects.find(s=>s.id===t.branchId)?.name??'Branş doğrulanmalı'):'Bu kademede profil yok'}</p>
      </button>)}
      {!teachers.length&&<p className="text-sm text-slate-500 py-3">Öğretmen hesabı bulunamadı.</p>}
     </div>
     <div className="space-y-3">
      {selected?<TeacherEditor key={level+':'+selected.id+':'+(selected.branchId??'none')+':'+revision} account={selected} data={visible} busy={busy} queue={queue}/>:<p className="rounded-xl p-5 border bg-white text-sm text-slate-500">Branş ve atama yönetimi için bir öğretmen hesabı seçin.</p>}
      <SubjectCreator key={level+':'+revision} busy={busy} queue={queue}/>
     </div>
    </div>
    {review&&<section className="rounded-xl bg-blue-50 border border-blue-200 p-4 space-y-2" aria-label="Atama işlemi önizlemesi"><h2 className="font-bold text-sm">{SCHOOL_LEVEL_LABELS[level!]} · İşlemi doğrulayın</h2><p className="text-sm">{review.label}</p>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={primary} onClick={()=>void save()}>{busy?'Kaydediliyor…':'Onayla ve kaydet'}</button><button type="button" disabled={busy} className={action} onClick={()=>setReview(null)}>Vazgeç</button></div></section>}
   </>:kind==='CLASSES'?<DirectoryTable columns={['Sınıf','Sınıf seviyesi']} rows={classes.map(c=>[c.name,c.gradeLevel+'. sınıf'])} count={visible.classCount}/>
    :kind==='STUDENTS'?<DirectoryTable columns={['Öğrenci','Okul numarası','Sınıf']} rows={students.map(s=>[s.name,s.studentNumber??'—',s.className??'Bireysel'])} count={visible.studentCount}/>
    :<DirectoryTable columns={['Kaynak','Ders','Sınıf','Sayfa']} rows={resources.map(r=>[r.name,r.subjectName??'—',r.gradeLevel+'. sınıf',r.totalPages===null?'—':String(r.totalPages)])} count={visible.resourceCount}/>}
  </>}
 </section>;
}

function TeacherEditor({account,data,busy,queue}:{key?:string;account:TeacherAccount;data:AdminDirectory;busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [branch,setBranch]=useState(account.branchId??''),[kind,setKind]=useState<'CLASS'|'PRIVATE_STUDENT'>('CLASS'),[target,setTarget]=useState('');
 const base=()=>({requestId:crypto.randomUUID(),teacherUserId:account.id,expectedProfileId:account.profileId,expectedBranchId:account.branchId});
 const targets=kind==='CLASS'?data.classes:data.students;
 const validBranch=data.subjects.some(s=>s.id===account.branchId);
 const selectedTarget=targets.find(t=>t.id===target);
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <div><h2 className="font-bold">{account.name}</h2><p className="text-xs text-slate-500">{SCHOOL_LEVEL_LABELS[data.educationLevel]} · Aynı e-posta hesabı</p></div>
  <label className="text-sm font-medium">Branş<select className={field} value={branch} disabled={busy||!account.branchEditable} onChange={e=>setBranch(e.target.value)}><option value="">Branş seçin</option>{data.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  {!account.branchEditable&&<p className="text-xs text-slate-500">Mevcut atama veya çalışma geçmişi nedeniyle branş değişikliği kilitli.</p>}
  <button type="button" disabled={busy||!account.branchEditable||!branch||branch===account.branchId} className={action} onClick={()=>queue({...base(),operation:'SET_BRANCH',branchId:branch},account.name+' · '+(data.subjects.find(s=>s.id===branch)?.name??'')+' branşını kaydet')}>Branşı kaydet</button>
  {(!account.profileId||!validBranch)&&<p className="text-sm text-slate-500">Atama yapabilmek için bu kademede aktif bir branş tanımlayın.</p>}
  {account.profileId&&validBranch&&<div className="border-t pt-3 space-y-2">
   <label className="text-sm font-medium">Atama türü<select className={field} value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as typeof kind);setTarget('');}}><option value="CLASS">Sınıf</option><option value="PRIVATE_STUDENT">Bireysel öğrenci</option></select></label>
   <label className="text-sm font-medium">{relationLabel[kind]}<select className={field} value={target} disabled={busy} onChange={e=>setTarget(e.target.value)}><option value="">Seçiniz</option>{targets.map(t=><option key={t.id} value={t.id}>{t.name}{'studentNumber' in t&&t.studentNumber?' · '+t.studentNumber:''}</option>)}</select></label>
   <button type="button" className={primary} disabled={busy||!selectedTarget||account.assignments.some(a=>a.kind===kind&&a.targetId===target)} onClick={()=>queue({...base(),operation:'ASSIGN',kind,targetId:target},account.name+' → '+selectedTarget?.name+' ('+relationLabel[kind]+')')}>Atama oluştur</button>
  </div>}
  <div className="border-t pt-3 space-y-2"><h3 className="font-semibold text-sm">Aktif atamalar ({account.assignmentCount})</h3>
   {!account.assignmentCount&&<p className="text-xs text-slate-500">Branş tek başına okul erişimi oluşturmaz.</p>}
   {account.assignments.map(r=><div key={r.kind+':'+r.id} className="flex justify-between items-center gap-2 rounded-lg bg-slate-50 p-2"><div className="min-w-0"><p className="text-sm font-medium break-words">{r.name}</p><p className="text-xs text-slate-500">{relationLabel[r.kind]}{r.subjectName?' · '+r.subjectName:''}</p></div>
    <button type="button" disabled={busy} className="rounded border px-2 py-1 text-xs text-rose-700 shrink-0 disabled:opacity-40" onClick={()=>queue({...base(),operation:'REVOKE',kind:r.kind,targetId:r.targetId,relationId:r.id},account.name+' · '+r.name+' atamasını kaldır. Geçmiş kayıtlar korunur.')}>Kaldır</button></div>)}
  </div>
 </div>;
}
function SubjectCreator({busy,queue}:{key?:string;busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [open,setOpen]=useState(false),[name,setName]=useState(''),[code,setCode]=useState('');
 return <div className="rounded-xl border bg-white p-4 space-y-3"><button type="button" className={action} disabled={busy} onClick={()=>setOpen(v=>!v)}>{open?'Kapat':'Kademeye ders / branş ekle'}</button>
  {open&&<><label className="text-sm font-medium">Ders adı<input className={field} disabled={busy} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label><label className="text-sm font-medium">Ders kodu<input className={field} disabled={busy} value={code} maxLength={20} placeholder="MAT, FIZ" onChange={e=>setCode(e.target.value)}/></label>
   <button type="button" className={primary} disabled={busy||!name.trim()||!code.trim()} onClick={()=>queue({requestId:crypto.randomUUID(),operation:'CREATE_SUBJECT',name,code},name.trim()+' dersini bu kademeye ekle')}>Dersi kontrol et</button></>}
 </div>;
}
function DirectoryTable({columns,rows,count}:{columns:string[];rows:string[][];count:number}){
 return <div className="rounded-xl border bg-white overflow-hidden"><p className="p-3 text-sm font-semibold">{rows.length} / {count} kayıt</p><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-slate-600"><tr>{columns.map(c=><th key={c} className="px-4 py-2">{c}</th>)}</tr></thead><tbody className="divide-y">{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody></table></div>{!rows.length&&<p className="p-5 text-center text-sm text-slate-500">Bu filtrede kayıt yok.</p>}</div>;
}
