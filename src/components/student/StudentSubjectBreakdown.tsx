import {recordedDuration} from '../../utils/durationDisplay';
import React from 'react';
import type {StudentPortalStudy} from '../../utils/studentSchoolPortal';

// Catalogue attempts expose a formatted score. The stored question count excludes blanks.
function readScore(record:StudentPortalStudy){
  const match=/^Test \d+ · D (\d+) · Y (\d+) · B (\d+)$/.exec(record.score??'');
  if(!match)return null;
  const [correct,incorrect,blank]=match.slice(1).map(Number);
  const total=correct+incorrect+blank;
  if(!Number.isSafeInteger(total)||!total||correct+incorrect!==record.questions)return null;
  return {correct,total};
}

type SubjectRow={
  name:string; questions:number; minutes:number; correct:number; measured:number;
  details:{record:StudentPortalStudy;score:ReturnType<typeof readScore>}[];
};

export function subjectBreakdown(records:StudentPortalStudy[]){
  const groups=new Map<string,SubjectRow>();
  for(const record of records){
    const name=record.subjectName?.trim()||'Ders belirtilmemiş';
    const row:SubjectRow=groups.get(name)??{name,questions:0,minutes:0,correct:0,measured:0,details:[]};
    const score=readScore(record);
    row.questions+=record.questions;
    row.minutes+=record.minutes;
    row.correct+=score?.correct??0;
    row.measured+=score?.total??0;
    row.details.push({record,score});
    groups.set(name,row);
  }
  return Array.from(groups.values()).sort((a,b)=>b.questions-a.questions||a.name.localeCompare(b.name,'tr'));
}

export function StudentSubjectBreakdown({records,partial}:{records:StudentPortalStudy[];partial:boolean}){
  const rows=subjectBreakdown(records);
  return <section aria-label="Ders dağılımı" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <h2 className="font-bold">Ders dağılımı</h2>
    <p className="mt-1 text-xs leading-5 text-slate-600">Okul yılı · Çözülen soru sayısına boşlar dahil değildir. Başarı, sonucu doğrulanabilen çalışmalardaki doğru sayısının boşlar dahil test sorularına oranıdır.</p>
    {partial&&<p className="mt-2 text-sm text-amber-800">Yalnızca son 300 kayıt içindeki çalışmalar gösteriliyor.</p>}
    {!rows.length&&<p className="mt-3 text-sm">Bu dönem için çalışma kaydı yok.</p>}
    {rows.map(row=><details key={row.name} className="mt-3 rounded-xl border border-slate-200 bg-slate-50">
      <summary className="cursor-pointer rounded-xl p-3 text-sm text-slate-900">
        <strong>{row.name}</strong> · {row.details.length} kayıt
        <span className="mt-2 flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <span className="font-semibold text-sky-900">{row.questions} soru · {recordedDuration(row.minutes,row.details.map(d=>d.record))}</span>
          {row.measured?<span className="font-semibold text-emerald-800">Başarı %{Math.round(row.correct*100/row.measured)} ({row.correct}/{row.measured})</span>
            :<span className="text-xs text-slate-600">Başarı verisi yok</span>}
        </span>
      </summary>
      <ul className="divide-y divide-slate-100 rounded-b-xl bg-white px-3 text-sm">
        {row.details.map(({record,score})=><li key={record.id} className="py-3">
          <p className="font-medium"><time dateTime={record.date}>{record.date.split('-').reverse().join('.')}</time>{record.resourceName&&' · '+record.resourceName}</p>
          <p className="mt-1 text-slate-700">{record.questions} soru · {record.minutesMissing?'Süre girilmedi':record.minutes+' dk'}{record.startPage&&record.endPage?' · s. '+record.startPage+'–'+record.endPage:''}</p>
          <p className="mt-1 text-xs text-slate-600">{score?record.score:record.score?'Sonuç doğrulanamadı. Başarıya dahil edilmedi.':'Sonuç bildirilmedi.'}</p>
        </li>)}
      </ul>
    </details>)}
  </section>;
}
