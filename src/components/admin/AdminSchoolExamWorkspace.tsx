import React,{useEffect,useState} from 'react';
import {adminSchoolRequest,parseAdminSchoolAccess} from '../../utils/adminSchoolManagement';
import {SCHOOL_LEVEL_LABELS,resolveActiveSchoolLevel,type SchoolLevel} from '../../utils/schoolLevelScope';
import {SchoolExamReport} from '../common/SchoolExamReport';
import {AdminExamResultsView} from './AdminExamResultsView';
import {AdminYksResultsSection} from './AdminYksResultsSection';
const button='rounded-lg border bg-white px-3 py-2 text-sm font-semibold';
export function AdminSchoolExamWorkspace({preferredLevel,onLevelChange}:{key?:string;preferredLevel:SchoolLevel|null;onLevelChange:(level:SchoolLevel)=>void}){
 const [levels,setLevels]=useState<SchoolLevel[]|null>(null),[level,setLevel]=useState<SchoolLevel|null>(null),[revision,setRevision]=useState(0),[error,setError]=useState(''),[view,setView]=useState<'ANALYSIS'|'ENTRY'>('ANALYSIS');
 useEffect(()=>{const c=new AbortController();setLevels(null);setLevel(null);setError('');
  void adminSchoolRequest('admin-school-management-access',null,undefined,c.signal).then(parseAdminSchoolAccess).then(x=>{if(!c.signal.aborted){const next=resolveActiveSchoolLevel(x.allowedLevels,preferredLevel);setLevels(x.allowedLevels);setLevel(next);if(next)onLevelChange(next);}})
  .catch(()=>{if(!c.signal.aborted){setLevels([]);setError('Yönetici kademe yetkisi doğrulanamadı.');}});return()=>c.abort();
 },[revision]);
 return <section className="space-y-4 px-4 py-5 mx-auto max-w-6xl">
  <header className="flex flex-wrap justify-between items-center gap-2"><h1 className="text-2xl font-bold">Deneme sonuçları</h1><button className={button} onClick={()=>{setLevels(null);setLevel(null);setRevision(v=>v+1);setView('ANALYSIS');}}>Yetkiyi yenile</button></header>
  {error&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">{error}</p>}
  {levels===null&&<p role="status">Kademe yetkisi doğrulanıyor…</p>}
  {levels?.length===0&&!error&&<p>Aktif kademe yetkisi yok.</p>}
  {levels?.length>0&&<div className="flex flex-wrap gap-2 items-center"><label className="text-sm font-medium">Okul kademesi<select className="block rounded-lg border bg-white p-2 text-sm" value={level??''} onChange={e=>{const next=e.target.value as SchoolLevel;if(levels.includes(next)){setLevel(next);onLevelChange(next);setView('ANALYSIS');}}}>{levels.map(l=><option key={l} value={l}>{SCHOOL_LEVEL_LABELS[l]}</option>)}</select></label><div className="flex gap-2 self-end">{(['ANALYSIS','ENTRY'] as const).map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)} className={view===v?'rounded-lg bg-blue-900 text-white px-3 py-2 text-sm font-semibold':button}>{v==='ANALYSIS'?'Analiz ve rapor':'Sonuç girişi'}</button>)}</div></div>}
  {level&&levels?.includes(level)&&(view==='ANALYSIS'?<SchoolExamReport canCorrect key={level} level={level}/>:level==='HIGH_SCHOOL'?<AdminYksResultsSection/>:<AdminExamResultsView hideYks/>)}
 </section>;
}
