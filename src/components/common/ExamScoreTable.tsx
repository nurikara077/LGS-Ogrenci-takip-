import React from 'react';
import {examBreakdown,type ExamType,type ExamScore,type YksScore} from '../../utils/teacherSchoolExams';

export function ExamScoreTable({type,scores}:{type:ExamType;scores:(ExamScore|YksScore)[]}){
 const total=examBreakdown(type,scores);
 if(total.issues.length)return <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
  <p className="font-semibold">Geçersiz LGS sonucu</p>
  <ul className="my-2 list-disc pl-5">{total.issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>
  <p>Bu sınav için net hesaplanmadı. Sonuç grafiğe, ortalamaya ve sıralamaya alınmadı.</p>
 </div>;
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
   <tfoot className="border-t font-semibold text-blue-900"><tr><th className="text-left py-2">Toplam</th>{cells(total)}</tr></tfoot>
  </table>
  {type==='AYT'&&scores.length<4&&<p className="text-xs text-slate-600">Yalnızca girilen testler toplama dahildir. Girilmeyen testler boş sayılmaz.</p>}
 </div>;
}
