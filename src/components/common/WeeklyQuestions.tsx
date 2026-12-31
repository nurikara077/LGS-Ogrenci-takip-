import React from 'react';
import type {weeklyQuestions} from '../../utils/weeklyQuestions';

export function WeeklyQuestions({summary,teacher=false}:{summary:ReturnType<typeof weeklyQuestions>;teacher?:boolean}){
 const {target,actual,percent,partialTarget,partialActual}=summary;
 return <section aria-label="Haftalık soru hedefi" className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h2 className="font-bold">Haftalık soru hedefi</h2>
   {percent!==null&&<strong className="text-sm text-emerald-800">Tamamlanma %{percent}</strong>}
  </div>
  <dl className="mt-3 grid gap-2 sm:grid-cols-2">
   <div><dt className="text-xs text-slate-600">Hedef · Pazartesi–Pazar</dt>
    <dd className="font-semibold">{partialTarget?'Hedef eksik':target?target+' soru':'Hedef belirlenmemiş'}</dd></div>
   <div><dt className="text-xs text-slate-600">Çözülen · Bugüne kadar</dt>
    <dd className="font-semibold">{partialActual?'Kayıtlar eksik':actual+' soru'}</dd></div>
  </dl>
  <p className="mt-2 text-xs leading-5 text-slate-600">{teacher?'Yalnızca yetkiniz kapsamındaki ödev ve çalışmalar dahildir. Öğrencinin toplamı farklı olabilir.':'Hedef haftanın ödevlerinden, çözülen sayı serbest çalışmalar dahil çalışma kayıtlarından hesaplanır.'}</p>
 </section>;
}
