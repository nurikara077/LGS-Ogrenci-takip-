import React from 'react';
import type {ProgressCounts,StudentProgressSummary} from '../../utils/studentSchoolPortal';
import {schoolMonday,addCalendarDays} from '../../utils/teacherSchoolLearning';

function periodDate(day:string){
  return new Date(day+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'short',timeZone:'Europe/Istanbul'});
}

function ProgressPeriod({title,period,counts}:{title:string;period:string;counts:ProgressCounts}){
  const {approved,total,review,open,overdue}=counts;
  const percent=total?Math.round(100*approved/total):0;
  return <span className="block rounded-xl bg-white p-4 text-slate-900">
    <span className="flex items-start justify-between gap-2">
      <span><strong className="block">{title}</strong><span className="text-xs text-slate-600">{period}</span></span>
      {total>0&&<strong className="text-2xl text-emerald-700">%{percent}</strong>}
    </span>
    {total===0?<span className="mt-3 block text-sm text-slate-600">Bu dönemde ödev yok.</span>:<>
      <span className="mt-3 block text-sm font-semibold">{approved} / {total} ödev onaylandı</span>
      <span role="progressbar" aria-label={title+' · onaylı ödevler'} aria-valuemin={0}
        aria-valuenow={approved} aria-valuemax={total} aria-valuetext={approved+' / '+total+' · %'+percent}
        className="my-3 block h-2 overflow-hidden rounded-full bg-slate-200">
        <span className="block h-full rounded-full bg-emerald-600" style={{width:percent+'%'}}/>
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="text-blue-800">Onay bekliyor <b>{review}</b></span>
        <span className="text-slate-700">Bekleyen <b>{open}</b></span>
        <span className="text-red-700">Geciken <b>{overdue}</b></span>
      </span>
    </>}
  </span>;
}

export function StudentProgress({progress,today}:{progress:StudentProgressSummary;today:string}){
  const monday=schoolMonday(today);
  return <span className="mt-4 grid gap-3 md:grid-cols-2">
    <ProgressPeriod title="Haftalık ilerleme" period={periodDate(monday)+' – '+periodDate(addCalendarDays(monday,6))} counts={progress.weekly}/>
    <ProgressPeriod title="Genel ilerleme" period="Bugüne kadar verilenler" counts={progress.overall}/>
  </span>;
}
