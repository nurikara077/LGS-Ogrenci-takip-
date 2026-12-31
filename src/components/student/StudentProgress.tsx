import React from 'react';
import {CircleCheck,Clock} from 'lucide-react';
import type {ProgressCounts,StudentProgressSummary} from '../../utils/studentSchoolPortal';
import {schoolMonday,addCalendarDays} from '../../utils/teacherSchoolLearning';

function periodDate(day:string){
  return new Date(day+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'short',timeZone:'Europe/Istanbul'});
}

function ProgressPeriod({title,period,counts}:{title:string;period:string;counts:ProgressCounts}){
  const {approved,total,review,open,overdue}=counts;
  const percent=total?Math.round(100*approved/total):0;
  return <span className="arena-student-progress" role="group" aria-label={title}>
    <span className="arena-student-progress-heading">
      <strong className="arena-student-progress-title">{title}</strong>
      <span className="arena-student-progress-total">{period}</span>
    </span>
    {total===0?<span className="arena-student-empty">Bu dönemde ödev yok.</span>:<>
      <span role="progressbar" aria-label={title+' · onaylı ödevler'} aria-valuemin={0}
        aria-valuenow={approved} aria-valuemax={total} aria-valuetext={approved+' / '+total+' · %'+percent}
        className="arena-student-progress-bar">
        <span className="arena-student-progress-complete" style={{width:100*approved/total+'%'}}/>
        <span className="arena-student-progress-incomplete" style={{width:100*(total-approved)/total+'%'}}/>
      </span>
      <span className="arena-student-progress-legend">
        <span className="is-complete"><CircleCheck aria-hidden="true"/>{approved} / {total} ödev onaylandı <strong>· %{percent}</strong></span>
        <span className="is-incomplete"><Clock aria-hidden="true"/>Onaylanmayan <strong>{total-approved} · %{100-percent}</strong></span>
      </span>
      <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/10 pt-2 text-xs">
        <span className="text-sky-200">Onay bekliyor <b>{review}</b></span>
        <span className="text-blue-100">Bekleyen <b>{open}</b></span>
        <span className="text-red-200">Geciken <b>{overdue}</b></span>
      </span>
    </>}
  </span>;
}

export function StudentProgress({progress,today}:{progress:StudentProgressSummary;today:string}){
  const monday=schoolMonday(today);
  return <>
    <ProgressPeriod title="Haftalık ilerleme" period={periodDate(monday)+' – '+periodDate(addCalendarDays(monday,6))} counts={progress.weekly}/>
    <ProgressPeriod title="Genel ilerleme" period="Bugüne kadar verilenler" counts={progress.overall}/>
    <span className="block mt-3 text-xs leading-5 text-blue-100">Yalnızca öğretmenin onayladığı ödevler ilerlemeye dahildir. Paket parçaları ayrı sayılır.</span>
  </>;
}
