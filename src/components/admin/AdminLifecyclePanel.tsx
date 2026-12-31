import React,{useEffect,useRef,useState} from 'react';
import {Archive,KeyRound,ArrowRightLeft,ShieldCheck} from 'lucide-react';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {adminSchoolRequest} from '../../utils/adminSchoolManagement';
import {isPasswordReset,parseLifecycleDirectory,parseLifecycleMutation,parseLifecycleResult,type LifecycleDirectory,type LifecycleEntry,type LifecycleKind,type LifecycleMutation,type LifecycleOp} from '../../utils/adminLifecycle';
const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button='rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
const primary='rounded-lg bg-blue-900 text-white px-3 py-2 text-sm font-semibold disabled:opacity-40';
const labels:Record<LifecycleOp,string>={RESET_TEACHER_PASSWORD:'Geçici şifre oluştur',REACTIVATE_TEACHER:'Öğretmen hesabını etkinleştir',RESET_STUDENT_PASSWORD:'Geçici şifre oluştur',REACTIVATE_STUDENT:'Öğrenciyi yeniden etkinleştir',TRANSFER_STUDENT:'Diğer kademeye naklet',RESOLVE_STUDENT_LEVEL:'Bu kademeyi koru',ARCHIVE_CLASS:'Sınıfı arşivle',RESTORE_CLASS:'Sınıfı yeniden aç'};
const descriptions:Record<LifecycleOp,string>={RESET_TEACHER_PASSWORD:'Tüm mevcut oturumlar kapatılır. İlk girişte yeni şifre belirlemesi zorunludur.',RESET_STUDENT_PASSWORD:'Tüm mevcut oturumlar kapatılır. İlk girişte yeni şifre belirlemesi zorunludur.',REACTIVATE_TEACHER:'Eski branş ve atamalar geri gelmez. Öğretmene yeniden branş ve sınıf/bireysel öğrenci atayın.',REACTIVATE_STUDENT:'Eski doğrudan atamalar geri açılmaz. Geçmiş ödev ve çalışma kayıtları korunur; yeni sınıf üyeliği başlatılır.',TRANSFER_STUDENT:'Eski profil ve okul kayıtları korunur. Yeni okulda aynı hesapla ayrı bir profil açılır; eski atamalar kapanır. Mevcut oturumlar kapatılır.',RESOLVE_STUDENT_LEVEL:'Seçili kademenin aktif profili korunur. Diğer kademenin aktif profili ve yetkileri kapatılır; geçmiş veriler silinmez. Oturumlar kapatılır.',ARCHIVE_CLASS:'Sınıf silinmez. Öğretmen ve kaynak atamaları pasifleştirilir. Aktif öğrenci veya açık üyelik varsa işlem yapılamaz.',RESTORE_CLASS:'Sınıf yeniden açılır. Eski öğretmen ve kaynak atamaları kendiliğinden geri gelmez.'};
const needsPasswordInput=(op:LifecycleOp)=>op.startsWith('REACTIVATE_');
const needsDestination=(op:LifecycleOp)=>op==='TRANSFER_STUDENT'||op==='REACTIVATE_STUDENT';
function secureTemporaryPassword(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';const bytes=crypto.getRandomValues(new Uint8Array(20));return 'Aa2!'+Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');}
export function AdminLifecyclePanel({level,kind,onSaved,onBusyChange,disabled,resetTarget,closeReset}:{resetTarget?:{id:string;name:string};closeReset?:()=>void;key?:string;level:SchoolLevel;kind:LifecycleKind;onSaved:(message:string)=>void;onBusyChange:(busy:boolean)=>void;disabled:boolean}){
 const shortcut=useRef<HTMLElement>(null);
 const resetOp=kind==='TEACHERS'?'RESET_TEACHER_PASSWORD':'RESET_STUDENT_PASSWORD';
 const [open,setOpen]=useState(Boolean(resetTarget)),[data,setData]=useState<LifecycleDirectory|null>(null),[error,setError]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState<'ALL'|'ACTIVE'|'INACTIVE'>('ALL'),[selectedId,setSelectedId]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false);
 const [operation,setOperation]=useState<LifecycleOp|null>(null),[password,setPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[targetClassId,setTargetClassId]=useState(''),[number,setNumber]=useState(''),[review,setReview]=useState<LifecycleMutation|null>(null);
 const delivery=useRef<HTMLDialogElement>(null);
 const secret=useRef<HTMLElement>(null);
 useEffect(()=>{
  const dialog=delivery.current, output=secret.current;
  const discard=()=>{
   if(output)output.textContent='';
   if(dialog?.open)dialog.close();
  };
  window.addEventListener('pagehide',discard);
  return ()=>{window.removeEventListener('pagehide',discard);discard();};
 },[]);
 const mutation=useRef<AbortController|null>(null);
 useEffect(()=>()=>{mutation.current?.abort();},[]);
 useEffect(()=>{if(!open)return;const c=new AbortController();setData(null);setError('');void adminSchoolRequest('admin-lifecycle-directory',level,{kind},c.signal).then(x=>parseLifecycleDirectory(x,level,kind)).then(x=>{if(!c.signal.aborted)setData(x);}).catch(()=>{if(!c.signal.aborted)setError('Hesap ve arşiv kayıtları doğrulanamadı.');});return()=>c.abort();},[open,level,kind,revision]);
 const visible=data?.educationLevel===level&&data.kind===kind?data:null;
 const entry=visible?.entries.find(x=>x.id===(resetTarget?.id??selectedId));
 const selected=resetTarget
  ? entry?.active&&entry.accountActive&&entry.name===resetTarget.name&&entry.operations.includes(resetOp)?entry:null
  : entry??null;
 useEffect(()=>{
  if(!resetTarget)return;
  shortcut.current?.focus({preventScroll:true});
  shortcut.current?.scrollIntoView?.({block:'center'});
  if(selected)setOperation(resetOp);
 },[resetTarget,selected,resetOp]);
 const opposite:SchoolLevel=level==='MIDDLE_SCHOOL'?'HIGH_SCHOOL':'MIDDLE_SCHOOL';
 const targetLevel=operation==='TRANSFER_STUDENT'?opposite:level;
 const destinations=visible?.destinations.filter(c=>c.educationLevel===targetLevel)??[];
 const clearForm=()=>{setOperation(null);setReview(null);setPassword('');setShowPassword(false);setTargetClassId('');setNumber('');setError('');};
 const select=(entry:LifecycleEntry)=>{clearForm();setSelectedId(entry.id);};
 const chooseOp=(op:LifecycleOp)=>{setOperation(op);setReview(null);setPassword('');setShowPassword(false);setError('');setTargetClassId(op==='REACTIVATE_STUDENT'&&visible?.destinations.some(c=>c.id===selected?.classId&&c.educationLevel===level)?selected?.classId??'':'');setNumber(selected?.studentNumber??'');};
 const prepare=()=>{if(!selected||!operation||!selected.operations.includes(operation)||busy)return;try{
  setReview(parseLifecycleMutation({requestId:crypto.randomUUID(),entityId:selected.id,expectedVersion:selected.version,operation,...(needsPasswordInput(operation)?{temporaryPassword:password}:{}),...(needsDestination(operation)?{targetLevel,targetClassId:targetClassId||null,studentNumber:number.trim()||null}:{})},level));setError('');
 }catch{setError('Bilgileri kontrol edin. Geçici şifre en az 16 karakter olmalı; büyük/küçük harf, rakam ve özel karakter içermeli.');}};
 const save=async()=>{if(!review||busy||disabled||mutation.current||!selected
  ||review.entityId!==selected.id||review.expectedVersion!==selected.version
  ||!selected.operations.includes(review.operation)||(resetTarget&&review.operation!==resetOp))return;const c=new AbortController();mutation.current=c;setBusy(true);onBusyChange(true);setError('');try{
  const payload=await adminSchoolRequest('admin-lifecycle-mutate',level,review,c.signal);
  if(c.signal.aborted)return;
  const result=parseLifecycleResult(payload,level,review);
  if(isPasswordReset(review.operation)){
   const value=(payload as {temporaryPassword?:unknown}).temporaryPassword;
   if(result.replayed){
    onSaved('Bu işlem daha önce tamamlandı. Şifre tekrar gösterilemez. Gerekirse yeni bir sıfırlama başlatın.');
    return;
   }
   if(typeof value!=='string'||!/^[A-Za-z0-9_-]{24}$/.test(value)||!delivery.current||!secret.current){
    throw Error('Şifre alınamadı. Listeyi yenileyip gerekirse yeni bir sıfırlama başlatın.');
   }
   // Never put the credential into parent state, saved messages or storage.
   delivery.current.showModal();
   secret.current.textContent=value;
   return;
  }
  if(!c.signal.aborted){clearForm();onSaved('İşlem kaydedildi. '+(needsPasswordInput(review.operation)?'Geçici şifreyi ilgili kişiye güvenli şekilde iletin.':'Geçmiş kayıtlar korundu.'));}
 }catch(e){if(!c.signal.aborted)setError(isPasswordReset(review.operation)?'Sonuç doğrulanamadı. Aynı isteği tekrar deneyin. Şifre alınamazsa listeyi yenileyip yeni bir sıfırlama başlatın.':e instanceof Error?e.message:'İşlem doğrulanamadı.');}
 finally{mutation.current=null;if(!c.signal.aborted){setBusy(false);onBusyChange(false);}}};
 const rows=visible?.entries.filter(e=>(filter==='ALL'||e.active===(filter==='ACTIVE'))&&(e.name+' '+e.info+' '+(e.studentNumber??'')).toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR').trim()))??[];
 return <section ref={shortcut} tabIndex={-1} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
  <dialog ref={delivery} aria-labelledby="reset-success" className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 shadow-xl backdrop:bg-slate-900/50"
   onClose={()=>{
    if(secret.current)secret.current.textContent='';
    clearForm();
    onSaved('Geçici şifre oluşturuldu. İlk girişte şifre değişikliği zorunludur.');
   }}>
   <h3 id="reset-success" className="font-bold text-lg text-slate-900">Geçici şifre oluşturuldu</h3>
   <p className="mt-2 text-sm">{selected?.name} · {selected?.info}</p>
   <code ref={secret} className="my-4 block select-all break-all rounded-lg bg-slate-100 p-3 text-base text-slate-950" />
   <p className="mb-4 text-sm text-slate-700">Şifre yalnızca bu pencerede gösterilir. Alıcının kimliğini doğrulayın ve şifreyi özel bir kanaldan iletin. Pencereyi kapattıktan sonra şifreyi tekrar göremezsiniz.</p>
   <button type="button" className={primary} onClick={()=>delivery.current?.close()}>Şifreyi gizle ve kapat</button>
  </dialog>
  {resetTarget?<div className="flex flex-wrap justify-between items-center gap-2">
   <h2 className="font-bold">Şifre sıfırlama · {SCHOOL_LEVEL_LABELS[level]}</h2>
   <button type="button" disabled={busy} className={button} onClick={closeReset}>Hesaba dön</button>
  </div>:<button type="button" className="flex items-center gap-2 w-full text-left font-bold text-slate-800 disabled:opacity-40" disabled={disabled||busy} aria-expanded={open} onClick={()=>{setOpen(!open);clearForm();setSelectedId('');}}>{kind==='CLASSES'?<Archive size={19}/>:<KeyRound size={19}/>}<span className="flex-1">{kind==='CLASSES'?'Arşiv ve yeniden açma':kind==='STUDENTS'?'Hesap, nakil ve kademe düzeltme':'Hesap güvenliği ve yeniden etkinleştirme'}</span><span className="text-sm text-blue-800">{open?'Kapat':'Aç'}</span></button>}
  {open&&<>{error&&<p role="alert" className="text-sm rounded bg-amber-50 p-3 text-amber-900">{error}</p>}
  {!visible&&!error&&<p role="status" className="text-sm text-slate-500">Hesap ve arşiv kayıtları doğrulanıyor…</p>}
  {visible&&<>{!resetTarget&&<><div className="flex flex-wrap gap-2 items-end"><label className="flex-1 min-w-[160px] text-sm font-medium">Kayıt ara<input className={field} value={query} disabled={busy||!!review} onChange={e=>setQuery(e.target.value)}/></label><label className="text-sm font-medium">Durum<select className={field} value={filter} disabled={busy||!!review} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="ALL">Tümü</option><option value="ACTIVE">Aktif</option><option value="INACTIVE">Pasif / arşiv</option></select></label><button className={button} disabled={busy} onClick={()=>{clearForm();setSelectedId('');setRevision(v=>v+1);}}>Yenile</button></div>
  {visible.entryCount>visible.entries.length&&<p className="text-xs text-amber-800">İlk {visible.entries.length} kayıt gösteriliyor.</p>}
  {kind==='TEACHERS'&&visible.allowedLevels.length!==2&&<p className="text-sm">Öğretmen hesap işlemleri her iki okul yetkisini gerektirir.</p>}
  </>}
  <div className={resetTarget?'':'grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}>{!resetTarget&&<div className="space-y-2 max-h-80 overflow-auto"><p className="text-xs text-slate-500">{rows.length} kayıt</p>{rows.map(e=><button key={e.id} type="button" className={'w-full rounded-lg border p-3 text-left '+(selectedId===e.id?'border-blue-700 bg-blue-50':'border-slate-200')} disabled={busy||!!review} aria-pressed={selectedId===e.id} onClick={()=>select(e)}><p className="font-semibold break-words">{e.name}</p><p className="text-xs text-slate-500 break-all">{e.info}{e.studentNumber?' · '+e.studentNumber:''}</p><p className="mt-1 text-xs">{e.active?'Aktif':e.accountActive&&kind==='STUDENTS'?'Eski kademe kaydı':'Pasif / arşiv'}</p></button>)}</div>}
  <div className="rounded-lg border p-3 space-y-3">{selected?<><h3 className="font-bold">{selected.name}</h3>{!selected.operations.length?<p className="text-sm text-slate-600">{kind==='CLASSES'?'Aktif öğrenciler veya açık üyelikler nedeniyle işlem yapılamıyor.':'Bu kayıt için güvenli işlem bulunmuyor.'}</p>:<>{resetTarget?<p className="break-words text-sm">{selected.info} {selected.studentNumber}</p>:<label className="text-sm font-semibold">İşlem<select className={field} disabled={busy||!!review} value={operation??''} onChange={e=>e.target.value?chooseOp(e.target.value as LifecycleOp):clearForm()}><option value="">Seçiniz</option>{selected.operations.map(op=><option key={op} value={op}>{labels[op]}</option>)}</select></label>}
   {operation&&<><p className="rounded bg-slate-50 text-sm p-3 text-slate-700">{descriptions[operation]}</p>{needsDestination(operation)&&<><p className="font-semibold text-sm"><ArrowRightLeft size={16} className="inline mr-1"/>{SCHOOL_LEVEL_LABELS[targetLevel]}</p><label className="text-sm font-medium">Yeni sınıf<select disabled={busy||!!review} className={field} value={targetClassId} onChange={e=>setTargetClassId(e.target.value)}><option value="">Sınıfsız / bireysel</option>{destinations.map(c=><option key={c.id} value={c.id}>{c.name} · {c.gradeLevel}. sınıf · {c.academicYear}</option>)}</select></label><label className="text-sm font-medium">Öğrenci numarası<input className={field} maxLength={50} value={number} disabled={busy||!!review} onChange={e=>setNumber(e.target.value)}/></label></>}
   {isPasswordReset(operation)&&<p className="text-sm text-blue-900">Onayınızdan sonra sunucu geçici şifre oluşturacak. Şifre yalnızca işlem başarılı olursa bir kez gösterilecek.</p>}
   {needsPasswordInput(operation)&&<div className="space-y-2"><label className="text-sm font-medium">Geçici şifre<input autoComplete="new-password" className={field} type={showPassword?'text':'password'} maxLength={128} value={password} disabled={busy||!!review} onChange={e=>setPassword(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy||!!review} onClick={()=>{setPassword(secureTemporaryPassword());setShowPassword(true);}}>Güçlü şifre üret</button><button type="button" className={button} disabled={busy} onClick={()=>setShowPassword(!showPassword)}>{showPassword?'Gizle':'Göster'}</button></div><p className="text-xs text-slate-500">Şifreyi kaydetmeden önce güvenli şekilde not edin. Daha sonra görüntülenemez.</p></div>}
   {!review?<button className={primary} disabled={busy||disabled} onClick={prepare}>İşlemi kontrol et</button>:<section className="rounded-lg bg-blue-50 border border-blue-200 p-3 space-y-2"><p className="font-bold text-sm"><ShieldCheck size={16} className="inline mr-1"/>İşlemi onaylayın</p><p className="text-sm">{selected.name} · {labels[review.operation]}{needsDestination(review.operation)?' → '+SCHOOL_LEVEL_LABELS[targetLevel]+' / '+(destinations.find(c=>c.id===targetClassId)?.name??'Bireysel'):''}</p><div className="flex gap-2"><button className={primary} disabled={busy||disabled} onClick={()=>void save()}>{busy?'Kaydediliyor…':'Onayla ve kaydet'}</button><button className={button} disabled={busy} onClick={()=>setReview(null)}>Vazgeç</button></div></section>}</>}</>}</>:<p className="text-sm text-slate-500">{resetTarget?'Bu hesap için şifre sıfırlama izni doğrulanamadı. Hesaba dönüp listeyi yenileyin.':'İşlem için bir kayıt seçin.'}</p>}</div></div>
  </>}</>}
 </section>;
}
