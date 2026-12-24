import React,{useEffect,useState} from 'react';
import {parseBookResults,studentPortalRequest,type StudentPortalBook} from '../../utils/studentSchoolPortal';
import type {SchoolLevel} from '../../utils/schoolLevelScope';

type Props={
  key?:string;
  level:SchoolLevel;
  userId:string;
  children:(book:StudentPortalBook)=>React.ReactNode;
};

export function StudentBookSearch({level,userId,children}:Props){
  const [term,setTerm]=useState('');
  const [subject,setSubject]=useState('');
  const [page,setPage]=useState(0);
  const [retry,setRetry]=useState(0);
  const [subjects,setSubjects]=useState<{id:string;name:string}[]>([]);
  const [result,setResult]=useState<ReturnType<typeof parseBookResults>|null>(null);
  const [failed,setFailed]=useState(false);
  const resetPage=()=>{setResult(null);setFailed(false);setPage(0);};

  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const timer=setTimeout(async()=>{
      try{
        const raw=await studentPortalRequest('student-book-search',level,{
          term:term.trim(),subject:subject||null,page,
        },signal);
        const data=parseBookResults(raw,userId,level,page);
        if(signal.aborted)return;
        setSubjects(data.subjects);
        if(subject&&!data.subjects.some(s=>s.id===subject)){
          setSubject('');setPage(0);return;
        }
        if(page>0&&!data.resources.length){setPage(0);return;}
        setResult(data);
      }catch{
        if(!signal.aborted){setSubjects([]);setFailed(true);}
      }
    },term?250:0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[term,subject,page,level,userId,retry]);

  const field='mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-normal';
  const button='rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold disabled:opacity-50';
  const filtered=Boolean(term.trim()||subject);
  return <section aria-label="Kitaplarım" className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] items-end">
      <label className="text-sm font-semibold">Kitap veya yayınevi
        <input type="search" maxLength={100} value={term} placeholder="Kitap veya yayınevi ara"
          className={field} onChange={e=>{setTerm(e.target.value);resetPage();}}/>
      </label>
      <label className="text-sm font-semibold">Ders
        <select className={field} value={subject} onChange={e=>{setSubject(e.target.value);resetPage();}}>
          <option value="">Tüm dersler</option>
          {subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <button type="button" className={button} disabled={!term&&!subject}
        onClick={()=>{setTerm('');setSubject('');resetPage();}}>Filtreleri temizle</button>
    </div>
    {failed?<div role="alert">Kaynaklar yüklenemedi. <button className={button} type="button"
      onClick={()=>{setFailed(false);setRetry(n=>n+1);}}>Tekrar dene</button></div>:
      !result?<p role="status">Kitaplar yükleniyor…</p>:<>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <p role="status" className="text-sm text-slate-600">{result.total===0?
            (filtered?'Filtrelere uygun kitap bulunamadı.':'Atanmış kaynak yok.'):
            result.total+' kitap'+(result.total>24?' · Sayfa '+(page+1)+' / '+Math.ceil(result.total/24):'')}</p>
          {result.total>24&&<div className="flex gap-2">
            <button type="button" className={button} disabled={!page}
              onClick={()=>{setResult(null);setPage(page-1);}}>Önceki</button>
            <button type="button" className={button} disabled={(page+1)*24>=result.total}
              onClick={()=>{setResult(null);setPage(page+1);}}>Sonraki</button>
          </div>}
        </div>
        <div className="grid gap-3 md:grid-cols-2">{result.resources.map(children)}</div>
      </>}
  </section>;
}
