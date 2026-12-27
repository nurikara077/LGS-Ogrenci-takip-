import {ExamScoreTable} from '../common/ExamScoreTable';
import {ExamProgress} from '../common/ExamProgress';
import {SchoolExamReport} from '../common/SchoolExamReport';
import React,{useEffect,useState} from 'react';
import type {SchoolLevel} from '../../utils/schoolLevelScope';
import type {PortalStudent} from '../../utils/teacherSchoolPortal';
import {parseExamSnapshot,examRecordedNet,type ExamSnapshot,type ExamType} from '../../utils/teacherSchoolExams';
export function TeacherSchoolExamResults({level,students,initialStudentId}:{key?:string;level:SchoolLevel;students:PortalStudent[];initialStudentId?:string|null}){
 const [studentId,setStudent]=useState(initialStudentId&&students.some(s=>s.id===initialStudentId)?initialStudentId:students[0]?.id??'');
 const [showAnalysis,setShowAnalysis]=useState(false);
 const [data,setData]=useState<ExamSnapshot|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0),[filter,setFilter]=useState<'ALL'|ExamType>('ALL');
 const reload=()=>{setData(null);setError(false);setRevision(v=>v+1);};
 useEffect(()=>{
  setData(null);setError(false);if(!studentId)return;const c=new AbortController();
  void fetch('/api/data',{method:'POST',credentials:'same-origin',cache:'no-store',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'teacher-school-exam-preview',educationLevel:level,data:{studentId}})})
   .then(async r=>{if(!r.ok)throw Error();const x=await r.json();if(x?.success!==true)throw Error();return parseExamSnapshot(x.data,level,studentId);})
   .then(x=>{if(!c.signal.aborted)setData(x);}).catch(()=>{if(!c.signal.aborted){setData(null);setError(true);}});
  return()=>c.abort();
 },[level,studentId,revision]);
 useEffect(()=>{const check=()=>{if(document.visibilityState!=='hidden')reload();};const timer=window.setInterval(check,30000);window.addEventListener('focus',check);return()=>{window.clearInterval(timer);window.removeEventListener('focus',check);};},[]);
 const visible=data?.educationLevel===level&&data.studentId===studentId?data:null;
 const rows=visible?.results.filter(r=>filter==='ALL'||r.examType===filter)??[];
 return <section className="space-y-4" aria-label="Deneme sonuçları">
  <div className="flex gap-2"><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" aria-pressed={!showAnalysis} onClick={()=>setShowAnalysis(false)}>Öğrenci sonuçları</button><button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" aria-pressed={showAnalysis} onClick={()=>setShowAnalysis(true)}>Sınıf ve ders analizi</button></div>
  {showAnalysis?<SchoolExamReport level={level}/>:<>
  <header className="flex flex-wrap justify-between gap-2 items-center"><div><h2 className="text-xl font-bold">Deneme Sonuçları</h2><p className="text-sm text-slate-500">{level==='MIDDLE_SCHOOL'?'LGS denemeleri':'TYT, AYT ve YDT denemeleri'}</p></div><button type="button" onClick={reload} className="rounded-lg border bg-white px-3 py-2 text-sm">Yenile</button></header>
  <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-4"><select aria-label="Öğrenci" value={studentId} onChange={e=>{setData(null);setStudent(e.target.value);}} className="rounded-lg border p-2 text-sm">{students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.className??'Bireysel'}</option>)}</select>
  {level==='HIGH_SCHOOL'&&<select aria-label="Sınav türü" className="rounded-lg border p-2 text-sm" value={filter} onChange={e=>setFilter(e.target.value as ExamType|'ALL')}><option value="ALL">Tüm sınavlar</option><option value="TYT">TYT</option><option value="AYT">AYT</option><option value="YDT">YDT</option></select>}</div>
  {error&&<p role="alert" className="rounded-lg bg-amber-50 p-4 text-amber-900">Sınav sonucu veya güncel yetki doğrulanamadı.</p>}
  {!studentId&&<p className="rounded-lg bg-white p-4">Atanmış öğrenci yok.</p>}
  {!visible&&!error&&studentId&&<p role="status" className="rounded-lg bg-white p-4">Sınav sonuçları doğrulanıyor…</p>}
  {visible&&visible.resultCount>visible.results.length&&<p className="text-xs text-amber-800">Son {visible.results.length} kayıt gösteriliyor.</p>}
  {visible&&rows.length>0&&<ExamProgress key={studentId+filter} results={rows}/>}
  {visible&&rows.map(r=>{const net=examRecordedNet(r);return <article key={r.id} className="rounded-xl border bg-white p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold">{r.title}</h3><p className="text-xs text-slate-500">{r.examType} · {new Date(r.examDate+'T12:00:00Z').toLocaleDateString('tr-TR',{timeZone:'UTC'})}</p></div>{net!==null&&<div className="text-right"><strong className="text-2xl text-blue-900">{net.toLocaleString('tr-TR',{maximumFractionDigits:2})}</strong><span className="block text-xs text-slate-500">{r.examType==='LGS'?'Toplam net':'Kaydedilen bölüm neti'}</span></div>}</div>
   <ExamScoreTable type={r.examType} scores={r.scores} lgsPoint={r.lgsPoint} yksPoints={r.yksPoints}/>
  </article>;})}
  {visible&&!rows.length&&<p className="rounded-lg bg-white p-6 text-sm text-slate-500">Bu öğrenci için seçili türde sınav sonucu bulunamadı.</p>}
  </>}
 </section>;
}
