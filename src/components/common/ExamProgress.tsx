import React,{useState} from 'react';
import {LineChart,Line,XAxis,YAxis,CartesianGrid,Tooltip,ResponsiveContainer} from 'recharts';
import {dailyExamProgress,individualExamGroups,rounded} from '../../utils/schoolExamAnalytics';
import type {ExamResult} from '../../utils/teacherSchoolExams';
const fmt=(v:number)=>v.toLocaleString('tr-TR',{maximumFractionDigits:2});
const dateLabel=(d:string)=>d.split('-').reverse().join('.');
function columnDate(date:string){
 const label=dateLabel(date);
 return <time dateTime={date}>{label.slice(0,6)}<wbr/>{label.slice(6)}</time>;
}
export function ExamTrend({points,label='Net'}:{points:{date:string;net:number;label?:string}[];label?:string}){
 if(!points.length)return null;
 return <div className="space-y-2">
  <div className="h-56 min-w-0" role="img" aria-label={label+' gelişim grafiği. Ayrıntıları aşağıdaki tabloda okuyabilirsiniz.'}>
   <ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{top:8,right:16,bottom:12,left:0}}>
    <CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="date" tickFormatter={dateLabel} tick={{fontSize:11}} minTickGap={24}/><YAxis tick={{fontSize:11}} width={40} domain={['auto','auto']}/>
    <Tooltip labelFormatter={v=>dateLabel(String(v))} formatter={(v)=>[fmt(Number(v)),label]}/><Line type="linear" dataKey="net" name={label} stroke="#1d4ed8" strokeWidth={2.5} dot={{r:3}} isAnimationActive={false}/>
   </LineChart></ResponsiveContainer>
  </div>
  <details className="text-sm"><summary className="cursor-pointer text-blue-900">Grafik verileri</summary><div className="max-h-48 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Tarih</th><th>Sınav</th><th className="text-right">{label}</th></tr></thead><tbody>{points.map((p,i)=><tr key={i} className="border-t"><td className="py-1">{dateLabel(p.date)}</td><td>{p.label??'—'}</td><td className="text-right tabular-nums">{fmt(p.net)}</td></tr>)}</tbody></table></div></details>
 </div>;
}
export function ExamProgress({results}:{key?:string;results:ExamResult[]}){
 const built=individualExamGroups(results),[chosen,setChosen]=useState('');
 const [chart,setChart]=useState({group:'',key:''});
 const group=built.groups.find(g=>g.signature===chosen)??built.groups[0];
 if(!group)return results.length?<p className="text-sm text-slate-600">Karşılaştırılabilir sınav kaydı bulunamadı.</p>:null;
 const {days,fromFirst:delta,fromPrevious}=dailyExamProgress(group.rows);
 const latest=days[days.length-1].date;
 const previous=days[days.length-2]?.date;
 const before=new Map(days[days.length-2]?.scores.map(score=>[score.key,score.net] as const));
 const scores=days[days.length-1].scores;
 const subject=scores.find(score=>score.key===chart.key && chart.group===group.signature);
 const points=days.map(({date,label,net,scores})=>({
   date,label,net:rounded(subject ? scores.find(score=>score.key===subject.key)!.net : net),
 }));
 return <section className="rounded-xl border bg-white p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2 items-start"><div><h3 className="font-semibold">Net gelişimi</h3><p className="text-xs text-slate-500">Aynı test ve soru sayısı · günlük kayıt ortalaması</p></div><label className="text-sm min-w-0 max-w-full">Karşılaştırma<select className="block max-w-full rounded border p-2 text-sm" value={group.signature} onChange={e=>{setChosen(e.target.value);setChart({group:'',key:''});}}>{built.groups.map(g=><option key={g.signature} value={g.signature}>{g.label}</option>)}</select></label></div>
  {!group.full&&<p className="text-xs text-slate-600 break-words">{group.label}</p>}
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2"><div className="bg-slate-50 rounded-lg p-3"><span className="text-xs text-slate-500">Son gün ortalaması</span><strong className="block text-xl">{fmt(rounded(days[days.length-1].net))}</strong></div><div className="bg-slate-50 rounded-lg p-3"><span className="text-xs text-slate-500">İlk güne göre değişim</span><strong className="block text-xl">{delta===null?'—':(delta>0?'+':'')+fmt(delta)}</strong></div>
   <div className="bg-slate-50 rounded-lg p-3">
    <span className="text-xs text-slate-500">Önceki geçerli güne göre değişim</span>
    <strong className="block text-xl">{fromPrevious===null?'—':(fromPrevious>0?'+':'')+fmt(fromPrevious)}</strong>
    {previous&&<span className="text-xs text-slate-600">{dateLabel(previous)} → {dateLabel(latest)}</span>}
   </div>
  </div>
  <div className="overflow-x-auto">
   <table className="w-full text-xs sm:text-sm text-right tabular-nums">
    <caption className="text-left font-semibold py-2">Ders bazında net gelişimi</caption>
    <thead className="bg-slate-50"><tr><th className="text-left p-1 sm:p-2">Ders</th>{previous&&<th className="p-1 sm:p-2">{columnDate(previous)}</th>}<th className="p-1 sm:p-2">{columnDate(latest)}</th>{previous&&<th className="p-1 sm:p-2">Fark</th>}</tr></thead>
    <tbody>{scores.map(score=>{
     const old=before.get(score.key);
     const diff=old===undefined?null:rounded(score.net-old);
     return <tr key={score.key} className="border-t"><th scope="row" className="text-left p-1 sm:p-2 font-medium">{score.label}</th>
      {previous&&<td className="p-1 sm:p-2">{old===undefined?'—':fmt(old)}</td>}<td className="p-1 sm:p-2">{fmt(score.net)}</td>
      {previous&&<td className={diff===null||diff===0?'p-1 sm:p-2':diff>0?'p-1 sm:p-2 text-emerald-800':'p-1 sm:p-2 text-red-700'}>{diff===null?'—':(diff>0?'+':'')+fmt(diff)}</td>}</tr>;
    })}</tbody>
   </table>
   {!previous&&<p className="text-xs text-slate-600">Fark için başka bir günün karşılaştırılabilir sonucu gerekiyor.</p>}
  </div>
  <label className="block text-sm font-medium">Grafikte göster
   <select className="block max-w-full rounded border p-2 text-sm" value={subject?.key??''}
     onChange={e=>setChart({group:group.signature,key:e.target.value})}>
    <option value="">Ortalama net</option>
    {scores.map(score=><option key={score.key} value={score.key}>{score.label}</option>)}
   </select>
  </label>
  <ExamTrend points={points} label={subject?subject.label+' neti':'Ortalama net'}/>
  {built.excluded>0&&<p className="text-xs text-amber-900">{built.excluded} kayıt geçersiz veya eksik ders ve soru bilgisi nedeniyle grafiğe alınmadı.</p>}
 </section>;
}
