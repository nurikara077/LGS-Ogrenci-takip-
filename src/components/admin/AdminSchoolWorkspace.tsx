import {AdminLifecyclePanel} from './AdminLifecyclePanel';
import {AdminResourceManager,StudentResourceShortcut} from './AdminResourceManager';
import React,{useEffect,useRef,useState} from 'react';
import {RefreshCw,Users,Building2,BookOpen,GraduationCap} from 'lucide-react';
import {SchoolAccessDenied,SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {parseClassDetail,adminSchoolRequest,parseAdminSchoolAccess,parseAdminDirectory,parseAdminMutationResult,parseAdminMutation,type AdminDirectory,type DirectoryKind,type TeacherAccount,type AdminSchoolMutation,type RelationKind,type SchoolClass,type SchoolStudent} from '../../utils/adminSchoolManagement';

const field='block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm';
const action='rounded-lg px-3 py-2 text-sm font-semibold border border-slate-300 bg-white text-slate-800 disabled:opacity-40';
const primary='rounded-lg px-3 py-2 text-sm font-semibold bg-blue-900 text-white disabled:opacity-40';
const titles:Record<DirectoryKind,string>={TEACHERS:'Öğretmenler',CLASSES:'Sınıflar',STUDENTS:'Öğrenciler',RESOURCES:'Kaynaklar'};
const icons={TEACHERS:GraduationCap,CLASSES:Building2,STUDENTS:Users,RESOURCES:BookOpen};
const norm=(s:string)=>s.toLocaleLowerCase('tr-TR').trim();
const relationLabel:Record<RelationKind,string>={CLASS:'Sınıf',PRIVATE_STUDENT:'Bireysel öğrenci',INSTITUTIONAL_STUDENT:'Kurum öğrenci ataması'};

function matchesStudent(student:SchoolStudent,search:string,branch:string){
 return norm(student.name+' '+(student.studentNumber??'')).includes(search)
  && (branch==='ALL'||(branch==='PRIVATE'?student.classId===null:student.classId===branch));
}

export function AdminSchoolWorkspace({kind,preferredLevel,onLevelChange}:{key?:string;kind:DirectoryKind;preferredLevel?:SchoolLevel|null;onLevelChange?:(l:SchoolLevel)=>void}){
 const [allowed,setAllowed]=useState<SchoolLevel[]|null>(null),[level,setLevel]=useState<SchoolLevel|null>(null),[data,setData]=useState<AdminDirectory|null>(null);
 const [revision,setRevision]=useState(0),[accessRevision,setAccessRevision]=useState(0),[error,setError]=useState(''),[query,setQuery]=useState(''),[teacherId,setTeacherId]=useState(''),[resourceId,setResourceId]=useState('');
 const [grade,setGrade]=useState('ALL'),[subject,setSubject]=useState('ALL'),[classFilter,setClassFilter]=useState('ALL');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[review,setReview]=useState<{payload:AdminSchoolMutation;label:string}|null>(null);
 const [studentId,setStudentId]=useState('');
 const studentEdited=useRef(false);
 const [resetId,setResetId]=useState('');
 const startReset=(id:string)=>{
  if(busy||review)return;
  if(kind==='STUDENTS'&&studentEdited.current){
   setError('Şifre sıfırlamadan önce öğrenci değişikliklerini kaydedin veya iptal edin.');
   return;
  }
  setError('');setNotice('');setResetId(id);
 };
 function selectStudent(id:string){
  if(id===studentId)return true;
  if(studentEdited.current&&!window.confirm('Öğrencinin kaydedilmemiş değişiklikleri silinecek. Devam etmek istiyor musunuz?'))return false;
  studentEdited.current=false;
  setStudentId(id);
  return true;
 }
 const write=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();setAllowed(null);setData(null);setError('');
  void adminSchoolRequest('admin-school-management-access',null,undefined,c.signal).then(parseAdminSchoolAccess).then(x=>{
   if(c.signal.aborted)return;const preferred=preferredLevel&&x.allowedLevels.includes(preferredLevel)?preferredLevel:x.allowedLevels[0]??null;
   setAllowed(x.allowedLevels);setLevel(preferred);if(preferred)onLevelChange?.(preferred);
  }).catch(e=>{
   if(c.signal.aborted)return;
   setLevel(null);
   setError(e instanceof SchoolAccessDenied?e.message:'Kademe bilgileri alınamadı. Lütfen yetkiyi yenileyin.');
  });
  return()=>c.abort();
 },[accessRevision]);
 useEffect(()=>{
  if(!level||!allowed?.includes(level))return;
  studentEdited.current=false;
  setStudentId('');
  const c=new AbortController();setData(null);setError('');
  void adminSchoolRequest('admin-school-directory',level,{kind},c.signal).then(x=>parseAdminDirectory(x,level,kind)).then(x=>{
   if(!c.signal.aborted){setAllowed(x.allowedLevels);setData(x);}
  }).catch(()=>{if(!c.signal.aborted){setData(null);setError('Seçili kademenin güncel verileri doğrulanamadı.');}});
  return()=>c.abort();
 },[level,kind,revision,accessRevision]);
 useEffect(()=>()=>{write.current?.abort();write.current=null;},[]);
 const confirmation=useRef<HTMLElement>(null),feedback=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{
  const target=review?confirmation.current:(error||notice)?feedback.current:null;
  if(target){
   target.focus({preventScroll:true});
   target.scrollIntoView?.({block:'center'});
  }
 },[review,error,notice]);
 const visible=data?.educationLevel===level&&data.kind===kind?data:null;
 const chooseLevel=(next:SchoolLevel)=>{
  if(busy||!allowed?.includes(next)||next===level)return;
  if(!selectStudent(''))return;
  setData(null);setLevel(next);onLevelChange?.(next);setQuery('');setTeacherId('');setResourceId('');setGrade('ALL');setSubject('ALL');setClassFilter('ALL');setReview(null);setNotice('');setError('');
 };
 const reload=()=>{if(busy)return;setData(null);setReview(null);setRevision(x=>x+1);};
 const recheckAccess=()=>{if(busy||!selectStudent(''))return;setData(null);setReview(null);setAllowed(null);setLevel(null);setTeacherId('');setResourceId('');setQuery('');setGrade('ALL');setSubject('ALL');setClassFilter('ALL');setAccessRevision(x=>x+1);};
 const queue=(p:unknown,label:string)=>{
  if(!level||!visible||busy)return;
  try{
   const pending={payload:parseAdminMutation(p),label};
   setNotice('');setError('');
   if(pending.payload.operation==='CREATE_STUDENT'){void save(pending);return;}
   setReview(pending);
  }
  catch{setError('İşlem bilgilerini kontrol edin.');}
 };
 const save=async(pending=review)=>{
  if(!pending||!level||busy||write.current)return;
  const c=new AbortController();write.current=c;setBusy(true);setError('');setNotice('');
  const timer=pending.payload.operation==='CREATE_STUDENT'?setTimeout(()=>c.abort(),30000):undefined;
  try{
   const result=parseAdminMutationResult(await adminSchoolRequest('admin-school-mutate',level,pending.payload,c.signal),level,pending.payload);
   if(!c.signal.aborted){if(result.operation==='CREATE_STUDENT'){setQuery('');setClassFilter('ALL');}
    if(result.operation==='CREATE_RESOURCE'){setResourceId(result.entityId);setGrade('ALL');setSubject('ALL');}
    if(result.operation.startsWith('CREATE_'))setQuery('');
    if(result.operation==='CREATE_CLASS')setGrade('ALL');
    setNotice(result.operation==='CREATE_TEACHER'?'Öğretmen hesabı oluşturuldu. Şimdi branş ve sınıf atayabilirsiniz.':result.operation==='CREATE_STUDENT'?'Öğrenci hesabı oluşturuldu.':pending.payload.operation==='IMPORT_RESOURCE_ROWS'?pending.payload.rows.length+' yeni kayıt kaydedildi.':result.changed?'İşlem kaydedildi.':'Kayıt zaten güncel.');setReview(null);setData(null);setRevision(x=>x+1);}
  }catch(e){if(write.current===c&&c.signal.aborted)setError('Sunucu yanıt vermedi. Tekrar denemeden önce öğrenci listesini kontrol edin.');
   else if(!c.signal.aborted)setError(pending.payload.operation==='CREATE_STUDENT'&&e instanceof Error&&e.message.startsWith('Kayıt değişti')?'Kayıt çakışması. E-posta adresi veya okul numarası kullanımda olabilir.':e instanceof Error?e.message:'İşlem doğrulanamadı.');}
  finally{clearTimeout(timer);if(write.current===c){write.current=null;setBusy(false);}}
 };
 const Icon=icons[kind],q=norm(query);
 const teachers=visible?.teachers.filter(t=>norm(t.name+' '+t.email).includes(q))??[];
 const selected=visible?.teachers.find(t=>t.id===teacherId)??null;
 const classes=visible?.classes.filter(c=>norm(c.name).includes(q)&&(grade==='ALL'||c.gradeLevel===Number(grade)))??[];
 const students=visible?.students.filter(s=>matchesStudent(s,q,classFilter))??[];
 const selectedStudent=students.find(s=>s.id===studentId);
 const resetAccount=kind==='TEACHERS'&&visible?.allowedLevels.length===2
  ? teachers.find(t=>t.id===teacherId) : kind==='STUDENTS'?selectedStudent:undefined;
 const resetTarget=resetAccount?.id===resetId?resetAccount:undefined;
 useEffect(()=>{if(resetId&&!resetTarget)setResetId('');},[resetId,resetTarget]);
 function changeFilters(search:string,branch:string){
  if(selectedStudent&&(branch!==classFilter||!matchesStudent(selectedStudent,norm(search),branch))&&!selectStudent(''))return;
  setQuery(search);
  setClassFilter(branch);
  if(kind==='RESOURCES'&&resourceId&&!visible?.resources.some(r=>r.id===resourceId&&norm(r.name+' '+(r.subjectName??'')).includes(norm(search))))setResourceId('');
 }
 const lockFilters=busy||Boolean(review);
 const resources=visible?.resources.filter(r=>norm(r.name+' '+(r.subjectName??'')).includes(q)&&(grade==='ALL'||r.gradeLevel===Number(grade))&&(subject==='ALL'||r.subjectId===subject))??[];
 const availableGrades=level==='MIDDLE_SCHOOL'?[5,6,7,8]:[9,10,11,12];
 const truncated=visible&&(visible.teacherCount>visible.teachers.length||visible.classCount>visible.classes.length||visible.studentCount>visible.students.length||visible.subjectCount>visible.subjects.length||visible.resourceCount>visible.resources.length);
 return <section className="space-y-4" aria-label={titles[kind]}>
  <header className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 flex flex-wrap gap-3 justify-between items-center">
   <div className="flex items-center gap-3"><div className="rounded-xl bg-blue-50 text-blue-900 p-3"><Icon className="h-6 w-6" aria-hidden="true"/></div><div><h1 className="text-xl font-bold text-slate-900">{titles[kind]}</h1><p className="text-sm text-slate-500">{kind==='TEACHERS'?'Tek hesap · kademe branşı ve atamaları':'Kademe bazlı kurum kayıtları'}</p></div></div>
   <button type="button" disabled={busy} onClick={recheckAccess} className={action}><RefreshCw className="inline h-4 w-4 mr-1" aria-hidden="true"/>Yetkiyi yenile</button>
  </header>
  {allowed===null&&!error&&<p role="status" className="p-4 rounded-xl bg-white border text-sm">Yönetici yetkileri doğrulanıyor…</p>}
  {allowed?.length===0&&<p className="p-4 rounded-xl bg-amber-50 text-amber-900 text-sm">Bu hesap için aktif okul kademesi yetkisi bulunamadı.</p>}
  {allowed&&allowed.length>0&&<div className="flex gap-2 flex-wrap" aria-label="Okul kademesi">{allowed.map(l=><button key={l} type="button" disabled={busy} aria-pressed={l===level} onClick={()=>chooseLevel(l)} className={l===level?primary:action}>{SCHOOL_LEVEL_LABELS[l]}</button>)}</div>}
  {error&&!review&&<p ref={feedback} tabIndex={-1} role="alert" className="rounded-xl bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>}
  {notice&&!error&&<p ref={feedback} tabIndex={-1} role="status" className="rounded-xl bg-emerald-50 text-emerald-900 p-3 text-sm">{notice}</p>}
  {level&&!visible&&!error&&<p role="status" className="rounded-xl border bg-white p-4 text-sm">Okul kayıtları doğrulanıyor…</p>}
  {visible&&<>
   {truncated&&<p className="text-xs p-2 rounded bg-amber-50 text-amber-900">Liste sınırına ulaşıldı. Gösterilen kayıt sayısı toplamdan az olabilir.</p>}
   <div className="rounded-xl border bg-white p-3 flex flex-wrap gap-2 items-end">
    <label className="flex-1 min-w-[160px] text-sm font-medium">Ara<input className={field} value={query} disabled={lockFilters} onChange={e=>changeFilters(e.target.value,classFilter)} placeholder="Ad veya numara"/></label>
    {(kind==='CLASSES'||kind==='RESOURCES')&&<label className="text-sm font-medium">Sınıf seviyesi<select className={field} value={grade} disabled={lockFilters} onChange={e=>{setGrade(e.target.value);setResourceId('');}}><option value="ALL">Tümü</option>{availableGrades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>}
    {kind==='STUDENTS'&&<label className="text-sm font-medium">Sınıf<select className={field} value={classFilter} disabled={lockFilters} onChange={e=>changeFilters(query,e.target.value)}><option value="ALL">Tümü</option><option value="PRIVATE">Bireysel</option>{visible.classes.map(c=><option key={c.id} value={c.id}>{c.name}{c.academicYear?' · '+c.academicYear:''}</option>)}</select></label>}
    {kind==='RESOURCES'&&<label className="text-sm font-medium">Ders<select className={field} value={subject} disabled={lockFilters} onChange={e=>{setSubject(e.target.value);setResourceId('');}}><option value="ALL">Tümü</option>{visible.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    <button type="button" disabled={busy} onClick={reload} className={action}>Yenile</button>
   </div>
   {allowed?.length===2 && level && (kind==='TEACHERS'||kind==='STUDENTS') && <RetiredPasswordCount key={kind+level+':'+revision} level={level} disabled={busy||Boolean(review)} />}
   {kind!=='RESOURCES'&&level&&<AdminLifecyclePanel key={level+':lifecycle:'+kind+':'+revision+':'+(resetTarget?.id??'')} resetTarget={resetTarget} closeReset={()=>setResetId('')} level={level} kind={kind} disabled={busy||Boolean(review)} onBusyChange={setBusy} onSaved={message=>{setBusy(false);setNotice(message);setReview(null);setData(null);setRevision(v=>v+1);}}/>}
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
      {resetAccount&&<button type="button" disabled={lockFilters||!!resetTarget} className={action} onClick={()=>startReset(resetAccount.id)}>Öğretmen şifresini sıfırla</button>}
      {selected?<TeacherEditor key={level+':'+selected.id+':'+(selected.branchId??'none')+':'+revision} account={selected} data={visible} busy={busy||Boolean(review)} queue={queue}/>:<p className="rounded-xl p-5 border bg-white text-sm text-slate-500">Branş ve atama yönetimi için bir öğretmen hesabı seçin.</p>}
      <TeacherAccountCreator key={level+':account:'+revision} busy={busy||Boolean(review)} queue={queue}/>
      <SubjectCreator key={level+':'+revision} busy={busy||Boolean(review)} queue={queue}/>
     </div>
    </div>
   </>:kind==='CLASSES'?<ClassManager level={visible.educationLevel} key={level+':classes:'+grade+':'+revision} classes={classes} count={visible.classCount} grades={availableGrades} busy={busy||Boolean(review)} queue={queue}/>:kind==='STUDENTS'?<StudentManager startReset={startReset} resetting={!!resetTarget} key={level+':students:'+revision} students={students} selected={selectedStudent} selectStudent={selectStudent} canAssign={()=>!studentEdited.current} onEdit={()=>{studentEdited.current=true;setResetId('');}} data={visible} saveError={error} busy={busy||Boolean(review)} queue={queue}/>:<AdminResourceManager key={level+':resources:'+revision} resources={resources} data={visible} selectedId={resourceId} onSelect={setResourceId} busy={busy||Boolean(review)} queue={queue}/>}
   {review&&<section ref={confirmation} tabIndex={-1} className="rounded-xl bg-blue-50 border border-blue-200 p-4 space-y-2" aria-label="Yönetim işlemi önizlemesi"><h2 className="font-bold text-sm">{SCHOOL_LEVEL_LABELS[level!]} · İşlemi doğrulayın</h2><p className="text-sm">{review.label}</p>
      {error&&<p role="alert" className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">{error} {review.payload.operation==='CREATE_STUDENT'&&'Bilgileri düzeltmek için Vazgeç’e basın.'}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={primary} onClick={()=>void save()}>{busy?'Kaydediliyor…':'Onayla ve kaydet'}</button><button type="button" disabled={busy} className={action} onClick={()=>{setReview(null);setError('');}}>Vazgeç</button></div></section>}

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
  {data.allowedLevels.length===2&&<div className="border-t pt-3"><button type="button" disabled={busy} className="rounded border border-rose-200 text-rose-800 px-3 py-2 text-sm disabled:opacity-40" onClick={()=>queue({requestId:crypto.randomUUID(),operation:'DEACTIVATE_TEACHER',teacherUserId:account.id,expectedEmail:account.email},account.name+' hesabını her iki kademede pasifleştir. Giriş ve atamalar kapanacak; geçmiş korunacak.')}>Hesabı pasifleştir</button></div>}
 </div>;
}
function TeacherAccountCreator({busy,queue}:{key?:string;busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [open,setOpen]=useState(false),[show,setShow]=useState(false),[error,setError]=useState('');
 const passwordInput=useRef<HTMLInputElement>(null);
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy)return;
  const fields=new FormData(e.currentTarget);
  const name=String(fields.get('fullName')??'').trim(), email=String(fields.get('email')??'').trim().toLowerCase();
  const temporaryPassword=String(fields.get('temporaryPassword')??'');
  if(name.length<2)return setError('Ad soyad en az 2 karakter olmalı.');
  if(!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(email))return setError('Geçerli bir e-posta adresi girin.');
  try{
   const payload=parseAdminMutation({requestId:crypto.randomUUID(),operation:'CREATE_TEACHER',name,email,temporaryPassword});
   setError('');queue(payload,name+' için '+email+' hesabını oluştur');
  }catch{setError('Geçici şifre koşullarını kontrol edin veya “Güçlü şifre üret”e basın.');}
 }
 function generate(){
  const raw=crypto.getRandomValues(new Uint8Array(18));
  setError('');if(passwordInput.current)passwordInput.current.value=Array.from(raw,x=>x.toString(16).padStart(2,'0')).join('')+'Aa!7';setShow(true);
 }
 return <div className="rounded-xl border bg-white p-4 space-y-3">
  <button type="button" className={action} disabled={busy} onClick={()=>{setOpen(v=>!v);setError('');setShow(false);}}>{open?'Kapat':'Yeni öğretmen hesabı'}</button>
  {open&&<form noValidate className="space-y-3" onSubmit={submit} onChange={()=>setError('')}>
   <label className="text-sm font-medium">Ad soyad<input className={field} name="fullName" disabled={busy} maxLength={120}/></label>
   <label className="text-sm font-medium">E-posta<input type="email" autoComplete="off" className={field} name="email" disabled={busy} maxLength={254}/></label>
   <label className="text-sm font-medium">Geçici şifre<input type={show?'text':'password'} autoComplete="new-password" className={field} ref={passwordInput} name="temporaryPassword" disabled={busy} maxLength={128}/></label>
   <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={action} onClick={generate}>Güçlü şifre üret</button><button type="button" disabled={busy} className={action} onClick={()=>setShow(v=>!v)}>{show?'Gizle':'Göster'}</button></div>
   <p className="text-xs text-slate-500">Geçici şifreyi güvenli şekilde öğretmene iletin. En az 16 karakter; büyük/küçük harf, sayı ve özel karakter. İlk girişte değiştirilecek. Hesap, atama yapılana kadar hiçbir kademeyi açmaz.</p>
   {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
   <button type="submit" className={primary} disabled={busy}>Hesabı kontrol et</button>
  </form>}
 </div>;
}
function BranchDetail({level,branch,classes,select}:{key?:string;level:SchoolLevel;branch:SchoolClass;classes:SchoolClass[];select:(id:string)=>void}){
 const [data,setData]=useState<ReturnType<typeof parseClassDetail>|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,retry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setData(null);setFailed(false);
  void adminSchoolRequest('admin-school-class-detail',level,{classId:branch.id},controller.signal)
   .then(value=>parseClassDetail(value,level,branch.id))
   .then(result=>{if(!controller.signal.aborted)setData(result);})
   .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[level,branch.id,revision]);
 return <section aria-label="Şube detayı" className="space-y-4">
  <div className="rounded-xl border bg-white p-4 space-y-3">
   <button type="button" className={action} onClick={()=>select('')}>Sınıf listesine dön</button>
   <h2 className="text-xl font-bold break-words">{branch.name} · Şube detayı</h2>
   <label className="block text-sm font-medium">Şube seç
    <select className={field} value={branch.id} onChange={event=>select(event.target.value)}>
     {classes.map(c=><option key={c.id} value={c.id}>{c.name} · {c.gradeLevel}. sınıf {c.academicYear}</option>)}
    </select>
   </label>
  </div>
  {failed?<div role="alert">Şube bilgileri doğrulanamadı. <button type="button" className={action} onClick={()=>retry(n=>n+1)}>Yeniden dene</button></div>
   :!data?<p role="status">Şube bilgileri yükleniyor…</p>
   :<div className="grid gap-3 lg:grid-cols-3">
    {[
     {title:'Öğrenciler',rows:data.students.map(s=>({id:s.id,name:s.name,note:s.number?'No '+s.number:'Numara belirtilmedi'}))},
     {title:'Branş öğretmenleri',rows:data.teachers.map(t=>({id:t.id,name:t.name,note:t.subject}))},
     {title:'Sınıfa atanan kaynaklar',rows:data.resources.map(b=>({id:b.id,name:b.name,note:[b.subject,b.archived?'Arşivde':''].filter(Boolean).join(' · ')}))},
    ].map(({title,rows})=><section key={title} className="min-w-0 rounded-xl border bg-white p-4">
     <h3 className="font-semibold">{title} ({rows.length})</h3>
     {!rows.length?<p className="text-sm text-slate-600">Kayıt yok.</p>:<ul className="mt-2 divide-y">
      {rows.map(row=><li key={row.id} className="py-2 break-words text-sm">{row.name}
       {row.note&&<span className="block text-xs text-slate-600">{row.note}</span>}</li>)}
     </ul>}
    </section>)}
   </div>}
 </section>;
}

function ClassManager({classes,count,grades,busy,queue,level}:{level:SchoolLevel;key?:string;classes:SchoolClass[];count:number;grades:number[];busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [name,setName]=useState(''),[grade,setGrade]=useState(String(grades[0])),[year,setYear]=useState(()=>{const d=new Date(),y=d.getMonth()>=8?d.getFullYear():d.getFullYear()-1;return y+'-'+(y+1);});
 const [detailId,setDetailId]=useState('');
 const branch=classes.find(c=>c.id===detailId);
 useEffect(()=>{if(detailId&&!branch)setDetailId('');},[branch,detailId]);
 const [editId,setEditId]=useState(''),[editName,setEditName]=useState('');
 useEffect(()=>{if(editId&&!classes.some(c=>c.id===editId)){setEditId('');setEditName('');}},[classes,editId]);
 if(branch)return <BranchDetail key={branch.id} branch={branch} classes={classes} level={level} select={setDetailId}/>;
 return <div className="space-y-4">
  <div className="rounded-xl border bg-white p-4 space-y-3"><h2 className="font-semibold">Yeni sınıf</h2>
   <div className="grid sm:grid-cols-3 gap-3">
    <label className="text-sm font-medium">Sınıf adı<input disabled={busy} className={field} value={name} maxLength={60} placeholder="9-A" onChange={e=>setName(e.target.value)}/></label>
    <label className="text-sm font-medium">Sınıf seviyesi<select disabled={busy} className={field} value={grade} onChange={e=>setGrade(e.target.value)}>{grades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>
    <label className="text-sm font-medium">Öğretim yılı<input disabled={busy} className={field} value={year} maxLength={9} placeholder="2026-2027" onChange={e=>setYear(e.target.value)}/></label>
   </div>
   <button type="button" disabled={busy||!name.trim()} className={primary} onClick={()=>queue({requestId:crypto.randomUUID(),operation:'CREATE_CLASS',name,gradeLevel:Number(grade),academicYear:year},name.trim()+' · '+grade+'. sınıf · '+year+' öğretim yılı')}>Sınıfı kontrol et</button>
  </div>
  <div className="rounded-xl border bg-white p-4 space-y-2"><h2 className="font-semibold">{classes.length} / {count} sınıf</h2>
   {classes.map(c=><div key={c.id} className="flex flex-wrap items-center gap-2 border-t py-3">
    <div className="flex-1 min-w-[130px]"><div className="font-medium text-sm">{c.name}</div><div className="text-xs text-slate-500">{c.gradeLevel}. sınıf</div></div>
    <button type="button" disabled={busy} className={action} aria-label={c.name+' şube detayı'} onClick={()=>{
     setEditId('');setEditName('');setDetailId(c.id);
    }}>Şube detayı</button>
    {editId===c.id?<><input aria-label="Yeni sınıf adı" className={field+' sm:w-auto'} disabled={busy} maxLength={60} value={editName} onChange={e=>setEditName(e.target.value)}/><button type="button" disabled={busy||!editName.trim()||editName.trim()===c.name} className={primary} onClick={()=>queue({requestId:crypto.randomUUID(),operation:'RENAME_CLASS',classId:c.id,expectedName:c.name,expectedGradeLevel:c.gradeLevel,name:editName},c.name+' → '+editName.trim()+' (yalnız ad değişir)')}>Kontrol et</button><button type="button" className={action} disabled={busy} onClick={()=>setEditId('')}>Vazgeç</button></>:<button type="button" disabled={busy} className={action} onClick={()=>{setEditId(c.id);setEditName(c.name);}}>Adı düzenle</button>}
   </div>)}
   {!classes.length&&<p className="text-sm text-slate-500">Bu filtrede kayıt yok.</p>}
  </div>
 </div>;
}
function StudentManager({startReset,resetting,canAssign,students,selected,selectStudent,onEdit,data,busy,queue,saveError}:{
 startReset:(id:string)=>void;resetting:boolean;canAssign:()=>boolean;selected?:SchoolStudent;selectStudent:(id:string)=>boolean;onEdit:()=>void;saveError:string;key?:string;students:SchoolStudent[];data:AdminDirectory;busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [creating,setCreating]=useState(false);
 const selectedId=selected?.id;
 return <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-4">
  <div className="rounded-xl border bg-white p-3 space-y-2">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{students.length} / {data.studentCount} öğrenci</h2><button type="button" className={primary} disabled={busy} onClick={()=>{if(selectStudent(''))setCreating(true);}}>Yeni öğrenci</button></div>
   {students.map(s=><button type="button" key={s.id} disabled={busy} aria-pressed={selectedId===s.id&&!creating} className={'block w-full text-left rounded-lg border p-3 '+(selectedId===s.id&&!creating?'border-blue-700 bg-blue-50':'border-slate-200 hover:bg-slate-50')} onClick={()=>{if(selectStudent(s.id))setCreating(false);}}>
    <p className="text-sm font-semibold">{s.name}</p><p className="text-xs text-slate-500">{s.studentNumber?'No: '+s.studentNumber+' · ':''}{s.className??'Bireysel öğrenci'}</p>
   </button>)}
   {!students.length&&<p className="p-3 text-sm text-slate-500">Bu filtrede öğrenci yok.</p>}
  </div>
  {creating?<StudentForm saveError={saveError} key="new" classes={data.classes} school={data.educationLevel} busy={busy} queue={queue}/>:selected?.edit?<div className="min-w-0 space-y-3">
   {selected.edit.singleSchool&&<button type="button" disabled={busy||resetting} className={action} onClick={()=>startReset(selected.id)}>Öğrenci şifresini sıfırla</button>}
   <StudentResourceShortcut key={data.educationLevel+':'+selected.id} student={selected} school={data.educationLevel} busy={busy} queue={queue} canAssign={canAssign}/>
   <StudentForm onEdit={onEdit} key={selected.id+':'+selected.edit.version} student={selected} classes={data.classes} school={data.educationLevel} busy={busy} queue={queue}/></div>:<p className="p-5 rounded-xl bg-white border text-sm text-slate-500">Öğrenci ekleyin veya düzenlemek için listeden bir öğrenci seçin.</p>}
 </div>;
}
function StudentForm({student,classes,school,busy,queue,saveError,onEdit}:{onEdit?:()=>void;saveError?:string;key?:string;student?:SchoolStudent;classes:SchoolClass[];school:SchoolLevel;busy:boolean;queue:(p:unknown,label:string)=>void}){
 const [attempted,setAttempted]=useState(false);
 const [localError,setLocalError]=useState('');
 const retry=useRef<string|null>(null);
 const edit=student?.edit;
 const [name,setName]=useState(student?.name??''),[email,setEmail]=useState(edit?.email??''),passwordControl=useRef<HTMLInputElement>(null),[show,setShow]=useState(false);
 const [classId,setClassId]=useState(student?.classId??'');
 const className=classes.find(c=>c.id===classId)?.name??(classId===student?.classId?student.className:null)??'Bireysel öğrenci';
 const issueField=useRef<HTMLInputElement|null>(null);
 function submit(form:HTMLFormElement){
  if(busy)return;
  // Read the actual controls, including browser autofill that didn't dispatch change.
  const values=new FormData(form);
  const read=(key:string,fallback='')=>String(values.get(key)??fallback);
  const fullName=read('fullName',name).trim();
  const address=read('email',email).trim().toLowerCase();
  const secret=read('temporaryPassword');
  const selectedClass=read('classId',classId);
  const profile={name:fullName,classId:selectedClass||null,studentNumber:read('studentNumber').trim()||null,
   phone:read('phone').trim()||null,parentPhone:read('parentPhone').trim()||null,notes:read('notes').trim()||null};
  setAttempted(true);setLocalError('');
  if(!student){setName(fullName);setEmail(address);}
  function invalid(field:string,message:string){
   setLocalError(message);
   const control=form.elements.namedItem(field);
   if(control instanceof HTMLInputElement){
    issueField.current=control;
    control.setAttribute('aria-invalid','true');
    control.setAttribute('aria-describedby','student-save-error');
    control.focus({preventScroll:true});
    control.scrollIntoView({block:'center'});
   }
  }
  if(fullName.length<2)return invalid('fullName','Ad soyad en az 2 karakter olmalı.');
  if(!student){
   if(!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(address))
    return invalid('email','Geçerli bir e-posta adresi girin. Adreste Türkçe karakter veya boşluk kullanmayın.');
   if(secret.length<16||!/[A-Z]/.test(secret)||!/[a-z]/.test(secret)||!/[0-9]/.test(secret)||!/[!@#$%^&*_.+-]/.test(secret)||/\s/.test(secret))
    return invalid('temporaryPassword','“Güçlü şifre üret”e basın veya boşluksuz en az 16 karakter, büyük ve küçük Latin harfi, sayı ve ! @ # $ % ^ & * _ . + - işaretlerinden birini kullanın.');
  }
  try{
   if(student&&edit){
    queue({requestId:crypto.randomUUID(),operation:'UPDATE_STUDENT',studentId:student.id,expectedVersion:edit.version,...profile},student.name+' · bilgileri güncelle'+(profile.classId!==student.classId?' · '+(student.className??'Bireysel')+' → '+className+' (geçmiş korunur)':''));
    return;
   }
   if(student)return;
   retry.current??=crypto.randomUUID();
   queue({requestId:retry.current,operation:'CREATE_STUDENT',...profile,email:address,temporaryPassword:secret},fullName+' · '+SCHOOL_LEVEL_LABELS[school]+' · '+className+' için yeni hesap oluştur');
  }catch{setLocalError('Kayıt başlatılamadı. Güvenli bağlantıyı kontrol edip sayfayı yenileyin.');}
 }
 function clearFeedback(){
  issueField.current?.removeAttribute('aria-invalid');
  issueField.current?.removeAttribute('aria-describedby');
  issueField.current=null;
  retry.current=null;setLocalError('');setAttempted(false);
 }
 function generate(){clearFeedback();const raw=crypto.getRandomValues(new Uint8Array(18));if(passwordControl.current)passwordControl.current.value=Array.from(raw,x=>x.toString(16).padStart(2,'0')).join('')+'Aa!7';setShow(true);}
 const selectedClass = classes.find(c => c.id === classId);
 const classLabel = selectedClass ? selectedClass.name + (selectedClass.academicYear ? " · " + selectedClass.academicYear : "") : student?.classId === classId ? student?.className : "";
 return <form noValidate onSubmit={e=>{e.preventDefault();submit(e.currentTarget);}} onChange={()=>{onEdit?.();clearFeedback();}} className="rounded-xl border bg-white p-4 space-y-3">
  <h2 className="font-semibold">{student?'Öğrenci bilgileri':'Yeni öğrenci hesabı'}</h2>
  <p className="text-xs text-slate-500">{SCHOOL_LEVEL_LABELS[school]}</p>
  {(localError||(attempted&&saveError))&&<p id="student-save-error" role="alert" className="sticky top-2 z-10 rounded-lg border border-amber-400 bg-amber-50 text-amber-950 p-3 text-sm">{localError||saveError}</p>}
  <label className="text-sm font-medium">Ad soyad<input name="fullName" className={field} disabled={busy||Boolean(edit&&!edit.singleSchool)} maxLength={120} defaultValue={name} onChange={e=>setName(e.target.value)}/></label>
  {name.length > 20 && <p aria-hidden="true" className="sm:hidden text-sm text-slate-600 [overflow-wrap:anywhere]">{name}</p>}
  <label className="text-sm font-medium">E-posta<input name="email" type="email" className={field} disabled={busy||Boolean(student)} autoComplete="off" maxLength={254} defaultValue={email} onChange={e=>setEmail(e.target.value)}/></label>
  {!student&&<>
   <label className="text-sm font-medium">Geçici şifre<input name="temporaryPassword" className={field} disabled={busy} type={show?'text':'password'} autoComplete="new-password" maxLength={128} ref={passwordControl}/></label>
   <div className="flex gap-2 flex-wrap"><button type="button" className={action} disabled={busy} onClick={generate}>Güçlü şifre üret</button><button type="button" className={action} disabled={busy} onClick={()=>setShow(v=>!v)}>{show?'Gizle':'Göster'}</button></div>
   <p className="text-xs text-slate-500">Geçici şifreyi güvenli şekilde iletin. En az 16 karakter; büyük/küçük harf, sayı ve özel karakter. İlk girişte değiştirilecektir.</p>
  </>}
  <label className="text-sm font-medium">Sınıf<span className="mobile-choice"><select name="classId" className={field} disabled={busy||Boolean(edit&&!edit.canMove)} value={classId} onChange={e=>setClassId(e.target.value)}>
   <option value="">Bireysel öğrenci (sınıfsız)</option>{student?.classId&&!classes.some(c=>c.id===student.classId)&&<option value={student.classId}>{student.className}</option>}
   {classes.map(c=><option key={c.id} value={c.id}>{c.name}{c.academicYear?' · '+c.academicYear:''}</option>)}
  </select>
  <span aria-hidden="true">{classId ? classLabel : 'Bireysel öğrenci (sınıfsız)'}</span>
  </span></label>
  {edit&&!edit.canMove&&<p className="text-xs text-amber-800">Aktif kurumsal öğretmen-öğrenci ilişkisini kontrol etmeden sınıf değiştirilemez.</p>}
  <label className="text-sm font-medium">Okul numarası<input name="studentNumber" className={field} disabled={busy} maxLength={50} defaultValue={student?.studentNumber??''}/></label>
  <div className="grid sm:grid-cols-2 gap-3">
   <label className="text-sm font-medium">Öğrenci telefonu<input name="phone" type="tel" className={field} disabled={busy} maxLength={40} defaultValue={edit?.phone??''}/></label>
   <label className="text-sm font-medium">Veli telefonu<input name="parentPhone" type="tel" className={field} disabled={busy} maxLength={40} defaultValue={edit?.parentPhone??''}/></label>
  </div>
  <label className="text-sm font-medium">Not<textarea name="notes" className={field} disabled={busy} maxLength={1000} rows={3} defaultValue={edit?.notes??''}/></label>
  {!student&&<p className="text-sm break-words">{SCHOOL_LEVEL_LABELS[school]} · {className} · {name.trim()} · {email.trim()}</p>}
  {localError&&<p className="text-sm font-semibold text-red-800">{localError}</p>}
  <button type="submit" className={primary} disabled={busy}>{student?'Değişiklikleri kontrol et':busy?'Kaydediliyor…':'Öğrenciyi kaydet'}</button>
  {student&&edit&&(edit.singleSchool?<div className="border-t pt-3"><button type="button" disabled={busy} className="rounded border border-rose-200 text-rose-800 px-3 py-2 text-sm disabled:opacity-40" onClick={()=>queue({requestId:crypto.randomUUID(),operation:'DEACTIVATE_STUDENT',studentId:student.id,expectedVersion:edit.version},student.name+' hesabını pasifleştir. Öğrencinin girişi kapanır; sınıf, ödev ve çalışma geçmişi korunur.')}>Öğrenciyi pasifleştir</button></div>:<p className="text-xs text-amber-800">Diğer kademe ile paylaşılan hesapta ad ve pasifleştirme işlemleri kilitli.</p>)}
 </form>;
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

function RetiredPasswordCount({level, disabled}: {key?: string; level: SchoolLevel; disabled: boolean}) {
 const [result, setResult] = useState<number | 'loading' | 'error' | null>(null);
 const active = useRef<AbortController | null>(null);
 useEffect(() => () => active.current?.abort(), []);
 async function refresh() {
  if (active.current || disabled) return;
  const request = new AbortController();
  active.current = request;
  setResult('loading');
  try {
   const response = await adminSchoolRequest('admin-retired-password-count', level, undefined, request.signal);
   const count = (response as {count?: unknown})?.count;
   if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw Error();
   if (!request.signal.aborted) setResult(count);
  } catch {
   if (!request.signal.aborted) setResult('error');
  } finally {
   active.current = null;
  }
 }
 return <section aria-label="Eski ortak parola" className="rounded-xl border bg-white p-4 flex flex-wrap items-center justify-between gap-3">
  <div className="space-y-1">
   <h2 className="font-semibold text-slate-900">Eski ortak parolayı kullanan hesaplar</h2>
   <p className="text-sm text-slate-600">Kurum genelindeki aktif öğrenci ve öğretmenler. Eski parolayla giriş kapalı.</p>
   <p aria-live="polite" className="text-sm font-semibold">
    {typeof result === 'number' ? 'Toplam '+result+' hesap' : result === 'loading' ? 'Hesaplar kontrol ediliyor…' : result === 'error' ? 'Sayı alınamadı. Tekrar deneyin.' : null}
   </p>
   {typeof result === 'number' && result > 0 && <p className="text-sm text-amber-800">Giriş yapamayan kişinin kimliğini doğrulayıp hesap işlemlerinden geçici şifre oluşturun.</p>}
  </div>
  <button type="button" className={action} disabled={disabled || result === 'loading'} onClick={()=>void refresh()}>
   {result === null ? 'Sayıyı göster' : 'Sayıyı yenile'}
  </button>
 </section>;
}
