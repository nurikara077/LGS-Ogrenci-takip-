import React,{useRef,useState} from 'react';
import type {AdminDirectory} from '../../utils/adminSchoolManagement';
import type {ResourceDetail,ImportRow} from '../../utils/adminResourceManagement';
import {buildResourceImport,RESOURCE_HEADERS,type ImportContext} from '../../utils/adminResourceImport';
import {readCsvFile} from '../../utils/delimitedImport';
const field='block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const button='rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-40';
type Props={directory?:AdminDirectory;detail?:ResourceDetail;busy:boolean;queue:(p:unknown,label:string)=>void};
function description(r:ImportRow){
 if(r.operation==='CREATE_RESOURCE')return r.name+' · '+(r.publisher??'—')+' · '+r.startPage+'–'+r.endPage+' / '+r.totalPages+' s.';
 if(r.operation==='CREATE_RESOURCE_UNIT')return r.code+' · '+r.name;
 if(r.operation==='CREATE_RESOURCE_TOPIC')return r.name+' · s. '+r.startPage+'–'+r.endPage;
 return 'Test '+r.number+' · '+r.questions+' soru'+(r.startPage===null?'':' · s. '+r.startPage+'–'+r.endPage)+' · '+(r.state==='PUBLISHED'?'Yayımla':'Taslak')+(r.evidence?' · '+r.evidence:'');
}
export function AdminResourceImportPanel({directory,detail,busy,queue}:Props){
 const grades=directory?.educationLevel==='HIGH_SCHOOL'?[9,10,11,12]:[5,6,7,8];
 const [open,setOpen]=useState(false),[mode,setMode]=useState<'UNIT'|'TOPIC'|'TEST'>('TEST'),[grade,setGrade]=useState(String(grades[0])),[subject,setSubject]=useState(''),[unit,setUnit]=useState(''),[topic,setTopic]=useState(''),[publish,setPublish]=useState(false);
 const [text,setText]=useState(''),[error,setError]=useState(''),[reading,setReading]=useState(false),[review,setReview]=useState<ReturnType<typeof buildResourceImport>|null>(null);
 const fileEpoch=useRef(0);
 const clear=()=>{setReview(null);setError('');};
 const kind=directory?'BOOK':mode,header=RESOURCE_HEADERS[kind],locked=busy||reading;
 const load=async(file:File|undefined)=>{
  if(!file)return;const epoch=++fileEpoch.current;clear();setReading(true);
  try{const contents=await readCsvFile(file);if(fileEpoch.current===epoch)setText(contents);}
  catch(e){if(fileEpoch.current===epoch){setText('');setError(e instanceof Error?e.message:'Dosya okunamadı.');}}
  finally{if(fileEpoch.current===epoch)setReading(false);}
 };
 const preview=()=>{
  clear();
  try{
   const context:ImportContext=directory?{kind:'BOOK',level:directory.educationLevel,grade:Number(grade),subjectId:subject}:{kind:mode,detail:detail!,unitId:unit,topicId:topic,publish};
   setReview(buildResourceImport(text,context,()=>crypto.randomUUID()));
  }catch(e){setError(e instanceof Error?e.message:'Dosyayı kontrol edin.');}
 };
 return <section className="rounded-xl bg-white border p-4 space-y-3">
  <div className="flex justify-between items-center gap-2"><h3 className="font-semibold">{directory?'Toplu kitap ekle':'Toplu katalog ekle'}</h3><button type="button" className={button} disabled={locked} onClick={()=>setOpen(v=>!v)}>{open?'Kapat':'Aç'}</button></div>
  {open&&<>
   {directory?<div className="grid sm:grid-cols-2 gap-2">
    <label className="text-sm">Sınıf seviyesi<select className={field} disabled={locked} value={grade} onChange={e=>{setGrade(e.target.value);clear();}}>{grades.map(g=><option key={g} value={g}>{g}. sınıf</option>)}</select></label>
    <label className="text-sm">Ders<select className={field} disabled={locked} value={subject} onChange={e=>{setSubject(e.target.value);clear();}}><option value="">Seçiniz</option>{directory.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   </div>:<>
    <label className="text-sm">Katalog türü<select className={field} value={mode} disabled={locked} onChange={e=>{setMode(e.target.value as typeof mode);setText('');clear();}}><option value="UNIT">Ünite</option><option value="TOPIC">Konu</option><option value="TEST">Test</option></select></label>
    {mode==='TOPIC'&&<label className="text-sm">Ünite<select className={field} disabled={locked} value={unit} onChange={e=>{setUnit(e.target.value);clear();}}><option value="">Ünitesiz</option>{detail?.units.filter(u=>!u.archived).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
    {mode==='TEST'&&<><label className="text-sm">Konu<select className={field} disabled={locked} value={topic} onChange={e=>{setTopic(e.target.value);clear();}}><option value="">Seçiniz</option>{detail?.topics.map(t=><option key={t.id} value={t.id}>{t.name} · s. {t.startPage}–{t.endPage}</option>)}</select></label><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={publish} disabled={locked} onChange={e=>{setPublish(e.target.checked);clear();}}/>Doğrulama kaynağı olan testleri yayımla</label></>}
   </>}
   <p className="text-xs text-slate-600">En çok 100 satır. Excel'den yapıştırın veya UTF-8 CSV/TSV dosyası seçin. Sütun sırası:</p>
   <p className="text-xs font-mono bg-slate-100 rounded p-2 break-words">{header.join(';')}</p>
   <label className="block text-sm">Dosya<input type="file" accept=".csv,.tsv,.txt" className={field} disabled={locked} onChange={e=>{const f=e.target.files?.[0];e.target.value='';void load(f);}}/></label>
   <textarea aria-label="İçe aktarılacak satırlar" className={field} rows={5} value={text} disabled={locked} onChange={e=>{setText(e.target.value);clear();}}/>
   {error&&<p role="alert" className="text-sm text-rose-800">{error}</p>}
   <button type="button" className={button} disabled={locked||!text.trim()||Boolean(directory&&!subject)||Boolean(detail&&mode==='TEST'&&!topic)} onClick={preview}>Satırları kontrol et</button>
   {review&&<div className="border rounded-lg p-3 space-y-2"><h4 className="font-semibold text-sm">{review.rows.length} yeni kayıt</h4><ul className="max-h-60 overflow-auto divide-y text-sm">{review.rows.map(r=><li key={r.requestId} className="py-2">{description(r)}</li>)}</ul><p className="text-xs text-slate-600">Hata veya çakışma varsa tamamı geri alınır. Mevcut kayıtlar değiştirilmez.</p><button type="button" className="rounded-lg bg-blue-900 text-white px-3 py-2 text-sm disabled:opacity-40" disabled={locked} onClick={()=>queue(review,review.rows.length+' yeni '+(directory?'kitap':mode==='UNIT'?'ünite':mode==='TOPIC'?'konu':'test')+' · '+(detail?.name??grade+'. sınıf')+' · toplu içe aktar')}>Onaya gönder</button></div>}
  </>}
 </section>;
}
