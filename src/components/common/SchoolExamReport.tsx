import React,{useEffect,useRef,useState} from 'react';
import {getLocalToday} from '../../utils/dateUtils';
import {addCalendarDays} from '../../utils/teacherSchoolLearning';
import {SCHOOL_LEVEL_LABELS,type SchoolLevel} from '../../utils/schoolLevelScope';
import {pointKeysFor,rankDocumentPoints,sittingBreakdown,type ComparisonRow,ANALYTICS_CAP,compareGroups,parseExamAnalyticsFilter,parseExamAnalyticsSnapshot,summarizeComparison,type AnalyticsClass,type ExamAnalyticsFilter,type ExamAnalyticsSnapshot} from '../../utils/schoolExamAnalytics';
import {downloadExamWorkbook,printExamReport,type ReportSection} from '../../utils/schoolExamReportExport';
import {ExamProgress,ExamTrend} from './ExamProgress';
import {lgsSessionNets,lgsIssues,YKS_SECTIONS,type ExamType} from '../../utils/teacherSchoolExams';
const field='block w-full rounded-lg border bg-white p-2 text-sm';
const button='rounded-lg border bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50';
const fmt=(v:number|null)=>v===null?'—':v.toLocaleString('tr-TR',{maximumFractionDigits:2});
function DataTable({section}:{key?:string;section:ReportSection}){
 return <section className="rounded-xl border bg-white p-4 space-y-2"><h3 className="font-semibold">{section.title}</h3><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm text-left"><thead className="text-slate-600"><tr>{section.headers.map((h,i)=><th key={i} className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead><tbody className="divide-y">{section.rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className="p-2">{typeof c==='number'?fmt(c):c??'—'}</td>)}</tr>)}</tbody></table></div>{!section.rows.length&&<p className="text-sm text-slate-500">Kayıt bulunmuyor.</p>}</section>;
}
function SittingTables({net,points}:{key?:string;net:ReportSection;points:ReportSection[]}){
 const [selected,setSelected]=useState(0);
 const tables=[net,...points];
 const active=tables[selected]??net;
 return <div className="space-y-3">
  <div role="group" aria-label="Sıralama ölçütü" className="flex flex-wrap gap-2">
   {tables.map((table,i)=><button key={table.title} type="button" aria-pressed={table===active}
     className={'rounded-lg border px-3 py-2 text-sm font-medium '+(table===active?'bg-slate-900 text-white':'bg-white text-slate-700 hover:bg-slate-50')}
     onClick={()=>setSelected(i)}>{table.title}</button>)}
  </div>
  {active!==net&&<p role="status" className="text-sm text-slate-600">
   {active.rows.length} / {net.rows.length} öğrenci için geçerli puan var. Bu puanı olmayanlar net sıralamasında kalır.
  </p>}
  <DataTable section={active}/>
 </div>;
}
export function SchoolExamReport({level,canCorrect=false}:{canCorrect?:boolean;key?:string;level:SchoolLevel}){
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
   .then(async r=>{if(!r.ok)throw Error();const x=await r.json();if(x?.success!==true)throw Error();return parseExamAnalyticsSnapshot(x.data,level,parsed,'api');})
   .then(x=>{if(!c.signal.aborted){setData(x);setClasses(x.classes);}})
   .catch(()=>{if(!c.signal.aborted){epoch.current++;setData(null);setClasses([]);setError('Güncel yetki veya sınav raporu doğrulanamadı.');}});
  return()=>{c.abort();epoch.current++;};
 },[level,key,revision]);
 useEffect(()=>{const refresh=()=>{if(document.visibilityState!=='hidden')reload();};const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};},[]);
 const visible=data?.educationLevel===level&&JSON.stringify(data.filter)===key?data:null;
 const built=compareGroups(visible?.rows??[]),group=built.groups.find(g=>g.signature===signature)??built.groups[0],summary=summarizeComparison(group?.rows??[]);
 const invalidLgs=level==='MIDDLE_SCHOOL'?(visible?.rows??[]).filter(row=>lgsIssues(row.result.scores).length):[];
 const selected=summary.students.find(s=>s.id===studentId);
 const classValue=filter.privateOnly?'PRIVATE':filter.classId===null?'ALL':'class:'+filter.classId;
 const [sitting,setSitting]=useState('');
 const [saved,setSaved]=useState(false);
 const sessions=new Map<string,ComparisonRow[]>();
 for(const row of group?.rows??[]){
  const label=row.result.examDate+' · '+row.result.title;
  if(!sessions.has(label))sessions.set(label,[]);
  sessions.get(label)!.push(row);
 }
 const names=Array.from(sessions.keys()).sort().reverse();
 const current=sessions.has(sitting)?sitting:names[0]??'';
 const attempts=sessions.get(current)??[];
 const breakdown=sittingBreakdown(attempts,visible?.classes??[]);
 const ranking=breakdown.ranking;
 const allClasses=filter.classId===null&&!filter.privateOnly;
 const scope=allClasses?(canCorrect?'Kurum (seçili kademe)':'Yetkili grup'):'Filtrelenen grup';
 const sittingSummary:ReportSection={title:'Seçili deneme ortalamaları',headers:['Kapsam','Katılımcı','Ortalama net'],rows:[
   [scope,breakdown.total.participants,breakdown.total.averageNet],
   ...breakdown.grades.map(g=>[g.grade+'. sınıf',g.participants,g.averageNet]),
   ...breakdown.sections.map(c=>['Şube · '+c.name,c.participants,c.averageNet]),
 ]};
 const pointKeys=pointKeysFor(filter.examType);
 const isLgs=filter.examType==='LGS';
 const sessionMeans=isLgs&&group?lgsSessionNets(group.rows.map(row=>row.result.scores)):null;
 const sessionColumns=(row:ComparisonRow)=>{
  if(!isLgs)return [];
  const nets=lgsSessionNets([row.result.scores]);
  return [nets?.verbal??null,nets?.numeric??null];
 };
 const standings:ReportSection={title:'Net sıralaması',headers:[scope+' sırası','Öğrenci','Güncel sınıf','Sınıf düzeyi sırası','Şube sırası',...(isLgs?['Sözel net','Sayısal net','Toplam net']:['Net']),'Net oranı (%)',...pointKeys.map(k=>k+' belge puanı')],
  rows:ranking.map(({row,rank,net,rate,gradeRank,sectionRank})=>[rank,row.name,row.className??'Bireysel',gradeRank,sectionRank,...sessionColumns(row),net,rate,...pointKeys.map(k=>row.points?.[k]?.toLocaleString('tr-TR',{maximumFractionDigits:5})??'—')])};
 const pointTables=pointKeys.map((k):ReportSection=>({
  title:k+' puan sıralaması',
  headers:['Puan sırası','Öğrenci','Güncel sınıf',k+' belge puanı','Net'],
  rows:rankDocumentPoints(ranking,k).map(({row,rank,points,net})=>[
   rank,row.name,row.className??'Bireysel',points.toLocaleString('tr-TR',{maximumFractionDigits:5}),net
  ])
 }));
 const sections:ReportSection[]=[
  {title:'Sınıf ortalamaları',headers:['Güncel sınıf','Öğrenci','Kayıt','Ortalama net'],rows:summary.classes.map(s=>[s.name,s.students,s.attempts,s.averageNet])},
  {title:'Ders / test ortalamaları',headers:['Ders / test','Soru','Kayıt','Ort. doğru','Ort. yanlış','Ort. boş','Ort. net'],rows:summary.subjects.map(s=>[s.label,s.questions,s.attempts,s.averageCorrect,s.averageIncorrect,s.averageBlank,s.averageNet])},
  {title:'Öğrenci ortalamaları',headers:['Öğrenci','Güncel sınıf','Kayıt','Ortalama net'],rows:summary.students.map(s=>[s.name,s.className,s.attempts,s.averageNet])},
  {title:'Tarih bazında gelişim',headers:['Tarih','Öğrenci','Kayıt','Ortalama net'],rows:summary.dates.map(s=>[s.date,s.students,s.attempts,s.averageNet])},sittingSummary,standings,...pointTables
 ];
 const meta=['Sıralama: '+current+' · Filtrelenen öğrenciler · Hariç tutulan tekrarlı kayıt: '+(attempts.length-ranking.length),SCHOOL_LEVEL_LABELS[level]+' · '+filter.examType+' · '+filter.from+' – '+filter.to,'Karşılaştırma: '+(group?.label??'—')+' · '+(group?.questions??0)+' soru',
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
   {visible.rows.some(r=>r.invalidPoints)&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Geçersiz belge puanları gizlendi. Geçerli puanlar ve netler korundu.</p>}
   {visible.invalidCount+built.excluded>0&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{visible.invalidCount+built.excluded} kayıt analize alınmadı. {level==='MIDDLE_SCHOOL'?'LGS soru sınırlarını ve ders bilgilerini kontrol edin.':'Sonuç veya ders bilgileri karşılaştırmaya uygun değil.'}</p>}
   {invalidLgs.length>0&&<details className="rounded-lg border bg-white p-3 text-sm">
    <summary className="cursor-pointer">Geçersiz LGS sonuçları ({invalidLgs.length})</summary>
    {invalidLgs.map(({result,name})=><div key={result.id} className="mt-3">
     <strong>{name} · {result.title} · {result.examDate}</strong>
     <ul className="list-disc pl-5">{lgsIssues(result.scores).map((issue,i)=><li key={i}>{issue}</li>)}</ul>
    </div>)}
   </details>}
   {!group?<p className="rounded-xl p-4 border bg-white text-sm">Seçili kapsamda karşılaştırılabilir sınav kaydı yok. ({visible.cohortCount} yetkili öğrenci)</p>:<>
    <div className="rounded-xl border bg-white p-4 flex flex-wrap gap-3 items-end justify-between"><label className="text-sm font-medium min-w-0 flex-1">Karşılaştırılacak test grubu<select className={field} value={group.signature} onChange={e=>{epoch.current++;setSignature(e.target.value);setStudentId('');}}>{built.groups.map(g=><option key={g.signature} value={g.signature}>{g.label} · {g.rows.length} kayıt</option>)}</select></label><div className="flex flex-wrap gap-2"><button className={button} disabled={exporting} onClick={()=>void xlsx()}>{exporting?'Hazırlanıyor…':'Excel indir'}</button><button className={button} onClick={()=>{setExportError('');try{printExamReport('Tarhan360 Sınav Analizi',meta,sections);}catch(e){setExportError(e instanceof Error?e.message:'PDF hazırlanamadı.');}}}>Yazdır / PDF</button></div></div>
    {exportError&&<p role="alert" className="text-sm text-rose-800">{exportError}</p>}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[['Katılan öğrenci',summary.total.students+' / '+visible.cohortCount],['Sınav kaydı',String(summary.total.attempts)],['Ortalama net',fmt(summary.total.averageNet)],['Test grubu soru sayısı',String(group.questions)]].map(([name,value])=><div key={name} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{name}</p><p className="font-bold text-2xl tabular-nums">{value}</p></div>)}</div>
    {sessionMeans&&<section className="rounded-xl border bg-white p-4">
     <h3 className="font-semibold">LGS net ortalamaları</h3>
     <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
      <div><dt>Sözel net</dt><dd className="font-bold">{fmt(sessionMeans.verbal)}</dd></div>
      <div><dt>Sayısal net</dt><dd className="font-bold">{fmt(sessionMeans.numeric)}</dd></div>
      <div><dt>Toplam net</dt><dd className="font-bold">{fmt(sessionMeans.total)}</dd></div>
     </dl>
     {!group.full&&<p className="mt-2 text-xs">Yalnızca kayıtlı dersler hesaba katıldı. Girilmeyen oturum çizgiyle gösterilir.</p>}
    </section>}
    <section className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Ortalama net gelişimi</h3><ExamTrend points={summary.dates.map(s=>({date:s.date,net:s.averageNet!,label:s.attempts+' kayıt'}))} label="Ortalama net"/></section>
    <div className="rounded-xl border bg-white p-4 space-y-2">
     <label className="text-sm font-semibold">Sıralanacak deneme<select className={field} value={current} onChange={e=>{epoch.current++;setSitting(e.target.value);setSaved(false);}}>
      {names.map(n=><option key={n} value={n}>{n}</option>)}
     </select></label>
     <p className="text-xs text-slate-600">Sıralamalar seçili öğrenci grubunu kapsar. Eşit puanlar puan sıralamasında, eşit netler net sıralamasında aynı sırayı paylaşır (1, 2, 2, 4).</p>
     {ranking.length<attempts.length&&<p role="status" className="text-amber-800">{attempts.length-ranking.length} tekrarlı kayıt sıralamaya alınmadı.</p>}
    </div>
    <p className="text-sm text-slate-600">Seçili denemede yalnızca tek geçerli sonucu olan öğrenciler sayılır. Katılmayanlar ortalamaya girmez. Sıfır net geçerli bir sonuçtur. Sınıf düzeyi ve şube sıraları seçili kapsam içindedir.</p>
    {breakdown.missingGrade&&<p role="status" className="text-sm text-amber-800">Sınıf düzeyi bilgisi eksik olduğundan düzey sıralaması ve ortalaması gösterilmiyor.</p>}
    <DataTable section={sittingSummary}/>
    <SittingTables key={filter.examType} net={standings} points={pointTables}/>
    {canCorrect&&<ReportedPoints key={key+group.signature+current} level={level} pointKeys={pointKeys} rows={attempts} reload={()=>{setSaved(true);reload();}}/>}
    {saved&&<p role="status">Değişiklik kaydedildi ve rapor yenilendi.</p>}
    {canCorrect&&level==='HIGH_SCHOOL'&&<YksCorrection key={key+group.signature+current} rows={attempts} reload={()=>{setSaved(true);reload();}}/>}
    {sections.slice(0,3).map(s=><DataTable key={s.title} section={s}/>)}
    <section className="rounded-xl border bg-white p-4 space-y-3"><label className="text-sm font-medium">Öğrenci gelişimi<select className={field} value={selected?.id??''} onChange={e=>setStudentId(e.target.value)}><option value="">Öğrenci seçin</option>{summary.students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.className}</option>)}</select></label>{selected&&<ExamProgress key={selected.id+group.signature} results={group.rows.filter(r=>r.studentId===selected.id).map(r=>r.result)}/>}</section>
   </>}
  </>}
 </section>;
}

function YksCorrection({rows,reload}:{key?:string;rows:ComparisonRow[];reload:()=>void}){
 const [chosen,choose]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const row=rows.find(r=>r.result.id===chosen);
 const save=async(event:React.FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(!row||busy||row.result.examType==='LGS')return;
  const form=new FormData(event.currentTarget);
  const {id,title,examDate,examType}=row.result;
  const expected=row.result.scores.map(({section,correct,incorrect})=>({section,correct,incorrect}));
  try{
   setError('');
   const scores=YKS_SECTIONS[examType].flatMap(t=>{
    const d=form.get(t.key+'-d'),y=form.get(t.key+'-y');
    if(examType==='AYT'&&d===''&&y==='')return [];
    if(!d||!y||Number(d)+Number(y)>t.questions)throw Error(t.label+' için doğru ve yanlış sayılarını kontrol edin.');
    return [{section:t.key,correct:Number(d),incorrect:Number(y)}];
   });
   if(!scores.length)throw Error('En az bir test girin.');
   if(scores.length===expected.length&&scores.every(s=>expected.some(x=>x.section===s.section&&x.correct===s.correct&&x.incorrect===s.incorrect)))throw Error('Değişiklik yapılmadı.');
   setBusy(true);
   const res=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'admin-school-yks-correct',educationLevel:'HIGH_SCHOOL',data:{id,title,examType,examDate,studentId:row.studentId,name:row.name,expected,scores}})});
   if(res.status===409)throw Error('Sonuç değişmiş. Raporu yenileyip tekrar deneyin.');
   if(!res.ok||(await res.json()).data?.id!==id)throw Error('Düzeltme doğrulanamadı. Raporu yenileyin.');
   reload();
  }catch(e){setError(e instanceof Error?e.message:'Sonuç doğrulanamadı.');}
  finally{setBusy(false);}
 };
 return <details className="rounded-xl border bg-white p-4">
  <summary className="cursor-pointer font-semibold">YKS sonucunu düzelt</summary>
  <label className="mt-3 block text-sm">Seçili denemedeki öğrenci
   <select className={field} value={chosen} disabled={busy} onChange={e=>{choose(e.target.value);setError('');}}>
    <option value="">Öğrenci seçin</option>
    {rows.map(r=><option key={r.result.id} value={r.result.id}>{r.name} · {r.className??'Bireysel'} · {fmt(r.metrics.net)} net · {r.result.id.slice(-6)}</option>)}
   </select>
  </label>
  {row&&row.result.examType!=='LGS'&&<form key={chosen} onSubmit={save} className="mt-4 space-y-3">
   <p className="font-medium">{row.result.title} · {row.result.examDate} · {row.name}</p>
   {row.result.examType==='AYT'&&<p className="text-sm">Girilmemiş bir test için iki kutuyu da boş bırakın. İki değeri silmek testi sonuçtan çıkarır.</p>}
   {YKS_SECTIONS[row.result.examType].map(t=>{
    const old=row.result.scores.find(x=>x.section===t.key);
    return <fieldset key={t.key} disabled={busy} className="grid grid-cols-2 gap-3 text-sm">
     <legend className="font-medium">{t.label} · {t.questions} soru</legend>
     <label>Doğru<input className={field} name={t.key+'-d'} type="number" min={0} max={t.questions} defaultValue={old?.correct} required={row.result.examType!=='AYT'}/></label>
     <label>Yanlış<input className={field} name={t.key+'-y'} type="number" min={0} max={t.questions} defaultValue={old?.incorrect} required={row.result.examType!=='AYT'}/></label>
    </fieldset>;
   })}
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   <button className="rounded-lg bg-blue-900 px-4 py-2 text-white" disabled={busy}>Düzeltmeyi kaydet</button>
  </form>}
 </details>;
}

function ReportedPoints({level,pointKeys,rows,reload}:{key?:string;level:SchoolLevel;pointKeys:string[];rows:ComparisonRow[];reload:()=>void}){
 const [id,setId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const row=rows.find(r=>r.result.id===id);
 async function save(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!row?.revision||row.invalidPoints||busy)return;
  const form=new FormData(event.currentTarget),points:Record<string,number>={};
  for(const k of pointKeys){
   const v=String(form.get(k)??'').trim().replace(',','.');
   if(!v)continue;
   if(!/^\d{1,3}(\.\d{1,5})?$/.test(v)||Number(v)>500){setError('0–500 arasında, en fazla 5 ondalıklı bir puan girin.');return;}
   points[k]=Number(v);
  }
  if(pointKeys.every(k=>points[k]===row.points?.[k])){setError('Değişen puan yok.');return;}
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    action:'admin-school-exam-points',educationLevel:level,data:{id,studentId:row.studentId,revision:row.revision,expected:row.points??{},points}
   })});
   if(response.status===409)throw Error('Sonuç değişti. Raporu yenileyin.');
   if(!response.ok||(await response.json()).data?.id!==id)throw Error('Puan kaydı doğrulanamadı.');
   reload();
  }catch(e){setError(e instanceof Error?e.message:'Puan kaydedilemedi.');}finally{setBusy(false);}
 }
 return <details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">Sonuç belgesindeki puanı gir</summary>
  <p className="my-2 text-sm">Belgedeki sınav puanını girin. Boş bırakılan eski puan silinir. Doğru veya yanlış sayısı değişirse puanı yeniden doğrulayın.</p>
  <label>Öğrenci<select className={field} disabled={busy} value={id} onChange={e=>{setId(e.target.value);setError('');}}>
   <option value="">Öğrenci seçin</option>{rows.map(r=><option key={r.result.id} value={r.result.id}>{r.name} · {r.className??'Bireysel'} · {fmt(r.metrics.net)} net · {r.result.id.slice(-6)}</option>)}
  </select></label>
  {row?.invalidPoints&&<p role="alert">Bu kayıtta geçersiz belge puanı var. Kayıt incelenene kadar puanlar değiştirilemez.</p>}
  {row&&!row.invalidPoints&&<form key={id} onSubmit={save} className="mt-3 space-y-3">
   {pointKeys.map(k=><label key={k} className="block">{k} puanı<input className={field} inputMode="decimal" disabled={busy} name={k} defaultValue={row.points?.[k]??''}/></label>)}
   {error&&<p role="alert">{error}</p>}<button className={button} disabled={busy||!row.revision}>Puanı kaydet</button>
  </form>}
 </details>;
}
