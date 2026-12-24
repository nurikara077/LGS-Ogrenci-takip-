import React,{useEffect,useRef,useState} from 'react';
import {readYksWorkbook,YKS_MAX_FILE_BYTES,suggestYksHeader,suggestYksMapping,parseYksMappedRows,readYksPdfPages,yksColumns,validYksMapping,type YksImportSheet,type YksColumnMapping} from '../../utils/yksFileImport';
import {extractExamPdfPagesInBrowser} from '../../utils/examPdfClient';
import type {YksType,ExamStudent,YksRow,YksFileSource} from '../../utils/teacherSchoolExams';
const field='block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const btn='rounded-lg border border-blue-800 px-4 py-2 text-blue-900 text-sm font-semibold disabled:opacity-50';
function letter(i:number){let s='';for(let n=i+1;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
async function downloadTemplate(type:YksType){
 const {default:ExcelJS}=await import('exceljs'),workbook=new ExcelJS.Workbook();
 const sheet=workbook.addWorksheet(type);sheet.addRow(yksColumns(type).map(c=>c.label));sheet.getRow(1).font={bold:true};
 sheet.getColumn(1).numFmt='@';sheet.getColumn(1).width=15;sheet.getColumn(2).width=32;
 for(let i=3;i<=yksColumns(type).length;i++)sheet.getColumn(i).width=24;
 sheet.views=[{state:'frozen',ySplit:1}];
 const data=await workbook.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([data as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=document.createElement('a');a.href=url;a.download='Tarhan360-'+type+'-sonuc-sablonu.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
type Props={key?:string;type:YksType;students:ExamStudent[];locked:boolean;onReadingChange:(v:boolean)=>void;onInvalidate:()=>void;onPreview:(rows:YksRow[],source:YksFileSource)=>void};
export function YksFileImportPanel({type,students,locked,onReadingChange,onInvalidate,onPreview}:Props){
 const [sheets,setSheets]=useState<YksImportSheet[]>([]),[selected,setSelected]=useState(0),[header,setHeader]=useState(0),[start,setStart]=useState(1),[end,setEnd]=useState(1);
 const [mapping,setMapping]=useState<YksColumnMapping>({}),[kind,setKind]=useState<'XLSX'|'PDF'|null>(null),[fileName,setFileName]=useState(''),[error,setError]=useState(''),[reading,setReading]=useState(false);
 const [scan,setScan]=useState(false),[reviewed,setReviewed]=useState(false),[status,setStatus]=useState('');
 const epoch=useRef(0);
 const [source,setSource]=useState<YksFileSource|null>(null);
 useEffect(()=>()=>{epoch.current++;},[]);
 const invalidate=()=>{setError('');onInvalidate();};
 const configure=(sheet:YksImportSheet,format:'XLSX'|'PDF')=>{
  const h=format==='PDF'?0:suggestYksHeader(sheet,type);setHeader(h);setStart(h+1);setEnd(sheet.rows.length-1);setMapping(suggestYksMapping(sheet.rows[h]??[],type));
 };
 const load=async(file:File|undefined)=>{
  if(!file)return;const ticket=++epoch.current;setReviewed(false);setStatus('');invalidate();setSheets([]);setFileName('');setKind(null);setSource(null);setReading(true);onReadingChange(true);
  try{
   if(!file.size||file.size>YKS_MAX_FILE_BYTES)throw Error('Dosya boyutu 1 bayt–5 MB arasında olmalıdır.');
   const bytes=await file.arrayBuffer();if(bytes.byteLength!==file.size||bytes.byteLength>YKS_MAX_FILE_BYTES)throw Error('Dosya boyutu doğrulanamadı.');
   const format=file.name.toLowerCase().endsWith('.xlsx')?'XLSX':file.name.toLowerCase().endsWith('.pdf')?'PDF':null;
   if(!format)throw Error('XLSX veya PDF dosyası seçin.');
   if(format==='PDF'&&new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('Geçerli PDF dosyası seçin.');
   if(scan&&format!=='PDF')throw Error('Tarama modu yalnızca PDF dosyaları içindir.');
   // Compute before PDF parsing can transfer the ArrayBuffer to a worker.
   const fileSource:YksFileSource=format==='PDF'
     ? {kind:'PDF',sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
     : {kind:'EXCEL'};
   if(epoch.current!==ticket)return;
   const result=format==='XLSX'?await readYksWorkbook(bytes):[readYksPdfPages(scan?
     await (await import('../../utils/yksScan')).readLocalScan(bytes,x=>{if(ticket===epoch.current)setStatus(x);},()=>ticket!==epoch.current):
     await extractExamPdfPagesInBrowser(bytes,{maxPages:20,maxItemsPerPage:8000}),type)];
   if(epoch.current!==ticket)return;
   setSelected(0);setSource(fileSource);setKind(format);setFileName(file.name);setSheets(result);configure(result[0],format);
  }catch(e){if(epoch.current===ticket)setError(e instanceof Error&&e.message?e.message:'Dosya okunamadı.');}
  finally{if(epoch.current===ticket){setReading(false);onReadingChange(false);}}
 };
 const sheet=sheets[selected],columns=yksColumns(type),width=sheet?Math.max(...sheet.rows.map(r=>r.length)):0;
 const busy=locked||reading;
 const setHeaderRow=(h:number)=>{if(!sheet)return;invalidate();setHeader(h);setStart(h+1);setMapping(suggestYksMapping(sheet.rows[h]??[],type));};
 const preview=()=>{
  invalidate();try{if(!sheet||!source)throw Error('Dosya seçin.');const rows=parseYksMappedRows(sheet,header,end,mapping,type,students,start);onPreview(rows,source);}
  catch(e){setError(e instanceof Error?e.message:'Dosya doğrulanamadı.');}
 };
 return <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
  <div className="flex flex-wrap justify-between items-start gap-2"><div><h3 className="text-sm font-semibold">Excel / PDF dosyasından sonuç al</h3><p className="text-xs text-slate-600">En fazla 5 MB ve işlem başına 100 öğrenci. Dosya cihazınızda okunur.</p></div><button className={btn} disabled={busy} type="button" onClick={()=>{setError('');void downloadTemplate(type).catch(()=>setError('Excel şablonu oluşturulamadı.'));}}>Excel şablonunu indir</button></div>
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={scan} onChange={e=>{setScan(e.target.checked);invalidate();setSheets([]);setReviewed(false);setStatus('');}}/>Taranmış PDF · Türkçe metin tanıma (en fazla 5 sayfa)</label>
  <label className="block text-sm font-medium">XLSX veya PDF seçin<input className={field} type="file" accept=".xlsx,.pdf" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void load(file);}}/></label>
  <p className="text-xs text-slate-600">PDF: Her sayfada No ve Ad Soyad sütunlarıyla birlikte tek satırlı test başlıkları veya ders adlarının altında D/Y çiftleri olmalı. Tarama için dosyayı seçmeden önce metin tanımayı açın.</p>
  {reading&&<p role="status" className="text-sm">{status||'Dosya okunuyor…'}</p>}
  {error&&<p role="alert" className="rounded bg-amber-50 p-2 text-sm text-amber-900">{error}</p>}
  {sheet&&<>
   <p className="text-sm font-medium break-all">{fileName} · {sheet.rows.length} tablo satırı</p>
   {kind==='XLSX'&&<>
    <label className="block text-sm font-medium">Çalışma sayfası<select className={field} value={selected} disabled={busy} onChange={e=>{const i=Number(e.target.value);invalidate();setSelected(i);configure(sheets[i],'XLSX');}}>{sheets.map((s,i)=><option key={i} value={i}>{s.name} ({s.rows.length})</option>)}</select></label>
    <div className="grid gap-2 sm:grid-cols-3">
     <label className="text-xs font-medium">Başlık satırı<select className={field} value={header} disabled={busy} onChange={e=>setHeaderRow(Number(e.target.value))}>{sheet.rows.slice(0,Math.min(sheet.rows.length,30)).map((r,i)=><option key={i} value={i}>{i+1} · {r.filter(v=>v).slice(0,3).join(' / ').slice(0,70)||'Boş'}</option>)}</select></label>
     <label className="text-xs font-medium">İlk öğrenci satırı<input className={field} type="number" min={header+2} max={sheet.rows.length} value={start+1} disabled={busy} onChange={e=>{invalidate();setStart(Number(e.target.value)-1);}}/></label>
     <label className="text-xs font-medium">Son öğrenci satırı<input className={field} type="number" min={start+1} max={sheet.rows.length} value={end+1} disabled={busy} onChange={e=>{invalidate();setEnd(Number(e.target.value)-1);}}/></label>
    </div>
    <p className="text-xs text-slate-600">Sütunları doğrulayın. Sadece seçilen aralık işlenir; aralıktaki gizli satırlar da dahildir. Formüller yerine sabit değerler kullanın. Baştaki sıfırlar için numara sütununu metin biçiminde tutun.</p>
    <div className="grid sm:grid-cols-2 gap-2">{columns.map(c=><label key={c.key} className="text-xs font-medium">{c.label}<select className={field} disabled={busy} value={mapping[c.key]??''} onChange={e=>{invalidate();setMapping(old=>({...old,[c.key]:e.target.value===''?null:Number(e.target.value)}));}}><option value="">Sütun seçilmedi</option>{Array.from({length:width},(_,i)=><option key={i} value={i}>{letter(i)} · {[sheet.rows[header-1]?.[i],sheet.rows[header]?.[i]].filter(Boolean).join(' / ').slice(0,95)||'Başlıksız'}</option>)}</select></label>)}</div>
    {type==='AYT'&&<p className="text-xs">Dosyada bulunmayan AYT testinde iki sütunu da seçilmemiş bırakabilirsiniz. Diğer türlerde tüm testler gerekli.</p>}
   </>}
   <div className="overflow-x-auto max-h-48 rounded border bg-white"><table className="min-w-max text-xs text-left"><thead><tr><th className="border p-2">Satır</th>{columns.map(c=><th key={c.key} className="border p-2">{c.label}</th>)}</tr></thead><tbody>{sheet.rows.slice(Math.max(header+1,start),Math.max(header+1,start)+Math.min(scan?100:5,Math.max(0,end-start+1))).map((r,i)=><tr key={i}><td className="border p-2">{Math.max(header+1,start)+i+1}</td>{columns.map(c=>{const index=mapping[c.key];const value=index==null?'':r[index];return <td key={c.key} className="border p-2">{scan&&index!=null?<input aria-label={String(i+1)+'. öğrenci '+c.label} className={'border rounded p-1 '+(c.key==='name'?'w-44':'w-20')} disabled={busy} value={value??''} onChange={e=>{
     const next=e.target.value;invalidate();setReviewed(false);
     setSheets([{...sheet,rows:sheet.rows.map((row,n)=>n===start+i?row.map((cell,j)=>j===index?next:cell):row)}]);
   }}/>:value===null?'Desteklenmiyor':value??''}</td>;})}</tr>)}</tbody></table></div>
   {scan&&<label className="flex items-center gap-2 text-sm text-amber-900"><input type="checkbox" disabled={busy} checked={reviewed} onChange={e=>{invalidate();setReviewed(e.target.checked);}}/>Satır sayısını, isimleri ve tüm doğru/yanlış değerlerini orijinal belgeyle karşılaştırdım.</label>}
   <button className={btn} type="button" disabled={busy||(scan&&!reviewed)||!validYksMapping(mapping,type,width)} onClick={preview}>Dosyadaki öğrencileri kontrol et</button>
  </>}
 </div>;
}
