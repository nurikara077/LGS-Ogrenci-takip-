import React from 'react';
import {examBreakdown,type ExamType,type ExamScore,type YksScore} from '../../utils/teacherSchoolExams';

export function ExamScoreTable({type,scores}:{type:ExamType;scores:(ExamScore|YksScore)[]}){
 const total=examBreakdown(type,scores);
 const cells=(r:Pick<typeof total,'correct'|'incorrect'|'blank'|'net'>)=><>
  <td>{r.correct}</td><td>{r.incorrect}</td><td>{r.blank??'—'}</td>
  <td>{r.net.toLocaleString('tr-TR',{maximumFractionDigits:2})}</td>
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
