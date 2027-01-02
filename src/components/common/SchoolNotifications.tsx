import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Bell,X} from 'lucide-react';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {schoolNotificationRequest,parseNotificationTarget,parseNotificationScope,parseMarkResult,type NotificationScope} from '../../utils/schoolNotifications';

export function useSchoolNotifications(level:SchoolLevel|null,userId:string){
 const [state,setState]=useState<{level:SchoolLevel;userId:string;data:NotificationScope|null;failed:boolean}|null>(null);
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[markError,setMarkError]=useState(false);
 const mutation=useRef<AbortController|null>(null);
 const refresh=useCallback(()=>{setState(null);setRevision(v=>v+1);},[]);
 useEffect(()=>{setBusy(false);setMarkError(false);return()=>{mutation.current?.abort();mutation.current=null;};},[level,userId]);
 useEffect(()=>{
  if(!level){setState(null);return;}
  const c=new AbortController();
  void schoolNotificationRequest('school-notifications-list',level,undefined,c.signal)
   .then(x=>parseNotificationScope(x,level,userId))
   .then(data=>{if(!c.signal.aborted)setState({level,userId,data,failed:false});})
   .catch(()=>{if(!c.signal.aborted)setState({level,userId,data:null,failed:true});});
  return()=>c.abort();
 },[level,userId,revision]);
 useEffect(()=>{
  if(!level)return;
  const check=()=>{if(document.visibilityState!=='hidden'&&!mutation.current)refresh();};
  const timer=window.setInterval(check,30000);window.addEventListener('focus',check);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};
 },[level,refresh]);
 const visible=state?.level===level&&state.userId===userId?state:null;
 const mark=async(id:string|null)=>{
  if(!level||!visible?.data||busy||mutation.current)return;
  if(id!==null&&!visible.data.notifications.some(n=>n.id===id&&!n.isRead))return;
  const c=new AbortController();mutation.current=c;setBusy(true);setMarkError(false);
  try{parseMarkResult(await schoolNotificationRequest('school-notifications-mark',level,{notificationId:id},c.signal),level,id);if(!c.signal.aborted)refresh();}
  catch{if(!c.signal.aborted){setMarkError(true);refresh();}}
  finally{if(!c.signal.aborted){mutation.current=null;setBusy(false);}}
 };
 return {data:visible?.data??null,failed:visible?.failed??false,busy,markError,mark,refresh};
}
function NotificationDetail({level,id}:{key?:string;level:SchoolLevel;id:string}){
 const [result,setResult]=useState<ReturnType<typeof parseNotificationTarget>|'error'|'loading'>('loading');
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  setResult('loading');
  void schoolNotificationRequest('school-notifications-target',level,{notificationId:id},c.signal)
   .then(value=>parseNotificationTarget(value,level,id))
   .then(target=>{if(!c.signal.aborted)setResult(target);})
   .catch(()=>{if(!c.signal.aborted)setResult('error');});
  return ()=>c.abort();
 },[level,id,attempt]);
 if(result==='loading')return <p role="status">Kayıt açılıyor…</p>;
 if(result==='error')return <p role="alert">Kayıt doğrulanamadı. <button className="underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button></p>;
 if(!result)return <UnavailableRecord/>;
 return <article className="space-y-2 break-words"><h3 className="text-lg font-bold">{result.heading}</h3>
  {result.lines.map((line,i)=><p key={i}>{line}</p>)}</article>;
}
function UnavailableRecord(){
 return <p role="status">Bu kayıt açılamıyor. Silinmiş, erişiminiz kaldırılmış veya bildirimle bağlantısı doğrulanamamış olabilir.</p>;
}

export function SchoolNotificationsDialog({level,model,onClose}:{key?:string;level:SchoolLevel;model:ReturnType<typeof useSchoolNotifications>;onClose:()=>void}){
 const {failed,busy,markError,mark,refresh}=model;
 const data=model.data?.educationLevel===level?model.data:null;
 const [detail,setDetail]=useState<string|null>(null);
 const list=useRef<HTMLDivElement>(null);
 const position=useRef<{id:string;top:number;offset:number}|null>(null);
 const dialogRef=useRef<HTMLElement>(null);
 const closeRef=useRef<HTMLButtonElement>(null);
 const back=useRef<HTMLButtonElement>(null);
 const show=(id:string,button:HTMLButtonElement)=>{
  const parent=list.current;
  if(!parent)return;
  position.current={id,top:parent.scrollTop,offset:button.getBoundingClientRect().top-parent.getBoundingClientRect().top};
  // Keep portal routing intact. No record identifiers go into browser history.
  history.pushState({...history.state,notificationDetail:true},'');
  setDetail(id);
 };
 useLayoutEffect(()=>{
  if(detail){
   back.current?.focus();
   const restore=()=>setDetail(null);
   window.addEventListener('popstate',restore);
   return ()=>window.removeEventListener('popstate',restore);
  }
  const saved=position.current;
  if(saved&&data&&list.current){
   const parent:HTMLDivElement=list.current;
   const button=Array.from(parent.querySelectorAll<HTMLButtonElement>('button[data-target]'))
    .find(b=>b.dataset.target===saved.id);
   parent.scrollTop=saved.top;
   if(button){
    parent.scrollTop+=button.getBoundingClientRect().top-parent.getBoundingClientRect().top-saved.offset;
    button.focus({preventScroll:true});
   }else closeRef.current?.focus();
   position.current=null;
  }
 },[detail,data]);
 useEffect(()=>{const old=document.activeElement as HTMLElement|null;closeRef.current?.focus();return()=>old?.focus();},[]);
 useEffect(()=>{
  const handle=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();if(detail)history.back();else onClose();return;}
   if(event.key!=='Tab')return;
   const controls=Array.from<HTMLElement>(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')??[]).filter(el=>!el.closest('[hidden]'));
   if(!controls?.length)return;
   const first=controls[0],last=controls[controls.length-1];
   if(event.shiftKey&&(document.activeElement===first||!dialogRef.current?.contains(document.activeElement))){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&(document.activeElement===last||!dialogRef.current?.contains(document.activeElement))){event.preventDefault();first.focus();}
  };window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);
 },[onClose,detail]);
 return <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
  <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="school-notifications-title" className="modal-readable bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 max-h-[85vh] flex flex-col overflow-hidden">
   <header className="p-4 border-b flex items-center gap-2"><Bell className="h-5 w-5 text-blue-700" aria-hidden="true"/><div className="flex-1"><h2 className="font-bold" id="school-notifications-title">{SCHOOL_LEVEL_LABELS[level]} Bildirimleri</h2>
    {data&&<p className="text-xs text-slate-500">{data.unreadCount} okunmamış · {data.notificationCount} bildirim</p>}</div>
    <button ref={closeRef} type="button" onClick={()=>{if(detail)history.back();onClose();}} aria-label="Bildirimleri kapat" className="rounded p-2 hover:bg-slate-100"><X className="w-5 h-5"/></button></header>
   {detail&&<div className="overflow-y-auto p-4 text-sm space-y-4">
    <button type="button" ref={back} className="rounded-lg border px-3 py-2 font-semibold text-blue-900" onClick={()=>history.back()}>← Bildirimlere dön</button>
    {failed?<UnavailableRecord/>:!data?<p role="status">Bildirimler doğrulanıyor…</p>:
     data.notifications.some(n=>n.id===detail)?<NotificationDetail key={detail} level={level} id={detail}/>:<UnavailableRecord/>}
   </div>}
   <div ref={list} hidden={!!detail} className="overflow-y-auto flex-1 divide-y divide-slate-100">
    {failed&&<p role="alert" className="p-4 text-amber-900 text-sm">Bildirim yetkisi doğrulanamadı.</p>}
    {markError&&<p role="alert" className="p-4 text-amber-900 text-sm">Okundu işlemi doğrulanamadı. Liste yenilendi.</p>}
    {!data&&!failed&&<p role="status" className="p-4 text-sm text-slate-500">Bildirimler doğrulanıyor…</p>}
    {data?.notificationCount===0&&<p className="p-8 text-center text-sm text-slate-500">Bu okul için yeni bildirim yok.</p>}
    {data&&data.notificationCount>data.notifications.length&&<p className="p-3 text-xs text-slate-500">Son {data.notifications.length} bildirim gösteriliyor.</p>}
    {data?.notifications.map(n=><article key={n.id} className={`p-4 text-sm ${n.isRead?'bg-white':'bg-blue-50/70'}`}>
      <div className="flex items-start gap-2"><h3 className="flex-1 font-semibold text-slate-900">{n.title}</h3>{!n.isRead&&<span aria-label="Okunmamış" className="mt-1.5 h-2 w-2 rounded-full bg-blue-600"/>}</div>
      <p className="whitespace-pre-wrap break-words mt-1 text-slate-700">{n.message}</p>
      {n.type!=='ANNOUNCEMENT'&&<button type="button" className="mt-2 rounded-lg border border-blue-200 bg-white px-3 py-2 font-semibold text-blue-900 hover:bg-blue-50"
       data-target={n.id} onClick={e=>show(n.id,e.currentTarget)}>{n.type==='STUDY_RECORD_ENTERED'?'Kaydı aç':'Ödevi aç'}</button>}
      <div className="flex flex-wrap justify-between gap-2 items-center mt-2"><time dateTime={n.createdAt} className="text-xs text-slate-500">{new Date(n.createdAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'})}</time>
       {!n.isRead&&<button type="button" disabled={busy} className="text-xs font-semibold text-blue-900 hover:underline" onClick={()=>void mark(n.id)}>Okundu</button>}</div>
    </article>)}
   </div>
   {!detail&&<footer className="p-3 border-t flex flex-wrap gap-2 justify-between"><button type="button" onClick={refresh} disabled={busy} className="text-sm rounded border px-3 py-2">Yenile</button>
    <button type="button" disabled={busy||!data?.unreadCount} onClick={()=>void mark(null)} className="text-sm rounded bg-slate-900 text-white px-3 py-2 disabled:opacity-40">Tümünü okundu yap</button></footer>}
  </section>
 </div>;
}
