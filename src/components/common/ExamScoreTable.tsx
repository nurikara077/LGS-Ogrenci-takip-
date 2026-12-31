import React from 'react';
import {pointKeysFor,validDocumentPoint,examBreakdown,lgsSessionNets,type ExamType,type ExamScore,type YksScore} from '../../utils/teacherSchoolExams';

export function ExamScoreTable({type,scores,lgsPoint,yksPoints}:{type:ExamType;yksPoints?:Record<string,number>;lgsPoint?:number;scores:(ExamScore|YksScore)[]}){
 const total=examBreakdown(type,scores);
 if(total.issues.length)return <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
  <p className="font-semibold">Geçersiz {type} sonucu</p>
  <ul className="my-2 list-disc pl-5">{total.issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>
  <p>Bu sınav için net hesaplanmadı. Sonuç grafiğe, ortalamaya ve sıralamaya alınmadı.</p>
 </div>;
 const sessions=type==='LGS'?lgsSessionNets([scores]):null;
 const partial=sessions && sessions.verbalQuestions+sessions.numericQuestions<90;
 const cells=(r:Pick<typeof total,'correct'|'incorrect'|'blank'|'net'>)=><>
  <td>{r.correct}</td><td>{r.incorrect}</td><td>{r.blank??'—'}</td>
  <td>{r.net?.toLocaleString('tr-TR',{maximumFractionDigits:2})}</td>
 </>;
 return <div className="overflow-x-auto">
  <table aria-label={type+' sınav sonuçları'} className="w-full min-w-[340px] text-sm text-right tabular-nums">
   <thead className="text-slate-600"><tr><th className="py-2 text-left">Ders / test</th><th>Doğru</th><th>Yanlış</th><th>Boş</th><th>Net</th></tr></thead>
   <tbody className="divide-y">{total.rows.map(r=><tr key={r.section}>
    <th scope="row" className="text-left py-2 font-medium">{r.label}</th>{cells(r)}
   </tr>)}</tbody>
   <tfoot className="border-t font-semibold text-blue-900">
    {sessions&&[
      {label:'Sözel net',value:sessions.verbal,count:sessions.verbalQuestions},
      {label:'Sayısal net',value:sessions.numeric,count:sessions.numericQuestions},
    ].map(({label,value,count})=><tr key={label} className="bg-blue-50">
      <th scope="row" colSpan={4} className="text-left p-2">{label}{count>0&&' · '+count+' soru'}</th>
      <td className="pr-1">{value===null?'—':value.toLocaleString('tr-TR',{maximumFractionDigits:2})}</td>
    </tr>)}
    <tr><th scope="row" className="text-left py-2">{sessions?'Toplam net':'Toplam'}</th>{cells(total)}</tr>
   </tfoot>
  </table>
  <p className="mt-2 text-xs text-slate-600">Belge puanı sınav belgesinden alınır. Netten hesaplanmaz. Geçerli puan yoksa alan boş kalır.</p>
  {pointKeysFor(type).map(key=>{
   const point=type==='LGS'?lgsPoint:yksPoints?.[key];
   return <dl key={key} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-950">
    <dt>{key} belge puanı</dt>
    <dd className="tabular-nums">{validDocumentPoint(point)?point.toLocaleString('tr-TR',{maximumFractionDigits:5}):null}</dd>
   </dl>;
  })}
  {partial&&<p className="text-xs text-slate-600">Yalnızca kayıtlı dersler hesaba katıldı. Girilmeyen oturum çizgiyle gösterilir.</p>}
  {type==='AYT'&&scores.length<4&&<p className="text-xs text-slate-600">Yalnızca girilen testler toplama dahildir. Girilmeyen testler boş sayılmaz.</p>}
 </div>;
}
