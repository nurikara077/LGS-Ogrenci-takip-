import {recordedDuration} from '../../utils/durationDisplay';
import React,{useState} from 'react';
import type {StudentPortalStudy} from '../../utils/studentSchoolPortal';

type Row=StudentPortalStudy;
const empty={start:'',end:'',subject:'',resource:''};
const field='mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal';
const key=(name:string|null)=>name?.trim()?'name:'+name.trim():'missing';

function options(records:Row[],column:'subjectName'|'resourceName',missing:string){
  const names=new Map(records.map(r=>[key(r[column]),r[column]?.trim()||missing] as const));
  return Array.from(names).sort((a,b)=>a[1].localeCompare(b[1],'tr'));
}

export function StudentStudyFilters({records,scope,children}:{
  records:Row[];scope:string;children:(rows:Row[])=>React.ReactNode;
}){
  const [filters,set]=useState(empty);
  const {start,end,subject,resource}=filters;
  const active=!!(start||end||subject||resource);
  const invalid=!!(start&&end&&start>end);
  const bySubject=(value:string)=>value?records.filter(r=>key(r.subjectName)===value):records;
  const scoped=bySubject(subject);
  const rows=scoped.filter(r=>(!start||r.date>=start)&&(!end||r.date<=end)&&(!resource||key(r.resourceName)===resource));
  const questions=rows.reduce((n,r)=>n+r.questions,0);
  const minutes=rows.reduce((n,r)=>n+r.minutes,0);
  return <>
    <section aria-label="Çalışma filtreleri" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Çalışma filtreleri</h2>
        <button type="button" disabled={!active} onClick={()=>set(empty)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-blue-800 disabled:text-slate-500">Filtreleri temizle</button>
      </div>
      <p className="mt-2 text-xs text-slate-600">{scope} Başlangıç ve bitiş günleri dahildir.</p>
      <div className="mt-3 grid grid-cols-1 gap-3 text-sm font-semibold sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0">Başlangıç tarihi
          <input type="date" className={field} value={start} aria-invalid={invalid} onChange={e=>set({...filters,start:e.target.value})}/>
        </label>
        <label className="min-w-0">Bitiş tarihi
          <input type="date" className={field} value={end} aria-invalid={invalid} onChange={e=>set({...filters,end:e.target.value})}/>
        </label>
        <label className="min-w-0">Ders
          <select className={field} value={subject} onChange={e=>{
            const next=e.target.value;
            const keep=bySubject(next).some(r=>key(r.resourceName)===resource);
            set({...filters,subject:next,resource:keep?resource:''});
          }}>
            <option value="">Tüm dersler</option>
            {options(records,'subjectName','Ders belirtilmemiş').map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0">Kaynak
          <select className={field} value={resource} onChange={e=>set({...filters,resource:e.target.value})}>
            <option value="">Tüm kaynaklar</option>
            {options(scoped,'resourceName','Kaynak belirtilmemiş').map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      {invalid?<p role="alert" className="mt-3 text-sm text-red-800">Başlangıç tarihi bitiş tarihinden sonra olamaz.</p>:
        active&&<p role="status" className="mt-3 text-sm font-semibold text-blue-900">
          {rows.length?rows.length+' kayıt · '+questions+' soru · '+recordedDuration(minutes,rows):'Bu filtrelere uygun çalışma kaydı yok.'}
        </p>}
    </section>
    {!invalid&&(!active||rows.length>0)&&children(rows)}
  </>;
}
