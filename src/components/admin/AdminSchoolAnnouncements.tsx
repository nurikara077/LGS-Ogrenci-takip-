import React,{useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import {SCHOOL_LEVEL_LABELS} from '../../utils/schoolLevelScope';
import {schoolNotificationRequest,parseAudiencePreview,parseAnnouncementRequest,parseAnnouncementResult,type AnnouncementAudience,type AudiencePreview,type AnnouncementRequest} from '../../utils/schoolNotifications';
const levels:SchoolLevel[]=['MIDDLE_SCHOOL','HIGH_SCHOOL'];
const field='block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
export function AdminSchoolAnnouncements(){
 const [allowed,setAllowed]=useState<SchoolLevel[]>([]),[level,setLevel]=useState<SchoolLevel>('MIDDLE_SCHOOL'),[open,setOpen]=useState(false);
 const [audience,setAudience]=useState<AnnouncementAudience>('TEACHER'),[title,setTitle]=useState(''),[message,setMessage]=useState('');
 const [review,setReview]=useState<{preview:AudiencePreview;payload:AnnouncementRequest}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();
  void Promise.all(levels.map(async l=>{
   try{parseAudiencePreview(await schoolNotificationRequest('admin-school-announcement-preview',l,{audience:'TEACHER'},c.signal),l,'TEACHER');return l;}catch{return null;}
  })).then(rows=>{if(!c.signal.aborted){const valid=rows.filter((l):l is SchoolLevel=>l!==null);setAllowed(valid);if(valid[0])setLevel(valid[0]);}});
  return()=>{c.abort();request.current?.abort();};
 },[]);
 if(!allowed.length)return null;
 const clear=()=>{setReview(null);setError('');setNotice('');};
 const check=async()=>{
  if(request.current||busy)return;
  clear();if(!title.trim()||!message.trim()){setError('Duyuru başlığı ve mesajı gerekiyor.');return;}
  const c=new AbortController();request.current=c;setBusy(true);
  try{
   const preview=parseAudiencePreview(await schoolNotificationRequest('admin-school-announcement-preview',level,{audience},c.signal),level,audience);
   if(!preview.recipientCount||preview.recipientCount>1000)throw Error('Bu grup için 1–1000 güncel alıcı gerekiyor.');
   const payload=parseAnnouncementRequest({requestId:crypto.randomUUID(),audience,recipientCount:preview.recipientCount,rosterToken:preview.rosterToken,title,message});
   if(!c.signal.aborted)setReview({preview,payload});
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Alıcılar doğrulanamadı.');}
  finally{request.current=null;if(!c.signal.aborted)setBusy(false);}
 };
 const send=async()=>{
  if(!review||request.current||busy)return;
  const c=new AbortController();request.current=c;setBusy(true);setError('');
  try{
   const result=parseAnnouncementResult(await schoolNotificationRequest('admin-school-announcement-send',review.preview.educationLevel,review.payload,c.signal),review.preview.educationLevel,review.payload);
   if(!c.signal.aborted){setNotice(`${result.sentCount} alıcıya ${SCHOOL_LEVEL_LABELS[level]} duyurusu gönderildi.`);setReview(null);setTitle('');setMessage('');}
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Duyuru gönderilemedi.');}
  finally{request.current=null;if(!c.signal.aborted)setBusy(false);}
 };
 return <section className="tarhan-home-hub rounded-2xl border bg-white p-4 space-y-3" aria-label="Kademe duyuruları">
  <div className="flex items-center justify-between gap-2"><div className="flex gap-2 items-center"><Bell className="h-5 w-5 text-blue-900" aria-hidden="true"/><h2 className="font-semibold text-slate-900">Kademe Duyuruları</h2></div>
   <button type="button" disabled={busy} onClick={()=>setOpen(v=>!v)} className="rounded-lg bg-slate-900 text-white px-3 py-2 text-sm">{open?'Kapat':'Duyuru oluştur'}</button></div>
  {open&&<>
   {error&&<p role="alert" className="rounded bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>}
   {notice&&<p role="status" className="rounded bg-emerald-50 text-emerald-900 p-3 text-sm">{notice}</p>}
   <div className="grid sm:grid-cols-2 gap-3">
    <label className="text-sm font-medium">Okul kademesi<select className={field} value={level} disabled={busy} onChange={e=>{setLevel(e.target.value as SchoolLevel);clear();}}>{allowed.map(l=><option key={l} value={l}>{SCHOOL_LEVEL_LABELS[l]}</option>)}</select></label>
    <label className="text-sm font-medium">Alıcılar<select className={field} value={audience} disabled={busy} onChange={e=>{setAudience(e.target.value as AnnouncementAudience);clear();}}><option value="TEACHER">Aktif atanmış öğretmenler</option><option value="STUDENT">Aktif öğrenciler</option></select></label>
   </div>
   <label className="text-sm font-medium">Başlık<input className={field} disabled={busy} maxLength={120} value={title} onChange={e=>{setTitle(e.target.value);clear();}}/></label>
   <label className="text-sm font-medium">Mesaj<textarea className={field} rows={4} disabled={busy} maxLength={1000} value={message} onChange={e=>{setMessage(e.target.value);clear();}}/></label>
   <button type="button" disabled={busy||!title.trim()||!message.trim()} onClick={()=>void check()} className="rounded-lg border border-blue-900 text-blue-900 px-3 py-2 text-sm disabled:opacity-40">Alıcıları kontrol et</button>
   {review&&<div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-2">
    <p className="font-semibold text-sm">{SCHOOL_LEVEL_LABELS[review.preview.educationLevel]} · {review.preview.recipientCount} {review.preview.audience==='TEACHER'?'öğretmen':'öğrenci'}</p>
    <p className="font-semibold text-sm break-words">{review.payload.title}</p><p className="text-sm whitespace-pre-wrap break-words">{review.payload.message}</p>
    <button type="button" disabled={busy} onClick={()=>void send()} className="rounded-lg bg-blue-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy?'İşlem sürüyor…':'Doğrulanan alıcılara gönder'}</button>
   </div>}
  </>}
 </section>;
}
