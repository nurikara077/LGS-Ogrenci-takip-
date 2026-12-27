import {ExamScoreTable} from '../common/ExamScoreTable';
import {YksFileImportPanel} from './YksFileImportPanel';
import {readCsvFile} from '../../utils/delimitedImport';
import React,{useEffect,useRef,useState} from 'react';
import {YKS_SECTIONS,parseExamRoster,parseYksPastedRows,parseYksCreate,parseYksCreateResult,type ExamRoster,type YksType,type YksRow,type YksFileSource,type YksCreate} from '../../utils/teacherSchoolExams';
import {getLocalToday} from '../../utils/dateUtils';
const field='block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
async function post(action:string,data:unknown,signal:AbortSignal){
 const r=await fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,educationLevel:'HIGH_SCHOOL',...(data===undefined?{}:{data})})});
 if(action==='admin-school-yks-students' && [401,403,404].includes(r.status))throw new RosterUnavailable();
 if(!r.ok)throw Error(r.status===409?'Bu sınav sonucu zaten kayıtlı veya istek değişti.':'Sınav işlemi doğrulanamadı.');
 const x=await r.json();if(x?.success!==true)throw Error('Sınav işlemi doğrulanamadı.');return x.data as unknown;
}
class RosterUnavailable extends Error {}
export function AdminYksResultsSection({embedded=false}:{embedded?:boolean}={}){
 const [revision,setRevision]=useState(0);
 const [loadState,setLoadState]=useState<'loading'|'ready'|'error'|'unavailable'>('loading');
 const [roster,setRoster]=useState<ExamRoster|null>(null),[open,setOpen]=useState(false),[type,setType]=useState<YksType>('TYT'),[title,setTitle]=useState(''),[date,setDate]=useState(getLocalToday);
 const [mode,setMode]=useState<'SINGLE'|'PASTE'|'FILE'>('SINGLE'),[studentId,setStudent]=useState(''),[values,setValues]=useState<Record<string,{correct:string;incorrect:string}>>({}),[paste,setPaste]=useState('');
 const [pasteSource,setPasteSource]=useState<YksFileSource>();
 const [review,setReview]=useState<YksCreate|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const request=useRef<AbortController|null>(null),fileEpoch=useRef(0);
 const [reading,setReading]=useState(false),[fileRevision,setFileRevision]=useState(0);const locked=busy||reading;
 useEffect(()=>{
  const c=new AbortController();
  void post('admin-school-yks-students',undefined,c.signal).then(data=>{
   if(c.signal.aborted)return;
   setRoster(parseExamRoster(data));
   setLoadState('ready');
  }).catch(reason=>{
   if(!c.signal.aborted)setLoadState(reason instanceof RosterUnavailable?'unavailable':'error');
  });
  return()=>{c.abort();request.current?.abort();fileEpoch.current++;};
 },[revision]);
 if(embedded&&!roster)return null;
 if(loadState==='loading')return <p role="status">Lise öğrenci listesi yükleniyor…</p>;
 if(loadState==='unavailable')return <p role="alert">Lise sonuç girişine erişilemiyor. Oturumunuzu ve kademe yetkinizi kontrol edin.</p>;
 if(!roster||!roster.students.length){
  const failed=loadState==='error';
  return <section className="rounded-xl border bg-white p-4 space-y-3">
   <p role={failed?'alert':'status'}>{failed
    ?'Lise öğrenci listesi alınamadı. Bağlantınızı kontrol edip tekrar deneyin.'
    :'Sonuç girilebilecek lise öğrencisi bulunamadı. Öğrenciler bölümündeki lise kayıtlarını kontrol edin.'}</p>
   <button type="button" className="rounded-lg border px-4 py-2 font-semibold" onClick={()=>{
    setLoadState('loading');setRevision(value=>value+1);
   }}>{failed?'Tekrar dene':'Listeyi yenile'}</button>
  </section>;
 }
 const sections=YKS_SECTIONS[type],clear=()=>{setReview(null);setError('');setNotice('');};
 const loadFile=async(file:File|undefined)=>{
  if(!file)return;const epoch=++fileEpoch.current;clear();setPaste('');setPasteSource(undefined);setReading(true);
  try{const content=await readCsvFile(file);if(fileEpoch.current===epoch){
   setPaste(content);
   setPasteSource({kind:/\.csv$/i.test(file.name)?'CSV':/\.tsv$/i.test(file.name)?'TSV':'TXT'});
  }}
  catch(e){if(fileEpoch.current===epoch)setError(e instanceof Error?e.message:'Dosya okunamadı.');}
  finally{if(fileEpoch.current===epoch)setReading(false);}
 };
 const reviewRows=(rows:YksRow[],fileSource:YksFileSource)=>{
  clear();try{setReview(parseYksCreate({requestId:crypto.randomUUID(),examType:type,title,examDate:date,rows,fileSource}));}
  catch{setError('Deneme adı, tarih ve doğrulanan sınav sonuçlarını kontrol edin.');}
 };
 const preview=()=>{
  clear();try{
   let rows:YksRow[];
   if(mode==='PASTE')rows=parseYksPastedRows(paste,type,roster.students);
   else{
    const student=roster.students.find(s=>s.id===studentId);if(!student)throw Error();
    const scores=sections.flatMap(s=>{const {correct='',incorrect=''}=values[s.key]??{};if(type==='AYT'&&!correct&&!incorrect)return [];
      if(!/^\d{1,3}$/.test(correct)||!/^\d{1,3}$/.test(incorrect))throw Error();
      return [{section:s.key,correct:Number(correct),incorrect:Number(incorrect)}];});
    rows=[{studentId:student.id,expectedName:student.name,expectedNumber:student.studentNumber,scores}];
   }
   setReview(parseYksCreate({requestId:crypto.randomUUID(),examType:type,title,examDate:date,rows,...(mode==='PASTE'&&pasteSource?{fileSource:pasteSource}:{})}));
  }catch{setError('Ad-soyad ve okul numarası eşleşmesini, sınav bilgilerini ve doğru/yanlış sayılarını kontrol edin. AYT dışında tüm testler zorunludur.');}
 };
 const save=async()=>{
  if(!review||locked||request.current)return;
  const c=new AbortController();request.current=c;setBusy(true);setError('');
  try{const result=parseYksCreateResult(await post('admin-school-yks-create',review,c.signal),review);if(!c.signal.aborted){setNotice(`${result.createdCount} lise deneme sonucu kaydedildi.`);setReview(null);setValues({});setPaste('');setPasteSource(undefined);setFileRevision(v=>v+1);}}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Sonuçlar kaydedilemedi.');}
  finally{request.current=null;if(!c.signal.aborted)setBusy(false);}
 };
 return <section aria-label="Lise deneme sonuçları" className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
  <div className="flex justify-between flex-wrap gap-2"><div><h2 className="font-bold text-slate-900">Lise — TYT / AYT / YDT Sonuçları</h2><p className="text-sm text-slate-500">Ortaokul denemelerinden ayrı giriş</p></div><button type="button" disabled={locked} onClick={()=>setOpen(v=>!v)} className="rounded-lg bg-blue-900 text-white px-4 py-2 text-sm">{open?'Kapat':'Lise sonucu gir'}</button></div>
  {open&&<>
  {roster.studentCount>roster.students.length&&<p className="text-xs text-amber-800">İlk {roster.students.length} lise öğrencisi kullanılabilir.</p>}
  {error&&<p role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  {notice&&<p role="status" className="rounded bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  <div className="grid sm:grid-cols-3 gap-3">
   <label className="text-sm font-medium">Sınav türü<select className={field} value={type} disabled={locked} onChange={e=>{setType(e.target.value as YksType);setValues({});setPaste('');setPasteSource(undefined);clear();}}><option>TYT</option><option>AYT</option><option>YDT</option></select></label>
   <label className="text-sm font-medium">Deneme adı<input className={field} value={title} disabled={locked} maxLength={120} onChange={e=>{setTitle(e.target.value);clear();}}/></label>
   <label className="text-sm font-medium">Tarih<input type="date" className={field} value={date} disabled={locked} onChange={e=>{setDate(e.target.value);clear();}}/></label></div>
  <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={mode==='SINGLE'} disabled={locked} onClick={()=>{setMode('SINGLE');clear();}} className={`rounded px-3 py-2 text-sm ${mode==='SINGLE'?'bg-slate-900 text-white':'bg-slate-100'}`}>Tek öğrenci</button><button type="button" aria-pressed={mode==='PASTE'} disabled={locked} onClick={()=>{setMode('PASTE');clear();}} className={`rounded px-3 py-2 text-sm ${mode==='PASTE'?'bg-slate-900 text-white':'bg-slate-100'}`}>Excel / CSV satırları</button><button type="button" aria-pressed={mode==='FILE'} disabled={locked} onClick={()=>{setMode('FILE');clear();}} className={`rounded px-3 py-2 text-sm ${mode==='FILE'?'bg-slate-900 text-white':'bg-slate-100'}`}>XLSX / PDF dosyası</button></div>
  {mode==='SINGLE'?<>
   <label className="text-sm font-medium">Lise öğrencisi<select value={studentId} className={field} disabled={locked} onChange={e=>{setStudent(e.target.value);clear();}}><option value="">Seçiniz</option>{roster.students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.className??'Bireysel'} · {s.studentNumber??'Numarasız'}</option>)}</select></label>
   <div className="grid gap-2">{sections.map(s=><div key={s.key} className="grid grid-cols-3 items-center gap-2 rounded bg-slate-50 p-2"><span className="text-sm">{s.label} ({s.questions})</span>
    {(['correct','incorrect'] as const).map(k=><label key={k} className="text-xs">{k==='correct'?'Doğru':'Yanlış'}<input type="number" min={0} max={s.questions} step={1} className={field} disabled={locked} value={values[s.key]?.[k]??''} onChange={e=>{const v=e.target.value;setValues(old=>({...old,[s.key]:{correct:'',incorrect:'',...old[s.key],[k]:v}}));clear();}}/></label>)}</div>)}</div>
  </>:mode==='PASTE'?<><p className="text-xs text-slate-600">İlk iki sütun okul numarası ve ad-soyad. Ardından aşağıdaki sırada doğru/yanlış çiftleri. Gösterilen başlık satırı isteğe bağlıdır. Her öğrenci tam eşleşmeli; CSV veya Excel satırlarını kullanabilirsiniz.</p>
   <p className="text-xs font-mono break-words rounded bg-slate-100 p-2">No;Ad Soyad;{sections.map(s=>s.label+' D;'+s.label+' Y').join(';')}</p>
   <label className="block text-sm">CSV / TSV dosyası<input type="file" className={field} accept=".csv,.tsv,.txt" disabled={locked} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void loadFile(file);}}/></label><textarea aria-label="Sınav sonuç satırları" className={field} rows={5} value={paste} disabled={locked} onChange={e=>{setPaste(e.target.value);setPasteSource(undefined);clear();}} placeholder="Excel verilerini veya CSV satırlarını yapıştırın"/></>:<YksFileImportPanel key={type+':'+fileRevision} type={type} students={roster.students} locked={locked} onReadingChange={setReading} onInvalidate={clear} onPreview={reviewRows}/>}
  {type==='AYT'&&<p className="text-xs text-slate-500">Öğrencinin katılmadığı AYT testinin doğru ve yanlış alanlarını boş bırakabilirsiniz.</p>}
  {mode!=='FILE'&&<button type="button" disabled={locked} onClick={preview} className="rounded-lg border border-blue-800 px-4 py-2 text-blue-900 text-sm font-semibold">Kontrol et</button>}
  {review&&<div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-2"><h3 className="font-semibold text-sm">Önizleme · {review.rows.length} öğrenci</h3>
   <div className="max-h-64 overflow-auto divide-y">{review.rows.map(r=><div key={r.studentId} className="py-2 text-sm"><strong>{r.expectedName} · {r.expectedNumber??'Numarasız'}</strong><ExamScoreTable type={review.examType} scores={r.scores}/></div>)}</div>
   <button type="button" disabled={locked} onClick={()=>void save()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">{busy?'Kaydediliyor…':'Doğrulanan lise sonuçlarını kaydet'}</button></div>}
  </>}
 </section>;
}
