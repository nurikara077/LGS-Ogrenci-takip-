import React,{useEffect,useRef,useState} from 'react';
import {getLocalToday} from '../../utils/dateUtils';
import {addCalendarDays} from '../../utils/teacherSchoolLearning';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {ANALYTICS_CAP,compareGroups,parseExamAnalyticsFilter,parseExamAnalyticsSnapshot,summarizeComparison,type AnalyticsClass,type ExamAnalyticsFilter,type ExamAnalyticsSnapshot} from '../../utils/schoolExamAnalytics';
import {downloadExamWorkbook,printExamReport,type ReportSection} from '../../utils/schoolExamReportExport';
import {ExamProgress,ExamTrend} from './ExamProgress';
import type {ExamType} from '../../utils/teacherSchoolExams';
const field='block w-full rounded-lg border bg-white p-2 text-sm';
const button='rounded-lg border bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50';
const fmt=(v:number|null)=>v===null?'—':v.toLocaleString('tr-TR',{maximumFractionDigits:2});
function DataTable({section}:{key?:string;section:ReportSection}){
 return <section className="rounded-xl border bg-white p-4 space-y-2"><h3 className="font-semibold">{section.title}</h3><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm text-left"><thead className="text-slate-600"><tr>{section.headers.map((h,i)=><th key={i} className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead><tbody className="divide-y">{section.rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className="p-2">{typeof c==='number'?fmt(c):c??'—'}</td>)}</tr>)}</tbody></table></div>{!section.rows.length&&<p className="text-sm text-slate-500">Kayıt bulunmuyor.</p>}</section>;
}
export function SchoolExamReport({level}:{key?:string;level:SchoolLevel}){
 const types:ExamType[]=level==='MIDDLE_SCHOOL'?['LGS']:['TYT','AYT','YDT'];
 const [filter,setFilter]=useState<ExamAnalyticsFilter>({examType:types[0],from:addCalendarDays(getLocalToday(),-90),to:getLocalToday(),classId:null,privateOnly:false});
 const [data,setData]=useState<ExamAnalyticsSnapshot|null>(null),[classes,setClasses]=useState<AnalyticsClass[]>([]),[error,setError]=useState(''),[revision,setRevision]=useState(0),[signature,setSignature]=useState(''),[studentId,setStudentId]=useState(''),[exportError,setExportError]=useState(''),[exporting,setExporting]=useState(false);
 const epoch=useRef(0);
 const key=JSON.stringify(filter);
 const update=(f:ExamAnalyticsFilter)=>{epoch.current++;setData(null);setError('');setSignature('');setStudentId('');setExportError('');setFilter(f);};
 const reload=()=>{epoch.current++;setData(null);setError('');setRevision(v=>v+1);};
 useEffect(()=>{
  const c=new AbortController();setData(null);setError('');let parsed:ExamAnalyticsFilter;
  try{parsed=parseExamAnalyticsFilter(filter,level);}catch{setError('Tarih aralığını kontrol edin (en çok 366 gün).');return()=>c.abort();}
  void fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'school-exam-analytics',educationLevel:level,data:parsed})})
   .then(async r=>{if(!r.ok)throw Error();const x=await r.json();if(x?.success!==true)throw Error();return parseExamAnalyticsSnapshot(x.data,level,parsed);})
   .then(x=>{if(!c.signal.aborted){setData(x);setClasses(x.classes);}})
   .catch(()=>{if(!c.signal.aborted){epoch.current++;setData(null);setClasses([]);setError('Güncel yetki veya sınav raporu doğrulanamadı.');}});
  return()=>{c.abort();epoch.current++;};
 },[level,key,revision]);
 useEffect(()=>{const refresh=()=>{if(document.visibilityState!=='hidden')reload();};const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};},[]);
 const visible=data?.educationLevel===level&&JSON.stringify(data.filter)===key?data:null;
 const built=compareGroups(visible?.rows??[]),group=built.groups.find(g=>g.signature===signature)??built.groups[0],summary=summarizeComparison(group?.rows??[]);
 const selected=summary.students.find(s=>s.id===studentId);
 const classValue=filter.privateOnly?'PRIVATE':filter.classId===null?'ALL':'class:'+filter.classId;
 const sections:ReportSection[]=[
  {title:'Sınıf ortalamaları',headers:['Güncel sınıf','Öğrenci','Kayıt','Ortalama net'],rows:summary.classes.map(s=>[s.name,s.students,s.attempts,s.averageNet])},
  {title:'Ders / test ortalamaları',headers:['Ders / test','Soru','Kayıt','Ort. doğru','Ort. yanlış','Ort. boş','Ort. net'],rows:summary.subjects.map(s=>[s.label,s.questions,s.attempts,s.averageCorrect,s.averageIncorrect,s.averageBlank,s.averageNet])},
  {title:'Öğrenci ortalamaları',headers:['Öğrenci','Güncel sınıf','Kayıt','Ortalama net'],rows:summary.students.map(s=>[s.name,s.className,s.attempts,s.averageNet])},
  {title:'Tarih bazında gelişim',headers:['Tarih','Öğrenci','Kayıt','Ortalama net'],rows:summary.dates.map(s=>[s.date,s.students,s.attempts,s.averageNet])}
 ];
 const meta=[SCHOOL_LEVEL_LABELS[level]+' · '+filter.examType+' · '+filter.from+' – '+filter.to,'Karşılaştırma: '+(group?.label??'—')+' · '+(group?.questions??0)+' soru',
  'Kapsam: '+(filter.privateOnly?'Bireysel':filter.classId===null?'Tüm yetkili öğrenciler':classes.find(c=>c.id===filter.classId)?.name??'Seçili sınıf'),
  'Güncel aktif öğrenci/sınıf kapsamı; ortalamalar kayıt başınadır. Eksik testler sıfır sayılmaz.',
  'Katılımcı: '+summary.total.students+' / '+(visible?.cohortCount??0)+' · Kayıt: '+summary.total.attempts+' · Ortalama net: '+fmt(summary.total.averageNet),
  'Diğer test grupları: '+((visible?.rows.length??0)-built.excluded-summary.total.attempts)+' kayıt · Karşılaştırılamayan: '+((visible?.invalidCount??0)+built.excluded)];
 const xlsx=async()=>{
  if(!visible||!group||exporting)return;const token=epoch.current;setExporting(true);setExportError('');
  try{await downloadExamWorkbook('Tarhan360 Sınav Analizi',meta,sections,()=>epoch.current===token);}
  catch{setExportError('Excel raporu hazırlanamadı.');}finally{setExporting(false);}
 };
 return <section className="space-y-4" aria-label="Kademe sınav analizi">
  <header className="flex flex-wrap justify-between gap-2 items-center"><div><h2 className="font-bold text-xl">Sınav analizi</h2><p className="text-sm text-slate-500">{SCHOOL_LEVEL_LABELS[level]} · güncel öğrenci kapsamı</p></div><button className={button} onClick={reload}>Yenile</button></header>
  <div className="rounded-xl border bg-white p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   <label className="text-sm font-medium">Sınav türü<select className={field} value={filter.examType} onChange={e=>update({...filter,examType:e.target.value as ExamType})}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
   <label className="text-sm font-medium">Başlangıç<input className={field} type="date" value={filter.from} onChange={e=>update({...filter,from:e.target.value})}/></label>
   <label className="text-sm font-medium">Bitiş<input className={field} type="date" value={filter.to} onChange={e=>update({...filter,to:e.target.value})}/></label>
   <label className="text-sm font-medium">Sınıf<select className={field} value={classValue} onChange={e=>{const v=e.target.value;update({...filter,classId:v.startsWith('class:')?v.slice(6):null,privateOnly:v==='PRIVATE'});}}><option value="ALL">Tümü</option>{classes.map(c=><option key={c.id??'PRIVATE'} value={c.id===null?'PRIVATE':'class:'+c.id}>{c.name} ({c.studentCount})</option>)}</select></label>
  </div>
  {error&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error} Sınıfı veya tarihi değiştirip yenileyebilirsiniz.</p>}
  {!visible&&!error&&<p role="status" className="rounded-xl border bg-white p-3 text-sm">Sonuçlar doğrulanıyor…</p>}
  {visible&&visible.classCount>visible.classes.length&&<p className="text-xs text-amber-900">İlk {visible.classes.length} sınıf seçilebilir.</p>}
  {visible&&visible.resultCount>ANALYTICS_CAP&&<p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm">Bu aralıkta {visible.resultCount} kayıt var. Eksik bir rapor üretmemek için tarih aralığını daraltın veya bir sınıf seçin (en çok {ANALYTICS_CAP} kayıt).</p>}
  {visible&&visible.resultCount<=ANALYTICS_CAP&&<>
   <p className="text-xs text-slate-600">Ortalama kayıt başına hesaplanır; sınıf bilgisi öğrencinin güncel sınıfıdır. Sınava girmeyenler ve girilmeyen testler sıfır sayılmaz.</p>
   {visible.invalidCount+built.excluded>0&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{visible.invalidCount+built.excluded} kayıt, sonuç veya karşılaştırılabilir ders/soru bilgisi eksik olduğundan analize alınmadı.</p>}
   {!group?<p className="rounded-xl p-4 border bg-white text-sm">Seçili kapsamda karşılaştırılabilir sınav kaydı yok. ({visible.cohortCount} yetkili öğrenci)</p>:<>
    <div className="rounded-xl border bg-white p-4 flex flex-wrap gap-3 items-end justify-between"><label className="text-sm font-medium min-w-0 flex-1">Karşılaştırılacak test grubu<select className={field} value={group.signature} onChange={e=>{epoch.current++;setSignature(e.target.value);setStudentId('');}}>{built.groups.map(g=><option key={g.signature} value={g.signature}>{g.label} · {g.rows.length} kayıt</option>)}</select></label><div className="flex flex-wrap gap-2"><button className={button} disabled={exporting} onClick={()=>void xlsx()}>{exporting?'Hazırlanıyor…':'Excel indir'}</button><button className={button} onClick={()=>{setExportError('');try{printExamReport('Tarhan360 Sınav Analizi',meta,sections);}catch(e){setExportError(e instanceof Error?e.message:'PDF hazırlanamadı.');}}}>Yazdır / PDF</button></div></div>
    {exportError&&<p role="alert" className="text-sm text-rose-800">{exportError}</p>}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[['Katılan öğrenci',summary.total.students+' / '+visible.cohortCount],['Sınav kaydı',String(summary.total.attempts)],['Ortalama net',fmt(summary.total.averageNet)],['Test grubu soru sayısı',String(group.questions)]].map(([name,value])=><div key={name} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{name}</p><p className="font-bold text-2xl tabular-nums">{value}</p></div>)}</div>
    <section className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Ortalama net gelişimi</h3><ExamTrend points={summary.dates.map(s=>({date:s.date,net:s.averageNet!,label:s.attempts+' kayıt'}))} label="Ortalama net"/></section>
    {sections.slice(0,3).map(s=><DataTable key={s.title} section={s}/>)}
    <section className="rounded-xl border bg-white p-4 space-y-3"><label className="text-sm font-medium">Öğrenci gelişimi<select className={field} value={selected?.id??''} onChange={e=>setStudentId(e.target.value)}><option value="">Öğrenci seçin</option>{summary.students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.className}</option>)}</select></label>{selected&&<ExamProgress key={selected.id+group.signature} results={group.rows.filter(r=>r.studentId===selected.id).map(r=>r.result)}/>}</section>
   </>}
  </>}
 </section>;
}
