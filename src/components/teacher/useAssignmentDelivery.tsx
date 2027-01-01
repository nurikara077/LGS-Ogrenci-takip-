import React,{useEffect,useRef,useState} from 'react';
import {HomeworkRejected} from '../../utils/teacherHomeworkRequest';
import type {SchoolLevel} from '../../utils/schoolLevelScope';

type Attempt = {
  names: string[];
  parts?: number;
  // Capture the validated payload once. A retry must not rebuild it from current choices.
  send: (signal: AbortSignal) => Promise<() => void>;
};

export function useAssignmentDelivery(level:SchoolLevel, setBusy:(busy:boolean)=>void,
  reject:(message:string)=>void, close:()=>void) {
  const active=useRef<AbortController|null>(null);
  const [pending,setPending]=useState<Attempt|null>(null);
  const [sending,setSending]=useState(false);
  useEffect(()=>{
    setPending(null);
    return ()=>{ active.current?.abort(); active.current=null; };
  },[level]);

  async function deliver(attempt:Attempt) {
    if(active.current)return;
    const c=new AbortController();
    active.current=c;
    setBusy(true);
    setSending(true);
    const timer=setTimeout(()=>c.abort(),15000);
    let confirmed:(()=>void)|undefined;
    try {
      confirmed=await attempt.send(c.signal);
      if(c.signal.aborted){confirmed=undefined; throw new Error();}
      setPending(null);
    } catch(error) {
      if(active.current!==c)return;
      if(error instanceof HomeworkRejected){
        setPending(null);
        reject(error.message);
      }else setPending(attempt);
    } finally {
      clearTimeout(timer);
      if(active.current===c){
        active.current=null;
        setBusy(false);
        setSending(false);
      }
    }
    confirmed?.();
  }

  const recovery=pending&&<section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" aria-busy={sending}>
    <h3 role="alert" className="font-bold">Ödevin kaydedilip kaydedilmediği doğrulanamadı.</h3>
    <p>Yeni ödev oluşturmadan aynı gönderimi tekrar deneyin. Kayıt tamamlandıysa ikinci kez oluşturulmaz.</p>
    <details>
      <summary className="cursor-pointer font-semibold">Sonucu doğrulanamayan öğrenciler ({pending.names.length})</summary>
      <ul className="mt-2 max-h-48 overflow-auto">{pending.names.map((name,i)=><li key={i}>{name}</li>)}</ul>
    </details>
    {pending.parts&&<p>Öğrenci başına {pending.parts} parça · Toplam {pending.parts*pending.names.length} ödev</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={sending} onClick={()=>void deliver(pending)} className="rounded-lg bg-blue-900 px-4 py-2 text-white">{sending?'Kaydediliyor…':'Aynı gönderimi tekrar dene'}</button>
      <button type="button" disabled={sending} onClick={()=>{setPending(null);close();}} className="rounded-lg border px-4 py-2">Kapat</button>
    </div>
  </section>;
  return {deliver,recovery};
}
